mod categories;
mod config;
mod github;
mod mail;
mod oauth;
mod sensitive;
mod skills;
use argon2::{
    Argon2, PasswordHash, PasswordHasher, PasswordVerifier,
    password_hash::{SaltString, rand_core::OsRng},
};
use axum::{
    Json, Router,
    extract::{Path, State},
    http::{HeaderMap, StatusCode as Code, header},
    routing::{get, post, put},
};
use duckdb::{Connection, params};
use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use std::{
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

type Error = (Code, &'static str);
type Result<T> = std::result::Result<T, Error>;
const INTERNAL: Error = (Code::INTERNAL_SERVER_ERROR, "서버에서 처리하지 못했어요.");
const UNAUTHORIZED: Error = (Code::UNAUTHORIZED, "다시 로그인해 주세요.");
const INVALID: Error = (Code::UNAUTHORIZED, "아이디 또는 비밀번호를 확인해 주세요.");

fn db_error(e: duckdb::Error) -> Error {
    eprintln!("DuckDB: {e}");
    INTERNAL
}

#[derive(Clone)]
struct App {
    db: Arc<Mutex<Connection>>,
    config: Arc<config::Config>,
}
impl App {
    async fn run<T: Send + 'static>(
        &self,
        f: impl FnOnce(&mut Connection) -> Result<T> + Send + 'static,
    ) -> Result<T> {
        let db = self.db.clone();
        tokio::task::spawn_blocking(move || {
            let mut conn = db.lock().map_err(|_| INTERNAL)?;
            f(&mut conn)
        })
        .await
        .map_err(|_| INTERNAL)?
    }
    fn session(&self, h: &HeaderMap) -> Result<String> {
        let token = h
            .get(header::COOKIE)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| {
                v.split(';')
                    .find_map(|c| c.trim().strip_prefix("codetteul="))
            })
            .ok_or(UNAUTHORIZED)?;
        decode::<Claims>(
            token,
            &DecodingKey::from_secret(self.config.auth.jwt_secret.as_bytes()),
            &Validation::default(),
        )
        .map(|t| t.claims.sid)
        .map_err(|_| UNAUTHORIZED)
    }
    fn cookie(&self, token: &str, ttl: u64) -> [(header::HeaderName, String); 1] {
        let secure = if self.config.server.cookie_secure { "; Secure" } else { "" };
        [(
            header::SET_COOKIE,
            format!("codetteul={token}; Max-Age={ttl}; Path=/; HttpOnly; SameSite=Strict{secure}"),
        )]
    }
}

#[derive(Clone, Serialize, Deserialize)]
struct Claims {
    sid: String,
    exp: u64,
}

#[derive(Serialize)]
struct Account {
    id: String,
    login: String,
    name: String,
    team: String,
    admin: bool,
    active: bool,
    email: Option<String>,
    /// 비밀번호 로그인을 쓸 수 있는 계정인지 (회사 계정으로만 만든 계정은 false)
    password: bool,
}
/// account() 가 읽는 칸. SELECT 마다 같은 순서로 쓴다.
const ACCOUNT_COLUMNS: &str = "u.id, login_id, display_name, team, is_admin, active, email, password_hash LIKE '$%'";
fn account(r: &duckdb::Row) -> duckdb::Result<Account> {
    Ok(Account {
        id: r.get::<_, i64>(0)?.to_string(),
        login: r.get(1)?,
        name: r.get(2)?,
        team: r.get(3)?,
        admin: r.get(4)?,
        active: r.get(5)?,
        email: r.get(6)?,
        password: r.get(7)?,
    })
}
fn current(db: &Connection, sid: &str, admin: bool) -> Result<Account> {
    let me = db
        .query_row(
            &format!(
                "SELECT {ACCOUNT_COLUMNS}
                 FROM users u JOIN sessions s ON u.id = s.user_id
                 WHERE s.id = ? AND s.expires > epoch(now()) AND active"
            ),
            [sid],
            account,
        )
        .map_err(|e| match e {
            duckdb::Error::QueryReturnedNoRows => UNAUTHORIZED,
            _ => db_error(e),
        })?;
    if admin && !me.admin {
        return Err((Code::FORBIDDEN, "관리자만 접근할 수 있어요."));
    }
    Ok(me)
}
fn hash(password: &str) -> Result<String> {
    if !(8..=128).contains(&password.chars().count()) || password.trim().is_empty() {
        return Err((Code::BAD_REQUEST, "비밀번호는 8~128자로 입력해 주세요."));
    }
    Argon2::default()
        .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
        .map(|h| h.to_string())
        .map_err(|_| INTERNAL)
}

#[derive(Deserialize)]
struct Login {
    login: String,
    password: String,
}
async fn login(
    State(app): State<App>,
    Json(input): Json<Login>,
) -> Result<impl axum::response::IntoResponse> {
    let ttl = app.config.auth.session_hours * 3600;
    let exp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs()
        + ttl;
    let (sid, me) = app
        .run(move |db| {
            let (id, stored): (i64, String) = db
                .query_row(
                    "SELECT id,password_hash FROM users WHERE login_id=? AND active",
                    [input.login.trim()],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .map_err(|e| match e {
                    duckdb::Error::QueryReturnedNoRows => INVALID,
                    _ => db_error(e),
                })?;
            let parsed = PasswordHash::new(&stored).map_err(|_| INVALID)?;
            Argon2::default()
                .verify_password(input.password.as_bytes(), &parsed)
                .map_err(|_| INVALID)?;
            let sid = open_session(db, id, exp)?;
            let me = current(db, &sid, false)?;
            Ok((sid, me))
        })
        .await?;
    let token = session_token(&app, sid, exp)?;
    Ok((app.cookie(&token, ttl), Json(me)))
}

/// 로그인 세션 하나를 만든다(비밀번호·회사 계정 로그인 공통). 만료된 세션은 이때 지운다.
fn open_session(db: &Connection, user_id: i64, exp: u64) -> Result<String> {
    db.execute("DELETE FROM sessions WHERE expires<=epoch(now())", [])
        .map_err(db_error)?;
    db.query_row(
        "INSERT INTO sessions(user_id,expires) VALUES (?,?) RETURNING id",
        params![user_id, exp as i64],
        |r| r.get(0),
    )
    .map_err(db_error)
}
fn session_token(app: &App, sid: String, exp: u64) -> Result<String> {
    encode(
        &Header::default(),
        &Claims { sid, exp },
        &EncodingKey::from_secret(app.config.auth.jwt_secret.as_bytes()),
    )
    .map_err(|_| INTERNAL)
}
async fn logout(
    State(app): State<App>,
    h: HeaderMap,
    Json(_): Json<serde::de::IgnoredAny>,
) -> Result<impl axum::response::IntoResponse> {
    if let Ok(sid) = app.session(&h) {
        app.run(move |db| {
            db.execute("DELETE FROM sessions WHERE id=?", [sid])
                .map_err(db_error)
        })
        .await?;
    }
    Ok((app.cookie("", 0), Code::NO_CONTENT))
}
async fn me(State(app): State<App>, h: HeaderMap) -> Result<Json<Account>> {
    let sid = app.session(&h)?;
    app.run(move |db| current(db, &sid, false).map(Json)).await
}
async fn users(State(app): State<App>, h: HeaderMap) -> Result<Json<Vec<Account>>> {
    let sid = app.session(&h)?;
    app.run(move |db| {
        current(db, &sid, true)?;
        let mut stmt = db
            .prepare(
                &format!("SELECT {ACCOUNT_COLUMNS} FROM users u ORDER BY id DESC"),
            )
            .map_err(db_error)?;
        let rows = stmt.query_map([], account).map_err(db_error)?;
        rows.collect::<duckdb::Result<Vec<_>>>()
            .map(Json)
            .map_err(db_error)
    })
    .await
}

fn validate_profile(name: &str, team: &str) -> Result<()> {
    if name.is_empty() || name.chars().count() > 40 || team.chars().count() > 80 {
        return Err((
            Code::BAD_REQUEST,
            "이름은 1~40자, 팀은 80자 이내로 입력해 주세요.",
        ));
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ProfileUpdate {
    name: String,
    team: String,
    email: Option<String>,
    email_code: Option<String>,
    current_password: Option<String>,
    new_password: Option<String>,
}

async fn update_me(
    State(app): State<App>,
    h: HeaderMap,
    Json(input): Json<ProfileUpdate>,
) -> Result<Json<Account>> {
    let sid = app.session(&h)?;
    app.run(move |db| {
        let mut user = current(db, &sid, false)?;
        user.name = input.name.trim().to_owned();
        user.team = input.team.trim().to_owned();
        validate_profile(&user.name, &user.team)?;
        let new_hash = if let Some(password) = input.new_password {
            let stored: String = db.query_row(
                "SELECT password_hash FROM users WHERE login_id = ?",
                [&user.login], |row| row.get(0),
            ).map_err(db_error)?;
            let parsed = PasswordHash::new(&stored).map_err(|_| {
                (Code::BAD_REQUEST, "회사 계정으로 만든 계정이라 비밀번호가 없어요. 관리자에게 비밀번호 설정을 요청해 주세요.")
            })?;
            let old = input.current_password.unwrap_or_default();
            Argon2::default().verify_password(old.as_bytes(), &parsed)
                .map_err(|_| (Code::BAD_REQUEST, "현재 비밀번호가 일치하지 않아요."))?;
            if password == old {
                return Err((Code::BAD_REQUEST, "현재 비밀번호와 다른 비밀번호를 입력해 주세요."));
            }
            Some(hash(&password)?)
        } else {
            None
        };
        let change = input.email.as_deref().map(mail::normalize).transpose()?
            .filter(|email| user.email.as_ref() != Some(email));
        if let Some(email) = &change {
            mail::check(db, email, &user.id, input.email_code.as_deref().unwrap_or_default())?;
        }
        let tx = db.transaction().map_err(db_error)?;
        if let Some(email) = change {
            mail::consume(&tx, &email)?;
            user.email = Some(email);
        }
        tx.execute(
            "UPDATE users SET display_name=?, team=?, email=?, password_hash=coalesce(?, password_hash)
             WHERE login_id=?",
            params![user.name, user.team, user.email, new_hash, user.login],
        ).map_err(db_error)?;
        if new_hash.is_some() {
            tx.execute("DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE login_id=?) AND id<>?",
                params![user.login, sid]).map_err(db_error)?;
        }
        tx.commit().map_err(db_error)?;
        Ok(Json(user))
    }).await
}

#[derive(Deserialize)]
struct Signup {
    login: String,
    name: String,
    #[serde(default)]
    team: String,
    password: String,
}

impl Signup {
    fn validate(&mut self) -> Result<()> {
        self.login = self.login.trim().to_owned();
        self.name = self.name.trim().to_owned();
        self.team = self.team.trim().to_owned();
        let Self {
            login, name, team, ..
        } = self;
        if !(3..=40).contains(&login.len())
            || !login
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"._-".contains(&b))
        {
            return Err((
                Code::BAD_REQUEST,
                "아이디는 영문 소문자, 숫자, 점, 밑줄, 하이픈으로 3~40자까지 입력해 주세요.",
            ));
        }
        validate_profile(name, team)
    }

    fn insert(
        mut self,
        db: &Connection,
        admin: bool,
        active: bool,
        email: Option<&str>,
    ) -> Result<Code> {
        self.validate()?;
        let Self {
            login,
            name,
            team,
            password,
        } = self;
        let hashed = hash(&password)?;
        let created = db
            .execute(
                "INSERT INTO users(login_id, display_name, team, is_admin, active, password_hash, email)
             VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(login_id) DO NOTHING",
                params![login, name, team, admin, active, hashed, email],
            )
            .map_err(db_error)?;
        if created == 0 {
            return Err((Code::CONFLICT, "이미 사용 중인 아이디예요."));
        }
        Ok(Code::NO_CONTENT)
    }
}

#[derive(Deserialize)]
struct Edit {
    #[serde(flatten)]
    profile: Signup,
    admin: bool,
    active: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Registration {
    #[serde(flatten)]
    profile: Signup,
    email: String,
    email_code: String,
}

async fn signup(State(app): State<App>, Json(input): Json<Registration>) -> Result<Code> {
    app.run(move |db| {
        let email = mail::normalize(&input.email)?;
        mail::check(db, &email, "signup", &input.email_code)?;
        let tx = db.transaction().map_err(db_error)?;
        input.profile.insert(&tx, false, true, Some(&email))?;
        mail::consume(&tx, &email)?;
        tx.commit().map_err(db_error)?;
        Ok(Code::NO_CONTENT)
    })
    .await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct PasswordReset {
    email: String,
    email_code: String,
    password: String,
}

#[derive(Serialize)]
struct ResetDone {
    /// 로그인 화면에 채워 줄 아이디
    login: String,
}

/// 비밀번호 찾기: 이메일 인증번호(purpose "reset")를 확인하고 새 비밀번호로 바꾼 뒤 그 계정의 세션을 모두 끝낸다.
fn reset_password(db: &mut Connection, input: PasswordReset) -> Result<ResetDone> {
    let email = mail::normalize(&input.email)?;
    // 비밀번호 규칙을 먼저 검사해 규칙 오류로 인증번호 시도 횟수를 쓰지 않게 한다.
    let hashed = hash(&input.password)?;
    mail::verify(db, &email, mail::RESET, &input.email_code)?;
    let tx = db.transaction().map_err(db_error)?;
    let (id, login): (i64, String) = tx
        .query_row(
            "UPDATE users SET password_hash=? WHERE email=? AND active AND NOT is_admin AND password_hash LIKE '$%'
             RETURNING id, login_id",
            params![hashed, email],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|e| match e {
            duckdb::Error::QueryReturnedNoRows => (Code::NOT_FOUND, "비밀번호를 바꿀 수 있는 계정이 없어요."),
            _ => db_error(e),
        })?;
    tx.execute("DELETE FROM sessions WHERE user_id=?", [id])
        .map_err(db_error)?;
    mail::consume(&tx, &email)?;
    tx.commit().map_err(db_error)?;
    Ok(ResetDone { login })
}

async fn password_reset(
    State(app): State<App>,
    Json(input): Json<PasswordReset>,
) -> Result<Json<ResetDone>> {
    app.run(move |db| reset_password(db, input).map(Json)).await
}

async fn create(State(app): State<App>, h: HeaderMap, Json(input): Json<Edit>) -> Result<Code> {
    let sid = app.session(&h)?;
    app.run(move |db| {
        current(db, &sid, true)?;
        input.profile.insert(db, input.admin, input.active, None)
    })
    .await
}

fn save(db: &mut Connection, sid: &str, id: i64, input: Edit) -> Result<Code> {
    let actor = current(db, sid, true)?;
    let Edit {
        mut profile,
        admin,
        active,
    } = input;
    profile.validate()?;
    let Signup {
        login,
        name,
        team,
        password,
    } = profile;
    if actor.id == id.to_string() {
        return Err((
            Code::BAD_REQUEST,
            "본인 계정은 내 정보 설정에서 수정해 주세요.",
        ));
    }
    let new_hash = if password.is_empty() {
        None
    } else {
        Some(hash(&password)?)
    };
    let tx = db.transaction().map_err(db_error)?;
    let changed = tx
        .execute(
            "UPDATE users SET display_name=?, team=?, is_admin=?, active=?,
             password_hash=coalesce(?, password_hash) WHERE id=? AND login_id=?",
            params![name, team, admin, active, new_hash, id, login],
        )
        .map_err(db_error)?;
    if changed == 0 {
        return Err((Code::NOT_FOUND, "사용자를 찾을 수 없어요."));
    }
    if !active || new_hash.is_some() {
        tx.execute("DELETE FROM sessions WHERE user_id=?", [id])
            .map_err(db_error)?;
    }
    tx.commit().map_err(db_error)?;

    Ok(Code::NO_CONTENT)
}
async fn edit(
    State(app): State<App>,
    Path(id): Path<i64>,
    h: HeaderMap,
    Json(input): Json<Edit>,
) -> Result<Code> {
    let sid = app.session(&h)?;
    app.run(move |db| save(db, &sid, id, input)).await
}

/// 화면이 안내 문구와 미리 검사에 쓰는 설정값 (로그인 없이 읽음)
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Settings {
    skill_zip_mb: usize,
    email_code_minutes: u32,
    email_resend_seconds: u32,
    /// 회사 계정(OIDC) 로그인 버튼 글자. 꺼져 있으면 없음.
    oauth_label: Option<String>,
    /// GitHub 트렌딩 게시판을 쓰는지 (메뉴에 보일지)
    github_trending: bool,
}

async fn settings(State(app): State<App>) -> Json<Settings> {
    let c = &app.config;
    Json(Settings {
        skill_zip_mb: c.plugins.max_zip_mb,
        email_code_minutes: c.mail.code.expire_minutes,
        email_resend_seconds: c.mail.code.resend_seconds,
        oauth_label: c.auth.oauth.enabled.then(|| c.auth.oauth.button_label.clone()),
        github_trending: github::enabled(),
    })
}

#[tokio::main]
async fn main() -> std::result::Result<(), Box<dyn std::error::Error>> {
    let config = config::Config::load().unwrap_or_else(|e| {
        eprintln!("설정 오류: {e}");
        std::process::exit(1);
    });
    let path = &config.database.duckdb_path;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut db = Connection::open(path)?;
    let tx = db.transaction()?;
    let initialized: bool = tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM information_schema.tables
         WHERE table_schema='main' AND table_name='users')",
        [],
        |r| r.get(0),
    )?;
    if !initialized {
        tx.execute_batch(include_str!("../db/duckdb/0001_init.sql"))?;
    }
    tx.execute_batch(include_str!("../db/duckdb/0002_accounts.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0003_email.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0004_categories_ddl.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0005_categories_dml.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0006_skill_categories_dml.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0007_idea_kind_ddl.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0008_skill_packages_ddl.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0009_user_identities_ddl.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0010_github_trending_ddl.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0011_app_settings_ddl.sql"))?;
    tx.execute_batch(include_str!("../db/duckdb/0012_password_reset_sends_ddl.sql"))?;
    if tx.query_row("SELECT count(*) FROM users", [], |r| r.get::<_, i64>(0))? == 0 {
        let hashed = hash(config.auth.initial_admin_password.as_deref().unwrap_or_default())
            .map_err(|_| "Set INITIAL_ADMIN_PASSWORD (8-128 characters)")?;
        tx.execute("INSERT INTO users(login_id,display_name,is_admin,password_hash) VALUES ('admin','관리자',true,?)",[hashed])?;
    }
    tx.commit()?;
    github::init(&db, &config.github_trending)?;
    let bind_addr = config.server.bind_addr.clone();
    let json_limit = config.server.max_json_kb * 1024;
    let zip_limit = skills::init(&config.plugins).zip;
    mail::init(&config.mail);
    let app = App {
        db: Arc::new(Mutex::new(db)),
        config: Arc::new(config),
    };
    github::start(app.clone());
    let router = Router::new()
        .route("/api/settings", get(settings))
        .route("/api/login", post(login))
        .route("/api/email-code", post(mail::send))
        .route("/api/signup", post(signup))
        .route("/api/password-reset", post(password_reset))
        .route("/api/logout", post(logout))
        .route("/api/oauth/start", get(oauth::start))
        .route("/api/oauth/callback", get(oauth::callback))
        .route("/api/me", get(me).put(update_me))
        .route("/api/admin/users", get(users).post(create))
        .route("/api/admin/users/{id}", put(edit))
        .route("/api/categories", get(categories::list))
        .route(
            "/api/admin/categories",
            post(categories::create).put(categories::reorder),
        )
        .route("/api/admin/categories/{code}", put(categories::edit))
        .route("/api/github-trending", get(github::list))
        .route("/api/admin/github-trending/refresh", post(github::refresh_now))
        .route(
            "/api/admin/github-trending/settings",
            get(github::settings_get).put(github::settings_put).delete(github::settings_reset),
        )
        .route(
            "/api/skills/packages",
            post(skills::upload).layer(axum::extract::DefaultBodyLimit::max(zip_limit + 1)),
        )
        .route("/api/skills/{name}", get(skills::get))
        .route("/api/skills/{name}/versions/{version}/publish", post(skills::publish))
        // Claude Code 가 로그인 없이 읽는 설치 목록과 ZIP (사내망 전제)
        .route("/plugins/marketplace.json", get(skills::marketplace))
        .route("/plugins/{name}/{file}", get(skills::download))
        .layer(axum::extract::DefaultBodyLimit::max(json_limit))
        .layer(axum::middleware::map_response(
            |mut res: axum::response::Response| async move {
                res.headers_mut().insert(
                    header::CACHE_CONTROL,
                    header::HeaderValue::from_static("no-store"),
                );
                res
            },
        ))
        .with_state(app);
    let listener = tokio::net::TcpListener::bind(bind_addr).await?;
    println!("Listening on {}", listener.local_addr()?);
    axum::serve(listener, router).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::{collections::BTreeSet, path::Path};

    /// DB 스키마 파일은 provider 마다 같은 이름으로 있어야 한다(docs/04.운영/01_DB_provider.md).
    /// 한 provider 에만 표를 바꾸면 여기서 걸린다.
    #[test]
    fn every_provider_has_same_migrations() {
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("db");
        let list = |provider: &str| -> BTreeSet<String> {
            std::fs::read_dir(root.join(provider))
                .unwrap_or_else(|e| panic!("db/{provider} 폴더가 없어요: {e}"))
                .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
                .filter(|n| n.ends_with(".sql"))
                .collect()
        };
        let duckdb = list("duckdb");
        assert!(!duckdb.is_empty());
        for provider in ["postgres", "mysql", "mssql", "oracle"] {
            let other = list(provider);
            let missing: Vec<_> = duckdb.difference(&other).collect();
            let extra: Vec<_> = other.difference(&duckdb).collect();
            assert!(
                missing.is_empty() && extra.is_empty(),
                "db/{provider}: 빠진 파일 {missing:?}, duckdb 에 없는 파일 {extra:?}"
            );
        }
        // 서버가 실제로 실행하는 duckdb 파일이 main.rs 에 모두 들어 있는지
        let main = include_str!("main.rs");
        for file in &duckdb {
            assert!(main.contains(&format!("../db/duckdb/{file}")), "main.rs 가 db/duckdb/{file} 을 실행하지 않아요");
        }
    }

    /// 비밀번호 찾기: 인증번호가 맞을 때만 바뀌고, 세션이 끝나고, 번호는 한 번만 쓴다.
    #[test]
    fn password_reset_by_email_code() {
        use super::*;
        use crate::config::{Mail, MailCode, MailMode, Smtp};
        mail::init(&Mail {
            mode: MailMode::Local,
            from: None,
            outbox: "unused".into(),
            timeout_seconds: 1,
            code: MailCode { expire_minutes: 10, max_attempts: 5, resend_seconds: 60, burst_limit: 30 },
            smtp: Smtp { host: None, port: 587, username: None, password: None },
        });
        let mut db = Connection::open_in_memory().unwrap();
        for sql in [
            include_str!("../db/duckdb/0001_init.sql"),
            include_str!("../db/duckdb/0002_accounts.sql"),
            include_str!("../db/duckdb/0003_email.sql"),
        ] {
            db.execute_batch(sql).unwrap();
        }
        db.execute(
            "INSERT INTO users(login_id,display_name,password_hash,email) VALUES
             ('kim','김',?,'kim@example.com'), ('sso','회사',?,'sso@example.com')",
            params![hash("old-password").unwrap(), oauth::NO_PASSWORD],
        ).unwrap();
        db.execute("INSERT INTO sessions(user_id,expires) SELECT id, 9999999999 FROM users WHERE login_id='kim'", []).unwrap();
        let code = |db: &Connection, email: &str, purpose: &str| {
            db.execute("INSERT OR REPLACE INTO email_codes(email,purpose,code) VALUES (?,?,'123456')", params![email, purpose]).unwrap();
        };
        let input = |email: &str, code: &str, password: &str| PasswordReset {
            email: email.into(), email_code: code.into(), password: password.into(),
        };
        let stored = |db: &Connection| -> String {
            db.query_row("SELECT password_hash FROM users WHERE login_id='kim'", [], |r| r.get(0)).unwrap()
        };
        let before = stored(&db);

        // 가입용 번호로는 바꿀 수 없다
        code(&db, "kim@example.com", "signup");
        assert!(reset_password(&mut db, input("kim@example.com", "123456", "new-password")).is_err());
        // 번호가 틀리면 바뀌지 않는다
        code(&db, "kim@example.com", mail::RESET);
        assert!(reset_password(&mut db, input("kim@example.com", "000000", "new-password")).is_err());
        // 비밀번호 규칙 오류는 시도 횟수를 쓰지 않는다
        assert!(reset_password(&mut db, input("kim@example.com", "123456", "short")).is_err());
        let attempts: i32 = db.query_row("SELECT attempts FROM email_codes WHERE email='kim@example.com'", [], |r| r.get(0)).unwrap();
        assert_eq!(attempts, 1);
        assert_eq!(stored(&db), before);

        // 맞으면 바뀌고(대소문자·공백 무시), 세션이 끝나고, 번호는 지워진다
        let done = reset_password(&mut db, input(" Kim@Example.com ", "123456", "new-password")).unwrap();
        assert_eq!(done.login, "kim");
        let parsed = stored(&db);
        assert!(Argon2::default().verify_password(b"new-password", &PasswordHash::new(&parsed).unwrap()).is_ok());
        let left: i64 = db.query_row("SELECT count(*) FROM sessions", [], |r| r.get(0)).unwrap();
        assert_eq!(left, 0);
        assert!(reset_password(&mut db, input("kim@example.com", "123456", "other-password")).is_err());

        // 회사 계정으로만 만든 계정은 번호가 있어도 비밀번호를 만들지 않는다
        code(&db, "sso@example.com", mail::RESET);
        assert!(reset_password(&mut db, input("sso@example.com", "123456", "new-password")).is_err());
        let sso: String = db.query_row("SELECT password_hash FROM users WHERE login_id='sso'", [], |r| r.get(0)).unwrap();
        assert_eq!(sso, oauth::NO_PASSWORD);

        // 관리자 계정은 비밀번호 찾기로 바꿀 수 없다(번호가 있어도)
        let admin_hash = hash("admin-password").unwrap();
        db.execute("INSERT INTO users(login_id,display_name,is_admin,password_hash,email) VALUES ('boss','관리자',true,?,'boss@example.com')",
            [&admin_hash]).unwrap();
        code(&db, "boss@example.com", mail::RESET);
        assert!(reset_password(&mut db, input("boss@example.com", "123456", "new-password")).is_err());
        let boss: String = db.query_row("SELECT password_hash FROM users WHERE login_id='boss'", [], |r| r.get(0)).unwrap();
        assert_eq!(boss, admin_hash);
    }
}
