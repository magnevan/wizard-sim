#!/usr/bin/env node
// Sets the queue up on the user's Windows laptop, from a checkout there. No administrator rights needed.
//   node tools/laptop/install.mjs             make the folder beside the main checkout, and a scheduled task that starts the runner every 5 minutes
//   node tools/laptop/install.mjs --no-task   the folder only; start `node <folder>/runner/runner.mjs <folder>` by hand
//   node tools/laptop/install.mjs status | pause | finish | resume     (pause stops all that runs, also a runner that hangs; finish lets the run that goes end first)
//   node tools/laptop/install.mjs away | along     tests run when nobody is at the laptop, or also beside the user's work (the window's buttons)
//   node tools/laptop/install.mjs hold-screensaver | leave-screensaver     while a run goes: keep it off and the screen black, or let it come
//   node tools/laptop/install.mjs remove      take the task and the shortcut away; says how to delete the folder
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git } from './branch.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), what = process.argv[2] ?? 'install', TASK = 'Wizard Sim laptop queue', LINK = "(Join-Path ([Environment]::GetFolderPath('Desktop')) 'Wizard Sim tests.lnk')";
const repo = resolve(git(HERE, 'worktree', 'list', '--porcelain').split('\n')[0].slice(9)), home = `${repo}-queue`, runner = join(home, 'runner'), quoted = (s) => `'${s.replaceAll("'", "''")}'`;
const powershell = (script) => { const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `$ErrorActionPreference = 'Stop'; ${script}`], { encoding: 'utf8', windowsHide: true }); if (r.status !== 0) throw new Error((r.stderr || r.error?.message || '').trim()); return r.stdout.trim(); };

if (what === 'install' || what === '--no-task') {
  mkdirSync(runner, { recursive: true });
  for (const f of readdirSync(HERE)) if (/\.(mjs|ps1)$/.test(f) && !/\.test\.|-check\./.test(f)) copyFileSync(join(HERE, f), join(runner, f));
  const settings = join(home, 'queue.json'), was = existsSync(settings) ? JSON.parse(readFileSync(settings, 'utf8')) : {};
  writeFileSync(settings, JSON.stringify({ ...was, repo, node: process.execPath }));
  console.log(`the queue's folder: ${home}`);
  powershell(`$s = (New-Object -ComObject WScript.Shell).CreateShortcut(${LINK}); $s.TargetPath = 'conhost.exe'; $s.Arguments = ${quoted(`--headless powershell -NoProfile -ExecutionPolicy Bypass -File "${join(runner, 'panel.ps1')}" -Folder "${home}" -Keep`)}; $s.Description = 'What the queued tests do, and a button that stops them'; $s.Save()`);
  console.log('a shortcut on the desktop, "Wizard Sim tests", shows what runs and stops it');
  if (what === 'install') {
    // conhost --headless: no window flashes up. Priority 4 is a program's usual one; a task's own default is lower and would slow what is timed.
    powershell(`$a = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ${quoted(`--headless "${process.execPath}" "${join(runner, 'runner.mjs')}" "${home}"`)};
      $t = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5);
      $s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 36); $s.Priority = 4;
      Register-ScheduledTask -TaskName ${quoted(TASK)} -Action $a -Trigger $t -Settings $s -Description 'Runs queued Wizard Sim tests when nobody uses the laptop (tools/laptop/README.md)' -Force | Out-Null`);
    console.log(`the task "${TASK}" starts it every 5 minutes`);
  }
} else if (what === 'hold-screensaver' || what === 'leave-screensaver') { const f = join(home, 'queue.json'); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), hold: what === 'hold-screensaver' })); console.log('from the next start of the runner'); }
else if (what === 'pause') console.log(`${powershell(`& ${quoted(join(runner, 'panel.ps1'))} -Folder ${quoted(home)} -Stop`)}. Nothing starts until resume`);
else if (what === 'away' || what === 'along') { writeFileSync(join(home, 'mode'), what); console.log(what === 'away' ? 'when nobody is at the laptop' : 'also while somebody works at it'); }
else if (what === 'finish') { writeFileSync(join(home, existsSync(join(home, 'running')) ? 'finish' : 'paused'), ''); console.log('off after the run that goes now. Nothing starts until resume'); }
else if (what === 'resume') { for (const f of ['finish', 'paused']) rmSync(join(home, f), { force: true }); console.log('it goes on'); }
else if (what === 'remove') {
  powershell(`Unregister-ScheduledTask -TaskName ${quoted(TASK)} -Confirm:$false -ErrorAction SilentlyContinue; Remove-Item -LiteralPath ${LINK} -Force -ErrorAction SilentlyContinue`);
  console.log(`the task is gone. To delete the folder too: git -C "${repo}" worktree unlock "${join(home, 'tree')}", then git worktree remove --force on it, then delete ${home}`);
} else if (what === 'status') {
  console.log(existsSync(home) ? `folder ${home}${existsSync(join(home, 'paused')) ? ', paused' : ''}${existsSync(join(home, 'running')) ? ', a runner is at work' : ''}` : 'not set up');
  try { console.log(powershell(`Get-ScheduledTask -TaskName ${quoted(TASK)} | Get-ScheduledTaskInfo | Select-Object LastRunTime, LastTaskResult, NextRunTime | Format-List`)); } catch { console.log('no scheduled task'); }
  const log = join(home, 'runner.log'); if (existsSync(log)) console.log(readFileSync(log, 'utf8').trimEnd().split('\n').slice(-15).join('\n'));
} else { console.error('node tools/laptop/install.mjs [--no-task | status | pause | finish | resume | away | along | remove]'); process.exit(1); }
