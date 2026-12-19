use crate::{App, Code, Connection, INTERNAL, Json, Result, State, current, db_error};
use axum::http::HeaderMap;
use duckdb::params;
use lettre::{
    Address, Message, SmtpTransport, Transport, transport::smtp::authentication::Credentials,
};
use rand::{Rng, rngs::OsRng};
use serde::{Deserialize, Serialize};
use crate::config::{Mail, MailMode};
use std::time::Duration;

const INVALID: crate::Error = (Code::BAD_REQUEST, "올바른 이메일 주소를 입력해 주세요.");
const FAILED: crate::Error = (
    Code::BAD_GATEWAY,
    "메일 발송에 실패했어요. 잠시 후 다시 시도해 주세요.",
);
const BAD_CODE: crate::Error = (
    Code::BAD_REQUEST,
    "인증번호가 다르거나 만료됐어요. 5회 오류 시 다시 받아 주세요.",
);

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

pub fn check(db: &Connection, email: &str, purpose: &str, code: &str) -> Result<()> {
    available(db, email)?;
    let expected: String = db
        .query_row(
            "UPDATE email_codes SET attempts=attempts+1 WHERE email=? AND purpose=?
         AND attempts<5 AND sent_at > now() - INTERVAL '10 minutes' RETURNING code",
            params![email, purpose],
            |r| r.get(0),
        )
        .map_err(|err| match err {
            duckdb::Error::QueryReturnedNoRows => BAD_CODE,
            _ => db_error(err),
        })?;
    if expected != code.trim() {
        return Err(BAD_CODE);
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
    app.run(move |db| {
        let purpose = match sid {
            Some(sid) => current(db,&sid,false)?.id,
            None => "signup".to_owned(),
        };
        available(db, &target)?;
        db.execute("DELETE FROM email_codes WHERE sent_at <= now() - INTERVAL '10 minutes'", []).map_err(db_error)?;
        let limited: bool = db.query_row(
            "SELECT count(*)>=30 OR count(*) FILTER (WHERE email=?)>0 FROM email_codes
             WHERE sent_at > now() - INTERVAL '60 seconds'", [&target], |r|r.get(0)
        ).map_err(db_error)?;
        if limited { return Err((Code::TOO_MANY_REQUESTS,"잠시 후 다시 시도해 주세요. 인증번호는 1분마다 받을 수 있어요.")); }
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
        .body(format!("인증번호는 {code} 입니다.\n10분 안에 입력해 주세요.\n직접 요청하지 않았다면 이 메일을 무시하세요."))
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
                .timeout(Some(Duration::from_secs(10)))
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
            .timeout(Some(Duration::from_secs(15)));
            if let Some(username) = &smtp.username {
                let password = smtp.password.clone().ok_or(missing)?;
                builder = builder.credentials(Credentials::new(username.clone(), password));
            }
            builder.build().send(&msg).map_err(|_| FAILED)?;
        }
    }
    Ok(Delivery { local })
}
