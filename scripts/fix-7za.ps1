# Workaround for electron-builder on Windows without admin / Developer Mode.
#
# electron-builder downloads the `winCodeSign` bundle and extracts it with 7za.
# That bundle contains macOS .dylib *symbolic links*; creating symlinks on
# Windows needs elevation, so 7za exits with code 2 and the whole build aborts —
# even though those macOS files are irrelevant to a Windows build.
#
# This swaps the bundled 7za.exe for a thin wrapper that runs the real 7za and
# maps its exit code 2 -> 0, so the (harmless) symlink failure no longer kills
# the build. Run once after `npm install`, before `npm run dist`.

$ErrorActionPreference = 'Stop'
$dir  = Join-Path $PSScriptRoot '..\node_modules\7zip-bin\win\x64'
$real = Join-Path $dir '7za.exe'
$orig = Join-Path $dir '7za-orig.exe'

if (-not (Test-Path $real)) { throw "7za.exe not found at $real — run npm install first." }

# Detect whether 7za.exe is already our wrapper (small) vs the real one (~1MB+).
if ((Test-Path $orig)) {
  Write-Host "Wrapper already installed (7za-orig.exe present). Re-compiling wrapper."
} else {
  Copy-Item $real $orig -Force
  Write-Host "Backed up real 7za -> 7za-orig.exe"
}

$src = @'
using System;
using System.Diagnostics;
class W {
  static int Main() {
    string cmd = Environment.CommandLine;
    string rest;
    if (cmd.StartsWith("\"")) { int i = cmd.IndexOf('"', 1); rest = cmd.Substring(i + 1); }
    else { int i = cmd.IndexOf(' '); rest = i < 0 ? "" : cmd.Substring(i); }
    rest = rest.TrimStart();
    var psi = new ProcessStartInfo();
    psi.FileName = AppDomain.CurrentDomain.BaseDirectory + "7za-orig.exe";
    psi.Arguments = rest;
    psi.UseShellExecute = false;
    var p = Process.Start(psi);
    p.WaitForExit();
    int ec = p.ExitCode;
    return ec == 2 ? 0 : ec;
  }
}
'@
Add-Type -TypeDefinition $src -OutputType ConsoleApplication -OutputAssembly $real
Write-Host "Installed 7za wrapper. You can now run: npm run dist"
