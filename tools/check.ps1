# 지금 상태 점검 (아무것도 바꾸지 않음). 일을 시작할 때 · 올리기 전에 돌림
#   powershell -ExecutionPolicy Bypass -File tools\check.ps1
# 종료 코드: 0 = 좋음 · 3 = 먼저 할 일이 있음
. "$PSScriptRoot\common.ps1"
$todo = New-Object Collections.Generic.List[string]
function Row([string]$name, [bool]$ok, [string]$text, [string]$do) { '{0}  {1} : {2}' -f $(if ($ok) { '[ 좋음 ]' } else { '[ 할 일 ]' }), $name, $text; if (-not $ok -and $do) { $todo.Add($do) } }
"산림생태복원팀 시스템 · 상태 점검 ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))"; ''

# ---- 코드
$branch = [string](git -C $Repo branch --show-current)
Row '브랜치' ($branch -eq 'test') $branch '개발은 test 에서 합니다:  git checkout test'
$mail = [string](git -C $Repo config --local user.email)
Row '저장에 남을 메일' ($mail -like '*@users.noreply.github.com') $(if ($mail) { '정해져 있음' } else { '이 저장소에 정해지지 않음' }) '이 저장소에만 공개용 메일(…@users.noreply.github.com)을 정합니다 (--global 은 쓰지 않음).'
$dirty = @(git -C $Repo status --porcelain).Count; "[ 참고 ]  저장 안 한 수정 : $dirty 개"
$ErrorActionPreference = 'Continue'; git -C $Repo fetch --quiet origin 2>$null; $ErrorActionPreference = 'Stop'
if (git -C $Repo branch -r --list origin/test) {
  $behind = [int](git -C $Repo rev-list --count 'HEAD..origin/test'); Row '최신 코드' ($behind -eq 0) "GitHub 의 test 보다 $behind 건 뒤" 'GitHub 의 최신 코드를 받습니다:  git pull --ff-only origin test'
  "[ 참고 ]  main 에 아직 안 간 것 : $([int](git -C $Repo rev-list --count 'origin/main..origin/test')) 건"
}

# ---- 공개 저장소에 올리면 안 되는 것 (올라간 파일 + 올라갈 파일). 시험용 번호 010-0000-… 은 됨
$files = @(git -C $Repo -c core.quotepath=off ls-files --cached --others --exclude-standard) | Where-Object { Test-Path -LiteralPath (Join-Path $Repo $_) -PathType Leaf }
$leak = @()
foreach ($f in $files) {
  if ($f -match '(cf-deploy\.json|my-login\.json|-key\.txt|\.env|forest-backup-)') { $leak += "$f (올리면 안 되는 파일)"; continue }
  if ($f -match '\.(png|jpg|jpeg|ico|pdf)$') { continue }
  $t = [IO.File]::ReadAllText((Join-Path $Repo $f), $Utf8)
  if ($t -match '01[016789][-. ]?(?!0000)\d{3,4}[-. ]?\d{4}(?!\d)') { $leak += "$f (전화번호 같은 글자)" }
  if ([regex]::Matches($t, '[\w.+-]+@[\w-]+\.[\w.]+') | Where-Object { $_.Value -notlike '*@users.noreply.github.com' }) { $leak += "$f (메일 주소 같은 글자)" }
  if ($t -match '(?i)["'']?(token|secret|password|accountId)["'']?\s*[:=]\s*["''][\w-]{20,}["'']' -or $t -match '(?<![\w/+-])[0-9a-f]{48}(?![\w/+-])') { $leak += "$f (열쇠 같은 글자)" }
}
Row '공개하면 안 되는 것' ($leak.Count -eq 0) $(if ($leak) { $leak -join ' · ' } else { "파일 $($files.Count)개에서 찾지 못함" }) '위 파일에서 연락처 · 메일 · 열쇠를 뺍니다 (빼기 전에는 올리지 않음).'

# ---- 서로 맞는지
$worker = [IO.File]::ReadAllText((Join-Path $Repo 'cloudflare\worker.js'), $Utf8); $sql = [IO.File]::ReadAllText((Join-Path $Repo 'cloudflare\schema.sql'), $Utf8)
$a = @([regex]::Matches($worker, '(?m)^  `(CREATE [^`]+)`') | ForEach-Object { ($_.Groups[1].Value -replace '\s+', ' ').Trim() } | Sort-Object); $b = @([regex]::Matches($sql, '(?m)^CREATE [^;]+') | ForEach-Object { ($_.Value -replace '\s+', ' ').Trim() } | Sort-Object)
Row 'DB 표' ($a.Count -gt 0 -and ($a -join '|') -eq ($b -join '|')) 'worker.js 와 schema.sql 견줌' 'cloudflare\worker.js 의 SCHEMA 와 cloudflare\schema.sql 을 똑같이 맞춥니다.'
$vs = @(Get-ChildItem -LiteralPath $Repo -Filter '*.html' | ForEach-Object { [regex]::Matches([IO.File]::ReadAllText($_.FullName, $Utf8), '\?v=(\w+)') } | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
Row '?v= 값' ($vs.Count -eq 1) ($vs -join ' · ') '?v= 를 맞춥니다:  tools\bump.ps1'
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'map.ps1') -Check | Out-Null
Row '코드 지도' ($LASTEXITCODE -eq 0) $(if ($LASTEXITCODE -eq 0) { '코드와 같음' } else { '코드와 다름' }) '코드 지도를 다시 만듭니다:  tools\map.ps1'

# ---- 서버와 DB
$fileApi = Get-FileApi
foreach ($k in 'test', 'prod') {
  $sv = $Servers[$k]; $j = Get-Server $sv; $bad = @(Get-ServerTrouble $sv $j)
  if ($j.api -lt 0) { Row $sv.label $false '응답 없음 또는 모르는 서버' "$($sv.label)를 확인합니다: $($sv.url)"; continue }
  if ($j.api -eq 0) { Row $sv.label $false '처음 상태 (서버 코드를 올리지 않음)' "$($sv.label)에 서버 코드를 올립니다:  tools\deploy.ps1 $(if ($k -eq 'test') { '-Test' } else { '-Prod' })"; continue }
  if ($j.login) { Row "$($sv.label) 로그인" ([bool]$j.admin) $(if ($j.admin) { '켜짐 · 관리자 있음' } else { '켜짐 · 관리자 없음 (아무도 로그인할 수 없음)' }) "$($sv.label)의 관리자 계정을 등록합니다 (README 「관리자 계정 등록」)" }
  $mark = switch ("$($j.dbMatch)") { 'True' { 'DB 맞음' } 'False' { '다른 DB' } default { 'DB 표시 전 (화면을 처음 열면 적힘)' } }
  Row $sv.label ($bad.Count -eq 0) "api $($j.api) · $mark$(if ($j.api -ne $fileApi) { " · 이 폴더의 파일은 api $fileApi" })" ($bad -join ' / ')
}

# ---- 이 PC 의 준비
foreach ($p in @(@('cf-deploy.json', '서버 올리기 열쇠'), @('my-login.json', '내 로그인'), @('test-sync-key.txt', '테스트 DB 복사 열쇠'))) { "[ 참고 ]  $($p[1]) : " + $(if (Test-Path -LiteralPath (Join-Path $PSScriptRoot $p[0])) { '파일 있음' } else { '파일 없음' }) + " (tools\$($p[0]))" }
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'backup.ps1') -Status | Out-Null
Row '백업' ($LASTEXITCODE -eq 0) $(if ($LASTEXITCODE -eq 0) { '매주 자동 · 최근 것 있음' } else { '설정 필요' }) '백업을 겁니다 (배포 사이트를 쓰기 시작하면):  tools\backup.ps1 -Setup'
''
if ($todo.Count) { '먼저 할 일:'; $i = 1; foreach ($t in $todo) { "  $i. $t"; $i++ }; exit 3 }
'먼저 할 일: 없음'; exit 0
