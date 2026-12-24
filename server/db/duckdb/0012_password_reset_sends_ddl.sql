-- 비밀번호 찾기 인증번호 발송 기록 (DDL)
--
-- 규칙
--   한 계정에 최근 24시간 동안 10번까지만 보낸다(서버 mail::reset_quota).
--   email_codes 는 이메일당 한 줄이고 만료·재발송·사용 때 지워져 횟수를 셀 수 없으므로 따로 둔다.
--   서버를 재시작해도 횟수가 남도록 TEMP 가 아닌 일반 표다. 24시간 지난 행은 서버가 지운다.
--   이메일이 바뀌어도 횟수가 이어지도록 계정(user_id)으로 센다.

CREATE TABLE IF NOT EXISTS password_reset_sends (
    user_id BIGINT    NOT NULL,                      -- users.id
    sent_at TIMESTAMP NOT NULL DEFAULT current_timestamp
);
CREATE INDEX IF NOT EXISTS password_reset_sends_user ON password_reset_sends(user_id, sent_at);
