# Run with Windows PowerShell 5.1 and a locally installed Mandarin voice.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$synth = [Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]::new()
$voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object DisplayName -eq 'Microsoft Yaoyao' | Select-Object -First 1
if (!$voice) { throw 'Please install the Microsoft Yaoyao zh-CN voice first.' }
$synth.Voice = $voice
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$wait = $asTask.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime])
$dir = New-Item -Path "$PSScriptRoot/assets/voice" -ItemType Directory -Force
$lines = Get-Content -LiteralPath "$PSScriptRoot/src/prompts.json" -Encoding UTF8 -Raw | ConvertFrom-Json
foreach ($line in $lines.PSObject.Properties) {
  $op = $synth.SynthesizeTextToStreamAsync($line.Value)
  $stream = $wait.Invoke($null, @($op)).GetAwaiter().GetResult()
  $file = [IO.File]::Create((Join-Path $dir.FullName ($line.Name + '.wav')))
  try {
    $reader = [IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
    $reader.CopyTo($file)
    Write-Output ($line.Name + ' ' + $file.Length)
  } finally { $file.Dispose(); $reader.Dispose(); $stream.Dispose() }
}
$synth.Dispose()


