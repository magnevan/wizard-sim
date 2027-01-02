# The small window that shows what the queue does on the laptop, with a button that stops it. A program of its own: it works
# when the runner hangs, and ends the runner and all that its runs started, told by process id and the time each began.
#   powershell -File panel.ps1 -Folder <the queue's folder> [-Keep]    the window; without -Keep it goes when the queue is done
#   powershell -File panel.ps1 -Folder <the queue's folder> -Stop      stop everything, no window
#   powershell -File panel.ps1 -Folder <the queue's folder> -SaverBack give the screensaver back if it was held off, nothing else
# Stopped means the file `paused` is there: nothing starts until it is gone (one of the last two buttons, or install.mjs resume).
# `finish` stands for "Off after this test": the runner ends what it is at, and then writes `paused` itself.
# `mode` holds the choice between the other two: away (only when nobody is at the laptop, the usual) or along (also while the user works).
param([string]$Folder, [switch]$Keep, [switch]$Stop, [switch]$SaverBack)
$ErrorActionPreference = 'Stop'
$paused = Join-Path $Folder 'paused'; $lock = Join-Path $Folder 'running'; $started = Join-Path $Folder 'started.json'; $now = Join-Path $Folder 'now.txt'; $list = Join-Path $Folder 'list.txt'; $mine = Join-Path $Folder 'panel'; $testing = Join-Path $Folder 'testing'; $held = Join-Path $Folder 'saver-held'; $show = Join-Path $Folder 'show'; $mode = Join-Path $Folder 'mode'; $finish = Join-Path $Folder 'finish'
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
  Remove-Item -LiteralPath $lock, $started, $testing, $finish -Force -ErrorAction SilentlyContinue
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
$form.ClientSize = New-Object System.Drawing.Size(560, 164); $form.Font = New-Object System.Drawing.Font('Segoe UI', 10); $form.StartPosition = 'Manual'
$label = New-Object System.Windows.Forms.Label; $label.UseMnemonic = $false; $label.SetBounds(14, 12, 532, 62); $form.Controls.Add($label)
$buttons = @{}; $x = 14
foreach ($b in @(@('off', 'Off now', 82), @('finish', 'Off after this test', 156), @('away', "When I'm away", 130), @('along', 'Also while I work', 146))) {
  $c = New-Object System.Windows.Forms.Button; $c.SetBounds($x, 78, $b[2], 32); $c.Text = $b[1]; $c.Tag = $b[0]; $c.FlatStyle = 'Flat'; $form.Controls.Add($c); $buttons[$b[0]] = $c; $x += $b[2] + 6
}
$note = New-Object System.Windows.Forms.Label; $note.SetBounds(14, 118, 532, 40); $note.ForeColor = 'DimGray'; $note.Font = New-Object System.Drawing.Font('Segoe UI', 8.25); $form.Controls.Add($note)
$about = @{
  off = 'Nothing starts until you press one of the last two.'
  finish = 'The test that runs now is finished, also while you work, but not beside a game. Then it is off.'
  away = 'Starts 3 minutes after you leave, and stops when you come back.'
  along = 'Goes on beside writing and reading; results made so are marked. Not beside a game: then it waits.'
}
function Get-Mode { if (Test-Path -LiteralPath $paused) { return 'off' }; if (Test-Path -LiteralPath $finish) { return 'finish' }; if ((Test-Path -LiteralPath $mode) -and (Get-Content -LiteralPath $mode -Raw) -like 'along*') { return 'along' }; return 'away' }
# The user's press starts a runner at once, also without the scheduled task. It stays for a day, or until Off.
function Start-Runner {
  if (Test-Runner) { return }
  $node = (Get-Content -LiteralPath (Join-Path $Folder 'queue.json') -Raw | ConvertFrom-Json).node
  if (-not $node) { return }
  $runner = Join-Path $PSScriptRoot 'runner.mjs'
  Start-Process conhost.exe -WindowStyle Hidden -ArgumentList "--headless `"$node`" `"$runner`" `"$Folder`" --wait"
}
function Set-Text($c, $t) { if ($c.Text -ne $t) { $c.Text = $t } }
# What happens now, and under it what waits; the window grows and shrinks with it, upwards.
function Set-Label($t) {
  if ($form.WindowState -ne 'Normal') { return }
  if (Test-Path -LiteralPath $list) { $l = [IO.File]::ReadAllText($list); if ($l) { $t = "$t`n`n$l" } }
  $t = $t.Replace("`r", '').Replace("`n", "`r`n")
  if ($label.Text -eq $t) { return }
  $label.Text = $t; $old = $form.Bottom
  $high = [Math]::Max($label.Font.Height * 2, $label.GetPreferredSize((New-Object System.Drawing.Size($label.Width, 0))).Height) + 6
  $by = $high - $label.Height; if ($by -eq 0) { return }
  $label.Height = $high; foreach ($c in @($buttons.Values) + $note) { $c.Top += $by }
  $form.Height += $by; if ($script:shown) { $form.Top = [Math]::Max([System.Windows.Forms.Screen]::FromControl($form).WorkingArea.Top, $old - $form.Height) }
}
$script:gone = 0; $script:silent = 0; $script:shown = $false; $script:hidden = $false
function Update-Panel {
  if (Test-Path -LiteralPath $show) { Remove-Item -LiteralPath $show -Force; $script:hidden = $false; [void][QuietForm]::ShowWindow($form.Handle, 4) }
  # A runner that ended without tidying up doesn't keep the screensaver off.
  if ((Test-Path -LiteralPath $held) -and -not (Test-Runner)) { Reset-Saver }
  if (-not $script:shown) { $a = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; $form.Location = New-Object System.Drawing.Point(($a.Right - $form.Width - 12), ($a.Bottom - $form.Height - 12)); [void][QuietForm]::ShowWindow($form.Handle, 4); $script:shown = $true }
  $is = Get-Mode
  $buttons['finish'].Enabled = $is -ne 'off'
  foreach ($c in $buttons.Values) { $c.BackColor = if ($c.Tag -eq $is) { [System.Drawing.Color]::FromArgb(205, 225, 250) } else { [System.Drawing.Color]::White } }
  Set-Text $note $about[$is]
  if ($is -eq 'off') { Set-Label 'Off. No test starts, whatever is waiting.'; return }
  $file = Get-Item -LiteralPath $lock -ErrorAction SilentlyContinue
  if ($file) {
    $script:gone = 0; $quiet = [int]((Get-Date) - $file.LastWriteTime).TotalMinutes
    $text = if (Test-Path -LiteralPath $now) { [IO.File]::ReadAllText($now) } else { 'Starting' }
    # (after the laptop slept, the runner needs half a minute to give a sign again)
    if ($quiet -ge 7) { $script:silent++ } else { $script:silent = 0 }
    if ($script:silent -gt 30) { $text = "No sign of life for $quiet minutes. Off ends it." }
    Set-Label $text
  } else { $script:gone++; Set-Label 'The queue isn''t running. One of the last two buttons starts it.'; Set-Text $note ''; if ((-not $Keep -or $script:hidden) -and $script:gone -gt 5) { $form.Close() } }
}
$press = {
  param($from, $e)
  $to = [string]$from.Tag
  if ($to -eq 'finish') {
    # (with no test going the runner goes off at once, and without a runner nobody else would)
    if (Test-Path -LiteralPath $paused) { return }
    if (Test-Runner) { Set-Content -LiteralPath $finish -Value '' } else { Set-Content -LiteralPath $paused -Value '' }
  } elseif ($to -eq 'off') {
    if (Test-Path -LiteralPath $paused) { return }
    foreach ($c in $buttons.Values) { $c.Enabled = $false }; $label.Text = 'Stopping...'; $form.Refresh()
    try { [void](Stop-Queue) } catch { [void][System.Windows.Forms.MessageBox]::Show("Stopping failed: $_`nTask Manager can end node.exe; no new test starts.", 'Wizard Sim tests') }
    foreach ($c in $buttons.Values) { $c.Enabled = $true }
  } else {
    Set-Content -LiteralPath $mode -Value $to; Remove-Item -LiteralPath $finish, $paused -Force -ErrorAction SilentlyContinue; $script:gone = 0
    try { Start-Runner } catch { [void][System.Windows.Forms.MessageBox]::Show("Starting failed: $_", 'Wizard Sim tests') }
  }
  Update-Panel
}
foreach ($c in $buttons.Values) { $c.Add_Click($press) }
# While the screensaver is held off for a run, the screen is black but for one dim line that moves every minute.
$cover = New-Object QuietForm; $cover.FormBorderStyle = 'None'; $cover.BackColor = 'Black'; $cover.ShowInTaskbar = $false; $cover.TopMost = $true; $cover.StartPosition = 'Manual'; $cover.Bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
$line = New-Object System.Windows.Forms.Label; $line.AutoSize = $true; $line.ForeColor = [System.Drawing.Color]::FromArgb(70, 70, 70); $line.Font = $form.Font; $line.Text = 'Wizard Sim tests are running. Move the mouse to see the screen again.'; $cover.Controls.Add($line)
$script:moved = [DateTime]::MinValue; $random = New-Object System.Random
function Update-Cover {
  $on = (Test-Path -LiteralPath $held) -and (Test-Path -LiteralPath $testing) -and -not (Test-Path -LiteralPath $paused) -and [LaptopScreen]::Idle() -gt $(if ((Get-Mode) -in 'along', 'finish') { 300 } else { 60 }) -and (Test-Runner)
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
