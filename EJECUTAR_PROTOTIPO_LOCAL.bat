@echo off
chcp 65001 > nul
title AsistIA TEINCO - Prototipo Autónomo
cd /d "%~dp0"
py -3.13 -m uvicorn app.main:app --host 127.0.0.1 --port 8000
if %errorlevel% neq 0 (
    python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
)
pause
