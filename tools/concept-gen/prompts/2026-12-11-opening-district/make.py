#!/usr/bin/env python3
"""Writes this batch's prompts: the whole opening district as a bird's-eye painting, five ways.

The five differ in how much of the paper map they must keep, from all of it to none of it,
so the user can see what Codex would do with the large shapes before the district is locked.
usage: python3 make.py   (then run.sh <out-dir> on the machine with the Codex app)
"""
import pathlib
HERE = pathlib.Path(__file__).parent

def head(name): return f'Generate one image with your image generation tool, then save it as {name}.png in the current directory. Reply with just the file name.\n\n'

LOOK = ('a painting of the academy\'s central courtyard as the game draws it: take the look of everything from it '
        '(warm rose sandstone, blue slate roofs with gold trim, lilac and green planting, a bright sea, morning sun, a stylised hand-painted finish)')
VIEW = ('Paint a wide bird\'s-eye view of the whole district from high above the sea to the south, looking north and down at a steep angle, '
        'so north is at the top of the picture and every roof, wall and cliff shows its south face.')
STORY = ('It is the morning everything breaks. The academy\'s great bronze armillary, which feeds every machine in the district, is stuttering: '
         'it pours a flickering column of violet light, and one machine after another has gone dark.')
END = ('A few small groups of young wizards in blue robes walk the roads. Keep each place readable from above, with real ground between them. '
       'No text, no labels, no numbers, no map symbols.')

PLACES = '''- The courtyard, in the middle of the south side: a paved terrace on its own headland above the sea, the armillary at its heart, gates to the north, east and west, and a sea landing below.
- The start (marked S on the plan), just north of the courtyard on the north road: an open teaching court with a cloister, where this year's graduates have gathered to hear where they are posted. A brass bench machine in the middle of it has just died.
- The drill yard (the round place marked 0 beside it): a round sunken drill pit with a range of buildings curving round its north side, soldiers at morning drill.
- The ward line (3), all along the north edge of the high ground, where the wilds begin: a long row of nine stone pylons with a shimmering blue barrier between them. The three in the middle are dark, the barrier is gone there, and dark crystal-backed creatures are coming through. A long open field lies between the line and the academy's back wall and back gate.
- The battery (2), at the east end of that line, on the far side of the gorge: a walled gun platform with four bronze fire turrets facing north at the wilds. One turret is cold and dark and a wizard is feeding fire into its socket.
- The waterworks (4): a gorge runs north to south just east of the academy, with a waterfall and a pool. A narrow bridge crosses it, joining the ward line to the battery. Under the bridge a wheel house should be lifting water along an aqueduct to a big round cistern beside the academy's east gate. The wheel has stopped, the aqueduct is dry, and small fire creatures have moved into the empty basin.
- The infirmary (1), down on the shore to the south-east, across some farmland: field beds and tents, garden plots, a brass lantern-well gone dark, a small cove.
- The harbor (5), under the cliff to the west of the courtyard: a long stone quay, an icehouse cut into the cliff with frost spilling out of its burst door and freezing the waves into sheets, a causeway out to an islet with a sparking copper coil. Heavy surf.
- The cliff road (6): a road climbing the cliff from the harbor's west end in three tiers, back up to the academy's west gate. A rockslide lies across the middle tier, and a carved anchor stone stands at each bend.
- The campus: college fronts along the north road and the harbor road, an observatory out on a rise to the west, a hall on the road to the infirmary.'''

PROMPTS = {
 'd4-as-drawn': (2, f'''The first attached image is a plan of this district seen from straight above, north at the top. The two detailed rectangles in it are places already built; the plain shapes are places not built yet; the white lines are roads; the numbered discs only name the places. The second attached image is {LOOK}.

{VIEW} Keep the plan's geography exactly: every place where the plan puts it, at the size the plan gives it, joined by the same roads. Do not move, merge or enlarge anything. Turn each plain shape into the real place it stands for.

{STORY}

The places:
{PLACES}

{END}'''),

 'd4-campus': (2, f'''The first attached image is a plan of this district seen from straight above, north at the top. The second attached image is {LOOK}.

{VIEW} Keep the plan's places, roads and coastline where they are. The subject of this picture is the academy itself. On the plan it is only a courtyard with a few grey blocks round it, and it should feel like a large, old campus that one morning's walk shows only part of. The grey blocks are placeholders: replace them with a campus of your own invention between the courtyard and the ward line, and let more of it run off the west edge of the picture. Decide what a wizard academy of this size would really have, and how its quads, towers, walls and gardens fit this headland. Leave the roads open and wide enough for four people to fight on.

{STORY}

The places, which stay where the plan puts them:
{PLACES}

{END}'''),

 'd4-land': (2, f'''The first attached image is a rough plan of this district seen from straight above, north at the top. Take from it which places exist, which is next to which, and the order the roads join them in. Do NOT copy its shapes: the land in it is flat and plain because nobody has designed it yet. The second attached image is {LOOK}.

{VIEW} The subject of this picture is the land. Give this headland a strong shape of its own: decide how high the academy stands above the sea, where the cliffs, terraces and slopes are, how the gorge cuts down to the coast, where the wilds press closest. Every road between two places should cross something worth seeing. Places may change shape and size to suit the land you invent, as long as each keeps its neighbours.

{STORY}

The places and their neighbours:
{PLACES}

{END}'''),

 'd4-free': (1, f'''The attached image is {LOOK}. No plan is attached: the layout is yours.

{VIEW} Design the district for a walk of about an hour that starts and ends at the courtyard, visiting the places below in the order given. Three things must hold. The courtyard and its armillary are the centre, and are passed through several times. The ward line and the battery are neighbours, with the gorge between them. No road is walked twice in a row. Everything else is yours to arrange.

{STORY}

The walk, in order:
1. The start: an open teaching court where this year's graduates have gathered to hear where they are posted. A brass bench machine in the middle of it has just died.
2. The drill yard beside it: a round sunken drill pit, soldiers at morning drill.
3. The courtyard: a paved terrace on a headland above the sea, the armillary at its heart.
4. The infirmary, down on the shore: field beds, garden plots, a brass lantern-well gone dark.
5. The battery: a walled gun platform with four bronze fire turrets facing the wilds, one cold and dark.
6. The ward line: a long row of stone pylons with a shimmering blue barrier between them at the edge of the wilds, three of them dark, dark crystal-backed creatures coming through the gap.
7. The waterworks: a gorge with a waterfall, a stopped water wheel, a dry aqueduct, and a big round cistern standing empty with small fire creatures in it.
8. The harbor: a stone quay in heavy surf, an icehouse in the cliff with frost spilling out of its burst door, an islet with a sparking copper coil.
9. The cliff road: a real climb back up from the harbor, a rockslide across it.
10. The courtyard again, for the end.

Around these, the academy is a large old campus that the walk shows only part of.

{END}'''),

 'd4-bold': (1, f'''The attached image is {LOOK}. No plan is attached: the layout is yours.

{VIEW} Design the district round ONE big idea of your own that a player would remember and could draw from memory afterwards: one great structure or one great shape of land that the whole place hangs on, and that can be seen from almost everywhere on the walk. Choose it yourself and commit to it. The district holds the ten stops below, walked in this order in about an hour, starting and ending at the courtyard.

{STORY}

The stops: an open teaching court where graduates wait to hear their postings; a round drill yard; the courtyard with the armillary; a shore infirmary with a dark lantern-well; a battery of four bronze fire turrets, one cold; a ward line of pylons at the edge of the wilds with a gap torn in its blue barrier; a waterworks with a stopped wheel, a dry aqueduct and an empty cistern; a harbor with a burst icehouse freezing the surf; a cliff road blocked by a rockslide; and the courtyard again.

{END}'''),
}

for name, (_, body) in PROMPTS.items():
    (HERE / f'{name}.txt').write_text(head(name) + body + '\n', encoding='utf-8')
    print(name, len(body.split()), 'words')
