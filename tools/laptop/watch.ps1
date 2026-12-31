# Looks at the laptop every few seconds and prints one line of JSON each time, for runner.mjs: is somebody using it, is it
# on mains, and how busy do other programs keep the graphics card and the processor. While it runs, Windows doesn't go to
# sleep by itself (the request ends with this process; no setting is changed). It ends when the runner does.
param([int]$Root, [int]$Every = 10)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Laptop {
  [StructLayout(LayoutKind.Sequential)] struct LII { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII p);
  [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint f);
  public static double Idle() { var i = new LII(); i.cbSize = (uint)Marshal.SizeOf(i); GetLastInputInfo(ref i); return unchecked((uint)Environment.TickCount - i.dwTime) / 1000.0; }
  public static void Awake() { SetThreadExecutionState(0x80000001); }
}
'@
[Laptop]::Awake()
while (Get-Process -Id $Root -ErrorAction SilentlyContinue) {
  $own = @{ $Root = $true; $PID = $true }
  $procs = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId)
  do { $more = $false; foreach ($p in $procs) { if (-not $own[[int]$p.ProcessId] -and $own[[int]$p.ParentProcessId]) { $own[[int]$p.ProcessId] = $true; $more = $true } } } while ($more)
  $gpu = 0
  foreach ($e in @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Filter "UtilizationPercentage > 0 AND Name LIKE '%engtype_3D%'")) {
    if ($e.Name -match '^pid_(\d+)_' -and -not $own[[int]$Matches[1]]) { $gpu += $e.UtilizationPercentage }
  }
  $cpu = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime
  $mains = [System.Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus -ne 'Offline'
  [Console]::Out.WriteLine((@{ idle = [Math]::Round([Laptop]::Idle(), 1); mains = $mains; gpu = [double]$gpu; cpu = [double]$cpu } | ConvertTo-Json -Compress))
  Start-Sleep -Seconds $Every
}
