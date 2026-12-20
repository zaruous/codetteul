-- 아이디어 종류 — DDL. propose = 제안해요, request = 찾아요. 이미 있던 아이디어는 '제안해요'.
ALTER TABLE ideas ADD COLUMN kind VARCHAR(10) NOT NULL DEFAULT 'propose'
    CHECK (kind IN ('propose', 'request'));
