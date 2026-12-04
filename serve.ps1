# Local web server for previewing the site AND for the Studio to save into it.
# Run:  powershell -ExecutionPolicy Bypass -File serve.ps1     then open http://localhost:8080/studio.html
# Saving (HTTP PUT) is only possible from this machine and only into photos/ and js/photos-data.js.
param([int]$Port = 8080)
$root = [IO.Path]::GetFullPath($PSScriptRoot)
$types = @{ ".html"="text/html; charset=utf-8"; ".css"="text/css"; ".js"="application/javascript; charset=utf-8"; ".jpg"="image/jpeg"; ".jpeg"="image/jpeg"; ".png"="image/png"; ".svg"="image/svg+xml"; ".json"="application/json"; ".webp"="image/webp"; ".md"="text/plain; charset=utf-8" }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
Write-Host "Serving $root at http://localhost:$Port/  (Studio: http://localhost:$Port/studio.html)"
while ($l.IsListening) {
  $c = $l.GetContext()
  $rq = $c.Request; $rs = $c.Response
  try {
    $p = [Uri]::UnescapeDataString($rq.Url.AbsolutePath.TrimStart('/'))
    if ($p -eq "") { $p = "index.html" }
    $f = [IO.Path]::GetFullPath((Join-Path $root $p))
    $inside = $f.StartsWith($root + [IO.Path]::DirectorySeparatorChar)
    if ($rq.HttpMethod -eq "GET" -and $p -eq "__studio") {
      $b = [Text.Encoding]::UTF8.GetBytes("ok"); $rs.OutputStream.Write($b, 0, $b.Length)
    } elseif ($rq.HttpMethod -eq "PUT") {
      $rel = $p -replace '\\', '/'
      $allowed = ($rel -match '^photos/[A-Za-z0-9_\-]+\.(jpg|jpeg|png|webp)$') -or ($rel -eq 'js/photos-data.js')
      if ($inside -and $allowed -and $rq.IsLocal) {
        New-Item -ItemType Directory -Force -Path (Split-Path $f) | Out-Null
        $ms = New-Object IO.MemoryStream; $rq.InputStream.CopyTo($ms)
        [IO.File]::WriteAllBytes($f, $ms.ToArray())
        Write-Host "saved $rel ($($ms.Length) bytes)"
        $rs.StatusCode = 201
      } else { $rs.StatusCode = 403 }
    } elseif ($inside -and (Test-Path $f -PathType Leaf)) {
      $b = [IO.File]::ReadAllBytes($f)
      $t = $types[[IO.Path]::GetExtension($f).ToLower()]; if (-not $t) { $t = "application/octet-stream" }
      $rs.ContentType = $t
      $rs.Headers.Add("Cache-Control", "no-store")
      $rs.OutputStream.Write($b, 0, $b.Length)
    } else { $rs.StatusCode = 404 }
  } catch { $rs.StatusCode = 500; Write-Host $_ }
  $rs.Close()
}
