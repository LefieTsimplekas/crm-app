# Run as the same Windows user that syncs the shared OneDrive folder.
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $SourcePdf,
    [Parameter(Mandatory)] [ValidatePattern('^[a-z0-9]+$')] [string] $ProjectRef,
    [Parameter(Mandatory)] [string] $KeyFile,
    [switch] $ConfigureKey
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($ConfigureKey) {
    $secureKey = Read-Host 'FLOOR_PLAN_SYNC_KEY' -AsSecureString
    if ($secureKey.Length -lt 40) { throw 'Use a random key of at least 40 characters.' }
    $secureKey | Export-Clixml -LiteralPath $KeyFile
    return
}

$file = Get-Item -LiteralPath $SourcePdf
if ($file.PSIsContainer -or $file.Extension -ine '.pdf') { throw 'The source must be a PDF file.' }
if ($file.Length -lt 5 -or $file.Length -gt 12MB) { throw 'The PDF must be between 5 bytes and 12 MiB.' }

$bytes = [System.IO.File]::ReadAllBytes($file.FullName)
$sha = [System.Security.Cryptography.SHA256]::Create()
try {
    $hash = [Convert]::ToBase64String($sha.ComputeHash($bytes))
} finally {
    $sha.Dispose()
}

$stateFile = "$KeyFile.$ProjectRef.sha256"
if ((Test-Path -LiteralPath $stateFile) -and (Get-Content -Raw -LiteralPath $stateFile).Trim() -eq $hash) { return }

$secureKey = Import-Clixml -LiteralPath $KeyFile
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
    $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    $request = @{
        Uri = "https://$ProjectRef.supabase.co/functions/v1/sync-floor-plan"
        Method = 'POST'
        Headers = @{ 'X-Floor-Plan-Sync-Key' = $key }
        ContentType = 'application/pdf'
        Body = $bytes
        MaximumRedirection = 0
        TimeoutSec = 90
        UseBasicParsing = $true
    }
    try {
        $response = Invoke-WebRequest @request
    } catch {
        throw 'Upload failed. Check the function logs and the project reference and sync key.'
    }
    if ($response.StatusCode -ne 204) { throw 'Upload was not confirmed.' }
    Set-Content -LiteralPath $stateFile -Value $hash -Encoding ASCII
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
}
