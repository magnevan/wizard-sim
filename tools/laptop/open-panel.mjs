import { spawn } from 'node:child_process';
import { join } from 'node:path';

/**
 * Opens the window (panel.ps1) as a program that outlives this one. Through a second PowerShell: started with node's `detached`,
 * PowerShell ends at once without running the script, and started without it, it ends with node (seen on the user's laptop, 2026-12-31).
 */
export function openPanel(scripts, folder) {
  const q = (s) => `"${s}"`, args = `--headless powershell -NoProfile -ExecutionPolicy Bypass -File ${q(join(scripts, 'panel.ps1'))} -Folder ${q(folder)}`;
  spawn('powershell', ['-NoProfile', '-Command', `Start-Process conhost.exe -WindowStyle Hidden -ArgumentList '${args.replaceAll("'", "''")}'`], { stdio: 'ignore', windowsHide: true });
}
