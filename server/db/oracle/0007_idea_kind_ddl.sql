-- 아이디어 종류 — DDL. propose = 제안해요, request = 찾아요. 이미 있던 아이디어는 '제안해요'.
BEGIN
    EXECUTE IMMEDIATE q'[ALTER TABLE ideas ADD (kind VARCHAR2(10) DEFAULT 'propose' NOT NULL
                          CHECK (kind IN ('propose', 'request')))]';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -1430 THEN RAISE; END IF;
END;
/
