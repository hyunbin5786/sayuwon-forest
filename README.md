# 산림생태복원팀 시스템

| | 주소 |
|---|---|
| 배포 사이트 (실제로 쓰는 곳) | https://hyunbin5786.github.io/sayuwon-forest/ |
| 테스트 사이트 (주황색 · 시험하는 곳) | https://hyunbin5786.github.io/sayuwon-forest/test/ |

이름과 연락처로 로그인합니다. 로그인은 24시간 이어집니다. 두 사이트의 자료는 서로 다른 DB 에 따로 있습니다.

## 화면

| 화면 | 누가 | 하는 일 |
|---|---|---|
| 첫 화면 | 모두 | 로그인 · 메뉴 |
| 멤버 관리 | 관리자 | 멤버 추가 · 수정 · 빼기 |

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
4. **첫 관리자 등록**: Cloudflare › `api` › Settings › Variables and Secrets › Add › Type = Secret, 이름 `SETUP_KEY`, 값은 직접 정한 12자 이상 › Deploy. 배포 사이트의 로그인 화면에 나타나는 「첫 관리자 등록」 에서 같은 값과 내 이름 · 연락처를 적습니다. 등록한 뒤 `SETUP_KEY` 는 지웁니다.
5. **백업**: 메모장으로 `tools\my-login.json` 에 관리자의 이름 · 연락처를 적고, Claude 에게 「백업 걸어 줘」.
6. **테스트 DB**: Claude 에게 「테스트 열쇠 복사해 줘」 라고 한 뒤, Cloudflare › **`api-test`** › Settings › Variables and Secrets › Add › Type = Secret, 이름 `TEST_SYNC_KEY` 에 붙여 넣고 Deploy. 이름 끝에 `-test` 가 없는 `api` 에는 넣지 않습니다. 그 뒤 「테스트 DB 를 배포와 똑같이 맞춰 줘」.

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
