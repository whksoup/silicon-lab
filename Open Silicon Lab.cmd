@echo off
setlocal
title Silicon Lab
cd /d "%~dp0"
where py.exe >nul 2>nul
if errorlevel 1 goto usepython
py -3 "%~dp0server.py" %*
goto done
:usepython
python "%~dp0server.py" %*
:done
set "lab_exit=%errorlevel%"
if not "%lab_exit%"=="0" pause
exit /b %lab_exit%

