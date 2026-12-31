#!/usr/bin/env node
// Sets the queue up on the user's Windows laptop, from a checkout there. No administrator rights needed.
//   node tools/laptop/install.mjs             make the folder beside the main checkout, and a scheduled task that starts the runner every 5 minutes
//   node tools/laptop/install.mjs --no-task   the folder only; start `node <folder>/runner/runner.mjs <folder>` by hand
//   node tools/laptop/install.mjs status | pause | resume
//   node tools/laptop/install.mjs remove      take the task away; says how to delete the folder
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git } from './branch.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), what = process.argv[2] ?? 'install', TASK = 'Wizard Sim laptop queue';
const repo = resolve(git(HERE, 'worktree', 'list', '--porcelain').split('\n')[0].slice(9)), home = `${repo}-queue`, runner = join(home, 'runner'), quoted = (s) => `'${s.replaceAll("'", "''")}'`;
const powershell = (script) => { const r = spawnSync('powershell', ['-NoProfile', '-Command', `$ErrorActionPreference = 'Stop'; ${script}`], { encoding: 'utf8', windowsHide: true }); if (r.status !== 0) throw new Error((r.stderr || r.error?.message || '').trim()); return r.stdout.trim(); };

if (what === 'install' || what === '--no-task') {
  mkdirSync(runner, { recursive: true });
  for (const f of readdirSync(HERE)) if (/\.(mjs|ps1)$/.test(f) && !f.includes('.test.')) copyFileSync(join(HERE, f), join(runner, f));
  writeFileSync(join(home, 'queue.json'), JSON.stringify({ repo }));
  console.log(`the queue's folder: ${home}`);
  if (what === 'install') {
    // conhost --headless: no window flashes up. Priority 4 is a program's usual one; a task's own default is lower and would slow what is timed.
    powershell(`$a = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ${quoted(`--headless "${process.execPath}" "${join(runner, 'runner.mjs')}" "${home}"`)};
      $t = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5);
      $s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 12); $s.Priority = 4;
      Register-ScheduledTask -TaskName ${quoted(TASK)} -Action $a -Trigger $t -Settings $s -Description 'Runs queued Wizard Sim tests when nobody uses the laptop (tools/laptop/README.md)' -Force | Out-Null`);
    console.log(`the task "${TASK}" starts it every 5 minutes`);
  }
} else if (what === 'pause') { writeFileSync(join(home, 'paused'), ''); console.log('paused: nothing is fetched or run, and a run that is going stops'); }
else if (what === 'resume') { rmSync(join(home, 'paused'), { force: true }); console.log('it goes on'); }
else if (what === 'remove') {
  powershell(`Unregister-ScheduledTask -TaskName ${quoted(TASK)} -Confirm:$false`);
  console.log(`the task is gone. To delete the folder too: git -C "${repo}" worktree unlock "${join(home, 'tree')}", then git worktree remove --force on it, then delete ${home}`);
} else if (what === 'status') {
  console.log(existsSync(home) ? `folder ${home}${existsSync(join(home, 'paused')) ? ', paused' : ''}${existsSync(join(home, 'running')) ? ', a runner is at work' : ''}` : 'not set up');
  try { console.log(powershell(`Get-ScheduledTask -TaskName ${quoted(TASK)} | Get-ScheduledTaskInfo | Select-Object LastRunTime, LastTaskResult, NextRunTime | Format-List`)); } catch { console.log('no scheduled task'); }
  const log = join(home, 'runner.log'); if (existsSync(log)) console.log(readFileSync(log, 'utf8').trimEnd().split('\n').slice(-15).join('\n'));
} else { console.error('node tools/laptop/install.mjs [--no-task | status | pause | resume | remove]'); process.exit(1); }
