//! 스킬 패키지 배포: 코드뜰이 사내 Claude Code 설치 목록(marketplace)이 된다.
//! 규칙은 db/duckdb/0008_skill_packages_ddl.sql 머리말 참고.
//!
//! 받는 ZIP
//!   - 스킬 폴더: 맨 위에 SKILL.md
//!   - 플러그인 폴더: .claude-plugin/plugin.json (+ skills/, commands/, agents/, hooks/, .mcp.json)
//!   - 플러그인 설명 없이 skills/<이름>/SKILL.md 하나: plugin.json 을 만들어 넣는다
//!   탐색기에서 폴더째 압축해 생긴 바깥 폴더 한 겹, __MACOSX/.git/.DS_Store 는 걷어 낸다.
//! 받은 ZIP 은 다시 묶어(경로 정리, 고정 시각) 보관하고, 그 sha256 을 설치 목록에 싣는다.
use crate::{App, Code, Connection, INTERNAL, Json, Result, State, current, db_error, sensitive};
use axum::{
    body::Bytes,
    extract::{Path, Query},
    http::{HeaderMap, header},
    response::IntoResponse,
};
use duckdb::{OptionalExt, params};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    io::{Cursor, Read, Write},
    sync::OnceLock,
};

const MAX_FINDINGS: usize = 50;

/// 올리기 한도(application.yml 의 plugins). 서버가 시작할 때 init 으로 한 번 만든다.
pub struct Limits {
    pub zip: usize,
    unpacked: u64,
    entries: usize,
    too_big: &'static str,
    too_unpacked: &'static str,
    too_many: &'static str,
}
impl Limits {
    fn new(zip_mb: usize, unpacked_mb: u64, entries: usize) -> Self {
        // 오류 응답은 &'static str 이라 시작할 때 한 번만 만들어 둔다.
        let leak = |s: String| -> &'static str { Box::leak(s.into_boxed_str()) };
        Limits {
            zip: zip_mb * 1024 * 1024,
            unpacked: unpacked_mb * 1024 * 1024,
            entries,
            too_big: leak(format!("ZIP 파일은 {zip_mb}MB까지 올릴 수 있어요.")),
            too_unpacked: leak(format!("압축을 푼 크기가 너무 커요({unpacked_mb}MB까지).")),
            too_many: leak(format!("ZIP 안의 파일이 너무 많아요({entries}개까지).")),
        }
    }
}
static LIMITS: OnceLock<Limits> = OnceLock::new();

pub fn init(p: &crate::config::Plugins) -> &'static Limits {
    LIMITS.get_or_init(|| Limits::new(p.max_zip_mb, p.max_unpacked_mb, p.max_entries))
}
fn limits() -> &'static Limits {
    LIMITS.get().expect("skills::init 을 먼저 불러야 해요")
}

/// 설치 이름: 영문 소문자·숫자, 하이픈으로 잇기, 2~64자
pub fn valid_name(s: &str) -> bool {
    (2..=64).contains(&s.len())
        && s.split('-').all(|p| {
            !p.is_empty() && p.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        })
}

type Ver = (u64, u64, u64);

/// "2", "2.6", "v2.6.1" → "2.6.1" 꼴. 그 밖은 None.
fn normalize_version(v: &str) -> Option<String> {
    let v = v.trim().trim_start_matches('v');
    let parts: Vec<&str> = v.split('.').collect();
    if parts.is_empty() || parts.len() > 3 {
        return None;
    }
    let mut n = [0u64; 3];
    for (i, p) in parts.iter().enumerate() {
        if p.is_empty() || p.len() > 9 || !p.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        n[i] = p.parse().ok()?;
    }
    Some(format!("{}.{}.{}", n[0], n[1], n[2]))
}

fn parse_version(v: &str) -> Ver {
    let mut it = v.split('.').map(|p| p.parse().unwrap_or(0));
    (it.next().unwrap_or(0), it.next().unwrap_or(0), it.next().unwrap_or(0))
}

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct Components {
    skills: u32,
    commands: u32,
    agents: u32,
    hooks: bool,
    mcp: bool,
}

#[derive(Serialize, Clone, Debug)]
pub struct Finding {
    file: String,
    line: usize,
    kind: &'static str,
    masked: String,
}

/// ZIP 을 살펴본 결과
#[derive(Debug)]
struct Package {
    name: String,
    version: Option<String>,
    description: String,
    components: Components,
    findings: Vec<Finding>,
    files: BTreeMap<String, Vec<u8>>,
    /// plugin.json 이 있으면(또는 만들어 넣으면) 그 내용. 버전을 맞춰 쓴다.
    manifest: Option<serde_json::Value>,
}

fn bad(msg: &'static str) -> crate::Error {
    (Code::BAD_REQUEST, msg)
}

fn junk(path: &str) -> bool {
    path.split('/').any(|c| c == "__MACOSX" || c == ".git" || c == ".DS_Store" || c == "Thumbs.db")
}

/// SKILL.md 머리말(--- 사이의 YAML)
fn frontmatter(text: &str) -> Option<serde_yaml::Value> {
    let text = text.trim_start_matches('\u{feff}');
    let rest = text.strip_prefix("---")?.trim_start_matches('\r').strip_prefix('\n')?;
    let end = rest.find("\n---")?;
    serde_yaml::from_str(&rest[..end]).ok()
}

fn yaml_text(v: Option<&serde_yaml::Value>) -> Option<String> {
    match v? {
        serde_yaml::Value::String(s) => Some(s.trim().to_owned()),
        serde_yaml::Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
    .filter(|s| !s.is_empty())
}

fn json_text(v: &serde_json::Value, key: &str) -> Option<String> {
    match v.get(key)? {
        serde_json::Value::String(s) => Some(s.trim().to_owned()),
        serde_json::Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
    .filter(|s| !s.is_empty())
}

/// (이름, 설명, 버전) from SKILL.md
fn skill_meta(md: &[u8]) -> (Option<String>, Option<String>, Option<String>) {
    let Some(fm) = std::str::from_utf8(md).ok().and_then(frontmatter) else {
        return (None, None, None);
    };
    let version = yaml_text(fm.get("version"))
        .or_else(|| yaml_text(fm.get("metadata").and_then(|m| m.get("version"))));
    (yaml_text(fm.get("name")), yaml_text(fm.get("description")), version)
}

fn inspect(zip_bytes: &[u8], limits: &Limits) -> Result<Package> {
    let mut archive = zip::ZipArchive::new(Cursor::new(zip_bytes))
        .map_err(|_| bad("ZIP 파일을 열 수 없어요. 다시 압축해 주세요."))?;
    if archive.len() > limits.entries {
        return Err(bad(limits.too_many));
    }
    let mut files = BTreeMap::new();
    let mut total = 0u64;
    for i in 0..archive.len() {
        let mut f = archive
            .by_index(i)
            .map_err(|_| bad("ZIP 안의 파일을 읽을 수 없어요. 암호를 건 ZIP 은 올릴 수 없어요."))?;
        if f.is_dir() {
            continue;
        }
        let path = f
            .enclosed_name()
            .ok_or(bad("ZIP 안에 허용되지 않는 경로(.. 또는 절대 경로)가 있어요."))?;
        let path = path
            .components()
            .map(|c| c.as_os_str().to_string_lossy().into_owned())
            .collect::<Vec<_>>()
            .join("/");
        if path.is_empty() || junk(&path) {
            continue;
        }
        let mut buf = Vec::new();
        (&mut f)
            .take(limits.unpacked - total + 1)
            .read_to_end(&mut buf)
            .map_err(|_| bad("ZIP 안의 파일을 읽을 수 없어요. 다시 압축해 주세요."))?;
        total += buf.len() as u64;
        if total > limits.unpacked {
            return Err(bad(limits.too_unpacked));
        }
        files.insert(path, buf);
    }
    if files.is_empty() {
        return Err(bad("ZIP 이 비어 있어요."));
    }
    // 폴더째 압축한 바깥 폴더 한 겹 걷기
    let at_root = |files: &BTreeMap<String, Vec<u8>>| {
        files.keys().any(|p| !p.contains('/'))
            || files.keys().any(|p| p.starts_with(".claude-plugin/") || p.starts_with("skills/"))
    };
    if !at_root(&files) {
        let first = files.keys().next().and_then(|p| p.split_once('/')).map(|(d, _)| d.to_owned());
        if let Some(dir) = first
            && files.keys().all(|p| p.starts_with(&format!("{dir}/")))
        {
            files = files
                .into_iter()
                .map(|(p, b)| (p[dir.len() + 1..].to_owned(), b))
                .collect();
        }
    }

    let mut manifest = match files.get(".claude-plugin/plugin.json") {
        Some(b) => Some(
            serde_json::from_slice::<serde_json::Value>(b)
                .ok()
                .filter(|v| v.is_object())
                .ok_or(bad(".claude-plugin/plugin.json 을 JSON 으로 읽을 수 없어요."))?,
        ),
        None => None,
    };
    let nested: Vec<&String> = files
        .keys()
        .filter(|p| p.starts_with("skills/") && p.ends_with("/SKILL.md") && p.matches('/').count() == 2)
        .collect();
    let root_skill = files.get("SKILL.md");

    let (name, description, version) = if let Some(m) = &manifest {
        let first = nested.first().map(|p| skill_meta(&files[*p]));
        let desc = json_text(m, "description").or_else(|| first.and_then(|f| f.1));
        (json_text(m, "name"), desc, json_text(m, "version"))
    } else if let Some(md) = root_skill {
        skill_meta(md)
    } else if nested.len() == 1 {
        let meta = skill_meta(&files[nested[0]]);
        let dir = nested[0].split('/').nth(1).map(str::to_owned);
        let name = meta.0.or(dir);
        // 플러그인 설명이 없으면 만들어 넣는다(스킬 하나짜리 플러그인)
        manifest = Some(serde_json::json!({ "name": name, "description": meta.1 }));
        (name, meta.1, meta.2)
    } else if nested.len() > 1 {
        return Err(bad(
            "스킬이 여러 개면 .claude-plugin/plugin.json 에 플러그인 이름(name)을 적어 주세요.",
        ));
    } else {
        return Err(bad(
            "SKILL.md 를 찾지 못했어요. SKILL.md 가 있는 스킬 폴더나 Claude Code 플러그인 폴더를 압축해 주세요.",
        ));
    };
    let name = name.ok_or(bad("스킬 이름이 없어요. SKILL.md 머리말이나 plugin.json 에 name 을 적어 주세요."))?;
    if !valid_name(&name) {
        return Err(bad(
            "스킬 이름(name)은 영문 소문자·숫자·하이픈(-)으로 2~64자여야 해요. SKILL.md 나 plugin.json 의 name 을 고쳐 주세요.",
        ));
    }
    let description = description.unwrap_or_default();
    let description: String = description.chars().take(1000).collect();
    if description.trim().is_empty() {
        return Err(bad("스킬 설명(description)이 없어요. SKILL.md 머리말에 description 을 적어 주세요."));
    }
    let version = match version {
        Some(v) => Some(
            normalize_version(&v)
                .ok_or(bad("패키지의 버전은 1.2.3 형식이어야 해요. 버전 칸에 직접 적어도 돼요."))?,
        ),
        None => None,
    };

    let count = |dir: &str| {
        files.keys().filter(|p| p.starts_with(dir) && p.ends_with(".md")).count() as u32
    };
    let has_key = |k: &str| manifest.as_ref().is_some_and(|m| m.get(k).is_some());
    let components = Components {
        skills: files.keys().filter(|p| p.rsplit('/').next() == Some("SKILL.md")).count() as u32,
        commands: count("commands/"),
        agents: count("agents/"),
        hooks: files.contains_key("hooks/hooks.json") || has_key("hooks"),
        mcp: files.contains_key(".mcp.json") || has_key("mcpServers"),
    };

    let mut findings = Vec::new();
    for (path, bytes) in &files {
        if findings.len() >= MAX_FINDINGS {
            break;
        }
        let file = path.rsplit('/').next().unwrap_or(path);
        let secret_file = file == ".env"
            || (file.starts_with(".env.") && file != ".env.example")
            || file.ends_with(".pem")
            || file.ends_with(".key")
            || file.starts_with("id_rsa")
            || file.starts_with("id_ed25519");
        if secret_file {
            findings.push(Finding { file: path.clone(), line: 0, kind: "비밀 파일", masked: String::new() });
            continue;
        }
        if bytes.len() > 1024 * 1024 || bytes.contains(&0) {
            continue;
        }
        let Ok(text) = std::str::from_utf8(bytes) else { continue };
        for (line, kind, masked) in sensitive::scan(text) {
            findings.push(Finding { file: path.clone(), line, kind, masked });
        }
    }
    findings.truncate(MAX_FINDINGS);

    Ok(Package { name, version, description, components, findings, files, manifest })
}

/// 정리한 파일로 ZIP 을 다시 만든다. 같은 내용이면 같은 바이트(같은 sha256)가 나온다.
fn repack(files: &BTreeMap<String, Vec<u8>>, manifest: Option<&serde_json::Value>) -> Result<Vec<u8>> {
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .last_modified_time(zip::DateTime::default())
        .unix_permissions(0o644);
    let mut w = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let manifest = manifest.map(|m| serde_json::to_vec_pretty(m).unwrap_or_default());
    let mut entries: BTreeMap<&str, &[u8]> = files.iter().map(|(p, b)| (p.as_str(), b.as_slice())).collect();
    if let Some(m) = &manifest {
        entries.insert(".claude-plugin/plugin.json", m);
    }
    for (path, bytes) in entries {
        w.start_file(path, opts).map_err(|_| INTERNAL)?;
        w.write_all(bytes).map_err(|_| INTERNAL)?;
    }
    Ok(w.finish().map_err(|_| INTERNAL)?.into_inner())
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn zip_path(app: &App, name: &str, version: &str) -> std::path::PathBuf {
    app.config.plugins.dir.join(name).join(format!("{version}.zip"))
}

fn marketplace_url(app: &App) -> String {
    format!("{}/plugins/marketplace.json", app.config.server.public_url)
}

#[derive(Serialize)]
pub struct SkillVersion {
    version: String,
    description: String,
    sha256: String,
    size: i64,
    components: Components,
    published: bool,
    created_at: String,
}

fn versions(db: &Connection, name: &str, published_only: bool) -> Result<Vec<SkillVersion>> {
    let mut stmt = db
        .prepare(
            "SELECT version, description, sha256, size, components, published, strftime(created_at, '%Y-%m-%dT%H:%M:%SZ')
             FROM skill_versions WHERE name = ? AND (published OR NOT ?)",
        )
        .map_err(db_error)?;
    let mut list = stmt
        .query_map(params![name, published_only], |r| {
            Ok(SkillVersion {
                version: r.get(0)?,
                description: r.get(1)?,
                sha256: r.get(2)?,
                size: r.get(3)?,
                components: serde_json::from_str(&r.get::<_, String>(4)?).unwrap_or_default(),
                published: r.get(5)?,
                created_at: r.get(6)?,
            })
        })
        .map_err(db_error)?
        .collect::<duckdb::Result<Vec<_>>>()
        .map_err(db_error)?;
    list.sort_by_key(|v| std::cmp::Reverse(parse_version(&v.version)));
    Ok(list)
}

fn latest_published(db: &Connection, name: &str) -> Result<Option<String>> {
    Ok(versions(db, name, true)?.into_iter().next().map(|v| v.version))
}

fn owner(db: &Connection, name: &str) -> Result<Option<String>> {
    db.query_row("SELECT owner_id FROM skill_packages WHERE name = ?", [name], |r| {
        r.get::<_, i64>(0).map(|id| id.to_string())
    })
    .optional()
    .map_err(db_error)
}

#[derive(Serialize)]
pub struct Upload {
    name: String,
    version: String,
    description: String,
    sha256: String,
    size: usize,
    components: Components,
    findings: Vec<Finding>,
    /// 지금까지 게시한 가장 높은 버전(처음이면 없음)
    latest: Option<String>,
    marketplace: String,
    marketplace_name: String,
}

#[derive(Deserialize)]
pub struct UploadQuery {
    version: Option<String>,
}

/// 로그인한 사람: ZIP 을 검사해 게시 전 버전으로 보관한다. 작업물을 올릴 때 publish 로 게시한다.
pub async fn upload(
    State(app): State<App>,
    h: HeaderMap,
    Query(q): Query<UploadQuery>,
    body: Bytes,
) -> Result<Json<Upload>> {
    let sid = app.session(&h)?;
    let limits = limits();
    if body.len() > limits.zip {
        return Err((Code::PAYLOAD_TOO_LARGE, limits.too_big));
    }
    let asked = match q.version.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
        Some(v) => Some(normalize_version(v).ok_or(bad("버전은 1.2.3 형식으로 적어 주세요."))?),
        None => None,
    };
    let mut pkg = tokio::task::spawn_blocking(move || inspect(&body, limits))
        .await
        .map_err(|_| INTERNAL)??;
    let app2 = app.clone();
    app.run(move |db| {
        let me = current(db, &sid, false)?;
        if owner(db, &pkg.name)?.is_some_and(|o| o != me.id) {
            return Err((
                Code::CONFLICT,
                "다른 사람이 먼저 등록한 스킬 이름이에요. SKILL.md 나 plugin.json 의 name 을 바꿔 주세요.",
            ));
        }
        let latest = latest_published(db, &pkg.name)?;
        let version = match (asked, pkg.version.take(), &latest) {
            (Some(v), _, _) | (None, Some(v), _) => v,
            (None, None, Some(l)) => {
                let (a, b, c) = parse_version(l);
                format!("{a}.{b}.{}", c + 1)
            }
            (None, None, None) => "1.0.0".to_owned(),
        };
        if latest.as_deref().is_some_and(|l| parse_version(&version) <= parse_version(l)) {
            return Err((
                Code::CONFLICT,
                "이미 게시한 버전보다 높은 버전이어야 해요. 버전 칸이나 패키지의 version 을 올려 주세요.",
            ));
        }
        if let Some(m) = pkg.manifest.as_mut().and_then(|m| m.as_object_mut()) {
            m.insert("version".into(), version.clone().into());
        }
        let zip = repack(&pkg.files, pkg.manifest.as_ref())?;
        let sha256 = hex(&Sha256::digest(&zip));
        let path = zip_path(&app2, &pkg.name, &version);
        std::fs::create_dir_all(path.parent().ok_or(INTERNAL)?)
            .and_then(|_| std::fs::write(&path, &zip))
            .map_err(|e| {
                eprintln!("스킬 저장 실패 {}: {e}", path.display());
                INTERNAL
            })?;
        let me_id: i64 = me.id.parse().map_err(|_| INTERNAL)?;
        let components = serde_json::to_string(&pkg.components).map_err(|_| INTERNAL)?;
        let tx = db.transaction().map_err(db_error)?;
        tx.execute(
            "INSERT INTO skill_packages(name, owner_id) VALUES (?, ?) ON CONFLICT(name) DO NOTHING",
            params![pkg.name, me_id],
        )
        .map_err(db_error)?;
        tx.execute(
            "INSERT INTO skill_versions(name, version, description, sha256, size, components, uploader_id)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(name, version) DO UPDATE SET
               description = excluded.description, sha256 = excluded.sha256, size = excluded.size,
               components = excluded.components, uploader_id = excluded.uploader_id,
               created_at = now()",
            params![pkg.name, version, pkg.description, sha256, zip.len() as i64, components, me_id],
        )
        .map_err(db_error)?;
        tx.commit().map_err(db_error)?;
        Ok(Json(Upload {
            name: pkg.name,
            version,
            description: pkg.description,
            sha256,
            size: zip.len(),
            components: pkg.components,
            findings: pkg.findings,
            latest,
            marketplace: marketplace_url(&app2),
            marketplace_name: app2.config.plugins.marketplace_name.clone(),
        }))
    })
    .await
}

/// 주인만: 게시 전 버전을 설치 목록에 싣는다. 이미 게시했으면 그대로 둔다.
pub async fn publish(
    State(app): State<App>,
    h: HeaderMap,
    Path((name, version)): Path<(String, String)>,
) -> Result<Json<SkillVersion>> {
    let sid = app.session(&h)?;
    app.run(move |db| {
        let me = current(db, &sid, false)?;
        match owner(db, &name)? {
            None => return Err((Code::NOT_FOUND, "스킬을 찾을 수 없어요.")),
            Some(o) if o != me.id => return Err((Code::FORBIDDEN, "스킬을 올린 사람만 게시할 수 있어요.")),
            _ => {}
        }
        let all = versions(db, &name, false)?;
        let Some(target) = all.iter().find(|v| v.version == version) else {
            return Err((Code::NOT_FOUND, "올린 적 없는 버전이에요. ZIP 을 다시 올려 주세요."));
        };
        if !target.published {
            let higher = all
                .iter()
                .any(|v| v.published && parse_version(&v.version) >= parse_version(&version));
            if higher {
                return Err((Code::CONFLICT, "이미 게시한 버전보다 높은 버전이어야 해요."));
            }
            db.execute(
                "UPDATE skill_versions SET published = true WHERE name = ? AND version = ?",
                params![name, version],
            )
            .map_err(db_error)?;
        }
        versions(db, &name, false)?
            .into_iter()
            .find(|v| v.version == version)
            .map(Json)
            .ok_or(INTERNAL)
    })
    .await
}

#[derive(Serialize)]
pub struct Skill {
    name: String,
    owner_id: String,
    mine: bool,
    marketplace: String,
    marketplace_name: String,
    versions: Vec<SkillVersion>,
}

/// 로그인한 누구나: 게시한 버전 목록(주인에게는 게시 전 버전도)
pub async fn get(State(app): State<App>, h: HeaderMap, Path(name): Path<String>) -> Result<Json<Skill>> {
    let sid = app.session(&h)?;
    let app2 = app.clone();
    app.run(move |db| {
        let me = current(db, &sid, false)?;
        let owner_id = owner(db, &name)?.ok_or((Code::NOT_FOUND, "스킬을 찾을 수 없어요."))?;
        let mine = owner_id == me.id;
        Ok(Json(Skill {
            versions: versions(db, &name, !mine)?,
            name,
            owner_id,
            mine,
            marketplace: marketplace_url(&app2),
            marketplace_name: app2.config.plugins.marketplace_name.clone(),
        }))
    })
    .await
}

/// 로그인 없이: Claude Code 설치 목록. 스킬마다 게시한 최신 버전 하나.
pub async fn marketplace(State(app): State<App>) -> Result<impl IntoResponse> {
    let app2 = app.clone();
    let body = app
        .run(move |db| {
            let mut stmt = db
                .prepare(
                    "SELECT p.name, coalesce(u.display_name, ''), v.version, v.description, v.sha256
                     FROM skill_packages p
                     JOIN skill_versions v ON v.name = p.name AND v.published
                     LEFT JOIN users u ON u.id = p.owner_id
                     ORDER BY p.name",
                )
                .map_err(db_error)?;
            let rows = stmt
                .query_map([], |r| {
                    Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, String>(3)?, r.get::<_, String>(4)?))
                })
                .map_err(db_error)?
                .collect::<duckdb::Result<Vec<_>>>()
                .map_err(db_error)?;
            let mut latest: BTreeMap<String, (String, String, String, String)> = BTreeMap::new();
            for (name, author, version, desc, sha) in rows {
                let newer = latest
                    .get(&name)
                    .is_none_or(|cur| parse_version(&version) > parse_version(&cur.1));
                if newer {
                    latest.insert(name, (author, version, desc, sha));
                }
            }
            let base = &app2.config.server.public_url;
            let plugins: Vec<_> = latest
                .into_iter()
                .map(|(name, (author, version, description, sha256))| {
                    serde_json::json!({
                        "name": name,
                        "description": description,
                        "version": version,
                        "author": { "name": author },
                        "source": {
                            "source": "archive",
                            "url": format!("{base}/plugins/{name}/{version}.zip"),
                            "sha256": sha256,
                        },
                    })
                })
                .collect();
            Ok(serde_json::json!({
                "name": app2.config.plugins.marketplace_name,
                "owner": { "name": "코드뜰" },
                "description": "코드뜰에 올라온 사내 Claude Code 스킬",
                "plugins": plugins,
            }))
        })
        .await?;
    Ok(Json(body))
}

/// 로그인 없이: 게시한 버전의 ZIP
pub async fn download(
    State(app): State<App>,
    Path((name, file)): Path<(String, String)>,
) -> Result<impl IntoResponse> {
    let not_found = (Code::NOT_FOUND, "파일을 찾을 수 없어요.");
    let version = file.strip_suffix(".zip").ok_or(not_found)?.to_owned();
    if !valid_name(&name) || normalize_version(&version).as_deref() != Some(version.as_str()) {
        return Err(not_found);
    }
    let (n, v) = (name.clone(), version.clone());
    let published: bool = app
        .run(move |db| {
            db.query_row(
                "SELECT published FROM skill_versions WHERE name = ? AND version = ?",
                params![n, v],
                |r| r.get(0),
            )
            .optional()
            .map_err(db_error)
            .map(|p| p.unwrap_or(false))
        })
        .await?;
    if !published {
        return Err(not_found);
    }
    let bytes = tokio::fs::read(zip_path(&app, &name, &version)).await.map_err(|e| {
        eprintln!("스킬 파일 읽기 실패 {name}/{version}: {e}");
        not_found
    })?;
    Ok((
        [
            (header::CONTENT_TYPE, "application/zip".to_owned()),
            (header::CONTENT_DISPOSITION, format!("attachment; filename=\"{name}-{version}.zip\"")),
        ],
        bytes,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn zip_of(entries: &[(&str, &str)]) -> Vec<u8> {
        let mut w = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for (p, body) in entries {
            w.start_file(*p, zip::write::SimpleFileOptions::default()).unwrap();
            w.write_all(body.as_bytes()).unwrap();
        }
        w.finish().unwrap().into_inner()
    }
    fn test_limits() -> Limits {
        Limits::new(50, 200, 3000)
    }
    const MD: &str = "---\nname: team-diagram\ndescription: 다이어그램을 그려요\nmetadata:\n  version: \"2.6\"\n---\n# 본문";

    #[test]
    fn bare_skill_in_wrapper_folder() {
        let p = inspect(&zip_of(&[("team-diagram/SKILL.md", MD), ("team-diagram/refs/a.md", "x"), ("__MACOSX/._x", "")]), &test_limits()).unwrap();
        assert_eq!((p.name.as_str(), p.version.as_deref()), ("team-diagram", Some("2.6.0")));
        assert_eq!(p.files.keys().collect::<Vec<_>>(), ["SKILL.md", "refs/a.md"]);
        assert!(p.manifest.is_none());
        assert_eq!(p.components.skills, 1);
    }

    #[test]
    fn plugin_with_manifest_and_hooks() {
        let p = inspect(&zip_of(&[
            (".claude-plugin/plugin.json", r#"{"name":"kit","version":"1.2.0","description":"도구 모음","hooks":{}}"#),
            ("skills/a/SKILL.md", MD),
            ("commands/run.md", "x"),
            (".mcp.json", "{}"),
        ]), &test_limits())
        .unwrap();
        assert_eq!((p.name.as_str(), p.version.as_deref()), ("kit", Some("1.2.0")));
        assert_eq!(p.components, Components { skills: 1, commands: 1, agents: 0, hooks: true, mcp: true });
    }

    #[test]
    fn single_nested_skill_gets_manifest() {
        let p = inspect(&zip_of(&[("skills/team-diagram/SKILL.md", MD)]), &test_limits()).unwrap();
        assert_eq!(p.manifest.unwrap()["name"], "team-diagram");
    }

    #[test]
    fn rejects_bad_packages() {
        assert!(inspect(b"not a zip", &test_limits()).is_err());
        assert!(inspect(&zip_of(&[("readme.md", "x")]), &test_limits()).is_err());
        assert!(inspect(&zip_of(&[("SKILL.md", "---\nname: Bad Name\ndescription: x\n---\n")]), &test_limits()).is_err());
        assert!(inspect(&zip_of(&[("SKILL.md", "---\nname: ok-name\n---\n")]), &test_limits()).is_err());
    }

    #[test]
    fn flags_secrets() {
        let p = inspect(&zip_of(&[("SKILL.md", MD), ("cfg.yml", "api_key: abcd1234efgh"), (".env", "X=1")]), &test_limits()).unwrap();
        let kinds: Vec<_> = p.findings.iter().map(|f| f.kind).collect();
        assert!(kinds.contains(&"비밀 파일") && kinds.contains(&"비밀번호·키 값"));
    }

    #[test]
    fn repack_is_deterministic() {
        let p = inspect(&zip_of(&[("SKILL.md", MD)]), &test_limits()).unwrap();
        assert_eq!(repack(&p.files, None).unwrap(), repack(&p.files, None).unwrap());
    }

    #[test]
    fn versions() {
        assert_eq!(normalize_version("v2"), Some("2.0.0".into()));
        assert_eq!(normalize_version("1.2.3.4"), None);
        assert_eq!(normalize_version("1.x"), None);
        assert!(parse_version("1.10.0") > parse_version("1.9.9"));
    }
}
