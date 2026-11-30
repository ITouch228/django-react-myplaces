param([switch]$Mirror)

$ErrorActionPreference = 'Stop'
$android = Join-Path $PSScriptRoot '../mobile/android'
$localProperties = Join-Path $android 'local.properties'
$sdk = $null
if (Test-Path -LiteralPath $localProperties -PathType Leaf) {
    $sdkSetting = Select-String -LiteralPath $localProperties -Pattern '^\s*sdk\.dir\s*[:=]\s*(\S.*)$' |
        Select-Object -Last 1
    if ($sdkSetting) {
        # Android Studio writes sdk.dir using Java properties escapes.
        $sdk = [regex]::Replace($sdkSetting.Matches[0].Groups[1].Value.TrimEnd(), '\\(?:u([0-9a-fA-F]{4})|(.))', {
            param($escape)
            if ($escape.Groups[1].Success) {
                return [char][Convert]::ToInt32($escape.Groups[1].Value, 16)
            }
            return $escape.Groups[2].Value
        })
    }
}

if (-not $sdk) {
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
}
Write-Host "Android SDK: $sdk"

# SDK CMake 3.22.1 bundles a Ninja that rejects long paths on Windows.
$cmakeRoot = Join-Path $sdk 'cmake'
$cmakePackages = @(Get-ChildItem -LiteralPath $cmakeRoot -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Name } -Descending)
$cmake = $null
foreach ($package in $cmakePackages) {
    $ninja = Join-Path $package.FullName 'bin/ninja.exe'
    $cmakeExe = Join-Path $package.FullName 'bin/cmake.exe'
    if (-not (Test-Path -LiteralPath $ninja -PathType Leaf) -or
        -not (Test-Path -LiteralPath $cmakeExe -PathType Leaf)) {
        continue
    }
    $ninjaVersion = & $ninja --version
    if ($LASTEXITCODE -eq 0 -and $ninjaVersion -match '^(\d+\.\d+)') {
        if ([version]$Matches[1] -ge [version]'1.12') {
            $cmake = $package.Name
            break
        }
    }
}
if (-not $cmake) {
    throw "No Android SDK CMake package with Ninja 1.12+ found in '$cmakeRoot'. Install CMake 3.31.6 via Android Studio > SDK Manager > SDK Tools > Show Package Details."
}
Write-Host "Android CMake: $cmake (Ninja $ninjaVersion)"

$gradleArgs = @(':app:assembleRelease', "-Pandroid.cmakeVersion=$cmake")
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
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }
}
finally {
    Pop-Location
}

$source = Join-Path $android 'app/build/outputs/apk/release/app-release.apk'
$outputDir = Join-Path $PSScriptRoot '../dist/apk'
$target = Join-Path $outputDir 'MyPlaces.apk'
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
Copy-Item -LiteralPath $source -Destination $target -Force
Write-Host "APK: $((Get-Item -LiteralPath $target).FullName)"
