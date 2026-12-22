# 산림생태복원팀 시스템

| | 주소 |
|---|---|
| 배포 사이트 (실제로 쓰는 곳) | https://hyunbin5786.github.io/sayuwon-forest/ |
| 테스트 사이트 (빨간 테두리 · 시험하는 곳) | https://hyunbin5786.github.io/sayuwon-forest/test/ |

두 사이트의 자료는 서로 다른 DB 에 따로 있습니다.

**아직 로그인이 없습니다.** 주소를 아는 사람은 누구나 이름과 근무표를 보고 고칠 수 있습니다. 연락처 · 사번 같은 것은 넣는 칸이 없습니다.

## 화면

| 화면 | 하는 일 |
|---|---|
| 첫 화면 | 메뉴 |
| 근무일정표 | 달마다 근무표 만들기 · 이름표를 끌어 옮기기 · 휴가 · 확정 · 월 집계 · 수정 기록 |
| 멤버 관리 | 멤버 · 팀 · 구분 · 근무 기본(구분 · 출퇴근 시각 · 근무 요일 · 공휴일 · 유효기간) |

### 근무일정표 쓰는 순서

1. **멤버 관리**에서 「구분」(근무 자리)과 「팀」을 정하고 멤버를 추가합니다. 구분을 고르지 않은 멤버는 근무표에 나오지 않습니다.
2. **근무일정표**에서 「근무표 만들기」를 누르면 그 달이 근무 기본대로 채워집니다. 날짜가 해마다 같은 공휴일은 저절로 들어가고, 설 · 추석 · 부처님오신날 · 대체공휴일은 날짜를 눌러 적습니다.
3. 고치기: 이름표를 다른 구분 · 다른 날로 끌거나, 눌러서 휴가 · 시각을 적습니다. 휴무 줄로 끌면 휴무입니다. 휴대폰은 달력에서 날을 고르고 이름을 누릅니다.
4. 「확정」한 뒤에는 고칠 때마다 사유를 고릅니다. 누구나 「확정 취소」할 수 있습니다.
5. 멤버의 근무 기본을 바꿔도 이미 만든 근무표는 그대로입니다. 「다시 채우기」를 누르면 오늘부터 그 달 끝까지 새 기본대로 바뀝니다(휴가는 그대로, 손으로 옮긴 것은 바뀜). 새로 추가한 멤버는 「새 멤버 채우기」로 넣습니다.

## Claude 에게 이렇게 말하면 됩니다

Claude Code 에서 이 폴더를 열고 말합니다.

- 「○○ 화면을 만들어 줘」 「○○를 바꿔 줘」 → 테스트 사이트에 올라갑니다.
- 「푸시」 → 테스트 사이트에서 확인한 것을 배포 사이트에 올립니다.
- 「지금 상태 어때?」 → 서버 · DB · 백업을 점검합니다.
- 「백업 걸어 줘」 → 이 PC 가 매주 배포 DB 를 내려받게 합니다.
- 「테스트 DB 를 배포와 똑같이 맞춰 줘」 → 배포 자료를 테스트로 복사합니다. 테스트에 넣어 둔 자료는 사라집니다.

## 처음 한 번 하는 일

1. **사이트 켜기**: GitHub 저장소 › Settings › Pages › Source = GitHub Actions. 그다음 Actions › 사이트 배포 › Run workflow.
2. **DB 연결 보기**: Cloudflare › Workers & Pages › 서버 › Settings › Bindings 에서 `DB` 가 `api` 는 `forest`, `api-test` 는 `forest-test` 인지 봅니다.
3. **서버 올리기 열쇠**: Cloudflare › 오른쪽 위 사람 아이콘 › My Profile › API Tokens › Create Token › Create Custom Token. 권한은 Account · Workers Scripts · Edit 와 Account · D1 · Read, Account Resources 는 산림팀 계정만. 나온 값과 계정 번호(Account ID)를 메모장으로 `tools\cf-deploy.json` 에 적습니다. 그 뒤 Claude 에게 「서버 올려 줘」.
4. **백업**: Claude 에게 「백업 걸어 줘」.
5. **테스트 DB**: Claude 에게 「테스트 열쇠 복사해 줘」 라고 한 뒤, Cloudflare › **`api-test`** › Settings › Variables and Secrets › Add › Type = Secret, 이름 `TEST_SYNC_KEY` 에 붙여 넣고 Deploy. 이름 끝에 `-test` 가 없는 `api` 에는 넣지 않습니다. 그 뒤 「테스트 DB 를 배포와 똑같이 맞춰 줘」.

열쇠 값과 연락처는 Claude 와의 대화에 적지 않습니다. 이 저장소는 누구나 볼 수 있습니다.

## 도구

모두 `powershell -ExecutionPolicy Bypass -File tools\이름.ps1` 로 실행합니다. 보통은 Claude 가 돌립니다.

| 도구 | 하는 일 |
|---|---|
| `check` | 지금 상태 점검 (아무것도 바꾸지 않음) |
| `serve` | 이 컴퓨터에서 화면 띄우기 |
| `deploy` | 서버 코드 올리기 (`-Test` · `-Prod`) |
| `backup` | 배포 DB 백업 (`-Setup` 매주 자동 · `-Status`) |
| `db-to-test` | 배포 DB → 테스트 DB 복사 |
| `bump` | 화면 파일의 `?v=` 값 바꾸기 |
