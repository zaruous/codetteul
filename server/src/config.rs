//! 서버 설정. Spring Boot 의 application.yml 과 같은 방식으로 겹쳐 읽는다.
//!
//! 우선순위(아래가 위를 덮어씀):
//!   1. <설정 폴더>/application.yml            공통 기본값 (필수)
//!   2. <설정 폴더>/application-<프로필>.yml   환경별 값 (있으면)
//!   3. <설정 폴더>/application-local.yml      이 PC 에서만 쓰는 값·비밀값 (있으면, git 에 안 올림)
//!   4. 비밀값 환경변수                         JWT_SECRET, INITIAL_ADMIN_PASSWORD, SMTP_USERNAME, SMTP_PASSWORD, OAUTH_CLIENT_SECRET,
//!                                              DATABASE_PASSWORD, GITHUB_TRENDING_FEED_URL
//!   5. CODETTEUL_<섹션>__<키> 환경변수         예: CODETTEUL_SERVER__BIND_ADDR=0.0.0.0:8080
//!
//! 프로필은 CODETTEUL_PROFILE(기본 dev), 설정 폴더는 CODETTEUL_CONFIG_DIR(기본 server/config).
//! 비밀값은 git 에 올라가는 application.yml·application-<프로필>.yml 에 쓰지 않는다.
//! application-local.yml(.gitignore 됨)이나 OS 환경변수(.bat 의 set 포함)로만 넣는다.
use figment::{
    Figment,
    providers::{Env, Format, Serialized, Yaml},
};
use serde::{Deserialize, Deserializer};
use std::{env, path::PathBuf};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Config {
    pub server: Server,
    pub database: Database,
    pub auth: Auth,
    pub mail: Mail,
    pub plugins: Plugins,
    pub github_trending: GithubTrending,
}

/// GitHub 트렌딩 게시판: 밖에서 모은 일일 트렌딩 RSS 를 주기적으로 받아 온다 (server/src/github.rs)
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GithubTrending {
    pub enabled: bool,
    /// RSS 주소. 주소 속 토큰이 열쇠라 비밀값이다.
    /// application-local.yml 이나 GITHUB_TRENDING_FEED_URL 환경변수로만 넣는다.
    #[serde(default, deserialize_with = "optional_text")]
    pub feed_url: Option<String>,
    /// 다시 받는 간격(분)
    pub refresh_minutes: u64,
    /// 피드 응답을 기다리는 시간(초)
    pub timeout_seconds: u64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Server {
    pub bind_addr: String,
    /// HTTPS 로 서비스할 때 true (쿠키에 Secure 를 붙인다)
    pub cookie_secure: bool,
    /// 사용자가 이 서버에 접속하는 주소. Claude Code 설치 명령과 설치 목록(marketplace.json)의
    /// ZIP 주소를 만들 때 쓴다. Claude Code 는 https 이고 루프백(127.0.0.1)이 아닌 주소만 받는다.
    #[serde(default, deserialize_with = "text_or_empty")]
    pub public_url: String,
    /// JSON 요청 본문 최대 크기(KB). 스킬 ZIP 올리기는 plugins.max_zip_mb 를 따른다.
    pub max_json_kb: usize,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Plugins {
    /// 스킬 패키지(ZIP)를 보관할 폴더
    pub dir: PathBuf,
    /// Claude Code 에서 보이는 설치 목록 이름: <플러그인>@<이 이름>
    pub marketplace_name: String,
    /// 올릴 수 있는 ZIP 크기(MB)
    pub max_zip_mb: usize,
    /// 압축을 푼 전체 크기(MB). 압축 폭탄을 막는다.
    pub max_unpacked_mb: u64,
    /// ZIP 안 파일 수
    pub max_entries: usize,
}

/// 데이터베이스 종류. 지금 연결 코드가 있는 것은 duckdb 뿐이고,
/// 나머지는 설정 형식만 먼저 정해 둔다(고르면 서버가 시작하지 않고 알려 준다).
#[derive(Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Provider {
    /// 파일 하나로 동작하는 내장 DB (개발·소규모 운영)
    Duckdb,
    #[serde(alias = "postgresql")]
    Postgres,
    #[serde(alias = "mariadb")]
    Mysql,
    #[serde(alias = "sqlserver")]
    Mssql,
    Oracle,
}
impl Provider {
    pub fn name(self) -> &'static str {
        match self {
            Provider::Duckdb => "duckdb",
            Provider::Postgres => "postgres",
            Provider::Mysql => "mysql",
            Provider::Mssql => "mssql",
            Provider::Oracle => "oracle",
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Database {
    pub provider: Provider,
    /// provider: duckdb 일 때 DB 파일 경로
    pub duckdb_path: PathBuf,
    /// 서버형 DB 접속 주소 (provider 가 duckdb 가 아닐 때)
    #[serde(default, deserialize_with = "optional_text")]
    pub url: Option<String>,
    /// username, password 는 서버형 DB 연결 코드가 생기면 쓴다.
    #[allow(dead_code)]
    #[serde(default, deserialize_with = "optional_text")]
    pub username: Option<String>,
    /// application-local.yml 이나 DATABASE_PASSWORD 환경변수로만 넣는다.
    #[allow(dead_code)]
    #[serde(default, deserialize_with = "optional_text")]
    pub password: Option<String>,
    /// 연결 풀 크기 (서버형 DB)
    pub max_connections: u32,
    /// 연결을 기다리는 시간(초) (서버형 DB)
    pub connect_timeout_seconds: u64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Auth {
    /// 로그인 유지 시간
    pub session_hours: u64,
    #[serde(default, deserialize_with = "text")]
    pub jwt_secret: String,
    /// 사용자가 0명일 때만 admin 계정을 만들며 쓴다.
    #[serde(default, deserialize_with = "optional_text")]
    pub initial_admin_password: Option<String>,
    /// 사내 인증 서버(Spring Authorization Server 등 OIDC) 로그인
    #[serde(default)]
    pub oauth: OAuth,
}

/// OIDC 로그인 설정. 인증 서버에 등록할 redirect URI 는 <server.public_url>/api/oauth/callback 이다.
#[derive(Deserialize)]
#[serde(deny_unknown_fields, default)]
pub struct OAuth {
    pub enabled: bool,
    /// 인증 서버 주소(issuer). <issuer>/.well-known/openid-configuration 을 읽는다.
    #[serde(deserialize_with = "text_or_empty")]
    pub issuer: String,
    #[serde(deserialize_with = "text_or_empty")]
    pub client_id: String,
    /// application-local.yml 이나 OAUTH_CLIENT_SECRET 환경변수로만 넣는다. 비우면 공개 클라이언트(PKCE 만)로 요청한다.
    #[serde(deserialize_with = "optional_text")]
    pub client_secret: Option<String>,
    /// 요청할 scope (공백으로 구분, openid 필수)
    #[serde(deserialize_with = "text_or_empty")]
    pub scopes: String,
    /// 로그인 화면 버튼 글자
    #[serde(deserialize_with = "text_or_empty")]
    pub button_label: String,
    /// 코드뜰 아이디로 쓸 claim. Spring Authorization Server 기본 id_token 에는 sub(사용자 이름)만 있다.
    #[serde(deserialize_with = "text_or_empty")]
    pub login_claim: String,
    #[serde(deserialize_with = "text_or_empty")]
    pub name_claim: String,
    #[serde(deserialize_with = "text_or_empty")]
    pub email_claim: String,
    /// 처음 들어온 사람의 기존 계정 연결 방법
    pub link_by: LinkBy,
    /// 연결할 계정이 없으면 새로 만든다. false 면 관리자가 먼저 만든 계정만 들어올 수 있다.
    pub auto_create: bool,
}
impl Default for OAuth {
    fn default() -> Self {
        OAuth {
            enabled: false,
            issuer: String::new(),
            client_id: String::new(),
            client_secret: None,
            scopes: "openid profile email".into(),
            button_label: "회사 계정으로 로그인".into(),
            login_claim: "sub".into(),
            name_claim: "name".into(),
            email_claim: "email".into(),
            link_by: LinkBy::Login,
            auto_create: true,
        }
    }
}

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LinkBy {
    /// 연결하지 않음 (항상 새 계정 또는 거절)
    None,
    /// login_claim 값과 같은 코드뜰 아이디
    Login,
    /// email_claim 값과 같은 인증된 이메일
    Email,
}

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum MailMode {
    /// 보내지 않고 outbox 폴더에 .eml 로 저장 (개발용)
    Local,
    /// 같은 서버의 Postfix(127.0.0.1:25)로 전달
    Postfix,
    /// 외부 SMTP 서버 (465=TLS, 그 밖=STARTTLS)
    Smtp,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Mail {
    pub mode: MailMode,
    #[serde(default, deserialize_with = "optional_text")]
    pub from: Option<String>,
    pub outbox: PathBuf,
    /// postfix, smtp 로 보낼 때 응답을 기다리는 시간(초)
    pub timeout_seconds: u64,
    pub code: MailCode,
    pub smtp: Smtp,
}

/// 이메일 인증번호 정책
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MailCode {
    /// 인증번호 유효 시간(분)
    pub expire_minutes: u32,
    /// 틀릴 수 있는 횟수. 넘으면 다시 받아야 한다.
    pub max_attempts: u32,
    /// 같은 주소로 다시 받을 수 있는 간격(초)
    pub resend_seconds: u32,
    /// resend_seconds 동안 서버 전체가 보낼 수 있는 메일 수
    pub burst_limit: u32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Smtp {
    #[serde(default, deserialize_with = "optional_text")]
    pub host: Option<String>,
    pub port: u16,
    #[serde(default, deserialize_with = "optional_text")]
    pub username: Option<String>,
    #[serde(default, deserialize_with = "optional_text")]
    pub password: Option<String>,
}

/// CODETTEUL_ 환경변수 값은 숫자처럼 보이면 숫자로 읽히므로(예: CODETTEUL_MAIL__SMTP__HOST=10) 문자열로 되돌린다.
#[derive(Deserialize)]
#[serde(untagged)]
enum Text {
    S(String),
    I(i64),
    U(u64),
    F(f64),
    B(bool),
}
impl Text {
    fn into_string(self) -> String {
        match self {
            Text::S(s) => s,
            Text::I(n) => n.to_string(),
            Text::U(n) => n.to_string(),
            Text::F(n) => n.to_string(),
            Text::B(b) => b.to_string(),
        }
    }
}
fn text<'de, D: Deserializer<'de>>(d: D) -> Result<String, D::Error> {
    Text::deserialize(d).map(Text::into_string)
}
/// 빈 문자열은 값이 없는 것으로 본다.
fn optional_text<'de, D: Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    Ok(Option::<Text>::deserialize(d)?
        .map(|t| t.into_string().trim().to_owned())
        .filter(|s| !s.is_empty()))
}

/// 값이 비어 있으면(YAML 의 `키:`) 빈 문자열.
fn text_or_empty<'de, D: Deserializer<'de>>(d: D) -> Result<String, D::Error> {
    optional_text(d).map(Option::unwrap_or_default)
}

/// 비밀값 환경변수 → 설정 키
const SECRETS: [(&str, &str); 7] = [
    ("DATABASE_PASSWORD", "database.password"),
    ("JWT_SECRET", "auth.jwt_secret"),
    ("INITIAL_ADMIN_PASSWORD", "auth.initial_admin_password"),
    ("SMTP_USERNAME", "mail.smtp.username"),
    ("SMTP_PASSWORD", "mail.smtp.password"),
    ("OAUTH_CLIENT_SECRET", "auth.oauth.client_secret"),
    ("GITHUB_TRENDING_FEED_URL", "github_trending.feed_url"),
];

impl Config {
    pub fn load() -> Result<Self, String> {
        let profile = env::var("CODETTEUL_PROFILE").unwrap_or_else(|_| "dev".into());
        if profile.is_empty() || !profile.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
            return Err(format!("CODETTEUL_PROFILE 값이 올바르지 않아요: {profile:?}"));
        }
        let dir = PathBuf::from(env::var("CODETTEUL_CONFIG_DIR").unwrap_or_else(|_| "server/config".into()));
        let base = dir.join("application.yml");
        if !base.is_file() {
            return Err(format!(
                "설정 파일이 없어요: {}. 저장소 루트에서 실행하거나 CODETTEUL_CONFIG_DIR 로 폴더를 지정해 주세요.",
                base.display()
            ));
        }
        let profiled = dir.join(format!("application-{profile}.yml"));
        let local = dir.join("application-local.yml");
        let mut figment = Figment::new()
            .merge(Yaml::file_exact(&base))
            .merge(Yaml::file(&profiled))
            .merge(Yaml::file(&local));
        // 비밀값은 해석하지 않고 글자 그대로 넣는다('[', '{' 로 시작하거나 숫자뿐인 비밀번호도 안전하게).
        for (name, path) in SECRETS {
            if let Ok(value) = env::var(name) {
                figment = figment.merge(Serialized::default(path, value));
            }
        }
        let config: Config = figment
            .merge(Env::prefixed("CODETTEUL_").ignore(&["profile", "config_dir"]).split("__"))
            .extract()
            .map_err(|e| e.to_string())?;
        config.validate()?;
        let extra = [&profiled, &local]
            .into_iter()
            .filter(|p| p.is_file())
            .map(|p| format!(" + {}", p.display()))
            .collect::<String>();
        println!("Profile {profile}: {}{extra}", base.display());
        Ok(config)
    }

    /// 시작할 때 한 번에 검사해서, 쓰는 순간에야 터지는 설정 오류를 막는다.
    fn validate(&self) -> Result<(), String> {
        if self.auth.jwt_secret.trim().len() < 32 {
            return Err("auth.jwt_secret 을 32바이트 이상으로 설정해 주세요 (server/config/application-local.yml, 또는 JWT_SECRET 환경변수).".into());
        }
        let o = &self.auth.oauth;
        if o.enabled {
            let issuer_ok = (o.issuer.starts_with("https://") || o.issuer.starts_with("http://")) && !o.issuer.ends_with('/');
            if !issuer_ok || o.client_id.trim().is_empty() {
                return Err("auth.oauth.enabled 가 true 이면 issuer(https://…, 끝에 / 없이)와 client_id 가 필요해요.".into());
            }
            if !o.scopes.split_whitespace().any(|s| s == "openid") {
                return Err("auth.oauth.scopes 에 openid 가 있어야 해요.".into());
            }
            if o.login_claim.is_empty() || o.button_label.trim().is_empty() {
                return Err("auth.oauth.login_claim 과 button_label 은 비울 수 없어요.".into());
            }
        }
        if self.auth.session_hours == 0 {
            return Err("auth.session_hours 는 1 이상이어야 해요.".into());
        }
        let db = &self.database;
        if db.max_connections == 0 || db.connect_timeout_seconds == 0 {
            return Err("database.max_connections 와 connect_timeout_seconds 는 1 이상이어야 해요.".into());
        }
        if db.provider != Provider::Duckdb {
            if db.url.is_none() {
                return Err(format!(
                    "database.provider 가 {} 이면 database.url 이 필요해요 (application.yml 의 예 참고).",
                    db.provider.name()
                ));
            }
            return Err(format!(
                "database.provider: {} 는 설정만 준비돼 있고 아직 연결 코드가 없어요. 지금은 duckdb 만 쓸 수 있어요.",
                db.provider.name()
            ));
        }
        if !(1..=1024).contains(&self.server.max_json_kb) {
            return Err("server.max_json_kb 는 1~1024 사이여야 해요.".into());
        }
        let p = &self.plugins;
        if !(1..=1024).contains(&p.max_zip_mb) || p.max_unpacked_mb < p.max_zip_mb as u64 || p.max_entries == 0 {
            return Err("plugins.max_zip_mb 는 1~1024, max_unpacked_mb 는 max_zip_mb 이상, max_entries 는 1 이상이어야 해요.".into());
        }
        let c = &self.mail.code;
        if c.expire_minutes == 0 || c.max_attempts == 0 || c.resend_seconds == 0 || c.burst_limit == 0 {
            return Err("mail.code 의 값은 모두 1 이상이어야 해요.".into());
        }
        if self.mail.timeout_seconds == 0 {
            return Err("mail.timeout_seconds 는 1 이상이어야 해요.".into());
        }
        let g = &self.github_trending;
        if !(5..=1440).contains(&g.refresh_minutes) || !(1..=120).contains(&g.timeout_seconds) {
            return Err("github_trending.refresh_minutes 는 5~1440, timeout_seconds 는 1~120 사이여야 해요.".into());
        }
        if g.enabled && !g.feed_url.as_deref().is_some_and(|u| u.starts_with("https://") || u.starts_with("http://")) {
            return Err("github_trending.enabled 가 true 이면 feed_url(http(s)://…)이 필요해요 (server/config/application-local.yml, 또는 GITHUB_TRENDING_FEED_URL 환경변수).".into());
        }
        let url = &self.server.public_url;
        if url.is_empty() {
            return Err("server.public_url 을 설정해 주세요. 예: https://codetteul.example.com".into());
        }
        let ok_url = (url.starts_with("https://") || url.starts_with("http://"))
            && !url.ends_with('/')
            && url.split_once("://").is_some_and(|(_, rest)| {
                !rest.is_empty()
                    && rest.bytes().all(|b| b.is_ascii_alphanumeric() || b".-:/_~".contains(&b))
            });
        if !ok_url {
            return Err(format!(
                "server.public_url 은 http(s)://호스트[:포트][/경로] 형식이어야 하고 / 로 끝나면 안 돼요: {url}"
            ));
        }
        let name = &self.plugins.marketplace_name;
        if !crate::skills::valid_name(name) {
            return Err(format!("plugins.marketplace_name 은 영문 소문자·숫자·하이픈이어야 해요: {name}"));
        }
        let mail = &self.mail;
        if mail.mode != MailMode::Local && mail.from.is_none() {
            return Err("mail.mode 가 postfix 나 smtp 이면 mail.from 이 필요해요.".into());
        }
        if let Some(from) = &mail.from
            && from.parse::<lettre::message::Mailbox>().is_err()
        {
            return Err(format!("mail.from 주소가 올바르지 않아요: {from}"));
        }
        if mail.mode == MailMode::Smtp {
            if mail.smtp.host.is_none() {
                return Err("mail.mode 가 smtp 이면 mail.smtp.host 가 필요해요.".into());
            }
            if mail.smtp.username.is_some() && mail.smtp.password.is_none() {
                return Err("SMTP_USERNAME 을 쓰면 SMTP_PASSWORD 도 설정해 주세요.".into());
            }
        }
        Ok(())
    }
}
