@echo off
setlocal
rem Diagnostic route for this service only. Never change Windows DNS or the default profile.
set "browser=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%browser%" set "browser=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not exist "%browser%" set "browser=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%browser%" (
  echo Chrome or Edge is required.
  pause
  exit /b 1
)
rem A previously resolved media endpoint. Require valid TLS for the real hostname
rem and the expected unauthenticated session response before using this route.
set "edge=188.114.96.4"
set "host=media.1001100.online"
set "url=https://1001100.online/player.html?v=115"
set "profile=%LocalAppData%\Zerkalius\PlayerBrowser"
"%SystemRoot%\System32\curl.exe" -q --silent --show-error --max-time 6 --resolve "%host%:443:%edge%" --request POST --header "Origin: https://1001100.online" --output NUL --write-out "%%{http_code}" "https://%host%/mayatnik-api/checkpoints/session" | "%SystemRoot%\System32\findstr.exe" /x "401" >NUL
if errorlevel 1 (
  echo The alternate route is unavailable. Opening the normal site.
  if /i "%~1"=="--check" exit /b 1
  start "" "%browser%" "%url%"
  exit /b
)
if /i "%~1"=="--check" exit /b 0
start "" "%browser%" --user-data-dir="%profile%" --no-first-run --no-default-browser-check "--host-resolver-rules=MAP %host% %edge%" --new-window "%url%"
