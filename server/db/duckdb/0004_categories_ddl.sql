-- =====================================================================
-- 분류(카테고리) — DDL
-- 서버 시작 때마다 실행한다. 이미 있으면 건너뛰므로 여러 번 실행해도 안전하다.
--
-- 구분(division)은 업무용/비업무용 2개로 고정한다(1단계 메뉴).
-- 그 아래 유형(types)은 관리자가 추가, 이름 변경, 순서 변경, 숨김을 한다.
--   * code     : URL(/work/<code>)과 랭킹 범위('type:<code>')에 쓰이므로 만든 뒤 바꾸지 않는다.
--   * division : 만든 뒤 바꾸지 않는다(작업물의 구분과 대표 유형이 어긋나지 않게).
--   * 삭제 대신 active=false 로 숨긴다. 숨긴 유형은 메뉴와 올리기 화면에서 빠지지만
--     이미 그 유형을 단 작업물에는 이름이 그대로 보인다.
--   * 구분마다 보이는 유형이 1개 이상 남아야 한다(서버 검사).
-- =====================================================================

CREATE TABLE IF NOT EXISTS types (
    code     VARCHAR  PRIMARY KEY CHECK (regexp_full_match(code, '[a-z0-9-]+')),
    division VARCHAR  NOT NULL CHECK (division IN ('work', 'nonwork')),
    name     VARCHAR  NOT NULL,
    sort     SMALLINT NOT NULL,
    active   BOOLEAN  NOT NULL DEFAULT true
);

-- active 가 없던 이전 DB 에 칸을 더한다.
ALTER TABLE types ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT true;
