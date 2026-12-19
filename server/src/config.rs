//! 서버 설정. Spring Boot 의 application.yml 과 같은 방식으로 겹쳐 읽는다.
//!
//! 우선순위(아래가 위를 덮어씀):
//!   1. <설정 폴더>/application.yml            공통 기본값 (필수)
//!   2. <설정 폴더>/application-<프로필>.yml   환경별 값 (있으면)
//!   3. 비밀값 환경변수(.env 포함)              JWT_SECRET, INITIAL_ADMIN_PASSWORD, SMTP_USERNAME, SMTP_PASSWORD
//!   4. CODETTEUL_<섹션>__<키> 환경변수         예: CODETTEUL_SERVER__BIND_ADDR=0.0.0.0:8080
//!
//! 프로필은 CODETTEUL_PROFILE(기본 dev), 설정 폴더는 CODETTEUL_CONFIG_DIR(기본 server/config).
//! 비밀값은 YAML 에 쓰지 않고 .env 나 환경변수로만 넣는다.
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
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Plugins {
    /// 스킬 패키지(ZIP)를 보관할 폴더
    pub dir: PathBuf,
    /// Claude Code 에서 보이는 설치 목록 이름: <플러그인>@<이 이름>
    pub marketplace_name: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Database {
    pub duckdb_path: PathBuf,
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
    pub smtp: Smtp,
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
const SECRETS: [(&str, &str); 4] = [
    ("JWT_SECRET", "auth.jwt_secret"),
    ("INITIAL_ADMIN_PASSWORD", "auth.initial_admin_password"),
    ("SMTP_USERNAME", "mail.smtp.username"),
    ("SMTP_PASSWORD", "mail.smtp.password"),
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
        let mut figment = Figment::new()
            .merge(Yaml::file_exact(&base))
            .merge(Yaml::file(&profiled));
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
        println!(
            "Profile {profile}: {}{}",
            base.display(),
            if profiled.is_file() { format!(" + {}", profiled.display()) } else { String::new() }
        );
        Ok(config)
    }

    /// 시작할 때 한 번에 검사해서, 쓰는 순간에야 터지는 설정 오류를 막는다.
    fn validate(&self) -> Result<(), String> {
        if self.auth.jwt_secret.trim().len() < 32 {
            return Err("JWT_SECRET 을 32바이트 이상으로 설정해 주세요 (.env 또는 환경변수).".into());
        }
        if self.auth.session_hours == 0 {
            return Err("auth.session_hours 는 1 이상이어야 해요.".into());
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
