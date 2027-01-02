---
status: accepted
date: 2027-01-02
topic: Netcode
---
# A trial goes to friends with the match's tuning, and begins with a room

**Decision.** A trial of other rules ("New combat" and the others, `trial-rules.ts`) is a set of knobs, and a match already carries its host's tuning to every page. So in a match the trial is put into that tuning. Whoever leads picks it, in the book of the hall of doors or on the card between two goes, and it comes into force as the next room of the fights begins: picked in the hall, the hall begins anew with it. Beside the tuning goes `own`, what it was without the trial, and when the match leaves the fights' rooms it goes on by that.

**Why.**
- Some trials put a sword and a shield in your hands as a room is set up, and enemies are made by the knobs. A change in the middle of a room would leave half of it by the old rules.
- A start message is the one moment when every page changes at the same tick. Whoever joins gets a start, and whoever comes back gets the match's list of tunings in the `welcome`, so neither needs anything new.
- The player who leads can change in the middle (the host leaves). `own` is in the messages, so the next one can put it back.

**What has to hold.**
- With nothing picked in the match, its tuning is the host's own, as before. A trial the host had on alone doesn't come along: alone the hall turns one on by itself, so that isn't a pick.
- A page that comes back makes its room under the tuning the match's room began with, and only then goes on by the one in force.
- What the host turns on the Tune panel meanwhile is theirs and stays after the trial: it is found by comparing the tuning with the one that the room began with.
- A rating is filed under the rules as the go ended, for the host may have gone on with others before a friend saves theirs.
- Which trial is on is never sent: every page finds it from its knobs. That is asked in every frame, so it must stay cheap.
- All trials were played by two pages that guess each other's inputs, and stayed in step (`netplay-trial.test.ts` keeps three).

**Rejected.** Turning the knobs in the middle of the hall, as alone: nobody has the sword in hand until the next room, and only seat 0 may change a running match's tuning, who needn't be the one who leads. Sending the trial's name alone: a page would need the host's own knobs beside it all the same.
