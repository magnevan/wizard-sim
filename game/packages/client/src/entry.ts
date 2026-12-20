/**
 * The page's first script. A bare address (no ?query, no #anchor) opens the dev landing page (landing.ts), which
 * costs a few KB; anything that names something (a scenario, a ?shot=, a test option, a join link) loads the game
 * (main3d.ts) as before, so scripts and links keep working and the game's weight is paid only when you go in.
 * why: code/2026-12-20-bare-url-landing-page
 */
// every script's entry is kept for the load's timing (load-timing.ts); the default 250 overflows on the dev server
performance.setResourceTimingBufferSize(3000);
if (location.search === '' && location.hash === '') void import('./landing');
else void import('./main3d');
