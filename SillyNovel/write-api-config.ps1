# Write API config to config.json using Windows DPAPI (compatible with Electron safeStorage)
Add-Type -AssemblyName System.Security

$configPath = "C:\Users\heor\AppData\Roaming\SillyNovel\config.json"

$apiKey = "sk-b9baa98b930c430ba5c0886f36892a0a"
$apiEndpoint = "https://api.deepseek.com"
$modelName = "DeepSeek-V4-Flash"
$humanityLevel = "medium"
$autoSaveInterval = 30000
$provider = "openai"

Write-Host "========================================"
Write-Host "  Write API Config"
Write-Host "========================================"
Write-Host "[config] path: $configPath"

if (Test-Path $configPath) {
    $config = Get-Content $configPath -Raw | ConvertFrom-Json
    Write-Host "[config] existing config loaded"
} else {
    $config = [PSCustomObject]@{}
    Write-Host "[config] not exist, will create new"
}

# Encrypt apiKey via DPAPI CurrentUser scope
$plainBytes = [System.Text.Encoding]::UTF8.GetBytes($apiKey)
$encryptedBytes = [System.Security.Cryptography.ProtectedData]::Protect(
    $plainBytes,
    $null,
    [System.Security.Cryptography.DataProtectionScope]::CurrentUser
)
$encryptedBase64 = [Convert]::ToBase64String($encryptedBytes)
Write-Host "[config] apiKey encrypted (base64, $($encryptedBase64.Length) chars)"

$apiConfig = [PSCustomObject]@{
    apiEndpoint = $apiEndpoint
    apiKey = $encryptedBase64
    modelName = $modelName
    humanityLevel = $humanityLevel
    autoSaveInterval = $autoSaveInterval
    provider = $provider
}

$config | Add-Member -NotePropertyName "apiConfig" -NotePropertyValue $apiConfig -Force

$json = $config | ConvertTo-Json -Depth 10
[System.IO.File]::WriteAllText($configPath, $json, [System.Text.Encoding]::UTF8)
Write-Host "[config] config written"

# Verify: read and decrypt
$verifyConfig = Get-Content $configPath -Raw | ConvertFrom-Json
if ($verifyConfig.apiConfig.apiKey) {
    $verifyBytes = [Convert]::FromBase64String($verifyConfig.apiConfig.apiKey)
    $decryptedBytes = [System.Security.Cryptography.ProtectedData]::Unprotect(
        $verifyBytes,
        $null,
        [System.Security.Cryptography.DataProtectionScope]::CurrentUser
    )
    $decryptedKey = [System.Text.Encoding]::UTF8.GetString($decryptedBytes)
    if ($decryptedKey -eq $apiKey) {
        Write-Host "[verify] OK: apiKey decrypt matches original"
    } else {
        Write-Host "[verify] FAIL: apiKey mismatch"
        exit 1
    }
}

Write-Host ""
Write-Host "========================================"
Write-Host "  API Config Written Successfully!"
Write-Host "========================================"
Write-Host "endpoint: $apiEndpoint"
Write-Host "model: $modelName"
Write-Host "provider: $provider"
$maskedKey = $apiKey.Substring(0, 8) + "..." + $apiKey.Substring($apiKey.Length - 4)
Write-Host "apiKey: $maskedKey"
