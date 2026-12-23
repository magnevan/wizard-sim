# The shield fight, and where it takes you

Design, 2026-12-22, after two rounds with seven fresh critics and the opening's lead. Readable version with the pictures: [the doc](https://claude.ai/artifact/4JQ727TsEG5TNhR26L7LPi). The user agreed to the story the same day, with one change (how you get Shield), and asked for a reason not to just kill the archers ([decision](../decisions/design/2026-12-22-shield-fight.md)). It replaces the ward line section and the ending of [the flow after the yard](2026-12-22-flow-after-the-yard.md).

**The question this stop asks:** can you move forward behind your own glass?

## What you do

1. **Mend the wall's well (about 30 s).** The glass from the battery has stopped just past the gorge bridge, at a pylon over a small well that feeds the next stretch of wall. Goblins have roped the pylon's arms and are hauling them out of true. Drive them off, cut or burn the ropes, steady the well with your hands.
2. **Get Shield.** The pylon rings and the rune comes to you. Here it only puts up a pane of glass.
3. **Run beside the wall** as it springs up and goes west. Small burning things move among the trees outside. Nothing attacks.
4. **The wall can't close.** A log cart bursts from the trees and stops on the causeway, the one way over the ditch. The glass halts about 24 u short (30 in the grey room), and burning things run through and away south, too fast to catch. The guard: "Fire won't touch them! Shut the gap before they all come in!"
5. **Cross to the cart.** A row of archers on the ditch's far bank looses together. A shout, the ground marked, about two seconds, then it lands. Run, plant, wait, run. They stop once somebody is at the cart.
6. **Guard the fire (under a minute).** Goblins come over the causeway to put it out. A guard holds one end, your pane covers the rest.
7. **The wall shuts.** The burning things still outside smack into it.

![Painted over a real game frame: the crossing. The archers stand on open grass here; the ditch came later](../reference/first-stage/shield-crossing.jpg)
![Painted over a real game frame: the burning cart, goblins held off by a pane](../reference/first-stage/shield-cart.jpg)
![Painted over a real game frame: the wall shut, the young guard running up](../reference/first-stage/shield-shut.jpg)

## Why not kill the archers

The user, 2026-12-22: "the intuition might just be that you just go in and kill them ... maybe we need to think of some mechanism where you can't kill it or something, and using a shield actually is the simpler approach."

The place answers it. A dry ditch runs outside the wall and the log road crosses it on a single causeway, which the cart fills. The archers stand on the far bank, in sight and out of reach of everything you own by then (Fire's Place reaches 9 u; they stand about 11 u from the edge). Volleys cover the whole open stretch, so neither fighting from the edge nor a wide loop avoids them. The ditch also says why goblins need that road.

## Where it takes you

A bell has rung since the first got in. A young guard runs up from the south: "Something burning got past you! We ran for water, and there isn't any! The wheel house, come on!" You follow down the log road and its ramp, past scorch marks and a dry trough, to the wheel house and the Water rune. The user: "we're only like halfway, or not even that through the emergency", so nothing here is an ending.

**Later stops, a sketch to draft after this:** waterworks (Water: burning creatures inside, no water), harbor (Cold, then Lightning: ice holds off the boats bringing help), cliff road (Earth: a slide has cut the way up), courtyard (Arcane: the armillary). The rule between them: before you leave a stop you see or hear the next trouble, and what you just learned isn't enough for it. Open: how the burning creatures look and fight, the inside of the waterworks, one harbor stop or two, the finale, what started the slide, why the armillary fails. This fight has no big enemy so that those can.

## With friends

Alone, every step works with one pane. A friend who can't manage the glass shelters behind yours. For three or four, try two fires. With nobody up near the fire for 10 s, it restarts from the last closed glass; what has charred stays charred. (The grey room restarts only when everyone is down.)

## What the grey test shows (`#flame`)

Scripted wizards, not hands ([how it is built](../decisions/code/2026-12-22-flame-volleys.md)):

| Across the open stretch, alone (measured at 200 health; it is 100 now, and arrows halved with it) | Health lost of 200 |
|---|---|
| Walks straight | goes down before the cart, every time |
| Hops once a volley | 120 |
| Plants a pane at each shout | 0 |

At the fire, at 100 health, the cart takes 20 s with a pane beyond it and 25 s without for one wizard, 25 s and 38 s for two. For four a pane made no difference (37 s, three falls either way), so four need another look when the fight moves to its real place.

Not in the grey room: the ropes, the cart bursting out, the burning things, the young guard. The guard takes no arrows there, because he is slower than you.

## Thrown out, so nobody proposes it again

A cart gate; an orchard; bowed glass; mending glass under fire; a calm walk home; trees planted by graduating classes ("we're still in a hurry"); the burned logs as boiler fuel; a goblin with a water bucket and a brute at the cart (one fight too full); lone archers (48 scripted walks took no hit); goblins causing the harbor's slide.
