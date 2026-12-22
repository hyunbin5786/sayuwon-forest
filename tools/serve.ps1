# 이 컴퓨터에서 화면 띄워 보기
#   powershell -ExecutionPolicy Bypass -File tools\serve.ps1
#   http://localhost:8787/?mock=1  가짜 DB (켜기 ?mock=1 · 빈 DB 로 새로 ?mock=empty · 끄기 ?mock=0) · 가짜 DB 가 아니면 테스트 DB 를 씀
param([int]$Port = $(if ($env:PORT -match '^\d+$') { [int]$env:PORT } else { 8787 }))
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
$root = (Split-Path $PSScriptRoot -Parent).TrimEnd('\') + '\'
$types = @{ '.html' = 'text/html'; '.css' = 'text/css'; '.js' = 'text/javascript'; '.json' = 'application/json'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg' }
$l = New-Object Net.HttpListener; $l.Prefixes.Add("http://localhost:$Port/")
try { $l.Start() } catch { "포트 $Port 를 열 수 없습니다 — 다른 번호로: -Port 8790"; exit 1 }
"열렸습니다: http://localhost:$Port/?mock=1   (끄기: Ctrl+C)"
try {
  while ($l.IsListening) {
    $c = $l.GetContext()
    try {
      $p = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath.TrimStart('/')); if (-not $p -or $p.EndsWith('/')) { $p += 'index.html' }
      $f = [IO.Path]::GetFullPath((Join-Path $root $p)); $ct = $types[[IO.Path]::GetExtension($f).ToLower()]
      $rel = if ($f.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { $f.Substring($root.Length) } else { '.' }
      if ($ct -and $rel -notmatch '^(\.|tools\\)' -and (Test-Path -LiteralPath $f -PathType Leaf)) {   # 폴더 밖 · 숨은 폴더 · 도구 폴더(열쇠)는 주지 않음
        $b = [IO.File]::ReadAllBytes($f); $c.Response.ContentType = $ct + '; charset=utf-8'; $c.Response.Headers.Add('Cache-Control', 'no-store')
        $c.Response.ContentLength64 = $b.Length; $c.Response.OutputStream.Write($b, 0, $b.Length)
      } else { $c.Response.StatusCode = 404 }
    } catch { try { $c.Response.StatusCode = 500 } catch {} }
    try { $c.Response.Close() } catch {}
  }
} finally { $l.Stop() }
