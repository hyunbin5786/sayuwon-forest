# 배포 DB → 테스트 DB 복사 (한 방향만 · 배포 DB 는 읽기만 · 테스트 DB 는 비우고 다시 채움)
#   … -File tools\db-to-test.ps1            복사
#   … -File tools\db-to-test.ps1 -DryRun    배포 DB 의 줄 수만 세어 봄
#   … -File tools\db-to-test.ps1 -CopyKey   열쇠를 만들어 클립보드에 (Cloudflare › api-test › Settings › Variables and Secrets › Secret · TEST_SYNC_KEY 에 붙여 넣음)
# 배포 서버(api)에는 TEST_SYNC_KEY 를 절대 넣지 않는다
param([switch]$DryRun, [switch]$CopyKey)
. "$PSScriptRoot\common.ps1"
$keyPath = Join-Path $PSScriptRoot 'test-sync-key.txt'
if ($CopyKey) {
  if (-not (Test-Path -LiteralPath $keyPath)) { $b = New-Object byte[] 24; (New-Object Security.Cryptography.RNGCryptoServiceProvider).GetBytes($b); [IO.File]::WriteAllText($keyPath, (($b | ForEach-Object { $_.ToString('x2') }) -join ''), $Utf8) }
  Set-Clipboard -Value ([IO.File]::ReadAllText($keyPath).Trim())
  '열쇠를 클립보드에 넣었습니다. Cloudflare 의 api-test (이름 끝에 -test 가 있는 서버)에만 붙여 넣습니다.'; exit 0
}
$src = $Servers.prod; $dst = $Servers.test; $token = ''; $began = $false
try {
  $s = Get-Server $src; $d = Get-Server $dst
  if ($s.api -le 0 -or $s.server -ne 'prod' -or $s.dbMatch -ne $true) { throw '배포 서버와 배포 DB 를 확인하지 못했습니다 (tools\check.ps1 확인)' }
  if (-not $DryRun) {
    if ($d.login -and -not $s.admin) { throw '배포 DB 에 로그인할 수 있는 관리자가 없습니다. 그대로 복사하면 테스트의 관리자도 사라져 아무도 로그인하지 못하므로 멈췄습니다 (배포 사이트에서 첫 관리자를 등록한 뒤 다시)' }
    if ($d.api -le 0 -or $d.server -ne 'test' -or $d.db -ne 'd1' -or $d.dbMatch -eq $false) { throw '테스트 서버와 테스트 DB 를 확인하지 못했습니다 (tools\check.ps1 확인)' }
    if (-not $d.testSync -or -not (Test-Path -LiteralPath $keyPath)) { throw '테스트 서버에 열쇠가 없습니다 — tools\db-to-test.ps1 -CopyKey 뒤 Cloudflare › api-test 에 TEST_SYNC_KEY 로 넣습니다' }
    $key = [IO.File]::ReadAllText($keyPath).Trim()
  }
  $login = $null; if ($s.login) { $login = Read-Login; if (-not $login) { exit 2 } }
  $token = Open-Session $src $login
  $tables = (Read-Reply (Send-Api $src ('{"action":"export","token":"' + $token + '"}'))).tables
  if (-not $DryRun) { Read-Reply (Send-Api $dst ('{"action":"mirror","step":"begin","key":"' + $key + '"}')) | Out-Null; $began = $true }
  $count = @{}
  foreach ($tbl in $tables) {
    $count[$tbl] = Read-Table $src $token $tbl { param($rows) if (-not $DryRun) { Read-Reply (Send-Api $dst ('{"action":"mirror","key":"' + $key + '","table":"' + $tbl + '","rows":[' + $rows + ']}')) | Out-Null } }
    '  {0,-14} {1,6} 줄' -f $tbl, $count[$tbl]
  }
  if ($DryRun) { '세어만 봤습니다.'; exit 0 }
  $got = (Read-Reply (Send-Api $dst ('{"action":"mirror","step":"done","key":"' + $key + '"}'))).counts
  $bad = @($tables | Where-Object { [int]$got.$_ -ne $count[$_] })
  if ($bad) { throw ('줄 수가 다릅니다: ' + ($bad -join ' · ')) }
  '끝났습니다. 테스트 DB 가 지금의 배포 DB 와 같습니다.'; exit 0
} catch { '실패: ' + $_.Exception.Message; if ($began) { '테스트 DB 가 덜 채워졌을 수 있습니다 — 다시 실행하면 처음부터 채웁니다.' }; exit 1 } finally { Close-Session $src $token }
