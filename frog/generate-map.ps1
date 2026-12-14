param(
    [string]$Source = (Join-Path $PSScriptRoot "assets\frog-reference.png"),
    [string]$Output = (Join-Path $PSScriptRoot "ascii-map.js"),
    [int]$Columns = 94,
    [double]$CharacterAspect = 0.62
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$bitmap = [System.Drawing.Bitmap]::new($Source)
$rows = [Math]::Max(1, [Math]::Round($Columns * $CharacterAspect * $bitmap.Height / $bitmap.Width))
$mapRows = [string[]]::new($rows)
$subSamples = 3

function Get-TypeCode(
    [double]$Red,
    [double]$Green,
    [double]$Blue,
    [double]$Saturation,
    [double]$Luminance,
    [bool]$EyeRegion
) {
    if ($EyeRegion -and $Luminance -lt 135 -and $Saturation -lt 0.55) { return "6" }
    if ($Luminance -lt 38 -and $Saturation -lt 0.2) { return "6" }
    if ($Green -gt $Red * 1.04 -and $Green -gt $Blue * 1.13) { return "5" }
    if ($Luminance -lt 145 -and $Red -gt $Green * 1.04 -and $Blue -lt $Green * 0.82) { return "4" }
    if ($Red -gt $Green -and $Blue -lt $Green * 0.78 -and $Luminance -gt 120) { return "2" }
    if ($Red -gt $Green -and $Green -gt $Blue -and $Blue -gt 95) { return "3" }
    return "1"
}

for ($row = 0; $row -lt $rows; $row++) {
    $builder = [System.Text.StringBuilder]::new($Columns * 3)

    for ($column = 0; $column -lt $Columns; $column++) {
        $sumRed = 0.0
        $sumGreen = 0.0
        $sumBlue = 0.0
        $visibleSamples = 0

        $left = [Math]::Floor($column * $bitmap.Width / $Columns)
        $right = [Math]::Floor(($column + 1) * $bitmap.Width / $Columns)
        $top = [Math]::Floor($row * $bitmap.Height / $rows)
        $bottom = [Math]::Floor(($row + 1) * $bitmap.Height / $rows)

        for ($sampleY = 0; $sampleY -lt $subSamples; $sampleY++) {
            for ($sampleX = 0; $sampleX -lt $subSamples; $sampleX++) {
                $pixelX = [Math]::Min(
                    $bitmap.Width - 1,
                    [Math]::Floor($left + ($right - $left - 1) * ($sampleX + 0.5) / $subSamples)
                )
                $pixelY = [Math]::Min(
                    $bitmap.Height - 1,
                    [Math]::Floor($top + ($bottom - $top - 1) * ($sampleY + 0.5) / $subSamples)
                )

                $pixel = $bitmap.GetPixel($pixelX, $pixelY)
                $red = [double]$pixel.R
                $green = [double]$pixel.G
                $blue = [double]$pixel.B
                $high = [Math]::Max($red, [Math]::Max($green, $blue))
                $low = [Math]::Min($red, [Math]::Min($green, $blue))
                $saturation = if ($high -gt 0) { ($high - $low) / $high } else { 0 }
                $luminance = 0.2126 * $red + 0.7152 * $green + 0.0722 * $blue

                # The source has a white studio background. Preserve the frog,
                # its beige belly and the dark hands, but discard white and the
                # palest part of the floor shadow.
                $isBackground = (
                    ($luminance -gt 242 -and $saturation -lt 0.055) -or
                    ($luminance -gt 184 -and $saturation -lt 0.025)
                )

                if (-not $isBackground) {
                    $sumRed += $red
                    $sumGreen += $green
                    $sumBlue += $blue
                    $visibleSamples++
                }
            }
        }

        $coverage = $visibleSamples / [double]($subSamples * $subSamples)
        if ($coverage -lt 0.17) {
            [void]$builder.Append("000")
            continue
        }

        $red = $sumRed / $visibleSamples
        $green = $sumGreen / $visibleSamples
        $blue = $sumBlue / $visibleSamples
        $high = [Math]::Max($red, [Math]::Max($green, $blue))
        $low = [Math]::Min($red, [Math]::Min($green, $blue))
        $saturation = if ($high -gt 0) { ($high - $low) / $high } else { 0 }
        $luminance = 0.2126 * $red + 0.7152 * $green + 0.0722 * $blue
        $cellCenterX = ($column + 0.5) * $bitmap.Width / $Columns
        $cellCenterY = ($row + 0.5) * $bitmap.Height / $rows
        $eyeDistance = [Math]::Sqrt(
            [Math]::Pow($cellCenterX - 251, 2) +
            [Math]::Pow($cellCenterY - 103, 2)
        )
        $eyeRegion = $eyeDistance -lt 39

        $type = Get-TypeCode `
            -Red $red `
            -Green $green `
            -Blue $blue `
            -Saturation $saturation `
            -Luminance $luminance `
            -EyeRegion $eyeRegion
        $coverageCode = [Math]::Min(15, [Math]::Max(1, [Math]::Round($coverage * 15)))
        $toneCode = [Math]::Min(15, [Math]::Max(0, [Math]::Round($luminance / 255 * 15)))
        [void]$builder.Append($type)
        [void]$builder.Append($coverageCode.ToString("x"))
        [void]$builder.Append($toneCode.ToString("x"))
    }

    $mapRows[$row] = $builder.ToString()
}

$quotedRows = $mapRows | ForEach-Object { '    "' + $_ + '"' }
$content = @"
// Generated from assets/frog-reference.png by generate-map.ps1.
// Each cell uses three hex digits: visual type + coverage + source luminance.
window.FROG_ASCII = {
  sourceWidth: $($bitmap.Width),
  sourceHeight: $($bitmap.Height),
  cols: $Columns,
  rows: $rows,
  map: [
$($quotedRows -join ",`n")
  ]
};
"@

[System.IO.File]::WriteAllText($Output, $content, [System.Text.UTF8Encoding]::new($false))
$bitmap.Dispose()

Write-Output "Generated $Output with $Columns columns and $rows rows."
