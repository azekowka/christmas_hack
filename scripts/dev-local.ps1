# Dev server against the LOCAL Supabase stack (process env wins over .env.local in Next.js).
Set-Location (Join-Path $PSScriptRoot "..")
$status = npx supabase status -o env 2>$null
foreach ($line in $status) {
  if ($line -match '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY)="?([^"]*)"?$') { Set-Variable -Name ("sb_" + $Matches[1]) -Value $Matches[2] }
}
if (-not $sb_API_URL) { throw "local supabase is not running" }
$env:NEXT_PUBLIC_SUPABASE_URL = $sb_API_URL
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $sb_PUBLISHABLE_KEY
$env:SUPABASE_SECRET_KEY = $sb_SECRET_KEY
$env:NEXT_PUBLIC_SITE_URL = "http://localhost:3100"
npx next dev -p 3100
