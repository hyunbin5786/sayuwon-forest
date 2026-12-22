# 모든 화면 자동 점검: 가짜 DB 로 모든 HTML 을 화면 없는 Edge 에서 열어 봄 (아무것도 올리거나 바꾸지 않음)
#   … -File tools\smoke.ps1               모든 화면
#   … -File tools\smoke.ps1 -Page work    한 화면만 (이름 일부)
# 종료 코드: 0 = 모두 통과 · 1 = 실패한 화면이 있음 · 2 = 점검을 돌리지 못함 (브라우저 · 인터넷)
# 보는 것: PC 폭(1280)과 휴대폰 폭(375 · 옆으로 밀림은 320 도)에서 ① 자바스크립트 오류 ② 못 불러온 파일 ③ 빈 화면 ④ 옆으로 밀림 ⑤ 주요 동작 = tools\smoke-list.json 의 줄
# 로그인이 켜져 있으면 가짜 DB 에 「시험관리자」로 로그인한 뒤 본다. 멤버가 없으면 시험용 멤버를 넣는다
# 안전: 늘 localhost + ?mock=1. 진짜 서버(workers.dev)로 가는 요청은 브라우저에서 막는다. 스스로 띄운 서버와 브라우저만 끝내고 임시 프로필을 지운다
param([string]$Page = '')
. "$PSScriptRoot\common.ps1"
$clock = [Diagnostics.Stopwatch]::StartNew()
function Get-FreePort { $l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, 0); $l.Start(); $p = $l.LocalEndpoint.Port; $l.Stop(); $p }
function Get-Http([string]$u) { $wc = New-Object Net.WebClient; $wc.Encoding = $Utf8; try { $wc.DownloadString($u) } catch { $null } finally { $wc.Dispose() } }
function ConvertTo-Js([string]$s) { ConvertTo-Json -Compress -InputObject $s.ToString() }

# ---- 볼 화면과 점검 줄
$pages = @(Get-ChildItem -LiteralPath $Repo -Filter '*.html' -File | ForEach-Object { $_.Name } | Sort-Object)
if ($Page) { $pages = @($pages | Where-Object { $_ -like "*$Page*" }); if (-not $pages) { "그런 화면이 없습니다: $Page"; exit 2 } }
try { $acts = @(([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'smoke-list.json'), $Utf8) | ConvertFrom-Json).checks) } catch { "tools\smoke-list.json 을 읽지 못했습니다 (쉼표 · 따옴표 확인): $($_.Exception.Message)"; exit 2 }
$lost = @($acts | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Repo $_.page)) } | ForEach-Object { $_.page } | Sort-Object -Unique)

$browser = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $browser) { '점검을 돌리지 못했습니다: Edge 도 Chrome 도 찾지 못했습니다.'; exit 2 }

$server = $null; $ws = $null; $code = 2; $tag = 'forest-smoke-' + [Guid]::NewGuid().ToString('N'); $prof = Join-Path ([IO.Path]::GetTempPath()) $tag
try {
  # ---- 서버와 브라우저 띄우기
  $port = Get-FreePort; $base = "http://localhost:$port/"
  $server = Start-Process powershell -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSScriptRoot\serve.ps1`"", '-Port', $port -WindowStyle Hidden -PassThru
  for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Milliseconds 250; if (Get-Http ($base + $pages[0])) { break } }; if ($i -eq 60) { throw 'tools\serve.ps1 을 띄우지 못했습니다' }
  $dbg = Get-FreePort; $target = $null
  Start-Process -FilePath $browser -ArgumentList '--headless=new', "--remote-debugging-port=$dbg", "--user-data-dir=`"$prof`"", '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--lang=ko', 'about:blank'
  for ($i = 0; $i -lt 80 -and -not $target; $i++) { Start-Sleep -Milliseconds 250; $j = Get-Http "http://127.0.0.1:$dbg/json/list"; if ($j) { $target = ($j | ConvertFrom-Json) | ForEach-Object { $_ } | Where-Object { $_.type -eq 'page' } | Select-Object -First 1 } }
  if (-not $target) { throw '브라우저를 화면 없이 띄우지 못했습니다' }
  $none = [Threading.CancellationToken]::None; $ws = New-Object Net.WebSockets.ClientWebSocket; $ws.ConnectAsync([Uri]$target.webSocketDebuggerUrl, $none).Wait()

  # ---- 브라우저와 주고받기 (DevTools 프로토콜)
  $script:id = 0; $script:rx = $null; $script:arr = New-Object byte[] 262144; $script:seg = New-Object 'ArraySegment[byte]' (, $script:arr); $script:buf = New-Object IO.MemoryStream
  $script:errs = New-Object Collections.Generic.List[string]; $script:outside = New-Object Collections.Generic.List[string]
  function Send-Raw([string]$json) { $b = $Utf8.GetBytes($json); $ws.SendAsync((New-Object 'ArraySegment[byte]' (, $b)), 'Text', $true, $none).Wait() }
  function Get-Short([string]$s) { $s = ($s -replace '\s+', ' ' -replace [regex]::Escape($base), '').Trim(); if ($s.Length -gt 260) { $s.Substring(0, 260) + '…' } else { $s } }
  function Read-Event($m) {
    switch ($m.method) {
      'Runtime.exceptionThrown' { $d = $m.params.exceptionDetails; $script:errs.Add('자바스크립트 오류: ' + (Get-Short $(if ($d.exception.description) { $d.exception.description } else { "$($d.text) $($d.url):$($d.lineNumber + 1)" }))) }
      'Runtime.consoleAPICalled' { if ($m.params.type -in 'error', 'assert') { $script:errs.Add('console.error: ' + (Get-Short ((@($m.params.args) | ForEach-Object { if ($null -ne $_.value) { [string]$_.value } else { $_.description } }) -join ' '))) } }
      'Log.entryAdded' { $e = $m.params.entry
        if ($e.level -eq 'error') {
          if ("$($e.url)" -match 'workers\.dev') { $script:errs.Add('★ 진짜 서버로 가려던 요청을 막음 (가짜 DB 가 아님): ' + $e.url) }
          elseif ($e.source -eq 'network' -and $e.url -and -not $e.url.StartsWith($base)) { $script:outside.Add((Get-Short $e.url)) }
          else { $script:errs.Add('못 불러옴: ' + (Get-Short "$($e.url) $($e.text)")) } } }
      'Page.javascriptDialogOpening' { Send-Raw ('{"id":' + (++$script:id) + ',"method":"Page.handleJavaScriptDialog","params":{"accept":true}}') }
    }
  }
  function Receive-One([int]$ms) {   # 답이면 돌려주고 알림이면 처리하고 $null
    $end = [DateTime]::UtcNow.AddMilliseconds($ms)
    while ($true) {
      if (-not $script:rx) { $script:rx = $ws.ReceiveAsync($script:seg, $none) }
      if (-not $script:rx.Wait([Math]::Max(1, [int]($end - [DateTime]::UtcNow).TotalMilliseconds))) { return $null }
      $r = $script:rx.Result; $script:rx = $null; $script:buf.Write($script:arr, 0, $r.Count); if (-not $r.EndOfMessage) { continue }
      $m = $Utf8.GetString($script:buf.ToArray()) | ConvertFrom-Json; $script:buf.SetLength(0)
      if ($m.method) { Read-Event $m; return $null }; return $m
    }
  }
  function Wait-Ms([int]$ms) { $end = [DateTime]::UtcNow.AddMilliseconds($ms); while ([DateTime]::UtcNow -lt $end) { Receive-One ([int]($end - [DateTime]::UtcNow).TotalMilliseconds) | Out-Null } }
  function Invoke-Cdp([string]$method, $params = @{}) {
    $n = ++$script:id; Send-Raw (@{ id = $n; method = $method; params = $params } | ConvertTo-Json -Compress -Depth 6)
    $end = [DateTime]::UtcNow.AddSeconds(30); while ([DateTime]::UtcNow -lt $end) { $m = Receive-One 500; if ($m -and $m.id -eq $n) { if ($m.error) { throw "$method : $($m.error.message)" }; return $m.result } }
    throw "브라우저가 응답하지 않습니다 ($method)"
  }
  # 화면 안에서 식을 돌림. 화면이 넘어가는 중이거나 식에서 오류가 나면 $null · 까닭은 $script:evalWhy
  function Invoke-Js([string]$js) { $script:evalWhy = ''; try { $r = Invoke-Cdp 'Runtime.evaluate' @{ expression = $js; awaitPromise = $true; returnByValue = $true; userGesture = $true } } catch { $script:evalWhy = $_.Exception.Message; return $null }
    if ($r.exceptionDetails) { $script:evalWhy = Get-Short "$($r.exceptionDetails.exception.description)"; return $null }; return $r.result.value }
  function Wait-Js([string]$js, [int]$sec) { $end = [DateTime]::UtcNow.AddSeconds($sec); do { $v = Invoke-Js $js; if ($v -eq 'ok') { break }; Wait-Ms 150 } while ([DateTime]::UtcNow -lt $end); $v }

  foreach ($d in 'Page', 'Runtime', 'Log', 'Network') { Invoke-Cdp "$d.enable" | Out-Null }
  Invoke-Cdp 'Network.setBlockedURLs' @{ urls = @('*workers.dev*') } | Out-Null
  # 준비해 둔 가짜 DB(sessionStorage 의 smoke)를 화면이 열리기 전에 되돌려 놓음 → 점검 줄끼리 서로 영향을 주지 않음. guest = 로그인하지 않은 채로
  $restoreJs = @'
(() => { try { const s = sessionStorage, go = s.getItem('smokeGo'); if (!go) return; s.removeItem('smokeGo'); localStorage.clear();
  for (const [k, v] of JSON.parse(s.getItem('smoke') || '[]')) if (go !== 'guest' || !k.endsWith(':login')) localStorage.setItem(k, v); } catch (e) {} })()
'@
  Invoke-Cdp 'Page.addScriptToEvaluateOnNewDocument' @{ source = $restoreJs } | Out-Null
  # 화면 안에서 쓰는 도우미: 단추:글자 = 그 글자(또는 읽어 주는 이름)의 단추 · 글자:… = 화면에 보이는 글자 · 그 밖은 CSS 선택자. 창이 떠 있으면 단추는 그 창 안에서만 찾음
  $helpJs = @'
const $S = q => { const shown = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden', top = [...document.querySelectorAll('dialog[open]')].pop() || document;
  if (q.startsWith('단추:')) { const t = q.slice(3).trim(); return [...top.querySelectorAll('button,a')].filter(shown).find(e => e.textContent.trim() === t || e.getAttribute('aria-label') === t); }
  if (q.startsWith('글자:')) return document.body.innerText.includes(q.slice(3).trim()) && document.body;
  return [...document.querySelectorAll(q)].find(shown); };
'@
  $stateJs = @'
(() => { const m = document.getElementById('main'), d = document.documentElement, W = innerWidth, b = m && m.querySelector(':scope > .error'), rel = e => e.tagName.toLowerCase() + (e.className && e.className.baseVal === undefined ? '.' + e.className.trim().replace(/\s+/g, '.') : '');
  const cut = m ? [...m.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return /clip|hidden/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && !(e instanceof SVGElement) && e.clientWidth && e.scrollWidth > e.clientWidth + 1; }).map(rel) : [];
  const wide = d.scrollWidth > d.clientWidth + 1 ? [...document.querySelectorAll('body *')].filter(e => e instanceof HTMLElement && e.getBoundingClientRect().right > d.clientWidth + 1).map(rel) : [];
  return JSON.stringify({ rs: document.readyState, page: location.pathname.split('/').pop(), site: typeof FR === 'undefined' ? '' : FR.SITE, n: m && !m.querySelector(':scope > .skel') ? m.childElementCount : 0, len: m ? m.innerText.trim().length : 0, res: performance.getEntriesByType('resource').length,
    err: b ? b.textContent : '', w: d.clientWidth, sw: d.scrollWidth, wide: wide.slice(0, 3).join(' '), cut: [...new Set(cut)].slice(0, 3).join(' ') }); })()
'@
  function Set-Width([int]$w) { Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = $w; height = $(if ($w -lt 700) { 812 } else { 900 }); deviceScaleFactor = 1; mobile = ($w -lt 700) } | Out-Null }
  function Get-State { $s = Invoke-Js $stateJs; if ($s) { $s | ConvertFrom-Json } }
  # 화면을 열고 다 그려질 때까지 기다림 (0.6초쯤 그대로면 다 그린 것). 주소는 여기서만 만듦: 늘 localhost + ?mock=1
  function Open-Page([string]$p, [string]$how = '1') {
    Invoke-Js "sessionStorage.setItem('smokeGo', '$how')" | Out-Null
    Invoke-Cdp 'Page.navigate' @{ url = "$base$p`?mock=1" } | Out-Null
    $end = [DateTime]::UtcNow.AddSeconds(25); $same = 0; $last = ''; $st = $null; $blank = 0
    while ([DateTime]::UtcNow -lt $end -and $same -lt 3) {
      Wait-Ms 200; $s = Get-State; if (-not $s) { $same = 0; continue }; $st = $s
      if ($st.rs -ne 'complete') { $same = 0; continue }
      if (-not $st.n -and $st.site -and ++$blank -lt 40) { $same = 0; continue }   # 아직 그리는 중이거나 회색 자리 표시만 있음 (8초가 넘으면 빈 화면)
      $key = "$($st.page)|$($st.n)|$($st.len)|$($st.res)"; if ($key -eq $last) { $same++ } else { $same = 0; $last = $key }
    }
    return $st
  }
  function Get-Trouble($st, [string]$p) {
    if (-not $st) { return '화면이 열리지 않음' }
    if (-not $st.site) { return '공통 파일(js/common.js)이 돌지 않음' }
    if ($st.site -ne 'mock') { return "★ 가짜 DB 가 아님 ($($st.site))" }
    if ($st.page -ne $p) { return "다른 화면으로 넘어감: $($st.page)" }
    if (-not $st.n -or -not $st.len) { return '빈 화면' }
    if ($st.err) { return "화면에 오류가 보임: $($st.err)" }
    Get-Overflow $st
  }
  function Get-Overflow($st) { if ($st.sw -gt $st.w + 1) { "옆으로 밀림: 폭 $($st.w) 인데 $($st.sw) ($($st.wide))" }; if ($st.cut) { "오른쪽이 잘림: 폭 $($st.w) 에서 $($st.cut)" } }

  # ---- 가짜 DB 준비: (로그인이 켜져 있으면) 시험 로그인 · (멤버가 없으면) 시험용 멤버 → 이 상태를 기억해 두고 화면마다 되돌림
  $prepJs = @'
(async () => {
  const s = await FR.send(), phone = '010-0000-0001', name = '시험관리자';
  if (FR.SITE !== 'mock') throw new Error('가짜 DB 가 아님');
  if (s.login) {
    const [a] = await FR_MOCK.sql("SELECT name, phone FROM members WHERE role = 'admin' AND deleted = '' AND phone <> '' LIMIT 1");
    FR.keepLogin(await FR.send(a ? { action: 'login', ...a } : { action: 'setup', key: FR_MOCK.env.SETUP_KEY, name, phone }));
  }
  const L = await FR.call('memberList');
  if (L.members.filter(m => m.name !== name).length < 2) for (const [i, n] of ['시험직원1', '시험직원2', '시험직원3'].entries()) await FR.call('memberSave', { name: n, phone: '010-0000-001' + i, role: 'member', team_id: '', pos_id: '', days: '12345', t_in: '08:00', t_out: '18:00' });
  sessionStorage.setItem('smoke', JSON.stringify(Object.entries(localStorage)));
  return s.login ? 'on' : 'off';
})()
'@
  Set-Width 1280; Open-Page 'index.html' | Out-Null
  $failed = 0; $login = Invoke-Js $prepJs; $prepWhy = $script:evalWhy
  if (-not $login -and ($script:outside -match 'cdnjs')) { throw '가짜 DB 도구(cdnjs)를 인터넷에서 받지 못했습니다' }
  "산림생태복원팀 시스템 · 모든 화면 점검 (가짜 DB) — 화면 $($pages.Count)개 · 로그인 $(switch ($login) { 'on' { '켜짐 (시험관리자로 봄)' } 'off' { '꺼짐' } default { '알 수 없음' } })"; ''
  if (-not $login) { $failed++; "[ 실패 ]  가짜 DB 준비 : $prepWhy"; $script:errs | Select-Object -Unique | ForEach-Object { "            - $_" } }
  if ($lost) { $failed++; "[ 실패 ]  smoke-list.json : 없는 화면이 적혀 있음 ($($lost -join ' · '))" }

  # ---- 화면마다
  foreach ($p in $pages) {
    $why = New-Object Collections.Generic.List[string]; $done = 0; $count = 0; $t0 = $clock.Elapsed.TotalSeconds
    foreach ($w in @(@('PC', 1280, 'pc'), @('휴대폰', 375, 'phone'))) {
      $script:errs.Clear(); Set-Width $w[1]
      $bad = @(Get-Trouble (Open-Page $p) $p); foreach ($b in $bad) { $why.Add("$($w[0]): $b") }
      if (-not $bad -and $w[1] -lt 700) { Set-Width 320; Wait-Ms 300; $s = Get-State; if ($s) { Get-Overflow $s | ForEach-Object { $why.Add("$($w[0]): $_") } }; Set-Width $w[1] }
      $seen = @($script:errs | Select-Object -Unique); foreach ($e in $seen) { $why.Add("$($w[0]): $e") }   # 열 때 난 오류는 동작마다 되풀이해 적지 않음
      $mine = @($acts | Where-Object { $_.page -eq $p -and $(if ($_.on) { $_.on } else { 'pc' }) -eq $w[2] -and -not ($_.guest -and $login -ne 'on') })
      foreach ($a in $mine) {
        $count++; if ($bad) { continue }   # 화면이 안 열리면 누르지 않음
        $script:errs.Clear(); $x = ''; $s = Open-Page $p $(if ($a.guest) { 'guest' } else { '1' })
        if ($s.site -ne 'mock') { $x = '가짜 DB 가 아님' }
        foreach ($c in @($a.do)) {
          if ($x -or -not $c) { continue }
          if ($c -is [string]) { $q = ConvertTo-Js $c; $r = Wait-Js "(() => { $helpJs const e = `$S($q); if (!e) return 'none'; if (e.disabled) return 'off'; e.click(); return 'ok'; })()" 6; if ($r -ne 'ok') { $x = "누를 것이 없음: $c$(if ($r -eq 'off') { ' (막혀 있음)' }) $script:evalWhy" } }
          elseif ($c.set) { $q = ConvertTo-Js $c.set; $v = ConvertTo-Js ([string]$c.to); $r = Wait-Js "(() => { $helpJs const e = `$S($q); if (!e) return 'none'; e.focus(); e.value = $v; for (const n of ['input', 'change']) e.dispatchEvent(new Event(n, { bubbles: true })); return e.value === $v ? 'ok' : 'none'; })()" 6; if ($r -ne 'ok') { $x = "적을 칸이 없거나 값이 들어가지 않음: $($c.set) $script:evalWhy" } }
          elseif ($c.js) { if ((Invoke-Js "(async () => { $helpJs await ($($c.js)); return 'ok'; })()") -ne 'ok') { $x = "할 일에서 오류: $script:evalWhy" } }
          else { $x = "smoke-list.json 의 do 를 알 수 없음: $($c | ConvertTo-Json -Compress)" }
          Wait-Ms 150
        }
        if (-not $x -and -not $a.see -and -not $a.js) { $x = 'smoke-list.json 에 see 나 js 가 없음' }
        foreach ($v in @($a.see)) { if (-not $x -and $v -and (Wait-Js "(() => { $helpJs return `$S($(ConvertTo-Js $v)) ? 'ok' : 'none'; })()" 8) -ne 'ok') { $x = "보여야 할 것이 안 보임: $v $script:evalWhy" } }
        if (-not $x -and $a.js -and (Wait-Js "(async () => { $helpJs return (await ($($a.js))) ? 'ok' : 'none'; })()" 8) -ne 'ok') { $x = "맞아야 할 것이 틀림: $($a.js) $script:evalWhy" }
        Wait-Ms 150
        $bads = @($x) + @($script:errs | Select-Object -Unique | Where-Object { $seen -notcontains $_ }) | Where-Object { $_ }
        if ($bads) { foreach ($b in $bads) { $why.Add("$($w[0]) 동작 「$($a.name)」: $b") } } else { $done++ }
      }
    }
    '{0}  {1,-16} 동작 {2}/{3} · {4:N0}초' -f $(if ($why.Count) { '[ 실패 ]' } else { '[ 통과 ]' }), $p, $done, $count, ($clock.Elapsed.TotalSeconds - $t0)
    if ($why.Count) { $failed++; $why | ForEach-Object { "            - $_" } }
  }
  ''
  if ($script:outside.Count) { '참고 (실패로 치지 않음) — 인터넷에서 못 받은 것:'; $script:outside | Sort-Object -Unique | ForEach-Object { "  · $_" } }
  $code = if ($failed) { 1 } else { 0 }
  "결과: $(if ($failed) { "실패 $failed 건" } else { '모두 통과' }) · $([int]$clock.Elapsed.TotalSeconds)초"
}
catch { "점검을 돌리지 못했습니다: $($_.Exception.Message)"; $code = 2 }
finally {
  try { if ($ws -and $ws.State -eq 'Open') { Send-Raw '{"id":999999,"method":"Browser.close"}'; Start-Sleep -Milliseconds 400 } } catch {}
  try { Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($tag) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } } catch {}
  try { if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -Force } } catch {}
  for ($i = 0; $i -lt 10 -and (Test-Path -LiteralPath $prof); $i++) { try { Remove-Item -LiteralPath $prof -Recurse -Force -ErrorAction Stop } catch { Start-Sleep -Milliseconds 400 } }
}
exit $code
