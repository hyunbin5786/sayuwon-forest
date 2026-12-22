# 관리자 계정을 등록할 때(처음 · 비밀번호를 잊었을 때) 쓰는 열쇠(SETUP_KEY). 값은 화면에 찍지 않고 클립보드에만 넣음
#   … -File tools\setup-key.ps1          열쇠를 만들어(이미 있으면 그대로) 클립보드에 → Cloudflare 와 등록 화면에 붙여 넣음
#   … -File tools\setup-key.ps1 -Clear   등록이 끝난 뒤: 이 PC 의 열쇠 파일과 클립보드를 지움 (Cloudflare 의 SETUP_KEY 는 사람이 지움)
# 열쇠 파일 tools\setup-key.txt 는 저장소에 올라가지 않는다 (.gitignore 의 *-key.txt)
param([switch]$Clear)
. "$PSScriptRoot\common.ps1"
$path = Join-Path $PSScriptRoot 'setup-key.txt'
if ($Clear) { if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Force }; Set-Clipboard -Value ' '; '이 PC 의 등록 열쇠를 지웠습니다. Cloudflare › 서버 › Settings › Variables and Secrets 의 SETUP_KEY 도 지워 주세요.'; exit 0 }
if (-not (Test-Path -LiteralPath $path)) { $b = New-Object byte[] 24; (New-Object Security.Cryptography.RNGCryptoServiceProvider).GetBytes($b); [IO.File]::WriteAllText($path, (($b | ForEach-Object { $_.ToString('x2') }) -join ''), $Utf8) }
Set-Clipboard -Value ([IO.File]::ReadAllText($path).Trim())
'등록 열쇠를 클립보드에 넣었습니다. Cloudflare 의 서버 › Settings › Variables and Secrets › Secret · SETUP_KEY 에 붙여 넣고, 사이트의 「관리자 로그인 › 관리자 계정 등록」 에도 같은 값을 붙여 넣습니다.'
