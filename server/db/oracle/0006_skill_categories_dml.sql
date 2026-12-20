-- =====================================================================
-- 분류(카테고리) — DML: '스킬' 분류 추가 (업무용, 비업무용)
-- 0005 는 처음 설치할 때만 실행되므로, 이미 쓰던 DB 에는 이 파일이 넣는다.
-- 코드가 이미 있으면 건너뛴다. 새 분류는 각 구분의 맨 끝에 붙는다.
-- =====================================================================
INSERT INTO types (code, division, name, sort, active)
SELECT seed.code, seed.division, seed.name,
       NVL((SELECT MAX(t.sort) FROM types t WHERE t.division = seed.division), 0) + 1,
       1
  FROM (SELECT 'work-skill' code, 'work' division, '스킬' name FROM dual UNION ALL
        SELECT 'nonwork-skill',   'nonwork',       '스킬'      FROM dual) seed
 WHERE NOT EXISTS (SELECT 1 FROM types t WHERE t.code = seed.code)
/
