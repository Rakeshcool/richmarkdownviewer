Add-Type -AssemblyName System.Drawing

$size = 1024
$bmp = New-Object System.Drawing.Bitmap($size, $size)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

# Indigo -> violet diagonal gradient background
$rect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
$brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  $rect,
  [System.Drawing.Color]::FromArgb(99, 102, 241),
  [System.Drawing.Color]::FromArgb(139, 92, 246),
  45.0)
$g.FillRectangle($brush, $rect)

# White bold "M"
$font = New-Object System.Drawing.Font("Segoe UI", 560, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$white = [System.Drawing.Brushes]::White
$fmt = New-Object System.Drawing.StringFormat
$fmt.Alignment = [System.Drawing.StringAlignment]::Center
$fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
$mRect = New-Object System.Drawing.RectangleF(300, 512, 560, 700)
$g.DrawString("M", $font, $white, $mRect, $fmt)

# Down arrow to the right of the M (markdown motif)
$pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, 58)
$pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$g.DrawLine($pen, 800, 300, 800, 640)
$chevron = @(
  (New-Object System.Drawing.Point(690, 545)),
  (New-Object System.Drawing.Point(800, 655)),
  (New-Object System.Drawing.Point(910, 545))
)
$g.DrawLines($pen, $chevron)

$out = Join-Path $PSScriptRoot "app-icon.png"
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
Write-Host "Icon written to $out"
