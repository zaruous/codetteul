-- =====================================================================
-- 분류(카테고리) — DML: 기본 분류
-- 처음 설치할 때(types 가 비어 있을 때)만 넣는다.
-- 이후 관리자가 바꾼 이름, 순서, 숨김은 서버를 다시 시작해도 덮어쓰지 않는다.
-- MySQL 8.0.19+: VALUES 목록 표는 VALUES ROW(...) 로 쓴다.
-- =====================================================================

INSERT INTO types (code, division, name, sort, active)
SELECT code, division, name, sort, true
FROM (VALUES
    ROW('automation',   'work',    '업무 자동화 툴',   1),
    ROW('module',       'work',    '시스템 모듈',      2),
    ROW('library',      'work',    '공통 라이브러리',  3),
    ROW('infra',        'work',    '인프라와 DevOps',  4),
    ROW('data-ai',      'work',    '데이터와 AI',      5),
    ROW('docs',         'work',    '문서와 가이드',    6),
    ROW('work-skill',   'work',    '스킬',             7),
    ROW('side',         'nonwork', '사이드 프로젝트',  1),
    ROW('productivity', 'nonwork', '개발 생산성',      2),
    ROW('study',        'nonwork', '학습과 스터디',    3),
    ROW('ai-lab',       'nonwork', 'AI 실험',          4),
    ROW('fun',          'nonwork', '게임과 재미',      5),
    ROW('nonwork-skill','nonwork', '스킬',             6)
) AS seed(code, division, name, sort)
WHERE NOT EXISTS (SELECT 1 FROM types);
