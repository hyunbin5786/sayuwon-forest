# 도구들이 같이 쓰는 것 (직접 실행하지 않음)
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Repo = Split-Path $PSScriptRoot -Parent
$Utf8 = New-Object Text.UTF8Encoding $false
$App = 'sayuwon-forest'
$Servers = @{
  prod = @{ role = 'prod'; name = 'api';      label = '배포 서버';   db = 'forest';      url = 'https://api.forest-sayuwon.workers.dev/' }
  test = @{ role = 'test'; name = 'api-test'; label = '테스트 서버'; db = 'forest-test'; url = 'https://api-test.forest-sayuwon.workers.dev/' }
}
$LoginPath = Join-Path $PSScriptRoot 'my-login.json'

# 서버의 지금 상태. api = 번호 · 0 = 아직 처음 상태(Hello World) · -1 = 응답 없음 또는 모르는 서버
function Get-Server($sv) {
  try { $wc = New-Object Net.WebClient; $wc.Encoding = $Utf8; try { $t = $wc.DownloadString($sv.url + '?t=' + [DateTime]::UtcNow.Ticks) } finally { $wc.Dispose() } } catch { return [pscustomobject]@{ api = -1 } }
  if ($t.Trim() -eq 'Hello World!') { return [pscustomobject]@{ api = 0 } }
  try { $j = $t | ConvertFrom-Json } catch { return [pscustomobject]@{ api = -1 } }
  if ($j.app -ne $App) { return [pscustomobject]@{ api = -1 } }
  return $j
}
function Get-FileApi { $m = [regex]::Match([IO.File]::ReadAllText((Join-Path $Repo 'cloudflare\worker.js'), $Utf8), "app: 'sayuwon-forest', api: (\d+)"); if ($m.Success) { return [int]$m.Groups[1].Value } return 0 }

# 서버 상태에서 잘못된 연결 찾기 (없으면 빈 목록)
function Get-ServerTrouble($sv, $j) {
  $bad = @()
  if ($j.api -le 0) { return $bad }
  if ($j.server -ne $sv.role) { $bad += "$($sv.label)가 자기를 '$($j.server)' 라고 답합니다" }
  if ($j.db -ne 'd1') { $bad += "$($sv.label)에 DB 가 연결되지 않았습니다 (Cloudflare › $($sv.name) › Settings › Bindings › D1 · Variable name = DB · $($sv.db))" }
  if ($j.dbMatch -eq $false) { $bad += "★ 위험: $($sv.label)에 다른 DB 가 연결돼 있습니다 (Cloudflare › $($sv.name) › Settings › Bindings 에서 DB = $($sv.db) 로)" }
  if ($sv.role -eq 'prod' -and $j.testSync) { $bad += '★ 위험: 배포 서버(api)에 TEST_SYNC_KEY 가 있습니다 (Cloudflare › api › Settings › Variables and Secrets 에서 지움)' }
  return $bad
}
function Send-Api($sv, [string]$body) { $wc = New-Object Net.WebClient; $wc.Encoding = $Utf8; try { return $wc.UploadString($sv.url, 'POST', $body) } finally { $wc.Dispose() } }
function Get-Why([string]$code) {
  switch ($code) {
    'bad_login'  { '로그인이 맞지 않습니다 (tools\my-login.json 의 이름 · 연락처)' }
    'bad_pass'   { '로그인이 맞지 않습니다 (tools\my-login.json 의 이름 · 비밀번호)' }
    'admin_only' { '관리자만 할 수 있습니다 (my-login.json 에 관리자의 이름과 연락처 또는 비밀번호를 적음)' }
    'no_admin'   { '아직 첫 관리자가 등록되지 않았습니다' }
    'too_many'   { '틀린 횟수가 많아 잠시 막혔습니다 (15분 뒤 다시)' }
    'bad_key'    { '테스트 서버의 TEST_SYNC_KEY 가 tools\test-sync-key.txt 와 다릅니다' }
    'login'      { '로그인이 필요합니다' }
    'wrong_db'   { '서버에 다른 DB 가 연결돼 있습니다 (tools\check.ps1 확인)' }
    default      { "서버가 거절했습니다 ($code)" }
  }
}
function Read-Reply([string]$text) { $j = $text | ConvertFrom-Json; if (-not $j.ok) { throw (Get-Why $j.error) }; return $j }

# 내 로그인 파일. 없으면 빈 틀을 만들고 $null
function Read-Login {
  if (-not (Test-Path -LiteralPath $LoginPath)) { [IO.File]::WriteAllText($LoginPath, "{`r`n  `"name`": `"`",`r`n  `"phone`": `"`",`r`n  `"pass`": `"`"`r`n}`r`n", (New-Object Text.UTF8Encoding $true)) }
  try { $c = Get-Content -LiteralPath $LoginPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch { $c = $null }
  if ($c -and $c.name -and ($c.phone -or $c.pass)) { return $c }
  Write-Host "메모장으로 열어 관리자의 이름(name)과, 관리자 계정이면 비밀번호(pass) · 직원이면 연락처(phone)를 따옴표 안에 적고 저장한 뒤 다시 실행해 주세요: $LoginPath"
  return $null
}
# 서버가 로그인을 쓰지 않으면(login = false) 로그인 없이 읽음 → 빈 열쇠
function Open-Session($sv, $login) { if (-not $login) { return '' }; return (Read-Reply (Send-Api $sv ($(if ($login.pass) { @{ action = 'login'; name = [string]$login.name; pass = [string]$login.pass } } else { @{ action = 'login'; name = [string]$login.name; phone = [string]$login.phone } }) | ConvertTo-Json -Compress))).token }
function Close-Session($sv, [string]$token) { if ($token) { try { Send-Api $sv ('{"action":"logout","token":"' + $token + '"}') | Out-Null } catch {} } }

# 표 하나를 끝까지 읽음. 묶음마다 $each 에 줄들의 글자(JSON)를 줌 · 돌려주는 것 = 줄 수
function Read-Table($sv, [string]$token, [string]$table, [scriptblock]$each) {
  $after = '0'; $total = 0
  while ($true) {
    $t = Send-Api $sv ('{"action":"export","table":"' + $table + '","after":' + $after + ',"token":"' + $token + '"}')
    if (-not $t.StartsWith('{"ok":true')) { Read-Reply $t | Out-Null }
    $m = [regex]::Match($t, '"n":(\d+),"rows":\['); $b = $t.LastIndexOf('],"next":')
    if (-not $m.Success -or $b -lt 0) { throw '서버 답의 모양이 예상과 다릅니다' }
    $a = $m.Index + $m.Length; $n = [int]$m.Groups[1].Value
    if ($n) { & $each $t.Substring($a, $b - $a) | Out-Null; $total += $n }
    $after = $t.Substring($b + 9).TrimEnd('}')
    if ($after -eq 'null') { return $total }
  }
}
