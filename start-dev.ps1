# Starts both FastAPI backend (port 8000) and Next.js frontend (port 3000) in separate terminals.
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting Wealth AI FastAPI Backend on http://localhost:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; .\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8000"

Write-Host "Starting Wealth AI Next.js Frontend on http://localhost:3000 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"
