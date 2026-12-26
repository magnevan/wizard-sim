---
status: accepted
date: 2026-12-26
topic: Client and UI
---
# Playing with a friend starts two copies, and the invite link points at the friend's

**Context.** Magne plays from the dev server, for the F9 pins and the game master, while a friend at home opens the built copy: the opening is 227 MB on the dev server and 59 MB built. By hand that was a build, two servers with the right flags, and a port to change in the link. Magne asked for easy steps in `npm run servers`.

**Decision.**
- One key, `f`, does it all from one checkout ([how to use it](../../../tools/servers/README.md)): lands, build if it isn't current, both servers, lobby open.
- The dev server gets the friend's address in `WIZARD_INVITE_AT`, and `src/invite.ts` hands it out in place of its own. A build never reads it, so the public page can't be pointed elsewhere.
- The address is the one this computer's way out uses. Listing the network cards would also offer the ones of virtual machines and VPNs, which a friend can't reach. With a VPN on that carries all traffic it would be the VPN's, so the VPN has to be off.
- `f` always starts both again. A dev server works out its version when it starts, so one left running over a pull would refuse a friend whose copy is newer. The screen says so too when a build is newer than the running dev server.
- A running server ends only after the build has worked, and after asking. Only this checkout's own pair and its dev server on 5187 are ended: the browser keeps a player's name and settings by address, so the pair's dev server wants that port.
- Random lands are fetched from the public game before the build, since a built copy has only the lands it was built with ([lands](2026-12-26-lands-dealt-at-publish.md)). Lands dealt on this computer are kept: the tool remembers what it fetched itself. Lands fetched before are replaced only while the public game is the checkout's own version: it is published again with every merge, also while people play from a laptop that stays on one commit.

**Rejected.** The dev server open to the network for both: four times the download, and a saved file would reload the friend's page in the middle of a fight. The public page for the friend: it changes with every merge, and then the two versions don't match.
