@echo off
cd /d "%~dp0Companion"
"%~dp0Companion\node.exe" "%~dp0Companion\server.cjs"
pause
