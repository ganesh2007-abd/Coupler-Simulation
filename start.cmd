@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    py -3.12 -m venv .venv
    if errorlevel 1 goto fail
)
".venv\Scripts\python.exe" -c "import numpy,scipy; assert numpy.__version__=='2.5.5' and scipy.__version__=='1.18.1'" >nul 2>&1
if errorlevel 1 (
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt
    if errorlevel 1 goto fail
)
".venv\Scripts\python.exe" server.py %*
if errorlevel 1 goto fail
exit /b 0
:fail
echo Startup failed. Check Python 3.12, dependencies and whether port 8765 is already in use.
pause
exit /b 1
