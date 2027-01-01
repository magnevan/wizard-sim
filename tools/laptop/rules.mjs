// What a job for the laptop may say, and how the laptop decides: plain functions, tested in rules.test.mjs.

/** A run is timed only when nobody has touched the laptop for this long. */
export const IDLE_S = 180;
/** What other programs may use, in percent, before the laptop counts as busy. */
export const GPU_BUSY = 5, CPU_BUSY = 40;
/** The same while the user works beside the tests, by their own choice in the window: writing and reading fit in, a game doesn't. */
export const GPU_ALONG = 25, CPU_ALONG = 70;
/** Two looks at the laptop further apart than this: it slept in between. */
export const SLEPT_MS = 90e3;
/** How often a run is made again after it was disturbed or cut off. */
export const TRIES = 3;
/** On the branch: results go after this many days, or earlier, the oldest first, once it holds more than this. */
export const DAYS = 14, MOST_MB = 60;
/** Files kept from a job: only these kinds, and no more than this. */
export const KINDS = /\.(png|jpe?g|webp|json|txt|html|csv)$/i, FILE_MB = 8, JOB_MB = 20;

const SCRIPT = /^(scripts|tools)\/[\w-]+(\/[\w-]+)*\.mjs$/, NAME = /^[a-z][a-z0-9-]{0,20}$/;

/** What is wrong with a job, in words; an empty list when it can run. Builds must already be full commit hashes. */
export function faults(job) {
  const bad = [], text = (v, most) => typeof v === 'string' && v.trim() && v.length <= most;
  if (!job || typeof job !== 'object' || Array.isArray(job)) return ['a job is a JSON object'];
  if (!text(job.title, 120)) bad.push('title: a short line that says what is measured');
  const builds = job.builds && typeof job.builds === 'object' ? job.builds : {}, steps = Array.isArray(job.steps) ? job.steps : [];
  if (!Object.keys(builds).length) bad.push('builds: at least one name with a commit, as {"old": "<commit>", "new": "<commit>"}');
  for (const [n, sha] of Object.entries(builds)) {
    if (!NAME.test(n)) bad.push(`builds: ${n} isn't a name (small letters, digits, dashes)`);
    if (!/^[0-9a-f]{40}$/.test(sha)) bad.push(`builds.${n}: not a full commit hash`);
  }
  if (!steps.length || steps.length > 30) bad.push('steps: 1 to 30 of them');
  steps.forEach((s, i) => {
    const at = `steps[${i}]`;
    if (!Object.hasOwn(builds, s?.at)) bad.push(`${at}.at: the name of the build whose scripts run`);
    if (!Array.isArray(s?.run) || !s.run.length || !s.run.every((a) => typeof a === 'string' && a.length <= 500)) { bad.push(`${at}.run: a list, the script and then its arguments`); return; }
    if (!SCRIPT.test(s.run[0])) bad.push(`${at}.run: starts with a script of the game's, as scripts/pixel-cost.mjs`);
    for (const a of s.run) for (const [, n] of a.matchAll(/\{([a-z0-9-]+)\}/g)) if (!Object.hasOwn(builds, n)) bad.push(`${at}.run: {${n}} is no build of this job`);
    if (s.minutes !== undefined && !(s.minutes > 0 && s.minutes <= 180)) bad.push(`${at}.minutes: 1 to 180`);
    if (s.about !== undefined && !(s.about > 0 && s.about <= 180)) bad.push(`${at}.about: how many minutes it should take`);
    if (s.keep !== undefined && !(Array.isArray(s.keep) && s.keep.every((k) => typeof k === 'string' && /^shots(\/[\w.-]+)*$/.test(k) && !k.includes('..')))) bad.push(`${at}.keep: folders under shots/`);
  });
  if (job.alone !== undefined && typeof job.alone !== 'boolean') bad.push('alone: true when nobody may use the laptop meanwhile');
  if (job.rounds !== undefined && !(Number.isInteger(job.rounds) && job.rounds >= 1 && job.rounds <= 10)) bad.push('rounds: 1 to 10');
  return bad;
}

/** Every run of a job in order: all its steps, then all again for each further round. */
export const runsOf = (job) => Array.from({ length: job.rounds ?? 1 }, (_, r) => job.steps.map((s, i) => ({ ...s, key: `${r + 1}.${i + 1}` }))).flat();

/** How long a run may take, in seconds, or null with nothing to go by: earlier runs of the same command, else what the job says, else the script's other runs, those with the same first word before the rest. Past: { run, seconds, code }. */
export function guess(run, past) {
  const well = past.filter((p) => p.code === 0), kind = (r) => r.slice(0, /^[a-z-]+$/.test(r[1] ?? '') ? 2 : 1).join(' ');
  const same = well.filter((p) => p.run.join(' ') === run.run.join(' ')); if (same.length) return middle(same.map((p) => p.seconds));
  if (run.about) return run.about * 60;
  const like = well.filter((p) => kind(p.run) === kind(run.run)); const near = like.length ? like : well.filter((p) => p.run[0] === run.run[0]);
  return near.length ? middle(near.map((p) => p.seconds)) : null;
}
/** Seconds as a rough time in words. */
export const roughly = (s) => { const m = Math.max(1, Math.round(s / 60)), r = m < 10 ? m : Math.round(m / 5) * 5; return r < 60 ? `about ${r} min` : `about ${Math.floor(r / 60)} h${r % 60 ? ` ${r % 60} min` : ''}`; };
/** What waits, for the window: a line each with its rough time (a minute more a run, for getting it ready), and all together. Jobs: [{ title, left: runs, }]. */
export function waitList(jobs, past) {
  if (!jobs.length) return '';
  const times = jobs.map((j) => { const g = j.left.map((r) => guess(r, past)); return g.some((x) => x === null) ? null : g.reduce((a, b) => a + b + 60, 0); }), known = times.filter((t) => t !== null), dark = times.length - known.length;
  const all = !known.length ? 'no time known yet' : `${roughly(known.reduce((a, b) => a + b, 0))}${dark ? `, and ${dark} whose time isn't known` : ''}`;
  return [`Waiting: ${jobs.length} (${all})`, ...jobs.slice(0, 8).map((j, i) => `-  ${j.title.length > 58 ? `${j.title.slice(0, 56).trimEnd()}...` : j.title}: ${times[i] === null ? `time not known, ${roughly(j.left.reduce((a, r) => a + (r.minutes ?? 45) * 60, 0)).slice(6)} at most` : roughly(times[i])}`), ...(jobs.length > 8 ? [`and ${jobs.length - 8} more`] : [])].join('\n');
}

/** The builds of a job whose finished client a run needs, as {name} in its arguments. */
export const distsOf = (run) => [...new Set(run.run.flatMap((a) => [...a.matchAll(/\{([a-z0-9-]+)\}/g)].map((m) => m[1])))];

const middle = (x) => [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)] ?? 0;

/** Why nothing should be timed now, or null. Samples: { t, idle (s since a key or the mouse), mains, screen (is it on), locked (the lock screen), saver (is the screensaver), gpu, cpu (percent, others only) }. */
export const USED = 'somebody is using it';
export function busy(samples, along = false) {
  const last = samples.at(-1);
  if (!last) return 'no look at the laptop yet';
  if (!last.mains) return 'on battery';
  if (!along && last.idle < IDLE_S) return USED;
  // (Windows drops into its Modern Standby with the screen, also on mains with the lid open; two timings made in it disagreed)
  if (!last.screen) return 'its screen is off';
  if (last.saver) return 'its screensaver is on';
  if (middle(samples.map((s) => s.gpu)) >= (along ? GPU_ALONG : GPU_BUSY)) return 'another program is using the graphics card';
  if (middle(samples.map((s) => s.cpu)) >= (along ? CPU_ALONG : CPU_BUSY)) return 'another program is using the processor';
  return null;
}

/** Somebody came back while a run was going: twice in a row, so that a bumped mouse isn't enough. */
export function cameBack(samples, from) {
  const [a, b] = samples.filter((s) => s.t > from).slice(-2), used = (s) => s.idle * 1000 < s.t - from;
  return !!b && used(a) && used(b) && b.t - b.idle * 1000 > a.t - a.idle * 1000;
}

/** Beside the user's work: did another program, as a game, take much of the graphics card three looks in a row? */
export const playing = (samples, from) => { const last = samples.filter((s) => s.t > from).slice(-3); return last.length === 3 && last.every((s) => s.gpu >= GPU_ALONG); };

/** In how many looks a key or the mouse had been used since the look before: one is a bump, many are work. */
const touches = (in_, from) => in_.filter((s, i) => s.t - s.idle * 1000 > (i ? in_[i - 1].t : from)).length;

/** What may have spoiled a run between two times; an empty list when nothing did. */
export function disturbed(samples, from, to, along = false) {
  const in_ = samples.filter((s) => s.t >= from && s.t <= to), out = [], times = [from, ...in_.map((s) => s.t), to];
  if (times.some((t, i) => i && t - times[i - 1] > SLEPT_MS)) out.push('the laptop slept, or stalled');
  if (in_.some((s) => !s.mains)) out.push('it ran on battery');
  if (in_.some((s) => !s.screen)) out.push('the screen went off, and Windows with it into standby');
  if (in_.some((s) => s.locked)) out.push('told only: the laptop was locked, its screen on');
  if (in_.some((s) => s.saver)) out.push('the screensaver came on, which draws');
  const used = in_.some((s) => s.idle * 1000 < s.t - from);
  if (along && used) {
    out.push(`told only: somebody touched the laptop meanwhile, by choice, in ${touches(in_, from)} of ${in_.length} looks; other programs took ${Math.round(middle(in_.map((s) => s.gpu)))}% of the graphics card in the middle look and ${Math.round(Math.max(...in_.map((s) => s.gpu)))}% at most`);
    if (in_.filter((s) => s.gpu >= GPU_ALONG).length >= 2) out.push('another program used the graphics card a lot');
    return out;
  }
  if (in_.filter((s) => s.gpu >= GPU_BUSY).length >= 2) out.push('another program used the graphics card');
  if (used) out.push('somebody touched the laptop');
  return out;
}

/** A touch alone is told but not worth another run; nor is the lock screen, which nobody has seen change a timing (nor checked). */
export const again = (why) => why.some((w) => !/^(somebody|told only)/.test(w));

/** The branch is public: the home folder's path, in any of its spellings, becomes ~, and the user's name alone, as in an encoded path, goes too. */
export function scrub(text, home) {
  const parts = home.split(/[\\/]+/).filter(Boolean).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!parts.length) return text;
  const out = text.replace(new RegExp(`${/^[\\/]/.test(home) ? '[\\\\/]+' : ''}${parts.join('[\\\\/]+')}(?![\\w-])`, 'gi'), '~');
  return parts.length > 1 && parts.at(-1).length > 2 ? out.replace(new RegExp(parts.at(-1), 'gi'), 'user') : out;
}

/** Which results stay on the branch: [{ id, made (ms), bytes }], newest kept first. */
export function staying(results, now = Date.now()) {
  let sum = 0;
  return [...results].sort((a, b) => b.made - a.made).filter((r) => now - r.made < DAYS * 864e5 && (sum += r.bytes) <= MOST_MB * 1e6).map((r) => r.id);
}
