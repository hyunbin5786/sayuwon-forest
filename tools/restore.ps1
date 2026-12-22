# 백업 파일(tools\backup.ps1 이 받은 것)로 테스트 DB 를 되살림. 테스트 서버(api-test)에만 씀 — 배포 DB 로 가는 길은 없음
#   … -File tools\restore.ps1                         내 문서\산림생태복원-백업 에 있는 백업 파일 목록
#   … -File tools\restore.ps1 -From "파일" -DryRun    파일만 살펴봄 (서버에 아무것도 보내지 않음)
#   … -File tools\restore.ps1 -From "파일"            테스트 DB 를 비우고 이 파일의 자료로 채움 (테스트에 넣어 둔 자료는 사라짐)
#   … -MissingOk                                      예전 백업이라 지금의 표가 파일에 없어도 함 (그 표는 비게 됨)
# 종료 코드: 0 = 됨 · 1 = 하다가 실패 · 2 = 파일이나 준비가 맞지 않아 시작하지 않음
# 열쇠 tools\test-sync-key.txt 가 있는 저장소 폴더에서 돌린다. 백업 파일에는 직원 자료가 있으므로 이 도구는 표 이름과 줄 수만 찍는다
param([string]$From = '', [switch]$DryRun, [switch]$MissingOk)
. "$PSScriptRoot\common.ps1"
$dst = $Servers.test; $keyPath = Join-Path $PSScriptRoot 'test-sync-key.txt'
if (-not $From) {
  $dir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) '산림생태복원-백업'; "백업 폴더: $dir"
  $list = @(if (Test-Path -LiteralPath $dir) { Get-ChildItem -LiteralPath $dir -Filter 'forest-backup-*.json' -File | Sort-Object Name -Descending })
  if ($list) { $list | ForEach-Object { '  {0}  {1:N0} KB' -f $_.Name, [Math]::Ceiling($_.Length / 1KB) } } else { '  백업 파일이 없습니다 (다른 폴더에 두었으면 -From 에 그 파일의 자리를 적습니다).' }
  '되살리기: -From "파일" -DryRun 으로 먼저 살펴봅니다.'; exit 0
}

# ---- 파일 살펴보기 (여기까지는 아무것도 바꾸지 않음)
$stop = New-Object Collections.Generic.List[string]; $count = @{}; $tables = $null
Add-Type -AssemblyName System.Web.Extensions
$json = New-Object Web.Script.Serialization.JavaScriptSerializer; $json.MaxJsonLength = [int]::MaxValue
# 지금 서버 코드가 백업하는 표와 칸 (worker.js 의 COPY)
$block = [regex]::Match([IO.File]::ReadAllText((Join-Path $Repo 'cloudflare\worker.js'), $Utf8), '(?s)\nconst COPY = \{(.*?)\n\};').Groups[1].Value; $copy = [ordered]@{}
foreach ($m in [regex]::Matches($block, '(?m)^\s*(\w+): \[([^\]]*)\]')) { $copy[$m.Groups[1].Value] = @([regex]::Matches($m.Groups[2].Value, "'(\w+)'") | ForEach-Object { $_.Groups[1].Value }) }
if (-not $copy.Count) { 'worker.js 에서 백업하는 표 목록(COPY)을 찾지 못했습니다.'; exit 2 }
if (-not (Test-Path -LiteralPath $From -PathType Leaf)) { "파일이 없습니다: $From"; exit 2 }
$file = Get-Item -LiteralPath $From
try { $d = $json.DeserializeObject([IO.File]::ReadAllText($file.FullName, $Utf8)) } catch { $d = $null }
if ($d -isnot [Collections.IDictionary] -or $d['app'] -ne $App -or $d['tables'] -isnot [Collections.IDictionary]) { "우리 백업 파일이 아니거나 깨졌습니다 (비었거나 · 받다 끊겼거나 · 다른 파일): $($file.Name)"; exit 2 }
$tables = $d['tables']
foreach ($t in $tables.Keys) {
  if ($tables[$t] -isnot [array]) { $stop.Add("$t : 줄 목록이 아닙니다"); continue }
  $count[$t] = $tables[$t].Count
  if (-not $copy.Contains($t)) { $stop.Add("$t : 지금 서버 코드에 없는 표입니다 (되살리면 이 자료가 빠짐)"); continue }
  $odd = @{}; $n = 0
  foreach ($r in $tables[$t]) { if ($r -isnot [Collections.IDictionary] -or -not "$($r[$copy[$t][0]])") { $n++; continue }; foreach ($k in $r.Keys) { if ($k -ne 'seq' -and $copy[$t] -notcontains $k) { $odd[$k] = 1 } } }
  if ($n) { $stop.Add("$t : 모양이 틀린 줄이 $n 개 있습니다") }
  if ($odd.Count) { $stop.Add("$t : 지금 서버 코드에 없는 칸이 있습니다 ($($odd.Keys -join ' · '))") }
}
$missing = @($copy.Keys | Where-Object { -not $tables.ContainsKey($_) })
if ($missing -and -not $MissingOk) { $stop.Add("파일에 없는 표: $($missing -join ' · ') — 되살리면 이 표는 비게 됩니다. 그래도 하려면 -MissingOk") }
if (-not ($count.Values | Where-Object { $_ })) { $stop.Add('자료가 한 줄도 없습니다') }
# 백업할 때 적어 둔 줄 수(같은 폴더의 backup-log.txt)와 견줌
$log = Join-Path $file.DirectoryName 'backup-log.txt'; $line = if (Test-Path -LiteralPath $log) { [IO.File]::ReadAllLines($log, $Utf8) | Where-Object { $_ -match ('성공\s+' + [regex]::Escape($file.Name) + '\s') } | Select-Object -Last 1 }
if ($line) { foreach ($m in [regex]::Matches($line.Substring($line.IndexOf('(')), '(\w+) (\d+)')) { $t = $m.Groups[1].Value; if ([int]$count[$t] -ne [int]$m.Groups[2].Value) { $stop.Add("$t : 백업할 때는 $($m.Groups[2].Value)줄이었는데 파일에는 $([int]$count[$t])줄입니다") } } }

"파일 : $($file.Name) · 백업한 때 $($d['at'])"
foreach ($t in $tables.Keys) { '  {0,-14} {1,6} 줄' -f $t, $count[$t] }
'줄 수 : ' + $(if ($line) { '백업 기록(backup-log.txt)과 견줌' } else { '백업 기록이 없어 파일 안에서만 셈' })
if ($stop.Count) { '되살리지 않습니다:'; $stop | ForEach-Object { "  · $_" }; exit 2 }
if ($DryRun) { '되살릴 수 있는 파일입니다. (-DryRun — 서버에 아무것도 보내지 않았습니다)'; exit 0 }

# ---- 테스트 서버인지 확인하고 되살리기
$began = $false
try {
  if ($dst.role -ne 'test' -or $dst.url -eq $Servers.prod.url) { throw '테스트 서버가 아닙니다' }
  $s = Get-Server $dst
  if ($s.api -le 0 -or $s.server -ne 'test' -or $s.db -ne 'd1' -or $s.dbRole -eq 'prod' -or $s.dbMatch -eq $false) { throw '테스트 서버와 테스트 DB 를 확인하지 못했습니다 (tools\check.ps1 확인)' }
  if (-not (Test-Path -LiteralPath $keyPath)) { throw '이 폴더에 테스트 열쇠(tools\test-sync-key.txt)가 없습니다 — 저장소 폴더에서 돌립니다 (처음이면 tools\db-to-test.ps1 -CopyKey)' }
  if (-not $s.testSync) { throw '테스트 서버에 열쇠가 없습니다 — tools\db-to-test.ps1 -CopyKey 뒤 Cloudflare › api-test 에 TEST_SYNC_KEY 로 넣습니다' }
  $key = [IO.File]::ReadAllText($keyPath).Trim()
} catch { '시작하지 않았습니다: ' + $_.Exception.Message; exit 2 }
try {
  '테스트 DB 를 비우고 이 파일의 자료로 채웁니다.'
  $began = $true; Read-Reply (Send-Api $dst ('{"action":"mirror","step":"begin","key":"' + $key + '"}')) | Out-Null
  foreach ($t in $tables.Keys) {
    $send = { if ($part.Count) { Read-Reply (Send-Api $dst ('{"action":"mirror","key":"' + $key + '","table":"' + $t + '","rows":[' + ($part -join ',') + ']}')) | Out-Null } }
    $part = New-Object Collections.Generic.List[string]; $size = 0
    foreach ($r in $tables[$t]) {   # 500줄 또는 1MB 씩 (D1 은 값 하나가 2MB 까지)
      $x = $json.Serialize($r); $n = $Utf8.GetByteCount($x) + 1
      if ($part.Count -ge 500 -or $size + $n -gt 1MB) { & $send; $part.Clear(); $size = 0 }
      $part.Add($x); $size += $n
    }
    & $send
  }
  $got = (Read-Reply (Send-Api $dst ('{"action":"mirror","step":"done","key":"' + $key + '"}'))).counts
  $names = @(@($tables.Keys) + @($got.PSObject.Properties | ForEach-Object { $_.Name }) | Sort-Object -Unique)
  $bad = @($names | Where-Object { [int]$got.$_ -ne [int]$count[$_] } | ForEach-Object { "$_ (파일 $([int]$count[$_]) · DB $([int]$got.$_))" })
  if ($bad) { throw ('줄 수가 다릅니다: ' + ($bad -join ' · ')) }
  '끝났습니다. 테스트 DB 의 줄 수가 파일과 같습니다. 테스트 사이트에서 자료를 확인해 주세요.'; exit 0
} catch { '실패: ' + $_.Exception.Message; '테스트 DB 가 덜 채워졌을 수 있습니다 — 다시 실행하면 처음부터 채웁니다.'; exit 1 }
