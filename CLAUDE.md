# 산림생태복원팀 시스템 — Claude 가 일하는 법

요청하는 사람은 개발자가 아닌 사유원 직원이다. **쉬운 한국어로** 답하고, `merge` 같은 말은 「메인에 합침」처럼 풀어 쓴다. 직접 고치고 직접 띄워 확인한 뒤, 확인한 것과 확인하지 못한 것을 나눠 말한다. 사람이 눌러야 하는 일은 누르는 순서대로 한 단계씩 적는다.

## 구조

| | 배포 | 테스트 |
|---|---|---|
| 브랜치 · 화면 | `main` · https://hyunbin5786.github.io/sayuwon-forest/ | `test` · …/sayuwon-forest/test/ |
| 서버 (Cloudflare Worker) | `api` | `api-test` |
| DB (D1 · Variable name `DB`) | `forest` | `forest-test` |

- 화면: `index.html`(메뉴) · `work.html`(근무일정표) · `members.html`(멤버 관리 · 구분 · 근무 기본) + `js/common.js`(공통 `FR`) + `css/tokens.css`(색 · 크기) + `css/app.css`(모양)
- 서버: `cloudflare/worker.js` 한 파일을 두 서버가 같이 쓴다. 표는 서버가 스스로 만든다.
- 메뉴를 하나씩 더해 간다. **로그인은 아직 끔**(사용자가 정함 · 2026-12-22): `worker.js` 와 `js/common.js` 의 `LOGIN = false`. 주소를 아는 누구나 보고 고칠 수 있으므로, 끄고 있는 동안 연락처 · 사번 · 주소처럼 민감한 칸을 더하지 않는다. 켜려면 두 `LOGIN` 을 `true` 로 하고, 멤버 관리에 연락처 · 권한 칸을 더하고, 서버에 `SETUP_KEY` 를 넣어 첫 관리자를 등록한다(코드는 남아 있음).
- 멤버 관리: 표의 칸 하나씩 저장(`memberSet` — 최신 값 위에 그 칸만 얹음). 구분 · 근무유형은 `lists`(근무유형 이름 = 「08:00~18:00」). 한 팀만 쓰므로 팀은 화면에서 없앰(사용자가 정함 · 서버의 `team_id` · `base` 와 자료는 그대로).
- 근무일정표: `work_entries` 한 줄 = 한 사람의 하루(`pos_id` 가 비면 휴무). 있는 달을 다시 채울 때 지난 날은 고치지 않는다. 확정한 달은 사유(`reason`)가 있어야 고쳐진다.
- 사유원 운영 시스템(`sayuwon-sales`)과는 다른 저장소 · 다른 Cloudflare 계정이다. 그쪽은 고치지 않는다.

## 일하는 순서

1. **시작**: `git fetch` → `git checkout test` → `git merge --ff-only origin/test` → `tools\check.ps1`. 「먼저 할 일」이 나오면 쉬운 말로 알린다.
2. **고치기는 `test` 에서만.** `main` 에서 직접 고치지 않는다.
3. **확인**: 로컬 서버(`tools\serve.ps1`)를 띄워 `http://localhost:8787/?mock=1`(가짜 DB)에서 고친 동작 · 콘솔 오류 · 휴대폰 폭(320 · 375)을 본다. 바뀐 화면은 캡처해 보인다.
4. CSS · JS 를 고쳤으면 `tools\bump.ps1`. 화면이나 쓰는 법이 바뀌었으면 `README.md` 도.
5. `tools\check.ps1` 로 공개하면 안 되는 것이 없는지 본 뒤, 고친 파일만 이름으로 지정해 저장(커밋)하고 `git push origin test`. 테스트 사이트에 새 `?v=` 가 뜬 것까지 확인한다.
6. **「푸시」 라고 할 때만 `main` 으로**: 서버 코드가 바뀌었으면 배포 서버 먼저(아래) → `git checkout main` → `git merge --ff-only origin/main` → `git merge test` → `git push origin main` → `git checkout test`. 강제로 올리기(`--force`)는 하지 않는다.

## 서버 코드를 고쳤을 때 — 늘 화면보다 서버 먼저

1. `worker.js` 맨 위의 `api` 번호를 하나 올리고 가짜 DB 로 확인한다.
2. `tools\deploy.ps1 -Test` → 테스트 사이트에서 확인. 배포 서버는 「푸시」 때 `tools\deploy.ps1 -Prod`.
3. 새 서버 코드는 예전 화면과도 함께 돌아가야 한다(직원 브라우저에는 예전 화면이 남아 있을 수 있음).
4. 열쇠 파일이 없으면 사람이 Cloudflare 에 붙여 넣는다: 그 서버 › Settings › Bindings 에서 `DB` 가 `forest`(배포) · `forest-test`(테스트)인지 **먼저 보고** › Edit code › 전체 지우고 붙여넣기 › Deploy.

## DB 안전 규칙

1. 배포 DB(`forest`)를 직접 고치거나 지우지 않는다. Cloudflare Console 에서 `UPDATE` · `DELETE` · `DROP` 을 돌리게 하지 않는다. 꼭 필요하면 백업 → 테스트 DB 에서 먼저 → 사람의 허락.
2. 삭제는 줄을 지우지 않고 `deleted` 에 일시를 적는다. 이미 있는 표에 칸을 더할 때는 `SCHEMA` 와 `ADDED` 두 곳에 적는다. 표 · 칸은 더하기만 하고 이름을 바꾸거나 없애지 않는다.
3. 복사는 배포 → 테스트 한 방향만(`tools\db-to-test.ps1`). 테스트 DB 의 시험 자료가 모두 사라지므로 먼저 알린다.
4. 배포 서버(`api`)에 `TEST_SYNC_KEY` 를 절대 넣지 않는다.
5. 서버 주소를 열었을 때 `dbMatch` 가 `false` 면 DB 가 바뀌어 연결된 것이다. 서버가 모든 요청을 거절한다(`wrong_db`). Bindings 를 바로잡게 하고 DB 안의 표시(`meta` 표 `db_role`)는 고치지 않는다.
6. 자료를 한꺼번에 바꾸는 일 전에는 `tools\backup.ps1` 로 백업한다.

## 공개 저장소 규칙

- 누구나 볼 수 있다. 직원 이름 · 연락처 · 메일 · 자료 · 열쇠를 코드 · 문서 · 저장(커밋) 글 · 캡처에 넣지 않는다. 시험용은 「시험직원」 · `010-0000-0002` 처럼.
- `tools\cf-deploy.json` · `my-login.json` · `test-sync-key.txt` 는 사람이 메모장으로 적는다. 열어 보거나 값을 말하게 하지 않는다.
- git 메일은 이 저장소에만 `…@users.noreply.github.com` 으로 정한다(`--global` 금지).

## 화면 규칙

- 휴대폰에서 가로로 밀리지 않게. 화면에 동작을 풀이하는 설명 글을 붙이지 않는다.
- 색 · 글자 크기는 `css/tokens.css` 에만 두고 이름으로 쓴다. 화면 조각은 `FR.el` · `FR.form` · `FR.dialog` 로 만들고 `innerHTML` 을 쓰지 않는다.
- 브라우저 저장소는 사유원의 다른 사이트와 함께 쓰인다. `localStorage` · `sessionStorage` 를 직접 쓰지 않고 `FR.store` 로만(이름 앞에 `forest:사이트:` 가 붙음). 가짜 DB 는 `localhost` 에서만.

## 새 업무를 더할 때

1. 표: `worker.js` 의 `SCHEMA` 와 `schema.sql` 에 똑같이, 그리고 `COPY`(백업 · 복사할 표)에. `deleted` 칸을 둔다.
2. 동작: `worker.js` 의 `ADMIN` 에(로그인을 끈 동안은 `ADMIN` 목록이 모두에게 열림). 나중에 로그인을 켜면 직원도 쓰는 동작은 `MEMBER` 로 옮긴다. `OPEN` 에는 더하지 않는다.
3. 화면: `이름.html` + `js/이름.js` 를 만들고 `js/common.js` 의 `MENU` 에 한 줄.
