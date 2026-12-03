# Run as the Windows user that syncs the OneDrive folder.
[CmdletBinding(DefaultParameterSetName = 'Single')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Single')] [string] $SourcePdf,
    [Parameter(Mandatory, ParameterSetName = 'Workbook')] [string] $SourceWorkbook,
    [Parameter(Mandatory, ParameterSetName = 'Folder')] [string] $SourceFolder,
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

$endpoint = "https://$ProjectRef.supabase.co/functions/v1/sync-floor-plan"
$secureKey = Import-Clixml -LiteralPath $KeyFile
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
    $headers = @{ 'X-Floor-Plan-Sync-Key' = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }

    function Sync-File([string] $Path, [string] $Id, [bool] $NeedsInitialUpload, [switch] $Workbook) {
        $file = Get-Item -LiteralPath $Path
        $extension = if ($Workbook) { '.xlsx' } else { '.pdf' }
        $maxBytes = if ($Workbook) { 6MB } else { 12MB }
        $contentType = if ($Workbook) { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } else { 'application/pdf' }
        if ($file.PSIsContainer -or $file.Extension -ine $extension) { throw "The source must be a $extension file." }
        if ($file.Length -lt 5 -or $file.Length -gt $maxBytes) { throw "The file must be between 5 and $maxBytes bytes." }

        $bytes = [System.IO.File]::ReadAllBytes($file.FullName)
        $sha = [System.Security.Cryptography.SHA256]::Create()
        try {
            $hash = [Convert]::ToBase64String($sha.ComputeHash($bytes))
        } finally {
            $sha.Dispose()
        }

        $stateFile = "$KeyFile.$ProjectRef.sha256"
        $requestHeaders = $headers.Clone()
        if ($Workbook) {
            $stateFile = "$KeyFile.$ProjectRef.interest-forms.sha256"
            $requestHeaders['X-Team-Workbook'] = 'interest-forms.xlsx'
        } elseif ($Id) {
            $stateFile = "$KeyFile.$ProjectRef.$Id.sha256"
            $requestHeaders['X-Floor-Plan-Id'] = $Id
        }
        if (!$NeedsInitialUpload -and (Test-Path -LiteralPath $stateFile) -and
            (Get-Content -Raw -LiteralPath $stateFile).Trim() -eq $hash) { return }

        try {
            $response = Invoke-WebRequest -Uri $endpoint -Method Post -Headers $requestHeaders -ContentType $contentType -Body $bytes -MaximumRedirection 0 -TimeoutSec 90 -UseBasicParsing
        } catch {
            throw 'Upload failed. Check the function logs and the project reference and sync key.'
        }
        if ($response.StatusCode -ne 204) { throw 'Upload was not confirmed.' }
        Set-Content -LiteralPath $stateFile -Value $hash -Encoding ASCII
        Write-Output "Synced: $($file.Name)"
    }

    if ($PSCmdlet.ParameterSetName -eq 'Workbook') {
        Sync-File $SourceWorkbook '' $false -Workbook
        return
    }

    if ($PSCmdlet.ParameterSetName -eq 'Single') {
        Sync-File $SourcePdf '' $false
        return
    }

    $folder = Get-Item -LiteralPath $SourceFolder
    if (!$folder.PSIsContainer) { throw 'The source folder must be a directory.' }
    try {
        $entries = Invoke-RestMethod -Uri $endpoint -Method Get -Headers $headers -MaximumRedirection 0 -TimeoutSec 30 -UseBasicParsing
    } catch {
        throw 'Could not read the catalog. Check that the updated function is deployed.'
    }
    $failed = 0
    foreach ($entry in @($entries)) {
        if ($null -eq $entry) { continue }
        $name = [string] $entry.file_name
        $id = [string] $entry.id
        if ($name -notmatch '^[^\\/:*?"<>|\x00-\x1f]+\.pdf$' -or $id -notmatch '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$') {
            Write-Warning 'Skipped an invalid catalog entry.'
            $failed++
            continue
        }
        $path = Join-Path $folder.FullName $name
        try {
            Sync-File $path $id ($null -eq $entry.synced_at)
        } catch {
            Write-Warning "Could not sync $name. Check that the PDF exists locally, is readable and is fully synced."
            $failed++
        }
    }
    $original = Join-Path $folder.FullName 'Hall 13.pdf'
    if (Test-Path -LiteralPath $original -PathType Leaf) {
        Sync-File $original '' $false
    }
    if ($failed) { throw "$failed catalog file(s) could not be synchronized." }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
}
