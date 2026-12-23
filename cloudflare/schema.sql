-- 산림생태복원팀 시스템 · DB 표 (Cloudflare D1 = SQLite)
-- 보통은 실행하지 않아도 된다: 서버(cloudflare/worker.js 의 SCHEMA)가 없는 표를 스스로 만든다.
-- 표를 바꾸면 두 곳을 똑같이 고친다 (tools\check.ps1 이 견줌). 여러 번 실행해도 자료는 지워지지 않는다.

-- 서버 표시: db_role = prod(배포 DB) 또는 test(테스트 DB)
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);

-- 멤버. 로그인 = 이름 + 연락처(숫자만). 빼면 줄은 남고 deleted 에 일시
CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member', added TEXT NOT NULL DEFAULT '', added_by TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', deleted_by TEXT NOT NULL DEFAULT '');

-- 같은 이름 + 연락처는 한 번만 (뺀 사람은 빼고 봄)
CREATE UNIQUE INDEX IF NOT EXISTS members_login ON members (name, phone) WHERE deleted = '';

-- 관리자 계정 (하나 · 직원이 아니라서 근무표와 담당 고르기에 나오지 않음). pass = 비밀번호를 알아볼 수 없게 바꾼 값
CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, pass TEXT NOT NULL, added TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL DEFAULT '');

-- 로그인 기록. 열쇠 자체가 아니라 알아볼 수 없게 바꾼 값(hash)만
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, created TEXT NOT NULL, expires TEXT NOT NULL, ended TEXT NOT NULL DEFAULT '');

CREATE INDEX IF NOT EXISTS sessions_member ON sessions (member_id);

-- 틀린 로그인 횟수
CREATE TABLE IF NOT EXISTS attempts (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until TEXT NOT NULL);

-- 팀(kind = team) · 근무 구분(pos) · 근무 시간(type · 이름 = 출근~퇴근) 목록. base = 팀의 기본 값(JSON)
CREATE TABLE IF NOT EXISTS lists (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, ord INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', base TEXT NOT NULL DEFAULT '');

-- 멤버의 근무 기본: 팀 · 구분(지금은 쓰지 않음) · 출퇴근 시각 · 근무 요일(0=일 … 6=토) · 공휴일 근무 · 유효기간(지금은 쓰지 않음) · 직책(비면 팀원)
CREATE TABLE IF NOT EXISTS member_info (member_id TEXT PRIMARY KEY, team_id TEXT NOT NULL DEFAULT '', pos_id TEXT NOT NULL DEFAULT '', t_in TEXT NOT NULL DEFAULT '', t_out TEXT NOT NULL DEFAULT '', days TEXT NOT NULL DEFAULT '', hol_work INTEGER NOT NULL DEFAULT 0, until TEXT NOT NULL DEFAULT '', job TEXT NOT NULL DEFAULT '');

-- 근무표를 만든 달 · 확정한 일시 (예전 기록 · 지금은 쓰지 않음)
CREATE TABLE IF NOT EXISTS work_months (ym TEXT PRIMARY KEY, made TEXT NOT NULL, fixed TEXT NOT NULL DEFAULT '', fixed_by TEXT NOT NULL DEFAULT '');

-- 날 이름 · 공휴일
CREATE TABLE IF NOT EXISTS work_days (day TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', hol INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL DEFAULT '');

-- 사람이 고친 하루. pos_id 가 비면 휴무 · leave = 휴가 종류 · auto = 1 이면 쓰지 않고 등록된 대로
CREATE TABLE IF NOT EXISTS work_entries (day TEXT NOT NULL, member_id TEXT NOT NULL, pos_id TEXT NOT NULL DEFAULT '', t_in TEXT NOT NULL DEFAULT '', t_out TEXT NOT NULL DEFAULT '', leave TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '', auto INTEGER NOT NULL DEFAULT 0, extra INTEGER NOT NULL DEFAULT 0, memo TEXT NOT NULL DEFAULT '', PRIMARY KEY (day, member_id));

-- 등록된 값의 이력: 그 날(day)부터 쓰는 값. id = 멤버 또는 'pos'(저절로 들어갈 구분)
CREATE TABLE IF NOT EXISTS work_rules (id TEXT NOT NULL, day TEXT NOT NULL, t_in TEXT NOT NULL DEFAULT '', t_out TEXT NOT NULL DEFAULT '', days TEXT NOT NULL DEFAULT '', hol_work INTEGER NOT NULL DEFAULT 0, pos_id TEXT NOT NULL DEFAULT '', PRIMARY KEY (id, day));

-- 근무표 수정 기록
CREATE TABLE IF NOT EXISTS work_log (id TEXT PRIMARY KEY, ym TEXT NOT NULL, at TEXT NOT NULL, who TEXT NOT NULL DEFAULT '', what TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '');

CREATE INDEX IF NOT EXISTS work_log_ym ON work_log (ym, at);

-- 할 일. due = 마감일(반복이면 이 날부터) · repeat = 반복('' · d · w135 · m31) · made_by = 만든 멤버
CREATE TABLE IF NOT EXISTS todos (id TEXT PRIMARY KEY, name TEXT NOT NULL, memo TEXT NOT NULL DEFAULT '', due TEXT NOT NULL DEFAULT '', repeat TEXT NOT NULL DEFAULT '', made TEXT NOT NULL, made_by TEXT NOT NULL, updated TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', deleted_by TEXT NOT NULL DEFAULT '');

CREATE INDEX IF NOT EXISTS todos_made ON todos (made_by);

-- 할 일의 담당. list_id(구분) · ord(끈 순서)는 그 사람만의 것
CREATE TABLE IF NOT EXISTS todo_people (todo_id TEXT NOT NULL, member_id TEXT NOT NULL, list_id TEXT NOT NULL DEFAULT '', ord INTEGER NOT NULL DEFAULT 0, added TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', PRIMARY KEY (todo_id, member_id));

CREATE INDEX IF NOT EXISTS todo_people_member ON todo_people (member_id);

-- 세부 할 일. done = 체크한 날짜 (반복이 아니면 x)
CREATE TABLE IF NOT EXISTS todo_subs (id TEXT PRIMARY KEY, todo_id TEXT NOT NULL, name TEXT NOT NULL, done TEXT NOT NULL DEFAULT '', done_by TEXT NOT NULL DEFAULT '', made TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '');

CREATE INDEX IF NOT EXISTS todo_subs_todo ON todo_subs (todo_id);

-- 끝낸 기록. day = 반복의 그 날짜 (반복이 아니면 빈칸) · undone = 되돌린 일시
CREATE TABLE IF NOT EXISTS todo_done (id TEXT PRIMARY KEY, todo_id TEXT NOT NULL, day TEXT NOT NULL DEFAULT '', at TEXT NOT NULL, by_id TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', undone TEXT NOT NULL DEFAULT '');

CREATE UNIQUE INDEX IF NOT EXISTS todo_done_once ON todo_done (todo_id, day) WHERE undone = '';

-- 할 일 구분 (사람마다 따로)
CREATE TABLE IF NOT EXISTS todo_lists (id TEXT PRIMARY KEY, member_id TEXT NOT NULL, name TEXT NOT NULL, ord INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '');

CREATE INDEX IF NOT EXISTS todo_lists_member ON todo_lists (member_id);
