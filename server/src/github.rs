//! GitHub 트렌딩 게시판. 밖에서 모은 일일 트렌딩을 RSS 로 받아 DB 에 넣고 보여 준다.
//! 표와 규칙: db/duckdb/0010_github_trending_ddl.sql. 피드 형식과 설정: docs/04.운영/06_GitHub_트렌딩.md
//!
//! 피드 주소에는 토큰이 들어 있다. 주소를 로그나 오류 글에 넣지 않고, 화면에는 가려서 준다.
//!
//! 설정은 두 겹이다: 설정 파일(github_trending)이 기본값이고, 관리자 화면에서 저장한 값
//! (표 app_settings, db/duckdb/0011_app_settings_ddl.sql)이 그것을 덮어쓴다. 저장하면 바로 반영된다.
use crate::{App, Code, Connection, Json, Result, State, config, current, db_error};
use axum::{extract::Query, http::HeaderMap};
use duckdb::params;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    sync::{Mutex, OnceLock, RwLock},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

const KEY_ENABLED: &str = "github_trending.enabled";
const KEY_URL: &str = "github_trending.feed_url";
const KEY_MINUTES: &str = "github_trending.refresh_minutes";
const MINUTES: std::ops::RangeInclusive<u64> = 5..=1440;

/// 지금 적용 중인 설정
#[derive(Clone, Debug, PartialEq)]
struct Live {
    enabled: bool,
    feed_url: Option<String>,
    refresh_minutes: u64,
    timeout_seconds: u64,
    /// 관리자 화면에서 저장한 값이 있는지
    overridden: bool,
}

static LIVE: RwLock<Option<Live>> = RwLock::new(None);
/// 설정이 바뀌면 주기 실행을 깨운다.
static CHANGED: tokio::sync::Notify = tokio::sync::Notify::const_new();
/// 마지막으로 받아 본 결과 (서버를 다시 켜면 비어 있다)
static LAST: Mutex<Option<Last>> = Mutex::new(None);

#[derive(Clone, Serialize)]
struct Last {
    /// UTC 초
    at: i64,
    ok: bool,
    count: usize,
    /// 실패한 이유. 피드 주소는 들어가지 않는다.
    message: String,
}

fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

fn live() -> Live {
    LIVE.read().ok().and_then(|g| g.clone()).unwrap_or(Live {
        enabled: false,
        feed_url: None,
        refresh_minutes: 60,
        timeout_seconds: 20,
        overridden: false,
    })
}

fn set_live(v: Live) {
    if let Ok(mut g) = LIVE.write() {
        *g = Some(v);
    }
    CHANGED.notify_one();
}

/// 게시판이 켜져 있는지 (메뉴 표시용, /api/settings)
pub fn enabled() -> bool {
    live().enabled
}

fn valid_url(s: &str) -> bool {
    s.len() <= 2000
        && !s.chars().any(|c| c.is_whitespace() || c.is_control())
        && reqwest::Url::parse(s).is_ok_and(|u| matches!(u.scheme(), "http" | "https") && u.host_str().is_some_and(|h| !h.is_empty()))
}

/// 화면에 보여 줄 주소: 호스트와 마지막 조각만 남기고 가운데(토큰)는 가린다.
fn mask(url: &str) -> String {
    let Ok(u) = reqwest::Url::parse(url) else {
        return "…".into();
    };
    let host = u.host_str().unwrap_or_default();
    let port = u.port().map(|p| format!(":{p}")).unwrap_or_default();
    let segments: Vec<&str> = u.path_segments().map(|s| s.filter(|x| !x.is_empty()).collect()).unwrap_or_default();
    let tail = match segments.as_slice() {
        [] => String::new(),
        [only] => format!("/{only}"),
        [.., last] => format!("/…/{last}"),
    };
    format!("{}://{host}{port}{tail}", u.scheme())
}

fn stored(db: &Connection) -> duckdb::Result<Vec<(String, String)>> {
    let mut stmt = db.prepare(
        "SELECT setting_key, setting_value FROM app_settings
         WHERE setting_key LIKE 'github_trending.%' AND setting_value IS NOT NULL",
    )?;
    let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
    rows.collect()
}

/// 설정 파일 값에 저장된 값을 덮어쓴다. 형식이 맞지 않는 저장 값은 무시한다.
fn effective(cfg: &config::GithubTrending, rows: &[(String, String)]) -> Live {
    let mut v = Live {
        enabled: cfg.enabled,
        feed_url: cfg.feed_url.clone(),
        refresh_minutes: cfg.refresh_minutes,
        timeout_seconds: cfg.timeout_seconds,
        overridden: !rows.is_empty(),
    };
    for (key, value) in rows {
        match key.as_str() {
            KEY_ENABLED => v.enabled = value == "true",
            KEY_URL if valid_url(value) => v.feed_url = Some(value.clone()),
            KEY_MINUTES => {
                if let Some(n) = value.parse().ok().filter(|n| MINUTES.contains(n)) {
                    v.refresh_minutes = n;
                }
            }
            _ => {}
        }
    }
    v.enabled &= v.feed_url.is_some();
    v
}

/// 서버를 켤 때 한 번: 저장된 값을 읽어 적용한다.
pub fn init(db: &Connection, cfg: &config::GithubTrending) -> duckdb::Result<()> {
    let v = effective(cfg, &stored(db)?);
    // 주기 실행이 아직 없으므로 깨우지 않는다(깨우면 시작하자마자 두 번 받는다).
    if let Ok(mut g) = LIVE.write() {
        *g = Some(v);
    }
    Ok(())
}

/// 피드의 추가 요소(gt:*) 이름공간. 보내는 쪽(my-community feeds 모듈)과 같아야 한다.
const NS: &str = "urn:my-community:github-trending";
const MAX_FEED_BYTES: usize = 8 * 1024 * 1024;
const MAX_ITEMS: usize = 2000;
const MAX_THEMES: usize = 12;
/// 화면의 날짜 선택에 보여 줄 날짜 수
const MAX_DATES: usize = 60;

#[derive(Debug, PartialEq)]
struct Item {
    date: String,
    full_name: String,
    rank: i32,
    github_rank: Option<i32>,
    description: Option<String>,
    lang: Option<String>,
    lang_color: Option<String>,
    stars: i64,
    forks: i64,
    stars_gained: i64,
    /// 분야 이름의 JSON 배열 문자열
    themes: String,
    summary: Option<String>,
    analysis: Option<String>,
    analysis_basis: Option<String>,
}

/// YYYY-MM-DD 이고 달력에 있는 날짜인지 (DB 의 CAST 가 실패하지 않게 미리 거른다)
fn valid_date(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return false;
    }
    if !b.iter().enumerate().all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit()) {
        return false;
    }
    let num = |from: usize, to: usize| s[from..to].parse::<u32>().unwrap_or(0);
    let (y, m, d) = (num(0, 4), num(5, 7), num(8, 10));
    let leap = y % 4 == 0 && (y % 100 != 0 || y % 400 == 0);
    let last = match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if leap => 29,
        2 => 28,
        _ => return false,
    };
    y >= 2000 && (1..=last).contains(&d)
}

/// GitHub 의 owner/name 규칙. 이 이름으로 github.com 주소를 만들므로 다른 글자는 받지 않는다.
fn valid_repo(s: &str) -> bool {
    let Some((owner, name)) = s.split_once('/') else {
        return false;
    };
    (1..=39).contains(&owner.len())
        && owner.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        && (1..=100).contains(&name.len())
        && name.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        && name != "."
        && name != ".."
}

/// 화면이 style 에 그대로 넣으므로 #rgb ~ #rrggbbaa 만 받는다.
fn valid_color(s: &str) -> bool {
    s.strip_prefix('#')
        .is_some_and(|hex| matches!(hex.len(), 3 | 4 | 6 | 8) && hex.bytes().all(|b| b.is_ascii_hexdigit()))
}

fn clip(s: String, max: usize) -> String {
    if s.chars().count() <= max { s } else { s.chars().take(max).collect() }
}

fn gt_text(item: roxmltree::Node, name: &str) -> Option<String> {
    let node = item.children().find(|c| c.has_tag_name((NS, name)))?;
    let text: String = node.children().filter(|c| c.is_text()).filter_map(|c| c.text()).collect();
    let text = text.trim();
    (!text.is_empty()).then(|| text.to_owned())
}

/// 분야 이름들 → JSON 배열 문자열 (겹치는 이름 빼고, 표의 1000자 안에 들게)
fn themes_json(mut names: Vec<String>) -> String {
    let mut seen = HashSet::new();
    names.retain(|n| seen.insert(n.clone()));
    names.truncate(MAX_THEMES);
    loop {
        let json = serde_json::to_string(&names).unwrap_or_else(|_| "[]".into());
        if json.chars().count() <= 1000 || names.pop().is_none() {
            return json;
        }
    }
}

/// RSS 글자를 읽어 저장할 줄로 바꾼다. gt:date·gt:fullName 이 없거나 형식이 다른 글은 건너뛴다.
fn parse(xml: &str) -> std::result::Result<Vec<Item>, String> {
    // roxmltree 는 기본으로 DTD 를 받지 않는다(엔티티 폭탄 방지).
    let doc = roxmltree::Document::parse(xml).map_err(|e| format!("XML 을 읽지 못했어요: {e}"))?;
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for item in doc.descendants().filter(|n| n.has_tag_name("item")) {
        if out.len() >= MAX_ITEMS {
            break;
        }
        let (Some(date), Some(full_name)) = (gt_text(item, "date"), gt_text(item, "fullName")) else {
            continue;
        };
        if !valid_date(&date) || !valid_repo(&full_name) || !seen.insert((date.clone(), full_name.to_lowercase())) {
            continue;
        }
        let int = |name: &str| gt_text(item, name).and_then(|v| v.parse::<i64>().ok()).filter(|n| *n >= 0);
        let small = |name: &str| int(name).and_then(|n| i32::try_from(n).ok()).filter(|n| *n >= 1);
        let Some(rank) = small("rank") else { continue };
        let themes = item
            .children()
            .filter(|c| c.has_tag_name((NS, "theme")))
            .filter_map(|c| c.text())
            .map(|t| clip(t.trim().to_owned(), 40))
            .filter(|t| !t.is_empty())
            .collect();
        out.push(Item {
            date,
            full_name,
            rank,
            github_rank: small("githubRank"),
            description: gt_text(item, "description").map(|s| clip(s, 1000)),
            lang: gt_text(item, "language").map(|s| clip(s, 60)),
            lang_color: gt_text(item, "languageColor").filter(|c| valid_color(c)),
            stars: int("stars").unwrap_or(0),
            forks: int("forks").unwrap_or(0),
            stars_gained: int("starsGained").unwrap_or(0),
            themes: themes_json(themes),
            summary: gt_text(item, "summary").map(|s| clip(s, 300)),
            analysis: gt_text(item, "analysis").map(|s| clip(s, 20_000)),
            analysis_basis: gt_text(item, "analysisBasis").map(|s| clip(s, 100)),
        });
    }
    Ok(out)
}

fn http() -> &'static reqwest::Client {
    static C: OnceLock<reqwest::Client> = OnceLock::new();
    C.get_or_init(|| {
        reqwest::Client::builder()
            // 토큰이 든 주소를 다른 곳으로 넘기지 않게 따라가지 않는다.
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("HTTP client")
    })
}

async fn fetch(cfg: &Live) -> std::result::Result<Vec<Item>, String> {
    let url = cfg.feed_url.as_deref().ok_or("피드 주소가 비어 있어요")?;
    // reqwest 오류 글에는 주소가 들어가므로 without_url() 로 뺀다.
    let mut res = http()
        .get(url)
        .timeout(Duration::from_secs(cfg.timeout_seconds))
        .header("accept", "application/rss+xml, application/xml;q=0.9")
        .header("user-agent", "codetteul")
        .send()
        .await
        .map_err(|e| format!("피드에 연결하지 못했어요: {}", e.without_url()))?;
    if !res.status().is_success() {
        return Err(format!("피드가 {} 로 답했어요", res.status().as_u16()));
    }
    let mut body = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| format!("피드를 끝까지 받지 못했어요: {}", e.without_url()))? {
        if body.len() + chunk.len() > MAX_FEED_BYTES {
            return Err(format!("피드가 너무 커요 ({}MB 초과)", MAX_FEED_BYTES / 1024 / 1024));
        }
        body.extend_from_slice(&chunk);
    }
    let xml = String::from_utf8(body).map_err(|_| "피드가 UTF-8 이 아니에요".to_owned())?;
    parse(&xml)
}

fn save(db: &mut Connection, items: Vec<Item>) -> Result<usize> {
    let now = now();
    let tx = db.transaction().map_err(db_error)?;
    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO github_trending
                   (trend_date, repo_key, full_name, rank_no, github_rank, description, lang, lang_color,
                    stars, forks, stars_gained, themes, summary, analysis, analysis_basis, fetched_at)
                 VALUES (CAST(? AS DATE), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT (trend_date, repo_key) DO UPDATE SET
                   full_name = excluded.full_name, rank_no = excluded.rank_no, github_rank = excluded.github_rank,
                   description = excluded.description, lang = excluded.lang, lang_color = excluded.lang_color,
                   stars = excluded.stars, forks = excluded.forks, stars_gained = excluded.stars_gained,
                   themes = excluded.themes, summary = excluded.summary, analysis = excluded.analysis,
                   analysis_basis = excluded.analysis_basis, fetched_at = excluded.fetched_at",
            )
            .map_err(db_error)?;
        for it in &items {
            stmt.execute(params![
                it.date,
                it.full_name.to_lowercase(),
                it.full_name,
                it.rank,
                it.github_rank,
                it.description,
                it.lang,
                it.lang_color,
                it.stars,
                it.forks,
                it.stars_gained,
                it.themes,
                it.summary,
                it.analysis,
                it.analysis_basis,
                now,
            ])
            .map_err(db_error)?;
        }
    }
    tx.commit().map_err(db_error)?;
    Ok(items.len())
}

/// 피드를 받아 DB 에 넣는다. 한 번에 하나만 돈다(주기 실행과 관리자의 '지금 받기'가 겹치지 않게).
async fn refresh(app: &App) -> std::result::Result<usize, String> {
    static BUSY: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _guard = BUSY.lock().await;
    let result = async {
        let items = fetch(&live()).await?;
        if items.is_empty() {
            return Err("피드에 읽을 수 있는 저장소가 없어요 (gt:date·gt:fullName·gt:rank 확인)".to_owned());
        }
        app.run(move |db| save(db, items)).await.map_err(|(_, msg)| format!("DB 에 넣지 못했어요: {msg}"))
    }
    .await;
    match &result {
        Ok(n) => println!("GitHub 트렌딩: {n}줄 받음"),
        Err(e) => eprintln!("GitHub 트렌딩 받기 실패: {e}"),
    }
    if let Ok(mut last) = LAST.lock() {
        *last = Some(Last {
            at: now(),
            ok: result.is_ok(),
            count: *result.as_ref().unwrap_or(&0),
            message: result.as_ref().err().cloned().unwrap_or_default(),
        });
    }
    result
}

/// 서버를 켤 때 한 번 부른다. 켜져 있으면 바로 한 번 받고, 그 뒤 refresh_minutes 마다 받는다.
/// 관리자 화면에서 설정을 저장하면 바로 깨어나 새 설정으로 다시 받는다. 꺼져 있으면 설정이 바뀔 때까지 쉰다.
pub fn start(app: App) {
    tokio::spawn(async move {
        loop {
            let cfg = live();
            let wait = if cfg.enabled {
                let _ = refresh(&app).await;
                Duration::from_secs(cfg.refresh_minutes * 60)
            } else {
                Duration::from_secs(24 * 60 * 60)
            };
            tokio::select! {
                _ = tokio::time::sleep(wait) => {}
                _ = CHANGED.notified() => {}
            }
        }
    });
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Repo {
    rank: i32,
    /// 바로 앞 기록 날짜의 순위. 그날 없었으면 없음(신규)
    prev_rank: Option<i32>,
    /// 이 날짜까지 트렌딩에 오른 날 수 (기록 기준)
    days: i64,
    full_name: String,
    url: String,
    description: Option<String>,
    language: Option<String>,
    language_color: Option<String>,
    stars: i64,
    forks: i64,
    stars_gained: i64,
    themes: Vec<String>,
    summary: Option<String>,
    analysis: Option<String>,
    analysis_basis: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Board {
    /// 서버가 피드를 받아 오게 켜져 있는지
    enabled: bool,
    date: Option<String>,
    /// 순위 변동을 비교한 날짜
    prev_date: Option<String>,
    /// 기록이 있는 날짜, 최근 먼저
    dates: Vec<String>,
    /// 이 날짜 기록을 마지막으로 받은 시각(UTC 초)
    fetched_at: Option<i64>,
    repos: Vec<Repo>,
}

#[derive(Deserialize)]
pub struct ListQuery {
    date: Option<String>,
}

fn board(db: &Connection, enabled: bool, want: Option<String>) -> Result<Board> {
    let dates: Vec<String> = {
        let mut stmt = db
            .prepare(&format!(
                "SELECT strftime(trend_date, '%Y-%m-%d') FROM github_trending
                 GROUP BY trend_date ORDER BY trend_date DESC LIMIT {MAX_DATES}"
            ))
            .map_err(db_error)?;
        let rows = stmt.query_map([], |r| r.get(0)).map_err(db_error)?;
        rows.collect::<duckdb::Result<_>>().map_err(db_error)?
    };
    let date = match want {
        Some(d) if valid_date(&d) => Some(d),
        Some(_) => return Err((Code::BAD_REQUEST, "날짜는 YYYY-MM-DD 형식이어야 해요.")),
        None => dates.first().cloned(),
    };
    let Some(date) = date else {
        return Ok(Board { enabled, date: None, prev_date: None, dates, fetched_at: None, repos: vec![] });
    };
    let prev_date: Option<String> = db
        .query_row(
            "SELECT strftime(max(trend_date), '%Y-%m-%d') FROM github_trending WHERE trend_date < CAST(? AS DATE)",
            [&date],
            |r| r.get(0),
        )
        .map_err(db_error)?;
    let fetched_at: Option<i64> = db
        .query_row("SELECT max(fetched_at) FROM github_trending WHERE trend_date = CAST(? AS DATE)", [&date], |r| r.get(0))
        .map_err(db_error)?;
    let mut stmt = db
        .prepare(
            "SELECT t.rank_no, p.rank_no,
                    (SELECT count(*) FROM github_trending d WHERE d.repo_key = t.repo_key AND d.trend_date <= t.trend_date),
                    t.full_name, t.description, t.lang, t.lang_color, t.stars, t.forks, t.stars_gained,
                    t.themes, t.summary, t.analysis, t.analysis_basis
             FROM github_trending t
             LEFT JOIN github_trending p ON p.repo_key = t.repo_key AND p.trend_date = CAST(? AS DATE)
             WHERE t.trend_date = CAST(? AS DATE)
             ORDER BY t.rank_no, t.repo_key",
        )
        .map_err(db_error)?;
    let rows = stmt
        .query_map(params![prev_date, date], |r| {
            let full_name: String = r.get(3)?;
            let themes: String = r.get(10)?;
            Ok(Repo {
                rank: r.get(0)?,
                prev_rank: r.get(1)?,
                days: r.get(2)?,
                url: format!("https://github.com/{full_name}"),
                full_name,
                description: r.get(4)?,
                language: r.get(5)?,
                language_color: r.get(6)?,
                stars: r.get(7)?,
                forks: r.get(8)?,
                stars_gained: r.get(9)?,
                themes: serde_json::from_str(&themes).unwrap_or_default(),
                summary: r.get(11)?,
                analysis: r.get(12)?,
                analysis_basis: r.get(13)?,
            })
        })
        .map_err(db_error)?;
    let repos = rows.collect::<duckdb::Result<_>>().map_err(db_error)?;
    Ok(Board { enabled, date: Some(date), prev_date, dates, fetched_at, repos })
}

/// 로그인한 누구나: date 가 없으면 기록이 있는 가장 최근 날짜
pub async fn list(State(app): State<App>, h: HeaderMap, Query(q): Query<ListQuery>) -> Result<Json<Board>> {
    let sid = app.session(&h)?;
    let enabled = enabled();
    app.run(move |db| {
        current(db, &sid, false)?;
        board(db, enabled, q.date).map(Json)
    })
    .await
}

#[derive(Serialize)]
pub struct Refreshed {
    count: usize,
}

/// 관리자: 주기를 기다리지 않고 지금 받는다.
pub async fn refresh_now(State(app): State<App>, h: HeaderMap) -> Result<Json<Refreshed>> {
    let sid = app.session(&h)?;
    app.run(move |db| current(db, &sid, true).map(|_| ())).await?;
    if !enabled() {
        return Err((Code::CONFLICT, "GitHub 트렌딩 받아 오기가 꺼져 있어요. 관리자 화면의 GitHub 트렌딩 설정에서 켜 주세요."));
    }
    match refresh(&app).await {
        Ok(count) => Ok(Json(Refreshed { count })),
        // 화면이 5xx 는 같은 글로 바꿔 보여 주므로 424 로 알린다. 이유는 설정 화면의 '마지막으로 받은 결과'와 서버 로그에 있다.
        Err(_) => Err((Code::FAILED_DEPENDENCY, "GitHub 트렌딩 피드를 받아 오지 못했어요. 설정 화면에서 이유를 확인해 주세요.")),
    }
}

/// 관리자 설정 화면에 주는 값. 피드 주소는 가린 것만 준다.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsView {
    enabled: bool,
    /// 가린 주소. 없으면 null
    feed_url: Option<String>,
    refresh_minutes: u64,
    /// 관리자 화면에서 저장한 값이 있는지 (없으면 설정 파일 값 그대로)
    overridden: bool,
    last: Option<Last>,
}

fn view() -> SettingsView {
    let v = live();
    SettingsView {
        enabled: v.enabled,
        feed_url: v.feed_url.as_deref().map(mask),
        refresh_minutes: v.refresh_minutes,
        overridden: v.overridden,
        last: LAST.lock().ok().and_then(|g| g.clone()),
    }
}

pub async fn settings_get(State(app): State<App>, h: HeaderMap) -> Result<Json<SettingsView>> {
    let sid = app.session(&h)?;
    app.run(move |db| current(db, &sid, true).map(|_| ())).await?;
    Ok(Json(view()))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SettingsInput {
    enabled: bool,
    /// 없거나 비어 있으면 지금 주소를 그대로 둔다.
    feed_url: Option<String>,
    refresh_minutes: u64,
}

fn put_setting(db: &Connection, key: &str, value: &str, by: Option<i64>) -> Result<()> {
    db.execute(
        "INSERT INTO app_settings (setting_key, setting_value, updated_at, updated_by) VALUES (?, ?, ?, ?)
         ON CONFLICT (setting_key) DO UPDATE SET
           setting_value = excluded.setting_value, updated_at = excluded.updated_at, updated_by = excluded.updated_by",
        params![key, value, now(), by],
    )
    .map_err(db_error)?;
    Ok(())
}

/// 관리자: 설정을 저장하고 바로 적용한다.
pub async fn settings_put(State(app): State<App>, h: HeaderMap, Json(input): Json<SettingsInput>) -> Result<Json<SettingsView>> {
    let sid = app.session(&h)?;
    let new_url = input.feed_url.map(|u| u.trim().to_owned()).filter(|u| !u.is_empty());
    if new_url.as_deref().is_some_and(|u| !valid_url(u)) {
        return Err((Code::BAD_REQUEST, "피드 주소는 http:// 또는 https:// 로 시작하는 주소여야 해요."));
    }
    if !MINUTES.contains(&input.refresh_minutes) {
        return Err((Code::BAD_REQUEST, "다시 받는 간격은 5~1440분 사이로 입력해 주세요."));
    }
    let config = app.config.clone();
    let next = app
        .run(move |db| {
            let me = current(db, &sid, true)?;
            let by = me.id.parse::<i64>().ok();
            let cfg = &config.github_trending;
            let has_url = new_url.is_some() || effective(cfg, &stored(db).map_err(db_error)?).feed_url.is_some();
            if input.enabled && !has_url {
                return Err((Code::BAD_REQUEST, "켜려면 피드 주소를 넣어 주세요."));
            }
            let tx = db.transaction().map_err(db_error)?;
            put_setting(&tx, KEY_ENABLED, if input.enabled { "true" } else { "false" }, by)?;
            put_setting(&tx, KEY_MINUTES, &input.refresh_minutes.to_string(), by)?;
            if let Some(url) = &new_url {
                put_setting(&tx, KEY_URL, url, by)?;
            }
            tx.commit().map_err(db_error)?;
            Ok(effective(cfg, &stored(db).map_err(db_error)?))
        })
        .await?;
    println!("GitHub 트렌딩 설정 바뀜: {}, {}분마다", if next.enabled { "켬" } else { "끔" }, next.refresh_minutes);
    set_live(next);
    Ok(Json(view()))
}

/// 관리자: 저장한 값을 지우고 설정 파일 값으로 돌아간다.
pub async fn settings_reset(State(app): State<App>, h: HeaderMap) -> Result<Json<SettingsView>> {
    let sid = app.session(&h)?;
    let config = app.config.clone();
    let next = app
        .run(move |db| {
            current(db, &sid, true)?;
            db.execute("DELETE FROM app_settings WHERE setting_key LIKE 'github_trending.%'", []).map_err(db_error)?;
            Ok(effective(&config.github_trending, &[]))
        })
        .await?;
    println!("GitHub 트렌딩 설정: 설정 파일 값으로 되돌림");
    set_live(next);
    Ok(Json(view()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const FEED: &str = r##"<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:gt="urn:my-community:github-trending"><channel>
<title>t</title>
<item><title>[1위] NVIDIA/NOCA</title><link>https://github.com/NVIDIA/NOCA</link>
<gt:date>2026-12-24</gt:date><gt:rank>1</gt:rank><gt:githubRank>18</gt:githubRank><gt:fullName>NVIDIA/NOCA</gt:fullName>
<gt:description>agent &amp; CLI</gt:description><gt:language>Python</gt:language><gt:languageColor>#3572A5</gt:languageColor>
<gt:stars>11235</gt:stars><gt:forks>930</gt:forks><gt:starsGained>2957</gt:starsGained>
<gt:theme>AI 에이전트</gt:theme><gt:theme>개발 도구·CLI</gt:theme><gt:theme>AI 에이전트</gt:theme>
<gt:summary>한 줄 요약</gt:summary><gt:analysis>## 한 줄 요약
본문</gt:analysis><gt:analysisBasis>2026-12-24 오늘 트렌딩 기준</gt:analysisBasis></item>
<item><gt:date>2026-12-24</gt:date><gt:rank>2</gt:rank><gt:fullName>a/b</gt:fullName><gt:languageColor>red;x</gt:languageColor></item>
<item><gt:date>2026-12-24</gt:date><gt:rank>3</gt:rank><gt:fullName>nvidia/noca</gt:fullName></item>
<item><gt:date>2026-02-30</gt:date><gt:rank>1</gt:rank><gt:fullName>a/b</gt:fullName></item>
<item><gt:date>2026-12-24</gt:date><gt:rank>1</gt:rank><gt:fullName>a/b/../c</gt:fullName></item>
<item><gt:date>2026-12-24</gt:date><gt:rank>0</gt:rank><gt:fullName>c/d</gt:fullName></item>
<item><title>gt 요소가 없는 글</title></item>
</channel></rss>"##;

    #[test]
    fn parses_feed_and_skips_bad_items() {
        let items = parse(FEED).unwrap();
        assert_eq!(items.len(), 2, "같은 날 같은 저장소·없는 날짜·잘못된 이름·0위는 건너뛴다");
        let a = &items[0];
        assert_eq!((a.date.as_str(), a.full_name.as_str(), a.rank, a.github_rank), ("2026-12-24", "NVIDIA/NOCA", 1, Some(18)));
        assert_eq!(a.description.as_deref(), Some("agent & CLI"));
        assert_eq!((a.stars, a.forks, a.stars_gained), (11235, 930, 2957));
        assert_eq!(a.themes, r#"["AI 에이전트","개발 도구·CLI"]"#);
        assert_eq!(a.analysis.as_deref(), Some("## 한 줄 요약\n본문"));
        assert_eq!(a.lang_color.as_deref(), Some("#3572A5"));
        let b = &items[1];
        assert_eq!((b.full_name.as_str(), b.lang_color.as_deref(), b.themes.as_str(), b.stars), ("a/b", None, "[]", 0));
    }

    #[test]
    fn rejects_dtd_and_broken_xml() {
        assert!(parse("<rss><channel>").is_err());
        assert!(parse(r#"<!DOCTYPE x [<!ENTITY a "b">]><rss/>"#).is_err());
    }

    #[test]
    fn checks_dates_and_names() {
        assert!(valid_date("2028-02-29") && !valid_date("2026-02-29") && !valid_date("2026-13-01") && !valid_date("+026-01-01"));
        assert!(valid_repo("a-b/c.d_e") && !valid_repo("a/b/c") && !valid_repo("a/..") && !valid_repo("a b/c") && !valid_repo("/c"));
        assert!(valid_color("#fff") && valid_color("#3572A5") && !valid_color("3572A5") && !valid_color("#12"));
    }

    #[test]
    fn stored_settings_override_the_file() {
        let file = config::GithubTrending { enabled: false, feed_url: None, refresh_minutes: 60, timeout_seconds: 20 };
        let row = |k: &str, v: &str| (k.to_owned(), v.to_owned());
        assert_eq!(effective(&file, &[]), Live { enabled: false, feed_url: None, refresh_minutes: 60, timeout_seconds: 20, overridden: false });

        let on = effective(&file, &[row(KEY_ENABLED, "true"), row(KEY_URL, "https://a.example/feed/tok/trending.xml"), row(KEY_MINUTES, "15")]);
        assert_eq!((on.enabled, on.refresh_minutes, on.overridden), (true, 15, true));
        assert_eq!(on.feed_url.as_deref(), Some("https://a.example/feed/tok/trending.xml"));

        // 주소 없이 켤 수 없고, 형식이 다른 저장 값은 파일 값을 그대로 둔다
        let bad = effective(&file, &[row(KEY_ENABLED, "true"), row(KEY_URL, "ftp://x"), row(KEY_MINUTES, "1")]);
        assert_eq!((bad.enabled, bad.feed_url, bad.refresh_minutes), (false, None, 60));

        let with_url = config::GithubTrending { enabled: true, feed_url: Some("http://f.example/t.xml".into()), refresh_minutes: 30, timeout_seconds: 20 };
        let off = effective(&with_url, &[row(KEY_ENABLED, "false")]);
        assert_eq!((off.enabled, off.feed_url.as_deref(), off.refresh_minutes), (false, Some("http://f.example/t.xml"), 30));
    }

    #[test]
    fn masks_the_token_in_the_address() {
        assert_eq!(mask("https://h.example/community/feed/SECRETtoken123/trending.xml"), "https://h.example/…/trending.xml");
        assert_eq!(mask("http://127.0.0.1:18931/trending.xml?key=SECRET"), "http://127.0.0.1:18931/trending.xml");
        assert_eq!(mask("https://h.example"), "https://h.example");
        assert!(valid_url("https://h.example/a.xml") && !valid_url("ftp://h/a") && !valid_url("https://h.example/a b") && !valid_url("//h/a"));
    }

    #[test]
    fn keeps_settings_in_the_table() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(include_str!("../db/duckdb/0011_app_settings_ddl.sql")).unwrap();
        put_setting(&db, KEY_MINUTES, "30", Some(1)).unwrap();
        put_setting(&db, KEY_MINUTES, "45", None).unwrap();
        put_setting(&db, "other.key", "x", None).unwrap();
        assert_eq!(stored(&db).unwrap(), [(KEY_MINUTES.to_owned(), "45".to_owned())]);
    }

    #[test]
    fn saves_and_reads_board() {
        let mut db = Connection::open_in_memory().unwrap();
        db.execute_batch(include_str!("../db/duckdb/0010_github_trending_ddl.sql")).unwrap();
        let day = |date: &str, names: &[&str]| -> Vec<Item> {
            names
                .iter()
                .enumerate()
                .map(|(i, n)| Item {
                    date: date.into(),
                    full_name: (*n).into(),
                    rank: i as i32 + 1,
                    github_rank: None,
                    description: None,
                    lang: None,
                    lang_color: None,
                    stars: 10,
                    forks: 1,
                    stars_gained: 5,
                    themes: r#"["분야"]"#.into(),
                    summary: None,
                    analysis: None,
                    analysis_basis: None,
                })
                .collect()
        };
        assert_eq!(save(&mut db, day("2026-12-22", &["a/a", "b/b"])).unwrap(), 2);
        save(&mut db, day("2026-12-24", &["B/b", "c/c", "a/a"])).unwrap();
        // 같은 날 다시 받으면 덮어쓴다
        save(&mut db, day("2026-12-24", &["B/b", "c/c", "a/a"])).unwrap();

        let b = board(&db, true, None).unwrap();
        assert_eq!((b.date.as_deref(), b.prev_date.as_deref()), (Some("2026-12-24"), Some("2026-12-22")));
        assert_eq!(b.dates, ["2026-12-24", "2026-12-22"]);
        let got: Vec<_> = b.repos.iter().map(|r| (r.full_name.as_str(), r.rank, r.prev_rank, r.days)).collect();
        assert_eq!(got, [("B/b", 1, Some(2), 2), ("c/c", 2, None, 1), ("a/a", 3, Some(1), 2)]);
        assert_eq!(b.repos[0].url, "https://github.com/B/b");
        assert_eq!(b.repos[0].themes, ["분야"]);
        assert!(b.fetched_at.is_some());

        let old = board(&db, true, Some("2026-12-22".into())).unwrap();
        assert_eq!((old.prev_date, old.repos.len(), old.repos[0].prev_rank), (None, 2, None));
        assert!(board(&db, true, Some("12/24".into())).is_err());
    }
}
