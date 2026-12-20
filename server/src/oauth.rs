//! 사내 인증 서버(OIDC, 예: Spring Authorization Server) 로그인.
//!
//! 흐름 (authorization code + PKCE)
//!   1. GET /api/oauth/start?next=/경로[&popup=1]
//!      state·nonce·PKCE 값을 서명한 쿠키(codetteul_oauth, 10분)에 담고 인증 서버로 보낸다.
//!   2. 인증 서버 → GET /api/oauth/callback?code&state
//!      code 를 토큰으로 바꾸고, id_token 서명(JWKS)·iss·aud·exp·nonce 를 확인한다.
//!      (issuer, sub) 로 코드뜰 계정을 찾거나 연결하거나 만들고, 비밀번호 로그인과 같은 세션 쿠키를 준다.
//!   3. 작은 HTML 을 돌려준다. 팝업이면 opener 에 알리고 닫고, 아니면 next 로 이동한다.
//!
//! 인증 서버에 등록할 redirect URI: <server.public_url>/api/oauth/callback
use crate::{App, config::LinkBy, db_error, open_session, session_token};
use axum::{
    extract::{Query, State},
    http::{HeaderMap, HeaderValue, StatusCode as Code, header},
    response::{IntoResponse, Response},
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD as B64};
use duckdb::{Connection, OptionalExt, params};
use jsonwebtoken::{
    Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, decode_header, encode,
    jwk::JwkSet,
};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};
use std::{
    sync::OnceLock,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::sync::OnceCell;

const FLOW_COOKIE: &str = "codetteul_oauth";
const FLOW_SECONDS: u64 = 600;
/// OIDC 로만 만든 계정의 password_hash. argon2 형식이 아니라 비밀번호 로그인이 되지 않는다.
pub const NO_PASSWORD: &str = "!oauth";

#[derive(Deserialize)]
struct Discovery {
    issuer: String,
    authorization_endpoint: String,
    token_endpoint: String,
    jwks_uri: String,
    #[serde(default)]
    userinfo_endpoint: Option<String>,
}

/// 로그인 시작부터 콜백까지 들고 다니는 값 (서명한 쿠키)
#[derive(Serialize, Deserialize)]
struct Flow {
    typ: String,
    state: String,
    nonce: String,
    verifier: String,
    next: String,
    popup: bool,
    exp: u64,
}

fn http() -> &'static reqwest::Client {
    static C: OnceLock<reqwest::Client> = OnceLock::new();
    C.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("HTTP client")
    })
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs()
}

fn random() -> String {
    let mut b = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut b);
    B64.encode(b)
}

/// 인증 서버 설정은 처음 성공했을 때 한 번만 읽는다(실패하면 다음 요청에 다시 읽는다).
async fn discovery(app: &App) -> Result<&'static Discovery, String> {
    static D: OnceCell<Discovery> = OnceCell::const_new();
    let issuer = app.config.auth.oauth.issuer.clone();
    D.get_or_try_init(|| async move {
        let url = format!("{issuer}/.well-known/openid-configuration");
        let d: Discovery = http()
            .get(&url)
            .send()
            .await
            .and_then(|r| r.error_for_status())
            .map_err(|e| format!("{url}: {e}"))?
            .json()
            .await
            .map_err(|e| format!("{url}: {e}"))?;
        if d.issuer.trim_end_matches('/') != issuer {
            return Err(format!("issuer 가 설정과 달라요: {}", d.issuer));
        }
        Ok(d)
    })
    .await
}

/// 로그인 뒤 돌아갈 곳. 이 사이트 안 경로만 받는다.
fn safe_next(s: &str) -> String {
    let ok = s.starts_with('/')
        && !s.starts_with("//")
        && !s.starts_with("/\\")
        && !s.starts_with("/api/")
        && !s.chars().any(|c| c.is_control());
    if ok { s.to_owned() } else { "/".into() }
}

fn redirect_uri(app: &App) -> String {
    format!("{}/api/oauth/callback", app.config.server.public_url)
}

fn flow_cookie(app: &App, value: &str, max_age: u64) -> String {
    let secure = if app.config.server.cookie_secure { "; Secure" } else { "" };
    // 인증 서버에서 돌아오는 요청(다른 사이트에서 온 GET)에도 실려야 하므로 Lax
    format!("{FLOW_COOKIE}={value}; Max-Age={max_age}; Path=/api/oauth; HttpOnly; SameSite=Lax{secure}")
}

#[derive(Deserialize)]
pub struct StartQuery {
    #[serde(default)]
    next: String,
    #[serde(default)]
    popup: Option<String>,
}

pub async fn start(State(app): State<App>, Query(q): Query<StartQuery>) -> Response {
    let o = &app.config.auth.oauth;
    let popup = q.popup.is_some();
    let next = safe_next(&q.next);
    if !o.enabled {
        return page(popup, &next, Err("회사 계정 로그인이 켜져 있지 않아요."), None);
    }
    let d = match discovery(&app).await {
        Ok(d) => d,
        Err(e) => {
            eprintln!("OIDC discovery: {e}");
            return page(popup, &next, Err("인증 서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요."), None);
        }
    };
    let flow = Flow {
        typ: "oauth".into(),
        state: random(),
        nonce: random(),
        verifier: random(),
        next,
        popup,
        exp: now() + FLOW_SECONDS,
    };
    let challenge = B64.encode(Sha256::digest(flow.verifier.as_bytes()));
    let Ok(mut url) = reqwest::Url::parse(&d.authorization_endpoint) else {
        eprintln!("OIDC: authorization_endpoint 가 올바른 주소가 아니에요");
        return page(popup, &flow.next, Err("인증 서버 설정이 올바르지 않아요."), None);
    };
    url.query_pairs_mut()
        .append_pair("response_type", "code")
        .append_pair("client_id", &o.client_id)
        .append_pair("redirect_uri", &redirect_uri(&app))
        .append_pair("scope", &o.scopes)
        .append_pair("state", &flow.state)
        .append_pair("nonce", &flow.nonce)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256");
    let Ok(token) = encode(
        &Header::default(),
        &flow,
        &EncodingKey::from_secret(app.config.auth.jwt_secret.as_bytes()),
    ) else {
        return page(popup, &flow.next, Err("서버에서 처리하지 못했어요."), None);
    };
    let mut res = Code::FOUND.into_response();
    let h = res.headers_mut();
    h.insert(header::LOCATION, HeaderValue::from_str(url.as_str()).unwrap());
    h.insert(header::SET_COOKIE, HeaderValue::from_str(&flow_cookie(&app, &token, FLOW_SECONDS)).unwrap());
    res
}

#[derive(Deserialize)]
pub struct CallbackQuery {
    code: Option<String>,
    state: Option<String>,
    error: Option<String>,
    error_description: Option<String>,
}

fn read_flow(app: &App, h: &HeaderMap) -> Option<Flow> {
    let raw = h
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .find_map(|c| c.trim().strip_prefix("codetteul_oauth="))?;
    let flow = decode::<Flow>(
        raw,
        &DecodingKey::from_secret(app.config.auth.jwt_secret.as_bytes()),
        &Validation::default(),
    )
    .ok()?
    .claims;
    (flow.typ == "oauth").then_some(flow)
}

pub async fn callback(State(app): State<App>, h: HeaderMap, Query(q): Query<CallbackQuery>) -> Response {
    let Some(flow) = read_flow(&app, &h) else {
        return page(false, "/", Err("로그인 요청이 만료됐어요. 다시 시도해 주세요."), Some(flow_cookie(&app, "", 0)));
    };
    let clear = flow_cookie(&app, "", 0);
    let fail = |msg: &'static str| page(flow.popup, &flow.next, Err(msg), Some(clear.clone()));
    if q.state.as_deref() != Some(flow.state.as_str()) {
        return fail("로그인 요청이 올바르지 않아요. 다시 시도해 주세요.");
    }
    if let Some(e) = &q.error {
        eprintln!("OIDC error: {e} {}", q.error_description.as_deref().unwrap_or(""));
        return fail(if e == "access_denied" { "로그인을 취소했어요." } else { "인증 서버가 로그인을 거절했어요." });
    }
    let Some(code) = q.code.as_deref().filter(|c| !c.is_empty()) else {
        return fail("로그인 요청이 올바르지 않아요. 다시 시도해 주세요.");
    };
    match finish(&app, &flow, code).await {
        Ok(user_id) => {
            let ttl = app.config.auth.session_hours * 3600;
            let exp = now() + ttl;
            let sid = app.run(move |db| open_session(db, user_id, exp)).await;
            let token = sid.and_then(|sid| session_token(&app, sid, exp));
            match token {
                Ok(token) => {
                    let mut res = page(flow.popup, &flow.next, Ok(()), Some(clear));
                    res.headers_mut().append(
                        header::SET_COOKIE,
                        HeaderValue::from_str(&app.cookie(&token, ttl)[0].1).unwrap(),
                    );
                    res
                }
                Err(_) => fail("서버에서 처리하지 못했어요."),
            }
        }
        Err(msg) => fail(msg),
    }
}

#[derive(Deserialize)]
struct Tokens {
    id_token: Option<String>,
    access_token: Option<String>,
}

/// RFC 6749 2.3.1: Basic 인증의 id·secret 은 form 인코딩한다.
fn form_encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => out.push(b as char),
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

fn claim(m: &Map<String, Value>, key: &str) -> Option<String> {
    match m.get(key)? {
        Value::String(s) => Some(s.trim().to_owned()).filter(|s| !s.is_empty()),
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
}

/// 토큰 받기 → id_token 확인 → 계정 찾기. 오류 문구는 사용자에게 보이고, 자세한 원인은 서버 로그에 남긴다.
async fn finish(app: &App, flow: &Flow, code: &str) -> Result<i64, &'static str> {
    const BROKEN: &str = "인증 서버와 로그인을 마치지 못했어요. 잠시 후 다시 시도해 주세요.";
    let o = &app.config.auth.oauth;
    let d = discovery(app).await.map_err(|e| {
        eprintln!("OIDC discovery: {e}");
        BROKEN
    })?;
    let redirect = redirect_uri(app);
    let mut form = vec![
        ("grant_type", "authorization_code"),
        ("code", code),
        ("redirect_uri", redirect.as_str()),
        ("code_verifier", flow.verifier.as_str()),
    ];
    let mut req = http().post(&d.token_endpoint).header(header::ACCEPT, "application/json");
    match &o.client_secret {
        Some(secret) => req = req.basic_auth(form_encode(&o.client_id), Some(form_encode(secret))),
        None => form.push(("client_id", o.client_id.as_str())),
    }
    let res = req.form(&form).send().await.map_err(|e| {
        eprintln!("OIDC token: {e}");
        BROKEN
    })?;
    if !res.status().is_success() {
        eprintln!("OIDC token: {} {}", res.status(), res.text().await.unwrap_or_default());
        return Err(BROKEN);
    }
    let tokens: Tokens = res.json().await.map_err(|e| {
        eprintln!("OIDC token body: {e}");
        BROKEN
    })?;
    let id_token = tokens.id_token.ok_or_else(|| {
        eprintln!("OIDC: id_token 이 없어요. scopes 에 openid 가 있는지 확인해 주세요.");
        BROKEN
    })?;

    // id_token 서명 확인 (비대칭 키만. HS* 는 받지 않는다)
    let head = decode_header(&id_token).map_err(|e| {
        eprintln!("OIDC id_token header: {e}");
        BROKEN
    })?;
    if matches!(head.alg, Algorithm::HS256 | Algorithm::HS384 | Algorithm::HS512) {
        eprintln!("OIDC: id_token 서명 방식 {:?} 은 받지 않아요(RS256 등 비대칭 키).", head.alg);
        return Err(BROKEN);
    }
    let jwks: JwkSet = http()
        .get(&d.jwks_uri)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| {
            eprintln!("OIDC jwks: {e}");
            BROKEN
        })?
        .json()
        .await
        .map_err(|e| {
            eprintln!("OIDC jwks body: {e}");
            BROKEN
        })?;
    let jwk = match &head.kid {
        Some(kid) => jwks.find(kid),
        None if jwks.keys.len() == 1 => jwks.keys.first(),
        None => None,
    }
    .ok_or_else(|| {
        eprintln!("OIDC: id_token 의 kid {:?} 에 맞는 키가 jwks 에 없어요.", head.kid);
        BROKEN
    })?;
    let key = DecodingKey::from_jwk(jwk).map_err(|e| {
        eprintln!("OIDC jwk: {e}");
        BROKEN
    })?;
    let mut v = Validation::new(head.alg);
    v.set_audience(&[&o.client_id]);
    v.set_issuer(&[&d.issuer]);
    v.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
    let mut claims = decode::<Map<String, Value>>(&id_token, &key, &v)
        .map_err(|e| {
            eprintln!("OIDC id_token: {e}");
            BROKEN
        })?
        .claims;
    if claim(&claims, "nonce").as_deref() != Some(flow.nonce.as_str()) {
        eprintln!("OIDC: nonce 가 맞지 않아요.");
        return Err(BROKEN);
    }
    let sub = claim(&claims, "sub").ok_or(BROKEN)?;

    // 이름·이메일이 id_token 에 없으면 userinfo 로 채운다(실패해도 로그인은 계속).
    let want = [&o.login_claim, &o.name_claim, &o.email_claim];
    if want.iter().any(|k| !claims.contains_key(k.as_str())) {
        if let (Some(url), Some(at)) = (&d.userinfo_endpoint, &tokens.access_token) {
            let info = async {
                http().get(url).bearer_auth(at).send().await.ok()?.error_for_status().ok()?.json::<Map<String, Value>>().await.ok()
            }
            .await;
            match info {
                Some(info) if claim(&info, "sub").as_deref() == Some(sub.as_str()) => {
                    for (k, val) in info {
                        claims.entry(k).or_insert(val);
                    }
                }
                Some(_) => eprintln!("OIDC userinfo: sub 가 id_token 과 달라 쓰지 않아요."),
                None => eprintln!("OIDC userinfo: 읽지 못했어요(id_token 값만 씀)."),
            }
        }
    }

    let person = Person {
        issuer: d.issuer.clone(),
        login: claim(&claims, &o.login_claim).unwrap_or_else(|| sub.clone()),
        name: claim(&claims, &o.name_claim),
        email: claim(&claims, &o.email_claim)
            .map(|e| e.to_lowercase())
            .filter(|_| claims.get("email_verified") != Some(&Value::Bool(false))),
        sub,
    };
    let (link_by, auto_create) = (o.link_by, o.auto_create);
    app.run(move |db| Ok(link_user(db, person, link_by, auto_create)))
        .await
        .map_err(|_| "서버에서 처리하지 못했어요.")?
}

struct Person {
    issuer: String,
    sub: String,
    login: String,
    name: Option<String>,
    email: Option<String>,
}

/// 인증 서버 아이디를 코드뜰 아이디 규칙([a-z0-9._-]{3,40})에 맞춘다.
fn normalize_login(raw: &str) -> String {
    let base = raw.split('@').next().unwrap_or(raw).to_lowercase();
    let mut s: String = base
        .chars()
        .map(|c| if c.is_ascii_lowercase() || c.is_ascii_digit() || "._-".contains(c) { c } else { '-' })
        .take(40)
        .collect();
    if !s.chars().any(|c| c.is_ascii_alphanumeric()) {
        // 한글 이름처럼 영문·숫자가 하나도 없으면 원래 값에서 짧은 이름을 만든다.
        let h = Sha256::digest(raw.as_bytes());
        s = format!("user-{:02x}{:02x}{:02x}{:02x}", h[0], h[1], h[2], h[3]);
    } else if s.len() < 3 {
        s = format!("user-{s}");
    }
    s
}

fn link_user(db: &mut Connection, p: Person, link_by: LinkBy, auto_create: bool) -> Result<i64, &'static str> {
    const FAIL: &str = "서버에서 처리하지 못했어요.";
    let e = |err: duckdb::Error| {
        let _ = db_error(err);
        FAIL
    };
    let tx = db.transaction().map_err(e)?;
    let found: Option<i64> = tx
        .query_row(
            "SELECT user_id FROM user_identities WHERE issuer=? AND subject=?",
            params![p.issuer, p.sub],
            |r| r.get(0),
        )
        .optional()
        .map_err(e)?;
    let id = match found {
        Some(id) => id,
        None => {
            // 관리자 계정은 자동으로 연결하지 않는다(인증 서버의 같은 이름이 관리자 권한을 얻지 않게).
            let linked: Option<i64> = match (link_by, &p.email) {
                (LinkBy::Login, _) => tx
                    .query_row(
                        "SELECT id FROM users WHERE login_id=? AND NOT is_admin",
                        [normalize_login(&p.login)],
                        |r| r.get(0),
                    )
                    .optional()
                    .map_err(e)?,
                (LinkBy::Email, Some(email)) => tx
                    .query_row("SELECT id FROM users WHERE email=? AND NOT is_admin", [email], |r| r.get(0))
                    .optional()
                    .map_err(e)?,
                _ => None,
            };
            let id = match linked {
                Some(id) => id,
                None if auto_create => create_user(&tx, &p).map_err(e)?,
                None => return Err("코드뜰 계정이 아직 연결되지 않았어요. 관리자에게 계정 연결을 요청해 주세요."),
            };
            tx.execute(
                "INSERT INTO user_identities(issuer, subject, user_id) VALUES (?, ?, ?)",
                params![p.issuer, p.sub, id],
            )
            .map_err(e)?;
            id
        }
    };
    let active: bool = tx
        .query_row("SELECT active FROM users WHERE id=?", [id], |r| r.get(0))
        .optional()
        .map_err(e)?
        .ok_or("코드뜰 계정을 찾을 수 없어요. 관리자에게 문의해 주세요.")?;
    if !active {
        return Err("사용이 중지된 계정이에요. 관리자에게 문의해 주세요.");
    }
    tx.commit().map_err(e)?;
    Ok(id)
}

fn create_user(db: &Connection, p: &Person) -> duckdb::Result<i64> {
    let base = normalize_login(&p.login);
    let name: String = p.name.clone().unwrap_or_else(|| p.login.clone()).chars().take(40).collect();
    // 이미 다른 계정에 있는 이메일은 넣지 않는다(이메일은 계정마다 하나).
    let email = match &p.email {
        Some(m) => {
            let taken: bool = db.query_row("SELECT EXISTS(SELECT 1 FROM users WHERE email=?)", [m], |r| r.get(0))?;
            (!taken).then(|| m.clone())
        }
        None => None,
    };
    for n in 1..=99 {
        let login = if n == 1 {
            base.clone()
        } else {
            let suffix = format!("-{n}");
            format!("{}{suffix}", &base[..base.len().min(40 - suffix.len())])
        };
        let created = db.execute(
            "INSERT INTO users(login_id, display_name, team, is_admin, active, password_hash, email)
             VALUES (?, ?, '', false, true, ?, ?) ON CONFLICT(login_id) DO NOTHING",
            params![login, name, NO_PASSWORD, email],
        )?;
        if created == 1 {
            return db.query_row("SELECT id FROM users WHERE login_id=?", [login], |r| r.get(0));
        }
    }
    Err(duckdb::Error::QueryReturnedNoRows)
}

fn esc(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// 콜백 결과 화면. 팝업이면 원래 창에 알리고 닫는다.
fn page(popup: bool, next: &str, result: Result<(), &str>, cookie: Option<String>) -> Response {
    let ok = result.is_ok();
    let message = match result {
        Ok(()) => "로그인했어요. 잠시만 기다려 주세요…",
        Err(m) => m,
    };
    let data = serde_json::json!({ "ok": ok, "popup": popup, "next": next, "message": message })
        .to_string()
        .replace('<', "\\u003c");
    let link = if ok {
        format!(r#"<a href="{}">계속하기</a>"#, esc(next))
    } else if popup {
        r#"<button type="button" onclick="window.close()">창 닫기</button>"#.into()
    } else {
        format!(r#"<a href="/login" data-next="{}">로그인 화면으로</a>"#, esc(next))
    };
    let html = format!(
        r#"<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>코드뜰 로그인</title>
<style>body{{margin:0;min-height:100vh;display:grid;place-items:center;font-family:Pretendard,system-ui,sans-serif;color:#191f28;background:#f7f8fa}}
main{{max-width:420px;padding:32px;text-align:center;background:#fff;border:1px solid #e5e8eb;border-radius:20px}}
p{{font-size:16px;line-height:1.6}}a,button{{display:inline-block;margin-top:8px;padding:10px 18px;border-radius:10px;border:1px solid #1a7f55;background:#1a7f55;color:#fff;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}}</style>
</head><body><main><p role="{role}">{msg}</p>{link}</main>
<script>(function(){{var r={data};
if(r.popup){{if(window.opener){{try{{window.opener.postMessage({{type:"codetteul-login",ok:r.ok,message:r.message}},location.origin)}}catch(e){{}}}}if(r.ok){{window.close();return}}}}
if(r.ok)location.replace(r.next);}})();</script></body></html>"#,
        role = if ok { "status" } else { "alert" },
        msg = esc(message),
    );
    let mut res = (if ok { Code::OK } else { Code::BAD_REQUEST }, [(header::CONTENT_TYPE, "text/html; charset=utf-8")], html).into_response();
    if let Some(c) = cookie {
        res.headers_mut().append(header::SET_COOKIE, HeaderValue::from_str(&c).unwrap());
    }
    res
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn next_stays_on_site() {
        assert_eq!(safe_next("/works/3?x=1"), "/works/3?x=1");
        for bad in ["https://evil.example", "//evil.example", "/\\evil", "", "/api/oauth/start", "javascript:alert(1)"] {
            assert_eq!(safe_next(bad), "/", "{bad}");
        }
    }

    #[test]
    fn login_follows_codetteul_rules() {
        assert_eq!(normalize_login("Kim.Hanul"), "kim.hanul");
        assert_eq!(normalize_login("hanul@example.com"), "hanul");
        assert!(normalize_login("김하늘").starts_with("user-"));
        assert_eq!(normalize_login("ab"), "user-ab");
        assert_eq!(normalize_login(&"x".repeat(60)).len(), 40);
    }

    #[test]
    fn basic_auth_is_form_encoded() {
        assert_eq!(form_encode("a b+c/=:"), "a+b%2Bc%2F%3D%3A");
    }
}
