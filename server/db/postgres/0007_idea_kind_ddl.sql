-- 아이디어 종류 — DDL. propose = 제안해요, request = 찾아요. 이미 있던 아이디어는 '제안해요'.
ALTER TABLE ideas ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'propose'
    CHECK (kind IN ('propose', 'request'));
