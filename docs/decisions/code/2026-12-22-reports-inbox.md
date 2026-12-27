---
status: accepted
date: 2026-12-22
topic: Client and UI
---
# Reports go to a folder in the user's Google Drive, through an Apps Script that only takes them in

**Context.** The game is a static public page, so it can hold no secret, and whoever plays it can read the address it posts to. The report box opened a pre-filled GitHub issue: friends need an account there, and the match log can't go in a link. The user picked the Drive folder on 2026-12-22 from three options.

**Decision.** The box (`game/packages/client/src/report.ts`, F9 on the public build, F8 everywhere) posts to a Google Apps Script web app (`tools/reports-inbox/`) that writes three files to a Drive folder. The post is `text/plain`, so the browser sends no preflight, which Apps Script can't answer. The script has the `drive.file` permission only (files it made itself), checks each report's shape, and stops at 8 MB each, 200 or 100 MB a day, and 2 GB in all. The box shows the full text that will be sent, the picture can be left out, and nothing is sent without pressing Send. With no address set, or for whoever keeps the backlog, the GitHub issue is still there, and **Save a copy** keeps the file.

**Why.** It needs no new account, no cost and nothing from friends, and agents already read Drive through a connector, so no read key exists to lose.

**Rejected.**
- A Cloudflare Worker with KV: sturdier against spam (limits by address), but a new account, and a key for agents to read with.
- GitHub issues only: public, an account per friend, and the log attached by hand.
- A webhook address or token in the page (Discord, GitHub): anyone could read it out and use it.
- Sending by itself on an error or a desync: players should see what leaves their machine.

**Consequences.** F9 is the pins panel on the dev server only, where pins work; in a generated land, which has no scene in the map editor to keep them in, it is the report there too (2026-12-27: the user's note went nowhere). Someone could use up the day's share, or in three weeks the whole 2 GB, with junk; then real reports are refused until the next day, or until the folder is cleared (the notice says so, and Save a copy still works). If that happens, move to the Worker.

**Sent in the background (2026-12-26).** Enter used to hold the box, and offline the game with it, until the inbox answered. Report R-tqnwdm-vd0k was 138 KB, and Drive let 27 s pass between saving its first and second file; that is Google's time, so a smaller report or a faster line wouldn't help. Now the box closes at once and `report-outbox.ts` sends the report, with a notice until it has arrived. It gives up after three minutes instead of 45 s. It doesn't try again by itself: after a timeout the report may have arrived, and a second copy would land beside it. A report still on its way, or not sent, is lost if the page is closed; keeping it in the browser for the next visit was left out until that is seen to happen.
