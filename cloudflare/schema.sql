-- 산림생태복원팀 시스템 · DB 표 (Cloudflare D1 = SQLite)
-- 보통은 실행하지 않아도 된다: 서버(cloudflare/worker.js 의 SCHEMA)가 없는 표를 스스로 만든다.
-- 표를 바꾸면 두 곳을 똑같이 고친다 (tools\check.ps1 이 견줌). 여러 번 실행해도 자료는 지워지지 않는다.

-- 서버 표시: db_role = prod(배포 DB) 또는 test(테스트 DB)
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);

-- 멤버. 로그인 = 이름 + 연락처(숫자만). 빼면 줄은 남고 deleted 에 일시
CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member', added TEXT NOT NULL DEFAULT '', added_by TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', deleted_by TEXT NOT NULL DEFAULT '');

-- 같은 이름 + 연락처는 한 번만 (뺀 사람은 빼고 봄)
CREATE UNIQUE INDEX IF NOT EXISTS members_login ON members (name, phone) WHERE deleted = '';

-- 로그인 기록. 열쇠 자체가 아니라 알아볼 수 없게 바꾼 값(hash)만
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, created TEXT NOT NULL, expires TEXT NOT NULL, ended TEXT NOT NULL DEFAULT '');

CREATE INDEX IF NOT EXISTS sessions_member ON sessions (member_id);

-- 틀린 로그인 횟수
CREATE TABLE IF NOT EXISTS attempts (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until TEXT NOT NULL);
