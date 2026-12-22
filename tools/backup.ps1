# 배포 DB 를 파일 하나로 내려받음 (DB 는 읽기만 함)
#   … -File tools\backup.ps1            지금 한 번
#   … -File tools\backup.ps1 -Setup     지금 한 번 + 매주 수요일 9시 자동 (이 PC 가 켜져 있을 때)
#   … -File tools\backup.ps1 -Status    걸려 있는지 · 마지막 백업     … -Unregister 자동 풀기
# 로그인을 쓰는 동안에는 tools\my-login.json 의 name 과 pass(관리자 계정) 또는 phone(관리자인 직원)이 필요함. 같은 파일에 "backupDest" 를 적으면 저장 폴더를 바꿈 (안 적으면 내 문서\산림생태복원-백업)
# 백업 파일에는 이름 · 연락처가 있으므로 메일 · 메신저로 보내지 않는다. 최근 12개만 남긴다
param([switch]$Setup, [switch]$Status, [switch]$Unregister)
. "$PSScriptRoot\common.ps1"
$task = '산림생태복원 백업'; $keep = 12
if ($Unregister) { if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName $task -Confirm:$false; '자동 백업을 풀었습니다 (받아 둔 파일은 그대로).' } else { '걸려 있는 자동 백업이 없습니다.' }; exit 0 }
$cfg = $null; if (Test-Path -LiteralPath $LoginPath) { try { $cfg = Get-Content -LiteralPath $LoginPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch {} }
$dest = if ($cfg -and $cfg.backupDest) { [string]$cfg.backupDest } else { Join-Path ([Environment]::GetFolderPath('MyDocuments')) '산림생태복원-백업' }
function Get-Backups { if (Test-Path -LiteralPath $dest) { Get-ChildItem -LiteralPath $dest -Filter 'forest-backup-*.json' -File | Sort-Object Name -Descending } }
if ($Status) {
  $on = [bool](Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue); $last = Get-Backups | Select-Object -First 1
  '매주 자동   : ' + $(if ($on) { '걸려 있음' } else { '안 걸려 있음' })
  $days = if ($last) { [int]((Get-Date) - $last.LastWriteTime).TotalDays } else { 9999 }
  '마지막 백업 : ' + $(if ($last) { "$($last.FullName)  ($days 일 전)" } else { '없음' })
  exit $(if ($on -and $days -le 8) { 0 } else { 3 })
}
if ([IO.Path]::GetFullPath($dest).StartsWith([IO.Path]::GetFullPath($Repo), [StringComparison]::OrdinalIgnoreCase)) { '저장 폴더가 저장소 안입니다 — 공개될 수 있어 멈춥니다. my-login.json 의 backupDest 를 다른 곳으로 바꿔 주세요.'; exit 2 }
$login = $null; if ((Get-Server $Servers.prod).login) { $login = Read-Login; if (-not $login) { exit 2 } }   # 로그인을 쓰는 서버일 때만

New-Item -ItemType Directory -Force -Path $dest | Out-Null
$log = Join-Path $dest 'backup-log.txt'
function Write-Log([string]$s) { $s = (Get-Date -Format 'yyyy-MM-dd HH:mm') + '  ' + $s; $s; try { [IO.File]::AppendAllText($log, $s + "`r`n", (New-Object Text.UTF8Encoding $true)) } catch {} }
$token = ''; $name = 'forest-backup-' + (Get-Date -Format 'yyyy-MM-dd-HHmmss') + '.json'; $part = Join-Path $dest ($name + '.part')
try {
  $sv = $Servers.prod; $j = Get-Server $sv
  if ($j.api -le 0) { throw '배포 서버에 우리 서버 코드가 없거나 응답하지 않습니다' }
  if ($j.dbMatch -ne $true) { throw '배포 서버의 DB 가 배포 DB 로 확인되지 않습니다 (아직 한 번도 쓰지 않았거나 연결이 바뀜 · tools\check.ps1 확인)' }
  $token = Open-Session $sv $login
  $tables = (Read-Reply (Send-Api $sv ('{"action":"export","token":"' + $token + '"}'))).tables
  $counts = @(); $w = New-Object IO.StreamWriter($part, $false, $Utf8)
  try {
    $w.Write('{"app":"' + $App + '","at":"' + (Get-Date).ToUniversalTime().ToString('s') + 'Z","tables":{'); $firstT = $true
    foreach ($t in $tables) {
      if (-not $firstT) { $w.Write(',') }; $firstT = $false; $w.Write('"' + $t + '":[')
      $st = @{ first = $true }
      $n = Read-Table $sv $token $t { param($rows) if (-not $st.first) { $w.Write(',') }; $st.first = $false; $w.Write($rows) }
      $w.Write(']'); $counts += "$t $n"
    }
    $w.Write('}}')
  } finally { $w.Close() }
  Move-Item -LiteralPath $part -Destination (Join-Path $dest $name)
  Get-Backups | Select-Object -Skip $keep | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force }
  Write-Log "성공  $name  ($($counts -join ' · ')줄)"
} catch { if (Test-Path -LiteralPath $part) { Remove-Item -LiteralPath $part -Force }; Write-Log ('실패  ' + $_.Exception.Message); exit 1 } finally { Close-Session $Servers.prod $token }

if ($Setup) {
  $a = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $PSCommandPath + '"')
  Register-ScheduledTask -TaskName $task -Action $a -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Wednesday -At 9am) -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -Force | Out-Null
  "매주 수요일 9시 자동 백업을 걸었습니다.  저장 폴더: $dest"
}
exit 0
