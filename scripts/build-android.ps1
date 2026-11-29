param([switch]$Mirror)

$ErrorActionPreference = 'Stop'
$android = Join-Path $PSScriptRoot '../mobile/android'
$localProperties = Join-Path $android 'local.properties'
$hasLocalSdk = (
    (Test-Path -LiteralPath $localProperties -PathType Leaf) -and
    (Select-String -LiteralPath $localProperties -Pattern '^\s*sdk\.dir\s*[:=]\s*\S' -Quiet)
)

if (-not $hasLocalSdk) {
    $sdkCandidates = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT)
    if ($env:LOCALAPPDATA) {
        $sdkCandidates += Join-Path $env:LOCALAPPDATA 'Android/Sdk'
    }
    $sdk = $sdkCandidates | Where-Object {
        $_ -and (Test-Path -LiteralPath $_ -PathType Container)
    } | Select-Object -First 1
    if (-not $sdk) {
        throw 'Android SDK not found. Open Android Studio > SDK Manager and set ANDROID_HOME to the Android SDK Location.'
    }
    $env:ANDROID_HOME = $sdk
    $env:ANDROID_SDK_ROOT = $sdk
    Write-Host "Android SDK: $sdk"
}

$gradleArgs = @(':app:assembleRelease')
if ($Mirror) {
    $gradleArgs += @(
        '--init-script', (Join-Path $PSScriptRoot 'gradle-maven-mirror.init.gradle'),
        '--refresh-dependencies', '--no-daemon',
        '-Dorg.gradle.internal.http.connectionTimeout=120000',
        '-Dorg.gradle.internal.http.socketTimeout=180000'
    )
}

Push-Location -LiteralPath $android
try {
    & ./gradlew.bat @gradleArgs
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
