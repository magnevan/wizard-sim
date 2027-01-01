# Looks at the laptop every few seconds and prints one line of JSON each time, for runner.mjs: is somebody using it, is it
# on mains, and how busy do other programs keep the graphics card and the processor. While it runs on mains, Windows leaves
# the screen on and doesn't go to sleep by itself (the request ends with this process; no setting is changed). It ends when the runner does.
# `left` lists the programs that the runner's runs started and that still live: those whose parent has ended count too, told
# by their id and the time they started, since Windows gives an id out again.
param([int]$Root, [string]$Folder, [int]$Every = 10, [int]$Quiet = 180, [int]$Linger = 1500, [switch]$Hold)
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
$last = ''; $lock = Join-Path $Folder 'running'; $panel = Join-Path $Folder 'panel'; $list = Join-Path $Folder 'started.json'; $mode = Join-Path $Folder 'mode'
# What an earlier runner's runs left behind still counts as ours: id -> the ticks at which it began.
$known = @{}
try { if (Test-Path -LiteralPath $list) { foreach ($s in (Get-Content -LiteralPath $list -Raw | ConvertFrom-Json)) { $known[[int]$s.id] = [string]$s.began } } } catch { $known = @{} }
# While a run goes (the file `testing`), -Hold keeps the screensaver off, since it draws; panel.ps1 blackens the screen meanwhile,
# so without its window, or with a runner that shows no sign of life, the screensaver may come.
$testing = Join-Path $Folder 'testing'; $held = Join-Path $Folder 'saver-held'
function Get-Panel { if (Test-Path -LiteralPath $panel) { $id = [int](Get-Content -LiteralPath $panel -Raw); $p = Get-Process -Id $id -ErrorAction SilentlyContinue; if ($p -and $p.ProcessName -eq 'powershell') { return $id } }; return 0 }
function Reset-Saver { if (Test-Path -LiteralPath $held) { if ((Get-Content -LiteralPath $held -Raw) -like '1*') { [Laptop]::SetSaver($true) }; Remove-Item -LiteralPath $held -Force } }
function Test-Mains { [System.Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus -ne 'Offline' }
function Update-Saver {
  $sign = Get-Item -LiteralPath $lock -ErrorAction SilentlyContinue
  if ($Hold -and (Test-Path -LiteralPath $testing) -and $sign -and ((Get-Date) - $sign.LastWriteTime).TotalMinutes -lt 7 -and (Test-Mains) -and (Get-Panel)) {
    # (the file says 1 once one was switched off here, so that only that is given back; ASUS's own comes and goes from Windows' list by itself)
    if ([Laptop]::SaverOn()) { Set-Content -LiteralPath $held -Value '1'; [Laptop]::SetSaver($false); [Console]::Error.WriteLine('the screensaver is held off') }
    elseif (-not (Test-Path -LiteralPath $held)) { Set-Content -LiteralPath $held -Value '0'; [Console]::Error.WriteLine('no screensaver to hold off; the screen goes black') }
  } else { Reset-Saver }
}
function Look {
  $mains = Test-Mains; $saver = [Laptop]::Saver(); $runs = Test-Path -LiteralPath $testing
  $here = (Get-Process -Id $PID).SessionId; $locked = [bool](Get-Process -Name LogonUI -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $here })
  # (on battery, or with the screen already off, the laptop may sleep as always. Left alone, it gets $Linger seconds to become
  # free: another program often keeps the graphics card busy for a while, and once the screen is off nothing starts before the next touch)
  [Laptop]::Awake($mains -and [Laptop]::Screen -and -not $saver -and ($runs -or [Laptop]::Idle() -lt $Linger))
  # Somebody is at the laptop and no run of ours is going: nothing more is asked of it, so that this isn't felt in a game.
  # (unless the user chose that tests go on beside their work: then it has to know how much that takes)
  $along = (Test-Path -LiteralPath $mode) -and (Get-Content -LiteralPath $mode -Raw) -like 'along*'
  if (-not $along -and [Laptop]::Idle() -lt $Quiet -and $script:known.Count -eq 0) {
    [Console]::Out.WriteLine((@{ idle = [Math]::Round([Laptop]::Idle(), 1); mains = $mains; screen = [Laptop]::Screen; locked = $locked; saver = $saver; gpu = 0; cpu = 0; left = @() } | ConvertTo-Json -Compress))
    return
  }
  $procs = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, CreationDate); $by = @{}
  foreach ($p in $procs) { $by[[int]$p.ProcessId] = $p }
  # A child is younger than its parent: a program whose real parent ended long ago can name an id that Windows has since given to one of ours.
  $own = @{ $Root = $true; $PID = $true }
  foreach ($p in $procs) { if ($p.CreationDate -and $script:known[[int]$p.ProcessId] -eq [string]$p.CreationDate.Ticks) { $own[[int]$p.ProcessId] = $true } }
  do {
    $more = $false
    foreach ($p in $procs) { $q = $by[[int]$p.ParentProcessId]; if ($q -and $own[[int]$p.ParentProcessId] -and -not $own[[int]$p.ProcessId] -and $p.CreationDate -and $q.CreationDate -and $p.CreationDate -ge $q.CreationDate) { $own[[int]$p.ProcessId] = $true; $more = $true } }
  } while ($more)
  # (the window of panel.ps1 is started by the runner too, but isn't a run's)
  $shown = Get-Panel; $around = 0; if ($shown -and $by[$shown]) { $around = [int]$by[$shown].ParentProcessId }
  $next = @{}; $began = @()
  foreach ($id in @($own.Keys)) {
    $p = $by[$id]
    if ($p -and $id -ne $Root -and $id -ne $PID -and $id -ne $shown -and $id -ne $around -and [int]$p.ParentProcessId -ne $PID -and [int]$p.ParentProcessId -ne $shown) { $next[$id] = [string]$p.CreationDate.Ticks; $began += @{ id = $id; began = $next[$id] } }
  }
  $script:known = $next
  $told = ConvertTo-Json -Compress -InputObject @($began)
  if ($told -ne $script:last) { Set-Content -LiteralPath $list -Value $told; $script:last = $told } # (for panel.ps1's Stop, and the next runner)
  $gpu = 0; $most = 0; $who = 0
  foreach ($e in @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Filter "UtilizationPercentage > 0 AND Name LIKE '%engtype_3D%'")) {
    if ($e.Name -match '^pid_(\d+)_' -and -not $own[[int]$Matches[1]]) { $gpu += $e.UtilizationPercentage; if ($e.UtilizationPercentage -gt $most) { $most = $e.UtilizationPercentage; $who = [int]$Matches[1] } }
  }
  $top = ''; if ($who) { $top = [string](Get-Process -Id $who -ErrorAction SilentlyContinue).ProcessName } # (for the log on the laptop only)
  $cpu = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime
  [Console]::Out.WriteLine((@{ idle = [Math]::Round([Laptop]::Idle(), 1); mains = $mains; screen = [Laptop]::Screen; locked = $locked; saver = $saver; gpu = [double]$gpu; top = $top; cpu = [double]$cpu; left = @($next.Keys) } | ConvertTo-Json -Compress))
}
Reset-Saver
try {
  while (Get-Process -Id $Root -ErrorAction SilentlyContinue) {
    # (one look that fails is left out; the runner stops a run that nobody watches)
    try { Look } catch { [Console]::Error.WriteLine("a look failed: $_") }
    for ($i = 0; $i -lt $Every; $i++) { try { Update-Saver } catch { }; Start-Sleep -Seconds 1 }
  }
} finally { Reset-Saver }
