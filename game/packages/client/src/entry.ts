/**
 * The page's first script. A bare address (no ?query, no #anchor) opens the dev landing page (landing.ts), which
 * costs a few KB; a join link (?join=CODE) opens the lobby (lobby-page.ts); anything that names something (a scenario, a ?shot=, a test option) loads the game
 * (main3d.ts) as before, so scripts and links keep working and the game's weight is paid only when you go in.
 * why: code/2026-12-20-bare-url-landing-page
 */
import { loadFailed } from './boot-fail';

// every script's entry is kept for the load's timing (load-timing.ts); the default 250 overflows on the dev server
performance.setResourceTimingBufferSize(3000);
if (location.search === '' && location.hash === '') void import('./landing').catch(loadFailed);
else if (/[?&]join=/.test(location.search)) void import('./lobby-page').catch(loadFailed); // it loads the game itself, on Start
else {
  // the loading screen is up while the game's code comes down (not on a shot's, the bench's or the self-test's page, which have none)
  if (!/[?&](shot|bench|selftest)=/.test(location.search)) void import('./loading-screen').then((m) => m.openAtBoot(), () => undefined);   // (the game loads without it)
  // a land nobody has walked: which one is rolled first, and named in the address, so a reload comes back to it (until the next publish has taken it away)
  const land = /[?&]room=(land[0-9a-f]*|wide|story\.[a-z]+)(?=&|$)/.exec(location.search)?.[1] ?? /^#(land[0-9a-f]*|wide|story\.[a-z]+)(?=-|$)/.exec(location.hash)?.[1];
  void (land ? import('./lands').then((m) => m.landFor(land)).then((id) => { history.replaceState(null, '', `${location.pathname}${location.search.replace(`room=${land}`, `room=${id}`)}${location.hash.replace(`#${land}`, `#${id}`)}`); }) : Promise.resolve()).then(() => import('./main3d')).catch(loadFailed);
}
