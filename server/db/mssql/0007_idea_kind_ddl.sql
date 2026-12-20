-- 아이디어 종류 — DDL. propose = 제안해요, request = 찾아요. 이미 있던 아이디어는 '제안해요'.
IF COL_LENGTH('ideas', 'kind') IS NULL
    ALTER TABLE ideas ADD kind VARCHAR(10) NOT NULL
        CONSTRAINT df_ideas_kind DEFAULT 'propose'
        CONSTRAINT ck_ideas_kind CHECK (kind IN ('propose', 'request'));
GO
