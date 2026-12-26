[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\z')]
    [string]$Version,

    [string]$Remote = 'origin',

    [switch]$Apply
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$stableRef = 'refs/heads/stable'
$releaseRef = "refs/tags/sdd-engineering--v$Version"

function Invoke-StableGit {
    param([string[]]$Arguments)
    $output = & git -C $root @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "git $($Arguments[0]) failed with exit code $LASTEXITCODE."
    }
    return $output
}

$null = Invoke-StableGit @('remote', 'get-url', '--', $Remote)
$remoteRefs = @{}
foreach ($line in (Invoke-StableGit @('ls-remote', '--refs', '--', $Remote, $releaseRef, $stableRef))) {
    if ($line -match '^([0-9a-f]+)\t(.+)$') {
        $remoteRefs[$Matches[2]] = $Matches[1]
    }
}
if (-not $remoteRefs.ContainsKey($releaseRef)) {
    throw "$Remote does not have $releaseRef."
}

$refsToFetch = @($releaseRef)
$parent = $remoteRefs[$stableRef]
if ($parent) {
    $refsToFetch += $stableRef
}
$null = Invoke-StableGit (@('fetch', '--no-tags', '--no-write-fetch-head', '--', $Remote) + $refsToFetch)
$tagObject = $remoteRefs[$releaseRef]
$release = Invoke-StableGit @('rev-parse', '--verify', "$tagObject^{commit}")
$tree = Invoke-StableGit @('rev-parse', '--verify', "$release^{tree}")
foreach ($path in @('plugins/sdd-engineering/.claude-plugin/plugin.json', 'plugins/sdd-engineering/plugin.json')) {
    $manifest = (Invoke-StableGit @('show', "${release}:$path") | Out-String) | ConvertFrom-Json
    if ($manifest.name -cne 'sdd-engineering' -or $manifest.version -cne $Version) {
        throw "$releaseRef does not contain sdd-engineering $Version in '$path'."
    }
}

if ($parent -and (Invoke-StableGit @('rev-parse', '--verify', "$parent^{tree}")) -eq $tree) {
    Write-Output "$Remote/stable already serves sdd-engineering $Version ($release)."
    return
}

Write-Output "$Remote/stable will serve the tree from $releaseRef ($release)."
if (-not $Apply) {
    Write-Output 'Preview only. Pass -Apply after verifying the release and evidence.'
    return
}

$target = $release
if ($parent) {
    $target = Invoke-StableGit @('commit-tree', $tree, '-p', $parent,
        '-m', "Set stable to sdd-engineering $Version", '-m', "Release commit: $release")
}
$null = Invoke-StableGit @('push', '--', $Remote, "${target}:$stableRef")
Write-Output "$Remote/stable now serves sdd-engineering $Version at $target (release $release)."
