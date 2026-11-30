$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
Write-Host 'Starting native Supabase in Ubuntu (no Docker)...'
wsl.exe -d Ubuntu-24.04 -u monu -- bash -lc 'cd /home/monu/backend; supabase start --runtime native --eager --exclude functions,analytics,pooler,studio > /home/monu/startup.log 2>&1'
if ($LASTEXITCODE -ne 0) { throw 'Backend startup failed. See /home/monu/startup.log in Ubuntu.' }
Write-Host 'Backend ready. Starting CRM at http://localhost:3000'
if (Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue) { Write-Host 'Port 3000 is already in use. Open http://localhost:3000 or stop that server first.'; exit 0 }
npm.cmd run dev -- --hostname 127.0.0.1

