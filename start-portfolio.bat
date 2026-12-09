@echo off
setlocal
cd /d "%~dp0"
set PORT=8080

where node >nul 2>nul
if %errorlevel%==0 (
  echo Starting full Portfolio Backend + SQLite + Sync Server at http://localhost:%PORT%/
  echo Keep this window open while using the portfolio or Admin Dashboard. Press Ctrl+C to stop.
  start "" http://localhost:%PORT%/
  node server.js
  goto :eof
)

echo Node.js not found — starting static preview server at http://localhost:%PORT%/
echo Note: Backend Admin Dashboard, SQLite, and OAuth require Node.js v22+ (`node server.js`).
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$listener = New-Object System.Net.HttpListener;" ^
  "$listener.Prefixes.Add('http://localhost:%PORT%/');" ^
  "$listener.Start();" ^
  "Start-Process 'http://localhost:%PORT%/';" ^
  "$root = (Get-Location).Path;" ^
  "$mime = @{ '.html'='text/html; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.js'='application/javascript; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.pdf'='application/pdf'; '.svg'='image/svg+xml'; '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.webp'='image/webp' };" ^
  "while ($listener.IsListening) {" ^
  "  $ctx = $listener.GetContext();" ^
  "  $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'));" ^
  "  if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' };" ^
  "  $file = Join-Path $root $rel;" ^
  "  if (Test-Path $file -PathType Leaf) {" ^
  "    $ext = [System.IO.Path]::GetExtension($file).ToLower();" ^
  "    $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' };" ^
  "    $bytes = [System.IO.File]::ReadAllBytes($file);" ^
  "    $ctx.Response.ContentLength64 = $bytes.Length;" ^
  "    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length);" ^
  "  } else {" ^
  "    $ctx.Response.StatusCode = 404;" ^
  "  }" ^
  "  $ctx.Response.Close();" ^
  "}"
