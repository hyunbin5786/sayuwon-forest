# 모든 HTML 의 ?v= 를 새 값 하나로 바꿈 (CSS · JS 를 고쳤으면 올리기 전에 한 번 — 안 하면 직원 브라우저가 예전 것을 계속 씀)
#   powershell -ExecutionPolicy Bypass -File tools\bump.ps1
. "$PSScriptRoot\common.ps1"
$rx = [regex]'\?v=(\d{8}[a-z]+)'
$files = Get-ChildItem -LiteralPath $Repo -Filter '*.html' -File
$cur = ($files | ForEach-Object { $rx.Matches([IO.File]::ReadAllText($_.FullName, $Utf8)) } | ForEach-Object { $_.Groups[1].Value } | Sort-Object { $_.Length }, { $_ } | Select-Object -Last 1)
$new = (Get-Date -Format 'yyyyMMdd') + 'a'
if ($cur -and [string]::CompareOrdinal($new, $cur) -le 0) { $z = $cur[$cur.Length - 1]; $new = if ($z -lt 'z') { $cur.Substring(0, $cur.Length - 1) + [char]([int]$z + 1) } else { $cur + 'a' } }
$n = 0
foreach ($f in $files) { $t = [IO.File]::ReadAllText($f.FullName, $Utf8); $u = $rx.Replace($t, '?v=' + $new); if ($u -ne $t) { [IO.File]::WriteAllText($f.FullName, $u, $Utf8); $n++ } }
"?v= : $cur → $new  (HTML $n 개)"
