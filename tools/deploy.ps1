# 서버 코드(cloudflare\worker.js)를 Cloudflare 에 올림
#   … -File tools\deploy.ps1            지금 상태만 봄 (아무것도 안 바꿈)
#   … -File tools\deploy.ps1 -Test      테스트 서버(api-test)에 올림
#   … -File tools\deploy.ps1 -Prod      배포 서버(api)에 올림 — 사람이 「푸시」 라고 했을 때만 · 화면(main)보다 먼저
#   … -Test -DryRun / -Prod -DryRun     올리지 않고 판단만
# 코드만 바꾼다. DB 연결 · 비밀 값은 그대로 두고, 올리기 앞뒤로 연결 목록(이름만)을 견준다.
# 올리기 전에 서버에 걸린 DB 의 진짜 이름을 Cloudflare 에 물어 forest / forest-test 가 맞을 때만 올린다.
# 열쇠 파일 tools\cf-deploy.json {"accountId":"…","token":"…"} 은 사람이 메모장으로 적는다 (저장소에 올라가지 않음 · 값은 화면에 찍지 않음)
#   폴더 사본(worktree)에서는 -Test 만 됨: 저장소 폴더의 열쇠 파일을 그 자리에서 읽고(복사하지 않음), worker.js 가 GitHub 의 test 와 같을 때만 올린다
#   토큰 권한: Account › Workers Scripts › Edit  +  Account › D1 › Read
param([switch]$Test, [switch]$Prod, [switch]$DryRun)
. "$PSScriptRoot\common.ps1"
$main = [string](git -C $Repo worktree list --porcelain | Select-Object -First 1) -replace '^worktree ', ''   # 첫 줄 = 저장소 폴더
$isCopy = $main -and [IO.Path]::GetFullPath($main).TrimEnd('\') -ne [IO.Path]::GetFullPath($Repo).TrimEnd('\')
$cfgPath = if ($isCopy) { Join-Path ([IO.Path]::GetFullPath($main)) 'tools\cf-deploy.json' } else { Join-Path $PSScriptRoot 'cf-deploy.json' }
$file = Join-Path $Repo 'cloudflare\worker.js'
$fileApi = Get-FileApi
function Show-Api($j) { if ($j.api -gt 0) { "api $($j.api)" } elseif ($j.api -eq 0) { '처음 상태 (Hello World)' } else { '응답 없음' } }

if (-not $Test -and -not $Prod) {
  "이 폴더의 파일 : api $fileApi"
  foreach ($k in 'test', 'prod') { $j = Get-Server $Servers[$k]; "$($Servers[$k].label) : $(Show-Api $j)"; Get-ServerTrouble $Servers[$k] $j | ForEach-Object { '  · ' + $_ } }
  '열쇠 파일 : ' + $(if (Test-Path -LiteralPath $cfgPath) { '있음' } else { '없음' }) + $(if ($isCopy) { ' (저장소 폴더의 것 · 이 폴더는 사본이라 -Test 만 됩니다)' })
  '올리기: -Test (테스트 서버) · -Prod (배포 서버)'
  exit 0
}
if ($Test -and $Prod) { '-Test 와 -Prod 는 따로 씁니다.'; exit 2 }
if ($Prod -and $isCopy) { '폴더 사본에서는 배포 서버에 올리지 않습니다 — 저장소 폴더의 큰 대화에서 합니다.'; exit 2 }
$sv = if ($Prod) { $Servers.prod } else { $Servers.test }
$now = Get-Server $sv

# ---- 올려도 되는지
$stop = @()
if ($fileApi -le 0) { $stop += 'worker.js 에서 api 번호를 찾지 못했습니다.' }
if ($now.api -lt 0) { $stop += "$($sv.label)가 응답하지 않거나 우리 서버가 아닙니다." }
if ($now.api -gt $fileApi) { $stop += "서버(api $($now.api))가 이 파일(api $fileApi)보다 새 것입니다 — 최신 코드를 먼저 받습니다." }
if ($Prod -or $isCopy) {
  git -C $Repo fetch --quiet origin
  if ($LASTEXITCODE) { $stop += 'GitHub 에 연결하지 못했습니다.' }
  else {
    if (git -C $Repo status --porcelain -- cloudflare/worker.js) { $stop += 'worker.js 에 저장(커밋)하지 않은 수정이 있습니다.' }
    git -C $Repo diff --quiet origin/test -- cloudflare/worker.js; if ($LASTEXITCODE) { $stop += 'worker.js 가 test 에 올라간 것과 다릅니다.' }
  }
}
if ($Prod) {
  $t = Get-Server $Servers.test; if ($t.api -ne $fileApi) { $stop += "테스트 서버가 아직 api $fileApi 가 아닙니다 — 먼저 -Test 로 올려 확인합니다." }
  if ($now.testSync) { $stop += '★ 배포 서버에 TEST_SYNC_KEY 가 있습니다 — Cloudflare 에서 먼저 지웁니다.' }
}
"대상 : $($sv.label) ($($sv.name)) · 지금 $(Show-Api $now) → 파일 api $fileApi"
if ($stop) { '올리지 않습니다:'; $stop | ForEach-Object { '  · ' + $_ }; exit 2 }
if ($now.api -eq $fileApi) { '이미 같은 번호입니다 — 올리지 않습니다 (코드를 고쳤다면 worker.js 의 api 번호를 하나 올립니다).'; exit 0 }

# ---- 열쇠 파일
if ($isCopy -and -not (Test-Path -LiteralPath $cfgPath)) { '저장소 폴더에 열쇠 파일이 없습니다 (사본에는 만들지 않습니다) — 큰 대화에서 준비합니다.'; exit 2 }
if (-not (Test-Path -LiteralPath $cfgPath)) { [IO.File]::WriteAllText($cfgPath, "{`r`n  `"accountId`": `"`",`r`n  `"token`": `"`"`r`n}`r`n", $Utf8) }
try { $cfg = Get-Content -LiteralPath $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch { "열쇠 파일의 모양이 깨졌습니다 (따옴표 · 쉼표 확인): $cfgPath"; exit 2 }
$acc = ([string]$cfg.accountId).Trim(); $token = ([string]$cfg.token).Trim()
if ($acc -notmatch '^[0-9a-fA-F]{32}$' -or $token -notmatch '^\S{20,}$') { "메모장으로 열어 accountId(영문 · 숫자 32자)와 token 을 따옴표 안에 적고 저장한 뒤 다시 실행해 주세요: $cfgPath"; exit 2 }

Add-Type -AssemblyName System.Net.Http
$http = New-Object Net.Http.HttpClient; $http.Timeout = [TimeSpan]::FromSeconds(120)
$http.DefaultRequestHeaders.Authorization = New-Object Net.Http.Headers.AuthenticationHeaderValue('Bearer', $token)
function Invoke-Cf([string]$method, [string]$path, $content, [string]$need) {
  $q = New-Object Net.Http.HttpRequestMessage((New-Object Net.Http.HttpMethod $method), "https://api.cloudflare.com/client/v4/accounts/$acc/$path"); if ($content) { $q.Content = $content }
  try { $r = $http.SendAsync($q).GetAwaiter().GetResult() } catch { throw 'Cloudflare 에 연결하지 못했습니다' }
  $j = $null; try { $j = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json } catch {}
  if (-not $r.IsSuccessStatusCode -or -not $j.success) { throw "Cloudflare 가 거절했습니다 (HTTP $([int]$r.StatusCode)) — 열쇠 값, 계정 번호, 토큰 권한($need)을 확인합니다. $((@($j.errors) | ForEach-Object { $_.message }) -join ' · ')" }
  return $j.result
}
function Get-Bindings { @((Invoke-Cf 'GET' "workers/scripts/$($sv.name)/settings" $null 'Workers Scripts: Edit').bindings | Where-Object { $_ }) }
function Get-Names($b) { (@($b | ForEach-Object { "$($_.type):$($_.name)" }) | Sort-Object) -join ' · ' }

try {
  $b0 = Get-Bindings
  $d1 = @($b0 | Where-Object { $_.type -eq 'd1' -and $_.name -eq 'DB' })
  if ($d1.Count -ne 1) { throw "$($sv.name) 에 DB 연결이 없습니다 — Cloudflare › $($sv.name) › Settings › Bindings › Add › D1 · Variable name = DB · $($sv.db)" }
  $id = if ($d1[0].id) { $d1[0].id } else { $d1[0].database_id }
  $real = (Invoke-Cf 'GET' "d1/database/$id" $null 'D1: Read').name
  if ($real -ne $sv.db) { throw "★ $($sv.name) 에 연결된 DB 가 '$real' 입니다 ('$($sv.db)' 여야 함) — Cloudflare › $($sv.name) › Settings › Bindings 에서 바로잡습니다" }
  if ($Prod -and ($b0 | Where-Object { $_.name -eq 'TEST_SYNC_KEY' })) { throw '★ 배포 서버에 TEST_SYNC_KEY 가 있습니다 — Cloudflare 에서 먼저 지웁니다' }
  "DB   : $real (맞음)"
  if ($DryRun) { '올릴 수 있습니다. (-DryRun — 올리지 않았습니다)'; exit 0 }

  $mp = New-Object Net.Http.MultipartFormDataContent
  $mp.Add((New-Object Net.Http.StringContent('{"main_module":"worker.js"}', $Utf8, 'application/json')), 'metadata')
  $part = New-Object Net.Http.ByteArrayContent(, [IO.File]::ReadAllBytes($file)); $part.Headers.ContentType = [Net.Http.Headers.MediaTypeHeaderValue]::Parse('application/javascript+module')
  $mp.Add($part, 'worker.js', 'worker.js')
  Invoke-Cf 'PUT' "workers/scripts/$($sv.name)/content" $mp 'Workers Scripts: Edit' | Out-Null

  $bad = @()
  if ((Get-Names $b0) -ne (Get-Names (Get-Bindings))) { $bad += '서버에 걸린 연결 목록이 올리기 전과 다릅니다' }
  for ($i = 0; $i -lt 15; $i++) { $now = Get-Server $sv; if ($now.api -eq $fileApi) { break }; Start-Sleep -Seconds 2 }
  if ($now.api -ne $fileApi) { $bad += "서버가 아직 $(Show-Api $now) 입니다" }
  $bad += @(Get-ServerTrouble $sv $now)
  if ($bad) { '올렸지만 확인이 맞지 않습니다:'; $bad | ForEach-Object { '  · ' + $_ }; exit 1 }
  "됐습니다. $($sv.label) = api $fileApi · DB 연결됨"
  exit 0
} catch { '실패: ' + ([string]$_.Exception.Message).Replace($token, '***'); exit 1 } finally { $http.Dispose() }
