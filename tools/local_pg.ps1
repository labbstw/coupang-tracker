# Local throwaway PostgreSQL (portable build in ../.pgdata) for testing the collector.
# Usage:  .\tools\local_pg.ps1 start | stop
# PostgreSQL's initdb/pg_ctl choke on non-ASCII paths, so we reach .pgdata through an ASCII junction.
param([Parameter(Mandatory)][ValidateSet('start', 'stop')][string]$Action)

$pgdata = Join-Path (Split-Path $PSScriptRoot -Parent) '.pgdata'
$link = 'I:\kp_pg'
if (-not (Test-Path $link)) { New-Item -ItemType Junction -Path $link -Target $pgdata | Out-Null }
$bin = "$link\bin\pgsql\bin"

if ($Action -eq 'start') {
    Start-Process -FilePath "$bin\pg_ctl.exe" -ArgumentList "-D `"$link\data`" -o `"-p 54329`" -l `"$link\pg.log`" start" -WindowStyle Hidden -Wait
    Write-Host 'DATABASE_URL=postgresql://postgres@127.0.0.1:54329/kupang_test'
} else {
    Start-Process -FilePath "$bin\pg_ctl.exe" -ArgumentList "-D `"$link\data`" -m fast stop" -WindowStyle Hidden -Wait
}
