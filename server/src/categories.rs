//! 분류(카테고리) 관리. 규칙은 db/duckdb/0004_categories_ddl.sql 머리말 참고.
use crate::{App, Code, Connection, Json, Result, State, current, db_error};
use axum::{extract::Path, http::HeaderMap};
use duckdb::{OptionalExt, params};
use serde::{Deserialize, Serialize};

#[derive(Serialize)]
pub struct Category {
    code: String,
    division: String,
    name: String,
    active: bool,
}

fn not_found() -> crate::Error {
    (Code::NOT_FOUND, "분류를 찾을 수 없어요.")
}

fn check_division(division: &str) -> Result<()> {
    match division {
        "work" | "nonwork" => Ok(()),
        _ => Err((Code::BAD_REQUEST, "구분은 업무용 또는 비업무용이어야 해요.")),
    }
}

fn check_code(code: &str) -> Result<()> {
    let ok = (2..=30).contains(&code.len())
        && code.split('-').all(|part| {
            !part.is_empty() && part.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        });
    if !ok {
        return Err((
            Code::BAD_REQUEST,
            "코드는 영문 소문자, 숫자, 하이픈(-)으로 2~30자까지 입력해 주세요. 하이픈은 앞뒤나 연달아 쓸 수 없어요.",
        ));
    }
    Ok(())
}

/// 이름을 다듬고 같은 구분 안에서 겹치지 않는지 확인한다.
fn check_name(db: &Connection, division: &str, name: &str, except: &str) -> Result<String> {
    let name = name.trim().to_owned();
    if !(1..=20).contains(&name.chars().count()) {
        return Err((Code::BAD_REQUEST, "이름은 1~20자로 입력해 주세요."));
    }
    let taken: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM types WHERE division=? AND lower(name)=lower(?) AND code<>?)",
            params![division, name, except],
            |r| r.get(0),
        )
        .map_err(db_error)?;
    if taken {
        return Err((Code::CONFLICT, "같은 구분에 이미 있는 이름이에요."));
    }
    Ok(name)
}

fn all(db: &Connection) -> Result<Vec<Category>> {
    let mut stmt = db
        .prepare(
            "SELECT code, division, name, active FROM types
             ORDER BY division = 'nonwork', sort, code",
        )
        .map_err(db_error)?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Category {
                code: r.get(0)?,
                division: r.get(1)?,
                name: r.get(2)?,
                active: r.get(3)?,
            })
        })
        .map_err(db_error)?;
    rows.collect::<duckdb::Result<Vec<_>>>().map_err(db_error)
}

/// 로그인한 누구나: 숨긴 분류도 함께 준다(기존 작업물의 이름 표시용).
pub async fn list(State(app): State<App>, h: HeaderMap) -> Result<Json<Vec<Category>>> {
    let sid = app.session(&h)?;
    app.run(move |db| {
        current(db, &sid, false)?;
        all(db).map(Json)
    })
    .await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct New {
    code: String,
    division: String,
    name: String,
}

pub async fn create(
    State(app): State<App>,
    h: HeaderMap,
    Json(input): Json<New>,
) -> Result<Json<Vec<Category>>> {
    let sid = app.session(&h)?;
    app.run(move |db| {
        current(db, &sid, true)?;
        let code = input.code.trim().to_owned();
        check_division(&input.division)?;
        check_code(&code)?;
        let tx = db.transaction().map_err(db_error)?;
        let name = check_name(&tx, &input.division, &input.name, &code)?;
        let created = tx
            .execute(
                "INSERT INTO types (code, division, name, sort, active)
                 SELECT ?, ?, ?, coalesce(max(sort), 0) + 1, true FROM types WHERE division = ?
                 ON CONFLICT (code) DO NOTHING",
                params![code, input.division, name, input.division],
            )
            .map_err(db_error)?;
        if created == 0 {
            return Err((Code::CONFLICT, "이미 사용 중인 코드예요."));
        }
        tx.commit().map_err(db_error)?;
        all(db).map(Json)
    })
    .await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Change {
    name: String,
    active: bool,
}

pub async fn edit(
    State(app): State<App>,
    Path(code): Path<String>,
    h: HeaderMap,
    Json(input): Json<Change>,
) -> Result<Json<Vec<Category>>> {
    let sid = app.session(&h)?;
    app.run(move |db| {
        current(db, &sid, true)?;
        let tx = db.transaction().map_err(db_error)?;
        let division: String = tx
            .query_row("SELECT division FROM types WHERE code=?", [&code], |r| r.get(0))
            .optional()
            .map_err(db_error)?
            .ok_or_else(not_found)?;
        let name = check_name(&tx, &division, &input.name, &code)?;
        if !input.active {
            let others: i64 = tx
                .query_row(
                    "SELECT count(*) FROM types WHERE division=? AND active AND code<>?",
                    params![division, code],
                    |r| r.get(0),
                )
                .map_err(db_error)?;
            if others == 0 {
                return Err((Code::BAD_REQUEST, "구분마다 보이는 분류가 하나 이상 있어야 해요."));
            }
        }
        tx.execute(
            "UPDATE types SET name=?, active=? WHERE code=?",
            params![name, input.active, code],
        )
        .map_err(db_error)?;
        tx.commit().map_err(db_error)?;
        all(db).map(Json)
    })
    .await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Order {
    division: String,
    codes: Vec<String>,
}

/// 한 구분의 전체 순서를 통째로 받는다. 빠지거나 남는 코드가 있으면 거절한다.
pub async fn reorder(
    State(app): State<App>,
    h: HeaderMap,
    Json(input): Json<Order>,
) -> Result<Json<Vec<Category>>> {
    let sid = app.session(&h)?;
    app.run(move |db| {
        current(db, &sid, true)?;
        check_division(&input.division)?;
        let tx = db.transaction().map_err(db_error)?;
        let mut stored: Vec<String> = {
            let mut stmt = tx
                .prepare("SELECT code FROM types WHERE division=?")
                .map_err(db_error)?;
            let rows = stmt
                .query_map([&input.division], |r| r.get(0))
                .map_err(db_error)?;
            rows.collect::<duckdb::Result<_>>().map_err(db_error)?
        };
        let mut given = input.codes.clone();
        stored.sort();
        given.sort();
        if stored != given {
            return Err((
                Code::CONFLICT,
                "분류 목록이 바뀌었어요. 새로고침한 뒤 다시 시도해 주세요.",
            ));
        }
        for (i, code) in input.codes.iter().enumerate() {
            tx.execute(
                "UPDATE types SET sort=? WHERE code=?",
                params![i as i16 + 1, code],
            )
            .map_err(db_error)?;
        }
        tx.commit().map_err(db_error)?;
        all(db).map(Json)
    })
    .await
}
