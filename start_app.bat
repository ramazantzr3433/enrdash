@echo off
setlocal

set "ROOT_DIR=%~dp0"

rem MongoDB baglantisi: backend\.env icindeki MONGO_URL / DB_NAME / COLLECTION_PREFIX

start "E&R Backend" /D "%ROOT_DIR%backend" cmd /k ""%ROOT_DIR%.venv\Scripts\python.exe" -m uvicorn server:app --host 0.0.0.0 --port 8001"

timeout /t 3 /nobreak >nul

start "E&R Frontend" /D "%ROOT_DIR%frontend" cmd /k "corepack yarn start"

timeout /t 8 /nobreak >nul
start "" "http://localhost:3000"

endlocal
