# The small window that shows what the queue does on the laptop, with a button that stops it. A program of its own: it works
# when the runner hangs, and ends the runner and all that its runs started, told by process id and the time each began.
#   powershell -File panel.ps1 -Folder <the queue's folder> [-Keep]    the window; without -Keep it goes when the queue is done
#   powershell -File panel.ps1 -Folder <the queue's folder> -Stop      stop everything, no window
# Stopped means the file `paused` is there: nothing starts until it is gone (Run again, or install.mjs resume).
param([string]$Folder, [switch]$Keep, [switch]$Stop)
$ErrorActionPreference = 'Stop'
$paused = Join-Path $Folder 'paused'; $lock = Join-Path $Folder 'running'; $started = Join-Path $Folder 'started.json'; $now = Join-Path $Folder 'now.txt'; $mine = Join-Path $Folder 'panel'

function Stop-Queue {
  Set-Content -LiteralPath $paused -Value ''
  # A runner that is well stops its run and ends by itself.
  for ($i = 0; $i -lt 20 -and (Test-Path -LiteralPath $lock); $i++) { Start-Sleep -Milliseconds 500 }
  $procs = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, CreationDate, CommandLine)
  $goes = @{}
  $shown = if (Test-Path -LiteralPath $mine) { [int](Get-Content -LiteralPath $mine -Raw) } else { 0 }
  if (Test-Path -LiteralPath $lock) {
    $id = [int](Get-Content -LiteralPath $lock -Raw)
    foreach ($p in $procs) { if ([int]$p.ProcessId -eq $id -and $p.CommandLine -like '*runner.mjs*' -and $p.CommandLine.Contains($Folder)) { $goes[$id] = $p } }
  }
  if (Test-Path -LiteralPath $started) {
    foreach ($s in @(Get-Content -LiteralPath $started -Raw | ConvertFrom-Json)) { foreach ($p in $procs) { if ([int]$p.ProcessId -eq $s.id -and [string]$p.CreationDate.Ticks -eq $s.began) { $goes[[int]$p.ProcessId] = $p } } }
  }
  do { $more = $false; foreach ($p in $procs) { $q = $goes[[int]$p.ParentProcessId]; if ($q -and -not $goes[[int]$p.ProcessId] -and [int]$p.ProcessId -ne $PID -and [int]$p.ProcessId -ne $shown -and $p.CreationDate -ge $q.CreationDate) { $goes[[int]$p.ProcessId] = $p; $more = $true } } } while ($more)
  foreach ($id in @($goes.Keys)) { if ($id -ne $PID -and $id -ne $shown) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } }
  Remove-Item -LiteralPath $lock, $started -Force -ErrorAction SilentlyContinue
  return $goes.Count
}
if ($Stop) { "stopped; $(Stop-Queue) programs had to be ended"; exit 0 }

$first = $false
$mutex = New-Object System.Threading.Mutex($true, 'WizardSimLaptopQueuePanel', [ref]$first)
if (-not $first) { exit 0 }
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
$script:gone = 0; $script:shown = $false
function Update-Panel {
  if (-not $script:shown) { $a = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; $form.Location = New-Object System.Drawing.Point(($a.Right - $form.Width - 12), ($a.Bottom - $form.Height - 12)); [void][QuietForm]::ShowWindow($form.Handle, 4); $script:shown = $true }
  if (Test-Path -LiteralPath $paused) { Set-Text $label 'Stopped. No test starts until you press Run again.'; Set-Text $button 'Run again'; Set-Text $note ''; return }
  Set-Text $button 'Stop'; Set-Text $note 'Closing this window hides it; the tests go on.'
  $file = Get-Item -LiteralPath $lock -ErrorAction SilentlyContinue
  if ($file) {
    $script:gone = 0; $quiet = [int]((Get-Date) - $file.LastWriteTime).TotalMinutes
    $text = if (Test-Path -LiteralPath $now) { [IO.File]::ReadAllText($now) } else { 'Starting' }
    if ($quiet -ge 7) { $text = "No sign of life for $quiet minutes. Stop ends it." }
    Set-Text $label $text
  } else { $script:gone++; Set-Text $label 'Nothing runs now.'; if (-not $Keep -and $script:gone -gt 5) { $form.Close() } }
}
$button.Add_Click({
  if (Test-Path -LiteralPath $paused) { Remove-Item -LiteralPath $paused -Force; Set-Text $label 'It goes on within a few minutes, if it is set to start by itself.' ; return }
  $button.Enabled = $false; $label.Text = 'Stopping...'; $form.Refresh()
  try { [void](Stop-Queue) } catch { [void][System.Windows.Forms.MessageBox]::Show("Stopping failed: $_`nTask Manager can end node.exe; no new test starts.", 'Wizard Sim tests') }
  $button.Enabled = $true; Update-Panel
})
$timer = New-Object System.Windows.Forms.Timer; $timer.Interval = 2000; $timer.Add_Tick({ try { Update-Panel } catch { } }); $timer.Start()
$form.Add_Shown({ Update-Panel })
[System.Windows.Forms.Application]::Run($form)
Remove-Item -LiteralPath $mine -Force -ErrorAction SilentlyContinue
