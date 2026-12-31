# Looks at the laptop every few seconds and prints one line of JSON each time, for runner.mjs: is somebody using it, is it
# on mains, and how busy do other programs keep the graphics card and the processor. While it runs on mains, Windows leaves
# the screen on and doesn't go to sleep by itself (the request ends with this process; no setting is changed). It ends when the runner does.
# `left` lists the programs that the runner's runs started and that still live: those whose parent has ended count too, told
# by their id and the time they started, since Windows gives an id out again.
param([int]$Root, [string]$Folder, [int]$Every = 10, [int]$Quiet = 180, [switch]$Hold)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Laptop {
  [StructLayout(LayoutKind.Sequential)] struct LII { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII p);
  [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint f);
  delegate uint Told(IntPtr context, uint type, IntPtr setting);
  [StructLayout(LayoutKind.Sequential)] struct Params { public Told Callback; public IntPtr Context; }
  [DllImport("powrprof.dll")] static extern uint PowerSettingRegisterNotification(ref Guid setting, uint flags, ref Params to, out IntPtr handle);
  static volatile int display = 1; static Told told = (c, t, s) => { if (s != IntPtr.Zero) display = Marshal.ReadInt32(s, 20); return 0; };
  public static bool Screen { get { return display != 0; } }
  // the console's display state: 0 off, 1 on, 2 dimmed; Windows tells the state now at once, then each change
  public static uint WatchScreen() { var g = new Guid("6fe69556-704a-47a0-8f24-c28d936fda47"); var p = new Params { Callback = told }; IntPtr h; return PowerSettingRegisterNotification(ref g, 2, ref p, out h); }
  public static double Idle() { var i = new LII(); i.cbSize = (uint)Marshal.SizeOf(i); GetLastInputInfo(ref i); return unchecked((uint)Environment.TickCount - i.dwTime) / 1000.0; }
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint what, uint n, ref int value, uint how);
  public static bool Saver() { int on = 0; SystemParametersInfo(114, 0, ref on, 0); return on != 0; } // SPI_GETSCREENSAVERRUNNING
  // the screensaver: 16 asks whether it is switched on, 17 switches it until the next logon (the 0 at the end: the user's setting isn't written)
  public static bool SaverOn() { int on = 0; SystemParametersInfo(16, 0, ref on, 0); return on != 0; }
  public static void SetSaver(bool on) { int none = 0; SystemParametersInfo(17, on ? 1u : 0u, ref none, 0); }
  public static void Awake(bool on) { SetThreadExecutionState(on ? 0x80000003 : 0x80000000); }
}
'@
if ([Laptop]::WatchScreen() -ne 0) { throw 'the screen''s state cannot be watched' }
$known = @{}; $last = ''
# While a run goes (the file `testing`), -Hold keeps the screensaver off, since it draws; panel.ps1 blackens the screen meanwhile.
$testing = Join-Path $Folder 'testing'; $held = Join-Path $Folder 'saver-held'
function Reset-Saver { if (Test-Path -LiteralPath $held) { [Laptop]::SetSaver($true); Remove-Item -LiteralPath $held -Force } }
Reset-Saver
try {
while (Get-Process -Id $Root -ErrorAction SilentlyContinue) {
  $mains = [System.Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus -ne 'Offline'
  $saver = [Laptop]::Saver()
  $runs = Test-Path -LiteralPath $testing
  # (when nothing can run for another reason, or the screen is already off, the laptop may sleep as always)
  [Laptop]::Awake($mains -and [Laptop]::Screen -and -not $saver -and ($runs -or [Laptop]::Idle() -lt $Quiet + 120))
  if ($Hold -and $runs -and $mains) { if (-not (Test-Path -LiteralPath $held) -and [Laptop]::SaverOn()) { Set-Content -LiteralPath $held -Value ''; [Laptop]::SetSaver($false) } } else { Reset-Saver }
  # Somebody is at the laptop and no run of ours is going: nothing more is asked of it, so that this isn't felt in a game.
  if ([Laptop]::Idle() -lt $Quiet -and $known.Count -eq 0) {
    [Console]::Out.WriteLine((@{ idle = [Math]::Round([Laptop]::Idle(), 1); mains = $mains; screen = [Laptop]::Screen; saver = $saver; gpu = 0; cpu = 0; left = @() } | ConvertTo-Json -Compress))
    Start-Sleep -Seconds $Every; continue
  }
  $own = @{ $Root = $true; $PID = $true }
  $procs = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, CreationDate)
  foreach ($p in $procs) { if ($known[[int]$p.ProcessId] -and $known[[int]$p.ProcessId] -eq $p.CreationDate) { $own[[int]$p.ProcessId] = $true } }
  do { $more = $false; foreach ($p in $procs) { if (-not $own[[int]$p.ProcessId] -and $own[[int]$p.ParentProcessId]) { $own[[int]$p.ProcessId] = $true; $more = $true } } } while ($more)
  # (the window of panel.ps1 is started by the runner too, but isn't a run's)
  $panel = Join-Path $Folder 'panel'; $shown = if (Test-Path -LiteralPath $panel) { [int](Get-Content -LiteralPath $panel -Raw) } else { 0 }
  $host_ = 0; if ($shown) { foreach ($p in $procs) { if ([int]$p.ProcessId -eq $shown) { $host_ = [int]$p.ParentProcessId } } }
  $known = @{}; $alive = @(); $began = @()
  foreach ($p in $procs) { $id = [int]$p.ProcessId; if ($own[$id] -and $id -ne $Root -and $id -ne $PID -and $id -ne $shown -and $id -ne $host_ -and [int]$p.ParentProcessId -ne $PID -and [int]$p.ParentProcessId -ne $shown) { $known[$id] = $p.CreationDate; $alive += $id; $began += @{ id = $id; began = [string]$p.CreationDate.Ticks } } }
  $told = ConvertTo-Json -Compress -InputObject @($began)
  if ($told -ne $last) { Set-Content -LiteralPath (Join-Path $Folder 'started.json') -Value $told; $last = $told } # (for panel.ps1's Stop)
  $gpu = 0
  foreach ($e in @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Filter "UtilizationPercentage > 0 AND Name LIKE '%engtype_3D%'")) {
    if ($e.Name -match '^pid_(\d+)_' -and -not $own[[int]$Matches[1]]) { $gpu += $e.UtilizationPercentage }
  }
  $cpu = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime
  [Console]::Out.WriteLine((@{ idle = [Math]::Round([Laptop]::Idle(), 1); mains = $mains; screen = [Laptop]::Screen; saver = $saver; gpu = [double]$gpu; cpu = [double]$cpu; left = @($alive) } | ConvertTo-Json -Compress))
  Start-Sleep -Seconds $Every
}
} finally { Reset-Saver }
