-- =====================================================================
-- 분류(카테고리) — DML: 기본 분류
-- 처음 설치할 때(types 가 비어 있을 때)만 넣는다.
-- 이후 관리자가 바꾼 이름, 순서, 숨김은 서버를 다시 시작해도 덮어쓰지 않는다.
-- Oracle 은 VALUES 목록 표가 없어 UNION ALL 로 쓴다.
-- =====================================================================
INSERT INTO types (code, division, name, sort, active)
SELECT code, division, name, sort, 1
  FROM (SELECT 'automation'    code, 'work'    division, '업무 자동화 툴'  name, 1 sort FROM dual UNION ALL
        SELECT 'module',        'work',    '시스템 모듈',     2 FROM dual UNION ALL
        SELECT 'library',       'work',    '공통 라이브러리', 3 FROM dual UNION ALL
        SELECT 'infra',         'work',    '인프라와 DevOps', 4 FROM dual UNION ALL
        SELECT 'data-ai',       'work',    '데이터와 AI',     5 FROM dual UNION ALL
        SELECT 'docs',          'work',    '문서와 가이드',   6 FROM dual UNION ALL
        SELECT 'work-skill',    'work',    '스킬',            7 FROM dual UNION ALL
        SELECT 'side',          'nonwork', '사이드 프로젝트', 1 FROM dual UNION ALL
        SELECT 'productivity',  'nonwork', '개발 생산성',     2 FROM dual UNION ALL
        SELECT 'study',         'nonwork', '학습과 스터디',   3 FROM dual UNION ALL
        SELECT 'ai-lab',        'nonwork', 'AI 실험',         4 FROM dual UNION ALL
        SELECT 'fun',           'nonwork', '게임과 재미',     5 FROM dual UNION ALL
        SELECT 'nonwork-skill', 'nonwork', '스킬',            6 FROM dual)
 WHERE NOT EXISTS (SELECT 1 FROM types)
/
