# Build the Windows-only dsh-notify helper with the .NET Framework C# compiler.
$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) {
    throw "C# compiler not found: $csc"
}
$source = Join-Path $PSScriptRoot 'DshNotifyHelper.cs'
$output = Join-Path $PSScriptRoot 'dsh-notify-helper.exe'
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$output" $source
if ($LASTEXITCODE -ne 0) { throw "csc failed with exit code $LASTEXITCODE" }
Write-Output "Built $output"
