use crate::{App, Code, Connection, INTERNAL, Json, Result, State, current, db_error};
use axum::http::HeaderMap;
use duckdb::params;
use lettre::{
    Address, Message, SmtpTransport, Transport, transport::smtp::authentication::Credentials,
};
use rand::{Rng, rngs::OsRng};
use serde::{Deserialize, Serialize};
use crate::config::{Mail, MailMode};
use std::{sync::OnceLock, time::Duration};

/// email_codes.purpose 값. 가입은 "signup", 이메일 변경은 사용자 id(숫자)라 겹치지 않는다.
pub const RESET: &str = "reset";
const INVALID: crate::Error = (Code::BAD_REQUEST, "올바른 이메일 주소를 입력해 주세요.");
const FAILED: crate::Error = (
    Code::BAD_GATEWAY,
    "메일 발송에 실패했어요. 잠시 후 다시 시도해 주세요.",
);

/// 설정(mail.code)에 따라 달라지는 안내 문구. 시작할 때 init 으로 한 번 만든다.
struct Messages {
    max_attempts: u32,
    expire_minutes: u32,
    bad_code: crate::Error,
    too_soon: crate::Error,
}
static MESSAGES: OnceLock<Messages> = OnceLock::new();

pub fn init(mail: &Mail) {
    let c = &mail.code;
    let leak = |s: String| -> &'static str { Box::leak(s.into_boxed_str()) };
    MESSAGES.get_or_init(|| Messages {
        max_attempts: c.max_attempts,
        expire_minutes: c.expire_minutes,
        bad_code: (
            Code::BAD_REQUEST,
            leak(format!("인증번호가 다르거나 만료됐어요. {}회 오류 시 다시 받아 주세요.", c.max_attempts)),
        ),
        too_soon: (
            Code::TOO_MANY_REQUESTS,
            leak(format!("잠시 후 다시 시도해 주세요. 인증번호는 {}마다 받을 수 있어요.", duration_text(c.resend_seconds))),
        ),
    });
}
fn messages() -> &'static Messages {
    MESSAGES.get().expect("mail::init 을 먼저 불러야 해요")
}
/// 90 → "1분 30초", 60 → "1분", 45 → "45초"
fn duration_text(seconds: u32) -> String {
    match (seconds / 60, seconds % 60) {
        (0, s) => format!("{s}초"),
        (m, 0) => format!("{m}분"),
        (m, s) => format!("{m}분 {s}초"),
    }
}

pub fn normalize(raw: &str) -> Result<String> {
    let email = raw.trim().to_ascii_lowercase();
    let parsed = email.parse::<Address>().map_err(|_| INVALID)?;
    if email.len() > 254 || !parsed.domain().contains('.') || !email.is_ascii() {
        return Err(INVALID);
    }
    Ok(email)
}

fn available(db: &Connection, email: &str) -> Result<()> {
    let used: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM users WHERE email=?)",
            [email],
            |r| r.get(0),
        )
        .map_err(db_error)?;
    if used {
        return Err((Code::CONFLICT, "이미 등록된 이메일이에요."));
    }
    Ok(())
}

/// 비밀번호 재설정: 비밀번호로 로그인할 수 있는 사용 중인 일반 계정의 이메일이어야 한다.
/// 관리자 계정은 메일함만으로 관리자 권한이 넘어가지 않게 뺀다.
/// 돌려주는 값은 계정 id (하루 발송 횟수를 계정으로 센다).
fn registered(db: &Connection, email: &str) -> Result<i64> {
    let (id, password, admin): (i64, bool, bool) = db
        .query_row(
            "SELECT id, password_hash LIKE '$%', is_admin FROM users WHERE email=? AND active",
            [email],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|err| match err {
            duckdb::Error::QueryReturnedNoRows => (Code::NOT_FOUND, "가입된 이메일이 아니에요."),
            _ => db_error(err),
        })?;
    if admin {
        return Err((Code::FORBIDDEN, "관리자 계정은 비밀번호 찾기를 쓸 수 없어요. 다른 관리자에게 비밀번호 재설정을 요청해 주세요."));
    }
    if !password {
        return Err((Code::BAD_REQUEST, "회사 계정으로 만든 계정이라 비밀번호가 없어요. 회사 계정으로 로그인해 주세요."));
    }
    Ok(id)
}

/// 비밀번호 찾기 번호를 한 계정에 최근 24시간 동안 보낼 수 있는 횟수
const DAILY_RESETS: i64 = 10;
const DAILY_LIMIT: crate::Error = (
    Code::TOO_MANY_REQUESTS,
    "비밀번호 찾기 인증번호는 24시간 동안 10번까지 받을 수 있어요. 나중에 다시 시도하거나 관리자에게 문의해 주세요.",
);

/// 하루 횟수를 넘지 않았으면 이번 발송을 기록한다. 24시간 지난 기록은 이때 지운다.
fn reset_quota(db: &Connection, user_id: i64) -> Result<()> {
    db.execute("DELETE FROM password_reset_sends WHERE sent_at <= now() - INTERVAL 24 HOUR", [])
        .map_err(db_error)?;
    let sent: i64 = db
        .query_row("SELECT count(*) FROM password_reset_sends WHERE user_id=?", [user_id], |r| r.get(0))
        .map_err(db_error)?;
    if sent >= DAILY_RESETS {
        return Err(DAILY_LIMIT);
    }
    db.execute("INSERT INTO password_reset_sends(user_id) VALUES (?)", [user_id])
        .map_err(db_error)?;
    Ok(())
}

pub fn check(db: &Connection, email: &str, purpose: &str, code: &str) -> Result<()> {
    available(db, email)?;
    verify(db, email, purpose, code)
}

/// 인증번호만 확인한다(틀리면 시도 횟수가 늘어난다). 이메일 사용 여부는 부르는 쪽이 본다.
pub fn verify(db: &Connection, email: &str, purpose: &str, code: &str) -> Result<()> {
    let policy = messages();
    let bad_code = policy.bad_code;
    let expected: String = db
        .query_row(
            "UPDATE email_codes SET attempts=attempts+1 WHERE email=? AND purpose=?
         AND attempts<? AND sent_at > now() - to_minutes(CAST(? AS BIGINT)) RETURNING code",
            params![email, purpose, policy.max_attempts, policy.expire_minutes],
            |r| r.get(0),
        )
        .map_err(|err| match err {
            duckdb::Error::QueryReturnedNoRows => bad_code,
            _ => db_error(err),
        })?;
    if expected != code.trim() {
        return Err(bad_code);
    }
    Ok(())
}

pub fn consume(db: &Connection, email: &str) -> Result<()> {
    db.execute("DELETE FROM email_codes WHERE email=?", [email])
        .map_err(db_error)?;
    Ok(())
}

#[derive(Deserialize)]
pub struct Request {
    email: String,
    profile: bool,
    /// 비밀번호 찾기용 인증번호 (로그인 없이, 가입된 이메일로만 보냄)
    #[serde(default)]
    reset: bool,
}

#[derive(Serialize)]
pub struct Delivery {
    local: bool,
}

pub async fn send(
    State(app): State<App>,
    headers: HeaderMap,
    Json(req): Json<Request>,
) -> Result<Json<Delivery>> {
    let email = normalize(&req.email)?;
    let sid = if req.profile {
        Some(app.session(&headers)?)
    } else {
        None
    };
    let code = format!("{:06}", OsRng.gen_range(0..1_000_000));
    let target = email.clone();
    let value = code.clone();
    let reset = req.reset && sid.is_none();
    let policy = (app.config.mail.code.expire_minutes, app.config.mail.code.resend_seconds, app.config.mail.code.burst_limit);
    app.run(move |db| {
        let (expire_minutes, resend_seconds, burst_limit) = policy;
        let purpose = match sid {
            Some(sid) => current(db,&sid,false)?.id,
            None if reset => RESET.to_owned(),
            None => "signup".to_owned(),
        };
        let reset_user = if reset { Some(registered(db, &target)?) } else { available(db, &target)?; None };
        db.execute("DELETE FROM email_codes WHERE sent_at <= now() - to_minutes(CAST(? AS BIGINT))", [expire_minutes]).map_err(db_error)?;
        let limited: bool = db.query_row(
            "SELECT count(*)>=? OR count(*) FILTER (WHERE email=?)>0 FROM email_codes
             WHERE sent_at > now() - to_seconds(CAST(? AS BIGINT))", params![burst_limit, target, resend_seconds], |r|r.get(0)
        ).map_err(db_error)?;
        if limited { return Err(messages().too_soon); }
        if let Some(id) = reset_user { reset_quota(db, id)?; }
        db.execute("INSERT OR REPLACE INTO email_codes(email,purpose,code,attempts,sent_at) VALUES (?,?,?,0,current_timestamp)",
            params![target,purpose,value]).map_err(db_error)?;
        Ok(())
    }).await?;

    let target = email.clone();
    let value = code.clone();
    let config = app.config.clone();
    let result = tokio::task::spawn_blocking(move || deliver(&config.mail, &target, &value))
        .await
        .map_err(|_| INTERNAL)?;
    if result.is_err() {
        app.run(move |db| {
            db.execute(
                "DELETE FROM email_codes WHERE email=? AND code=?",
                params![email, code],
            )
            .map_err(db_error)?;
            Ok(())
        })
        .await?;
    }
    result.map(Json)
}

fn deliver(mail: &Mail, email: &str, code: &str) -> Result<Delivery> {
    // 설정 자체는 시작할 때 config::Config::validate 가 검사했다.
    let missing = (
        Code::SERVICE_UNAVAILABLE,
        "메일 발송 설정이 필요합니다. 관리자에게 문의해 주세요.",
    );
    let local = mail.mode == MailMode::Local;
    let from = match (&mail.from, local) {
        (Some(from), _) => from.as_str(),
        (None, true) => "codetteul@localhost.test",
        (None, false) => return Err(missing),
    };
    let msg = Message::builder()
        .from(from.parse().map_err(|_| missing)?)
        .to(email.parse().map_err(|_| INVALID)?)
        .subject("코드뜰 이메일 인증번호")
        .body(format!(
            "인증번호는 {code} 입니다.\n{}분 안에 입력해 주세요.\n직접 요청하지 않았다면 이 메일을 무시하세요.",
            mail.code.expire_minutes
        ))
        .map_err(|_| FAILED)?;
    match mail.mode {
        MailMode::Local => {
            std::fs::create_dir_all(&mail.outbox).map_err(|_| FAILED)?;
            let file = mail.outbox.join(format!("{:016x}.eml", OsRng.r#gen::<u64>()));
            std::fs::write(file, msg.formatted()).map_err(|_| FAILED)?;
        }
        MailMode::Postfix => {
            // Only a local submission service may receive mail without transport TLS.
            SmtpTransport::builder_dangerous("127.0.0.1")
                .port(25)
                .timeout(Some(Duration::from_secs(mail.timeout_seconds)))
                .build()
                .send(&msg)
                .map_err(|_| FAILED)?;
        }
        MailMode::Smtp => {
            let smtp = &mail.smtp;
            let host = smtp.host.as_deref().ok_or(missing)?;
            let mut builder = if smtp.port == 465 {
                SmtpTransport::relay(host)
            } else {
                SmtpTransport::starttls_relay(host)
            }
            .map_err(|_| missing)?
            .port(smtp.port)
            .timeout(Some(Duration::from_secs(mail.timeout_seconds)));
            if let Some(username) = &smtp.username {
                let password = smtp.password.clone().ok_or(missing)?;
                builder = builder.credentials(Credentials::new(username.clone(), password));
            }
            builder.build().send(&msg).map_err(|_| FAILED)?;
        }
    }
    Ok(Delivery { local })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interval_params() {
        let db = Connection::open_in_memory().unwrap();
        let (fresh, stale): (bool, bool) = db
            .query_row(
                "SELECT now() - INTERVAL 30 SECOND > now() - to_seconds(CAST(? AS BIGINT)),
                        now() - INTERVAL 11 MINUTE > now() - to_minutes(CAST(? AS BIGINT))",
                params![60u32, 10u32],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert!(fresh && !stale);
        assert_eq!(duration_text(60), "1분");
        assert_eq!(duration_text(90), "1분 30초");
        assert_eq!(duration_text(45), "45초");
    }

    /// 비밀번호 찾기 번호는 비밀번호로 로그인하는 일반 사용자에게만 보낸다.
    #[test]
    fn reset_code_only_for_regular_accounts() {
        let db = Connection::open_in_memory().unwrap();
        for sql in [
            include_str!("../db/duckdb/0001_init.sql"),
            include_str!("../db/duckdb/0002_accounts.sql"),
            include_str!("../db/duckdb/0003_email.sql"),
        ] {
            db.execute_batch(sql).unwrap();
        }
        db.execute_batch(
            "INSERT INTO users(login_id,display_name,is_admin,active,password_hash,email) VALUES
             ('kim','김',false,true,'$argon2id$x','kim@example.com'),
             ('boss','관리자',true,true,'$argon2id$x','boss@example.com'),
             ('off','중지',false,false,'$argon2id$x','off@example.com'),
             ('sso','회사',false,true,'!oauth','sso@example.com')",
        ).unwrap();
        assert!(registered(&db, "kim@example.com").is_ok());
        for email in ["boss@example.com", "off@example.com", "sso@example.com", "nobody@example.com"] {
            assert!(registered(&db, email).is_err(), "{email}");
        }
    }

    /// 비밀번호 찾기 번호는 한 계정에 최근 24시간 동안 10번까지. 24시간이 지난 기록은 세지 않는다.
    #[test]
    fn reset_quota_per_account_per_day() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(include_str!("../db/duckdb/0012_password_reset_sends_ddl.sql")).unwrap();
        for i in 1..=10 {
            assert!(reset_quota(&db, 1).is_ok(), "{i}번째");
        }
        assert_eq!(reset_quota(&db, 1), Err(DAILY_LIMIT), "11번째는 거절");
        assert!(reset_quota(&db, 2).is_ok(), "다른 계정은 따로 센다");

        // 기록이 모두 24시간보다 오래되면 다시 된다
        db.execute("UPDATE password_reset_sends SET sent_at = sent_at - INTERVAL 25 HOUR WHERE user_id = 1", []).unwrap();
        assert!(reset_quota(&db, 1).is_ok(), "하루가 지나면 다시");
        // 지난 기록은 지우고, 거절된 요청은 기록하지 않는다
        let rows: i64 = db.query_row("SELECT count(*) FROM password_reset_sends WHERE user_id = 1", [], |r| r.get(0)).unwrap();
        assert_eq!(rows, 1);
    }
}
