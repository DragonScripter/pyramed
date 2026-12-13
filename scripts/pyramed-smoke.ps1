<#!
.SYNOPSIS
    Runs the deployed PyraMed API smoke test without storing credentials.

.DESCRIPTION
    The script exercises the scripted demo scenario, checks protected endpoints,
    and verifies that a lower-privileged account receives HTTP 403. Credentials
    are supplied through parameters or environment variables only.
#>

[CmdletBinding()]
param(
    [string]$BaseUrl = 'https://pyramed.minte.tech',
    [string]$DemoEmail = $env:PYRAMED_DEMO_EMAIL,
    [string]$DemoPassword = $env:PYRAMED_DEMO_PASSWORD,
    [string]$ForbiddenEmail = $env:PYRAMED_FORBIDDEN_EMAIL,
    [string]$ForbiddenPassword = $env:PYRAMED_FORBIDDEN_PASSWORD,
    [string]$ForbiddenEndpoint = '/api/operations/metrics'
)

$ErrorActionPreference = 'Stop'
if (-not $PSBoundParameters.ContainsKey('BaseUrl') -and $env:PYRAMED_BASE_URL) {
    $BaseUrl = $env:PYRAMED_BASE_URL
}
$BaseUrl = $BaseUrl.TrimEnd('/')

function Assert-Condition {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw "Smoke test failed: $Message" }
}

function Invoke-Api {
    param(
        [string]$Path,
        [string]$Method = 'GET',
        [object]$Body,
        [string]$Token,
        [int[]]$ExpectedStatus = @(200)
    )

    $headers = @{}
    if ($Token) { $headers.Authorization = "Bearer $Token" }
    $request = @{
        Uri = "$BaseUrl$Path"
        Method = $Method
        Headers = $headers
        ContentType = 'application/json'
    }
    if ($null -ne $Body) { $request.Body = $Body | ConvertTo-Json -Compress }

    try {
        $response = Invoke-WebRequest @request
    } catch [System.Net.WebException] {
        $response = $_.Exception.Response
    }
    if ($null -eq $response) { throw "Smoke test failed: no HTTP response for $Method $Path" }
    Assert-Condition ($ExpectedStatus -contains [int]$response.StatusCode) `
        "$Method $Path returned HTTP $($response.StatusCode); expected $($ExpectedStatus -join ', ')"

    $payload = $null
    if ($response.Content -is [string]) {
        $content = $response.Content
    } elseif ($response.Content -and $response.Content.PSObject.Methods.Name -contains 'ReadAsStringAsync') {
        $content = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    } else {
        $reader = New-Object System.IO.StreamReader($response.GetResponseStream())
        try { $content = $reader.ReadToEnd() } finally { $reader.Dispose() }
    }
    if ($content) { $payload = $content | ConvertFrom-Json }
    [pscustomobject]@{ Response = $response; Payload = $payload }
}

function Get-AccessToken {
    param([string]$Email, [string]$Password)
    Assert-Condition (-not [string]::IsNullOrWhiteSpace($Email)) 'A login email is required.'
    Assert-Condition (-not [string]::IsNullOrWhiteSpace($Password)) 'A login password is required.'
    $login = Invoke-Api '/api/auth/login' 'POST' @{ email = $Email; password = $Password }
    Assert-Condition (-not [string]::IsNullOrWhiteSpace($login.Payload.accessToken)) 'Login did not return an access token.'
    $login.Payload.accessToken
}

Write-Host "Checking $BaseUrl"
$demoToken = Get-AccessToken $DemoEmail $DemoPassword

$start = Invoke-Api '/api/scenario/start' 'POST' $null $demoToken
$scenarioId = [string]$start.Payload.scenarioId
$scenarioGuid = [Guid]::Empty
Assert-Condition ([Guid]::TryParse($scenarioId, [ref]$scenarioGuid)) 'Scenario start did not return a valid scenarioId.'

$descriptions = @()
foreach ($expectedBeat in 1..4) {
    $advance = Invoke-Api '/api/scenario/advance' 'POST' @{ scenarioId = $scenarioId } $demoToken
    Assert-Condition ([int]$advance.Payload.beat -eq $expectedBeat) `
        "Scenario advanced to beat $($advance.Payload.beat); expected $expectedBeat."
    $descriptions += [string]$advance.Payload.description
}

Assert-Condition (($descriptions -join ' ') -match 'Normal vitals') 'Normal vital beat was not observed.'
Assert-Condition (($descriptions -join ' ') -match 'alert') 'Abnormal vital/alert beat was not observed.'

$metrics = Invoke-Api '/api/operations/metrics' 'GET' $null $demoToken
Assert-Condition ($null -ne $metrics.Payload) 'Operations metrics returned no payload.'

$reset = Invoke-Api '/api/scenario/reset' 'POST' @{ scenarioId = $scenarioId } $demoToken
Assert-Condition ([string]$reset.Payload.message -eq 'Scenario reset.') 'Scenario reset did not succeed.'

if ($ForbiddenEmail -and $ForbiddenPassword) {
    $forbiddenToken = Get-AccessToken $ForbiddenEmail $ForbiddenPassword
    Invoke-Api $ForbiddenEndpoint 'GET' $null $forbiddenToken @(403) | Out-Null
    Write-Host "PASS: lower-privilege account received HTTP 403 from $ForbiddenEndpoint"
} else {
    Write-Warning 'Skipping 403 check: set PYRAMED_FORBIDDEN_EMAIL and PYRAMED_FORBIDDEN_PASSWORD.'
}

Write-Host 'PASS: public deployment API smoke test completed.'
