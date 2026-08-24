@echo off
echo Starting Supply Chain Backend...
cd /d D:\supply_chain\backend
D:\supply_chain\.venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8000
pause
