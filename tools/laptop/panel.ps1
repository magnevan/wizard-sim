# The small window that shows what the queue does on the laptop, with a button that stops it. A program of its own: it works
# when the runner hangs, and ends the runner and all that its runs started, told by process id and the time each began.
#   powershell -File panel.ps1 -Folder <the queue's folder> [-Keep]    the window; without -Keep it goes when the queue is done
#   powershell -File panel.ps1 -Folder <the queue's folder> -Stop      stop everything, no window
#   powershell -File panel.ps1 -Folder <the queue's folder> -SaverBack give the screensaver back if it was held off, nothing else
# Stopped means the file `paused` is there: nothing starts until it is gone (Run again, or install.mjs resume).
param([string]$Folder, [switch]$Keep, [switch]$Stop, [switch]$SaverBack)
$ErrorActionPreference = 'Stop'
$paused = Join-Path $Folder 'paused'; $lock = Join-Path $Folder 'running'; $started = Join-Path $Folder 'started.json'; $now = Join-Path $Folder 'now.txt'; $mine = Join-Path $Folder 'panel'; $testing = Join-Path $Folder 'testing'; $held = Join-Path $Folder 'saver-held'; $show = Join-Path $Folder 'show'
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class LaptopScreen {
  [StructLayout(LayoutKind.Sequential)] struct LII { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII p);
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint what, uint n, IntPtr value, uint how);
  public static double Idle() { var i = new LII(); i.cbSize = (uint)Marshal.SizeOf(i); GetLastInputInfo(ref i); return unchecked((uint)Environment.TickCount - i.dwTime) / 1000.0; }
  public static void SaverBack() { SystemParametersInfo(17, 1, IntPtr.Zero, 0); }
}
'@

function Reset-Saver { if (Test-Path -LiteralPath $held) { if ((Get-Content -LiteralPath $held -Raw) -like '1*') { [LaptopScreen]::SaverBack() }; Remove-Item -LiteralPath $held -Force } }
if ($SaverBack) { Reset-Saver; exit 0 }
function Test-Runner {
  $f = Get-Item -LiteralPath $lock -ErrorAction SilentlyContinue
  if (-not $f -or ((Get-Date) - $f.LastWriteTime).TotalMinutes -ge 7) { return $false }
  try { return [bool](Get-Process -Id ([int](Get-Content -LiteralPath $lock -Raw)) -ErrorAction SilentlyContinue) } catch { return $false }
}

function Stop-Queue {
  Set-Content -LiteralPath $paused -Value ''
  # A runner that is well stops its run and ends by itself.
  for ($i = 0; $i -lt 60 -and (Test-Path -LiteralPath $lock); $i++) { Start-Sleep -Milliseconds 500 }
  $procs = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, CreationDate, CommandLine)
  $goes = @{}
  $shown = if (Test-Path -LiteralPath $mine) { [int](Get-Content -LiteralPath $mine -Raw) } else { 0 }
  $around = 0; foreach ($p in $procs) { if ($shown -and [int]$p.ProcessId -eq $shown) { $around = [int]$p.ParentProcessId } } # (the console host that the window was started in)
  if (Test-Path -LiteralPath $lock) {
    $id = [int](Get-Content -LiteralPath $lock -Raw)
    foreach ($p in $procs) { if ([int]$p.ProcessId -eq $id -and $p.CommandLine -like '*runner.mjs*' -and $p.CommandLine.Contains($Folder)) { $goes[$id] = $p } }
  }
  if (Test-Path -LiteralPath $started) {
    # (no @() round this: Windows PowerShell 5.1 would make the whole list one item)
    foreach ($s in (Get-Content -LiteralPath $started -Raw | ConvertFrom-Json)) { foreach ($p in $procs) { if ([int]$p.ProcessId -eq $s.id -and [string]$p.CreationDate.Ticks -eq $s.began) { $goes[[int]$p.ProcessId] = $p } } }
  }
  do { $more = $false; foreach ($p in $procs) { $q = $goes[[int]$p.ParentProcessId]; if ($q -and -not $goes[[int]$p.ProcessId] -and [int]$p.ProcessId -ne $PID -and [int]$p.ProcessId -ne $shown -and $p.CreationDate -ge $q.CreationDate) { $goes[[int]$p.ProcessId] = $p; $more = $true } } } while ($more)
  foreach ($id in @($goes.Keys)) { if ($id -ne $PID -and $id -ne $shown -and $id -ne $around) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } }
  Reset-Saver
  Remove-Item -LiteralPath $lock, $started, $testing -Force -ErrorAction SilentlyContinue
  return $goes.Count
}
if ($Stop) { "stopped; $(Stop-Queue) programs had to be ended"; exit 0 }

$first = $false
$mutex = New-Object System.Threading.Mutex($true, 'WizardSimLaptopQueuePanel', [ref]$first)
if (-not $first) { if ($Keep) { Set-Content -LiteralPath $show -Value '' }; exit 0 } # (the shortcut brings a hidden window back)
Set-Content -LiteralPath $mine -Value $PID
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms @'
public class QuietForm : System.Windows.Forms.Form {
  protected override bool ShowWithoutActivation { get { return true; } }
  [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr window, int how);
}
'@
$form = New-Object QuietForm
$form.Text = 'Wizard Sim tests'; $form.FormBorderStyle = 'FixedSingle'; $form.MaximizeBox = $false; $form.AutoScaleMode = 'Dpi'
$form.ClientSize = New-Object System.Drawing.Size(380, 130); $form.Font = New-Object System.Drawing.Font('Segoe UI', 10); $form.StartPosition = 'Manual'
$label = New-Object System.Windows.Forms.Label; $label.SetBounds(14, 12, 352, 66); $form.Controls.Add($label)
$button = New-Object System.Windows.Forms.Button; $button.SetBounds(14, 86, 130, 32); $form.Controls.Add($button)
$note = New-Object System.Windows.Forms.Label; $note.SetBounds(156, 84, 212, 38); $note.ForeColor = 'DimGray'; $note.Font = New-Object System.Drawing.Font('Segoe UI', 8.25); $form.Controls.Add($note)
function Set-Text($c, $t) { if ($c.Text -ne $t) { $c.Text = $t } }
$script:gone = 0; $script:shown = $false; $script:hidden = $false
function Update-Panel {
  if (Test-Path -LiteralPath $show) { Remove-Item -LiteralPath $show -Force; $script:hidden = $false; [void][QuietForm]::ShowWindow($form.Handle, 4) }
  # A runner that ended without tidying up doesn't keep the screensaver off.
  if ((Test-Path -LiteralPath $held) -and -not (Test-Runner)) { Reset-Saver }
  if (-not $script:shown) { $a = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; $form.Location = New-Object System.Drawing.Point(($a.Right - $form.Width - 12), ($a.Bottom - $form.Height - 12)); [void][QuietForm]::ShowWindow($form.Handle, 4); $script:shown = $true }
  if (Test-Path -LiteralPath $paused) { Set-Text $label 'Stopped. No test starts until you press Run again.'; Set-Text $button 'Run again'; Set-Text $note ''; return }
  Set-Text $button 'Stop'; Set-Text $note 'Closing this window hides it; the tests go on.'
  $file = Get-Item -LiteralPath $lock -ErrorAction SilentlyContinue
  if ($file) {
    $script:gone = 0; $quiet = [int]((Get-Date) - $file.LastWriteTime).TotalMinutes
    $text = if (Test-Path -LiteralPath $now) { [IO.File]::ReadAllText($now) } else { 'Starting' }
    if ($quiet -ge 7) { $text = "No sign of life for $quiet minutes. Stop ends it." }
    Set-Text $label $text
  } else { $script:gone++; Set-Text $label 'Nothing runs now.'; if ((-not $Keep -or $script:hidden) -and $script:gone -gt 5) { $form.Close() } }
}
$button.Add_Click({
  if (Test-Path -LiteralPath $paused) { Remove-Item -LiteralPath $paused -Force; Set-Text $label 'It goes on within a few minutes, if it is set to start by itself.' ; return }
  $button.Enabled = $false; $label.Text = 'Stopping...'; $form.Refresh()
  try { [void](Stop-Queue) } catch { [void][System.Windows.Forms.MessageBox]::Show("Stopping failed: $_`nTask Manager can end node.exe; no new test starts.", 'Wizard Sim tests') }
  $button.Enabled = $true; Update-Panel
})
# While the screensaver is held off for a run, the screen is black but for one dim line that moves every minute.
$cover = New-Object QuietForm; $cover.FormBorderStyle = 'None'; $cover.BackColor = 'Black'; $cover.ShowInTaskbar = $false; $cover.TopMost = $true; $cover.StartPosition = 'Manual'; $cover.Bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
$line = New-Object System.Windows.Forms.Label; $line.AutoSize = $true; $line.ForeColor = [System.Drawing.Color]::FromArgb(70, 70, 70); $line.Font = $form.Font; $line.Text = 'Wizard Sim tests are running. Move the mouse to get the laptop back.'; $cover.Controls.Add($line)
$script:moved = [DateTime]::MinValue; $random = New-Object System.Random
function Update-Cover {
  $on = (Test-Path -LiteralPath $held) -and (Test-Path -LiteralPath $testing) -and -not (Test-Path -LiteralPath $paused) -and [LaptopScreen]::Idle() -gt 60 -and (Test-Runner)
  if ($on -and ((Get-Date) - $script:moved).TotalSeconds -gt 60) { $script:moved = Get-Date; $a = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $line.Location = New-Object System.Drawing.Point(($a.X - $cover.Left + $random.Next([Math]::Max(1, $a.Width - $line.Width))), ($a.Y - $cover.Top + $random.Next([Math]::Max(1, $a.Height - $line.Height)))) }
  if ($on -ne $cover.Visible) { if ($on) { $cover.Bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen; $cover.Show() } else { $cover.Hide() } }
}
$fast = New-Object System.Windows.Forms.Timer; $fast.Interval = 500; $fast.Add_Tick({ try { Update-Cover } catch { } }); $fast.Start()
$timer = New-Object System.Windows.Forms.Timer; $timer.Interval = 2000; $timer.Add_Tick({ try { Update-Panel } catch { } }); $timer.Start()
# Closed while a runner is at work, it only hides: it also draws the black screen.
$form.Add_FormClosing({ param($from, $e) if ($e.CloseReason -eq 'UserClosing' -and -not (Test-Path -LiteralPath $paused) -and (Test-Runner)) { $e.Cancel = $true; $script:hidden = $true; [void][QuietForm]::ShowWindow($form.Handle, 0) } })
$form.Add_Shown({ Update-Panel })
[System.Windows.Forms.Application]::Run($form)
Remove-Item -LiteralPath $mine, $show -Force -ErrorAction SilentlyContinue
