# 코드 지도 docs\코드-지도.md 를 코드에서 뽑아 만듦 (그 문서는 손으로 고치지 않음)
#   … -File tools\map.ps1           다시 만듦 (바뀐 것이 없으면 파일을 건드리지 않음)
#   … -File tools\map.ps1 -Check    견주기만. 종료 코드 0 = 코드와 같음 · 1 = 다름 (파일 크기만 다른 것은 같은 것으로 봄)
# 화면 · 파일 · 공통 모듈 · 서버 동작 · DB 표를 더하거나 뺐을 때, 파일의 첫 줄 설명을 고쳤을 때 돌림
param([switch]$Check)
. "$PSScriptRoot\common.ps1"
$out = Join-Path $Repo 'docs\코드-지도.md'
function Read-Code([string]$rel) { [IO.File]::ReadAllText((Join-Path $Repo $rel), $Utf8).Replace("`r`n", "`n") }   # 줄 끝(CRLF · LF)이 PC 마다 달라도 같은 결과가 나오게
function Get-Files([string]$dir, [string]$filter) { $n = [string[]]@(Get-ChildItem -LiteralPath (Join-Path $Repo $dir) -Filter $filter -File | ForEach-Object { $_.Name }); [Array]::Sort($n, [StringComparer]::Ordinal); $n | ForEach-Object { ("$dir/$_").TrimStart('./') } }
function Get-Cell([string]$s) { $s = ($s -replace '\s+', ' ').Trim().Replace('|', '\|'); if ($s.Length -gt 160) { $s.Substring(0, 160) + '…' } else { $s } }
function Get-Size([string]$rel) { '{0} KB' -f [Math]::Ceiling($Utf8.GetByteCount((Read-Code $rel)) / 1024) }
# 파일의 첫 줄 설명 (HTML 은 제목)
function Get-Head([string]$rel) {
  $t = Read-Code $rel
  if ($rel -like '*.html') { return Get-Cell ([regex]::Match($t, '(?s)<title>(.*?)</title>').Groups[1].Value -replace '\s*·\s*산림생태복원$', '') }
  $m = [regex]::Match($t.TrimStart([char]0xFEFF), '^\s*(?://|/\*|#|--)\s*(.*)'); if ($m.Success) { Get-Cell ($m.Groups[1].Value -replace '\*/.*$', '') }
}
# { a, b: c, d: async () => { … } } 에서 맨 바깥 이름과 값. 따옴표 · 주석 안은 건너뜀
function Get-Entries([string]$code, [string]$start) {
  $i = $code.IndexOf($start); if ($i -lt 0) { throw "코드에서 찾지 못했습니다: $start" }
  $i = $code.IndexOf('{', $i + $start.Length - 1) + 1; $depth = 0; $cur = New-Object Text.StringBuilder; $list = @()
  for (; $i -lt $code.Length; $i++) {
    $c = $code[$i]
    if ($c -eq '/' -and $code[$i + 1] -eq '/') { $i = $code.IndexOf("`n", $i); continue }
    if ("'`"``".Contains($c)) { $j = $i + 1; while ($code[$j] -ne $c) { if ($code[$j] -eq '\') { $j++ }; $j++ }; [void]$cur.Append($code.Substring($i, $j - $i + 1)); $i = $j; continue }
    if ('{[('.Contains($c)) { $depth++ } elseif ('}])'.Contains($c)) { $depth-- }
    if ($depth -lt 0 -or ($depth -eq 0 -and $c -eq ',')) { $s = $cur.ToString().Trim(); [void]$cur.Clear(); if ($s) { $k, $v = $s -split '\s*:\s*', 2; $list += [pscustomobject]@{ name = $k; value = $(if ($v) { $v } else { $k }) } }; if ($depth -lt 0) { break } } else { [void]$cur.Append($c) }
  }
  return $list
}

$L = New-Object Collections.Generic.List[string]
function Add-Table([string[]]$heads, $rows) { $L.Add('| ' + ($heads -join ' | ') + ' |'); $L.Add('|' + ('---|' * $heads.Count)); foreach ($r in $rows) { $L.Add('| ' + ($r -join ' | ') + ' |') }; $L.Add('') }
$L.Add('# 코드 지도'); $L.Add('')
$L.Add('코드에서 저절로 뽑은 문서다. **손으로 고치지 않고** `tools\map.ps1` 로 다시 만든다. 설명은 각 파일의 첫 줄과 함수 바로 위의 설명이므로, 고치려면 코드의 그 줄을 고친다. 합칠 때 겹치면 아무 쪽이나 받고 다시 만든다.'); $L.Add('')

# ---- 화면
$pages = @(Get-Files '.' '*.html'); $by = @{}
$L.Add('## 화면이 읽는 파일'); $L.Add(''); $L.Add('적힌 순서대로 읽는다.'); $L.Add('')
Add-Table '화면', '제목', 'CSS', 'JS' @(foreach ($p in $pages) {
    $t = Read-Code $p; $css = @(); $js = @()
    foreach ($m in [regex]::Matches($t, '<(link|script)\b[^>]*?\b(?:href|src)="([^"]+)"[^>]*>')) { $f = $m.Groups[2].Value -replace '\?.*$', ''; if ($f -like '*.css') { $css += $f } elseif ($f -like '*.js') { $js += $f } else { continue }; $by[$f] = @($by[$f] | Where-Object { $_ }) + $p }
    , @("``$p``", (Get-Head $p), (($css | ForEach-Object { "``$_``" }) -join ' '), (($js | ForEach-Object { "``$_``" }) -join ' → '))
  })

# ---- 파일
$L.Add('## 파일'); $L.Add('')
$files = @(Get-Files 'js' '*.js') + @(Get-Files 'css' '*.css') + @(Get-Files 'cloudflare' '*.*') + @(Get-Files 'tools' '*.ps1')
Add-Table '파일', '크기', '쓰는 화면', '첫 줄 설명' @(foreach ($f in $files) { $u = @($by[$f] | Where-Object { $_ } | Sort-Object -Unique); , @("``$f``", (Get-Size $f), $(if ($u.Count -eq $pages.Count) { '모두' } else { ($u | ForEach-Object { "``$_``" }) -join ' ' }), (Get-Head $f)) })

# ---- 공통 모듈
$ui = @(Get-Entries (Read-Code 'js/ui.js') "`n  return {" | ForEach-Object { $_.name }); $fr = @(Get-Entries (Read-Code 'js/common.js') 'return Object.freeze({' | ForEach-Object { $_.name } | Where-Object { $_ -notlike '...*' })
$L.Add('## 공통 모듈 (`FR.이름`)'); $L.Add(''); $L.Add('쓰는 법은 [디자인.md](디자인.md) 와 `kit.html`.'); $L.Add('')
Add-Table '있는 곳', '이름' @(, @('`js/ui.js`', (($ui | ForEach-Object { "``$_``" }) -join ' ')); , @('`js/common.js`', (($fr | ForEach-Object { "``$_``" }) -join ' ')))

# ---- 서버 동작
$w = Read-Code 'cloudflare/worker.js'; $lines = $w.Split("`n")
function Get-Note([string]$fn) {   # 함수 줄 끝의 설명, 없으면 바로 위의 설명
  if ($fn -notmatch '^\w+$') { return '' }
  for ($i = 1; $i -lt $lines.Count; $i++) { if ($lines[$i] -cmatch "^(?:async function $fn\(|const $fn = )") {
      if ($lines[$i] -match '(?:;|\{)\s+//\s*(.+)$') { return Get-Cell $Matches[1] }
      $j = $i - 1; while ($j -ge 0 -and $lines[$j] -match '^//') { $j-- }; if ($j + 1 -lt $i -and $lines[$j + 1] -notmatch '^// -----') { return Get-Cell ($lines[$j + 1] -replace '^//\s*', '') }; return '' } }
  return ''
}
$L.Add('## 서버 동작 (`cloudflare/worker.js`)'); $L.Add(''); $L.Add("화면에서는 ``FR.call('이름', { … })``. 주소를 그냥 열면(GET) 서버 상태가 나온다. $(if ($w -match '\nconst LOGIN = true') { '로그인을 쓴다(`LOGIN = true`).' } else { '로그인을 끄고 있는 동안(`LOGIN = false`)은 관리자 동작을 누구나 쓴다.' })"); $L.Add('')
function Get-Actions([string]$group) { foreach ($e in @(Get-Entries $w "`nconst $group = ")) { if ($e.name -match '^\.\.\.(\w+)$') { Get-Actions $Matches[1] } else { $e } } }   # ...이름 = 다른 묶음을 펼친 것
$rows = @(foreach ($g in @(@('OPEN', '로그인 전'), @('MEMBER', '로그인한 사람'), @('ADMIN', '관리자'))) { foreach ($e in @(Get-Actions $g[0])) { , @("``$($e.name)``", $g[1], (Get-Note $e.value)) } })
$acts = $rows.Count; Add-Table '동작', '누가', '설명' $rows

# ---- DB 표
$note = @{}; foreach ($m in [regex]::Matches((Read-Code 'cloudflare/schema.sql'), '(?m)^-- (.+)\nCREATE TABLE IF NOT EXISTS (\w+)')) { $note[$m.Groups[2].Value] = $m.Groups[1].Value }
$copy = @(Get-Entries $w "`nconst COPY = {" | ForEach-Object { $_.name })
$L.Add('## DB 표'); $L.Add(''); $L.Add('백업 = 백업과 테스트 DB 복사에 들어가는 표(`COPY`).'); $L.Add('')
$rows = @(foreach ($m in [regex]::Matches($w, '(?m)^  `CREATE TABLE IF NOT EXISTS (\w+) \((.+)\)`')) {
    $t = $m.Groups[1].Value; $cols = @([regex]::Replace($m.Groups[2].Value, '\([^)]*\)', '') -split ',' | ForEach-Object { ($_.Trim() -split '\s+')[0] } | Where-Object { $_ -cnotin 'PRIMARY', 'UNIQUE', 'FOREIGN', 'CHECK' })
    , @("``$t``", (($cols | ForEach-Object { "``$_``" }) -join ' '), $(if ($copy -contains $t) { '○' } else { '' }), (Get-Cell $note[$t]))
  })
$tables = $rows.Count; Add-Table '표', '칸', '백업', '설명' $rows

$text = ($L -join "`n").TrimEnd() + "`n"; $old = if (Test-Path -LiteralPath $out) { Read-Code 'docs\코드-지도.md' } else { '' }
if ($Check) { if (($old -replace '\| \d+ KB \|', '') -ceq ($text -replace '\| \d+ KB \|', '')) { '코드 지도 = 코드와 같음'; exit 0 }; '코드 지도가 코드와 다릅니다:  tools\map.ps1'; exit 1 }
if ($old -ceq $text) { '바뀐 것이 없습니다.' } else { [IO.File]::WriteAllText($out, $text, $Utf8); 'docs\코드-지도.md 를 다시 만들었습니다.' }
"화면 $($pages.Count) · 파일 $($files.Count) · 공통 모듈 $($ui.Count + $fr.Count) · 서버 동작 $acts · DB 표 $tables"
exit 0
