# Windows, PowerShell 7 or Windows PowerShell with UTF-8 BOM, Node 20+.
# Use the same raw pixels as the interactive specimen, without browser scaling.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Push-Location (Join-Path $PSScriptRoot '../../azbuk')
try {
    $frames = node -e @'
global.window = {};
require('./fonts/serp-rows.js');
const render = require('./serp-preview.js');
for (const [alpha, narrow] of [[50], [75], [100], [100, true]]) {
  const {rgba} = render(window.AzbukSerpRows, alpha, narrow);
  for (let p = 0; p < rgba.length; p += 4)
    [rgba[p], rgba[p+2]] = [rgba[p+2], rgba[p]];
  console.log(Buffer.from(rgba).toString('base64'));
}
'@
    if ($LASTEXITCODE -ne 0) { throw 'Cannot render Serp' }
    $canvas = [Drawing.Bitmap]::new(598, 636)
    $g = [Drawing.Graphics]::FromImage($canvas)
    $g.Clear([Drawing.ColorTranslator]::FromHtml('#0a242f'))
    $g.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
    $g.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
    $unit = [Drawing.GraphicsUnit]::Pixel
    $bold = [Drawing.Font]::new('Segoe UI', 21, [Drawing.FontStyle]::Bold, $unit)
    $small = [Drawing.Font]::new('Segoe UI', 14, [Drawing.FontStyle]::Regular, $unit)
    $mint = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#85e8d0'))
    $text = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#c5dae4'))
    $rule = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#284351'))
    $g.DrawString('СЕРП', $small, $mint, 18, 12)
    $g.DrawString('1×', $small, $text, 147, 12)
    $g.DrawString('2×', $small, $text, 319, 12)
    $labels = '50%', '75%', '100%', 'Узкий'
    $captions = 'Исходный', 'Плотнее', 'Сплошной', '14 + Шир'
    $bounds = [Drawing.Rectangle]::new(0,0,127,63)
    for ($i = 0; $i -lt 4; $i++) {
        $y = 40 + 148 * $i
        $g.DrawLine($rule, 20, $y, 574, $y)
        $g.DrawString($labels[$i], $bold, $mint, 17, ($y+50))
        $g.DrawString($captions[$i], $small, $text, 18, ($y+79))
        $image = [Drawing.Bitmap]::new(127,63)
        $lock = $image.LockBits($bounds,[Drawing.Imaging.ImageLockMode]::WriteOnly,$image.PixelFormat)
        $pixels = [Convert]::FromBase64String($frames[$i])
        [Runtime.InteropServices.Marshal]::Copy($pixels,0,$lock.Scan0,$pixels.Length)
        $image.UnlockBits($lock)
        $g.DrawImageUnscaled($image,149,($y+42))
        $g.DrawImage($image,[Drawing.Rectangle]::new(321,($y+11),254,126),$bounds,$unit)
        $image.Dispose()
    }
    $canvas.Save((Join-Path $PWD.Path 'serp-preview.png'),[Drawing.Imaging.ImageFormat]::Png)
} finally {
    foreach ($item in ($g,$canvas,$bold,$small,$mint,$text,$rule)) { if ($item) { $item.Dispose() } }
    Pop-Location
}
