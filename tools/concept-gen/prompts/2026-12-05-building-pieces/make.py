"""Write the prompts for the building kit's first piece pictures (the workshops; docs/threads/modular-buildings.md, step 2).

One overview sheet, then one picture per piece: the input for Meshy's image to 3D. Each piece is one storey of one bay
(4 m high), cut square at its edges so copies stand side by side and stack.
"""
import os
here = os.path.dirname(os.path.abspath(__file__))

STYLE = ("The attached painting is our wizard academy's workshops building. Take the style and the materials from it: "
         "stylised 3D, warm honey sandstone in large dressed blocks, deep blue slate, dark oak timber, a little brass, soft warm daylight from the upper left. "
         "The second attached image is a finished piece of this same kit. Your piece must look cut from the same wall: exactly the same smooth, pale honey stone and block sizes, "
         "exactly the same moulded band along the top, the same flat even lighting, the same scale and the same margin of grey around it.")
MODULE = ("It is a modular game asset: a slab of the building's outer wall, {w} metres wide, 4 metres tall and 0.6 metres thick, cut out of the building with perfectly straight, "
          "square edges on all four sides, so that copies can stand side by side and be stacked into taller walls with no gaps. The stonework runs right to the left and right edges in level courses "
          "of even height. A plain moulded stone band, 0.3 metres high, runs along the very top edge from side to side. The picture's subject is {ratio} as wide as it is tall.")
VIEW = ("Show this single piece alone: a standalone, straight front-on orthographic view on a plain solid light grey background, perfectly centred, the whole piece in frame with a small margin. "
        "Clean solid structure only, with real depth in its openings: nothing growing on it, nothing hanging on it, no ground, no people, no text.")

PIECES = {
    'arcade': (2.4, 'three fifths', "It holds one open round-headed archway that fills most of the slab: a stone pier at each side, 0.35 metres wide, a simple moulded impost where the arch springs, "
               "and an arch of wedge-shaped stones with a slightly larger keystone. The archway is a real hole right through the slab, open all the way up to the underside of the arch: "
               "through it you see only the same plain light grey background as around the piece, and the stone reveal of the opening, 0.6 metres deep, is visible on one side and under the arch."),
    'window': (2.4, 'three fifths', "In its middle is one upright rectangular window, 1.1 metres wide and 2 metres tall, its sill 1.1 metres above the bottom edge: a stone surround standing a little proud of the wall, "
               "a projecting stone sill, a flat stone lintel, and inside it a dark oak frame with small leaded panes of dark glass, divided by one mullion and one transom."),
    'plain': (1.2, 'three tenths', "It is plain wall with no opening at all: only the dressed sandstone blocks, a little varied in tone, and the band at the top."),
    'door': (2.4, 'three fifths', "In its middle is one doorway, 1.3 metres wide and 2.6 metres tall, standing on the bottom edge: a stone surround with a shallow pointed head, one stone step, "
             "and a closed door of dark oak planks with iron strap hinges and a brass ring handle."),
    'gate': (3.6, 'nine tenths', "It holds one wide workshop doorway, 2.8 metres wide and 3.2 metres tall, standing on the bottom edge: a low segmental stone arch over it, heavy stone jambs with rounded lower corners where carts have worn them, "
             "and a pair of closed doors of dark oak planks with long iron strap hinges and a brass bar."),
    'gallery': (2.4, 'three fifths', "This bay is a glazed timber gallery, not a stone wall with a window: below the top band the whole bay is a dark oak frame filled with glass. "
                "A stout dark oak post stands at each side edge, 0.2 metres wide. Across the bottom is a panel 0.9 metres high of honey stone under a moulded oak sill rail. "
                "Above the sill the whole width between the posts is one great window of small square leaded panes of plain, flat, dark grey glass, divided by two slim oak mullions and one oak transom, "
                "with a curved oak brace in each top corner and an oak beam along its head."),
    'belfry': (2.4, 'three fifths', "In its middle is a pair of tall pointed belfry openings side by side, together 1.5 metres wide and 2.7 metres tall, their sill 0.7 metres above the bottom edge: "
               "each filled with level dark oak louvre boards, a slim stone pier between them, a moulded stone hood over each, and a projecting stone sill under both."),
    'lancet': (2.4, 'three fifths', "In its middle is a pair of narrow pointed-arched lancet windows side by side under one moulded stone hood, together 1.3 metres wide and 2.2 metres tall, their sill 1 metre above the bottom edge: "
               "a slim stone mullion between them, a small pierced quatrefoil in the stone above where their heads meet, a projecting stone sill, and small diamond leaded panes of dark glass."),
    'bellcote': (None, None, None),
    'dormer': (None, None, None),
    'column': (None, None, None),
    'gatearch': (None, None, None),
    'lantern': (None, None, None),
    'truss': (None, None, None),
    'chimney': (None, None, None),
    'towercrown': (None, None, None),
    'pinnacle': (None, None, None),
    'buttress': (None, None, None),
    'column2': (None, None, None),
    'octbay': (None, None, None),
    'observatory': (None, None, None),
    'portico': (None, None, None),
}
TALL = ("It is a modular game asset: a slab of the outer wall of a great hall, 2.4 metres wide, 8 metres tall and 0.6 metres thick, cut out of the building with perfectly straight, "
        "square edges on all four sides, so that copies can stand side by side with no gaps. The stonework runs right to the left and right edges in level courses of even height. "
        "The same plain moulded stone band as in the second image runs along the very top edge from side to side. The picture's subject is three tenths as wide as it is tall.\n\n"
        "It holds one great hall window that fills the bay, 1.8 metres wide and 6.2 metres tall, its sill 1.2 metres above the bottom edge: a deep moulded stone surround with a pointed arched head, "
        "two slim stone mullions making three lights, one stone transom across at half height, rich stone tracery in the head, and small diamond leaded panes of dark glass. "
        "The plain wall left at each side of the window is narrow, only 0.3 metres.")
PROPS = {
    'column': "one free-standing stone column for a portico: a square plinth, a round smooth shaft 0.4 metres thick that tapers very slightly, and a simple moulded capital with a square top; "
              "3.2 metres tall in all, of the same honey sandstone as the second image. Its top and bottom are flat and level",
    'gatearch': "a great gateway arch for a gatehouse, a slab of wall 6 metres wide, 7 metres tall and 0.9 metres thick with perfectly straight, square outer edges: it holds one tall round-headed archway "
                "4.4 metres wide and 6 metres high standing on the bottom edge, with heavy moulded stone jambs, two orders of wedge-shaped arch stones and a carved keystone. "
                "The archway is a real hole right through the slab, open all the way up to the underside of the arch: through it you see only the same plain light grey background as around the piece. "
                "The piers either side are thick and solid, at least 0.8 metres wide",
    'pinnacle': "one small stone pinnacle of the kind that stands on a buttress top, a gable end or a tower corner: a square stone base block 0.5 metres wide with a moulded cap, a slim four-sided stone spirelet rising from it with small carved crockets up its edges, "
                "and a brass ball finial with a spike at its tip; about 2.2 metres tall in all. Its base is cut flat and level.",
    'buttress': "one stepped stone buttress that stands against a hall wall between two windows: 0.9 metres wide, 7 metres tall, 1.2 metres deep at its foot and stepping back in two sloped stone offsets to 0.4 metres deep at its top, "
                "a moulded plinth at its foot, a sloped stone weathering on each offset, and a small gabled stone cap at its head. Shown in a three-quarter view, turned about forty degrees and seen from a little above, so its front face and one whole stepping side are both plainly visible. Its back is cut flat where it joins the wall, and its base is cut flat and level.",
    'column2': "one stout round stone column of a classical portico: a square stone plinth block 0.9 metres wide, a moulded round base, a plain smooth shaft 0.7 metres thick with a gentle taper, and a carved capital of curling acanthus leaves under a square abacus; 4.5 metres tall in all. Its base and its top are cut flat and level.",
    'towercrown': "the crown of a great square clock tower, the piece that stands on top of the plain square tower shaft: a square belfry stage of honey stone 4.8 metres wide and 5 metres tall with a pair of tall pointed louvred openings in each face and a moulded cornice, "
                  "a slim stone pinnacle with a brass finial rising from each of its four corners, and on top, set in from the edges, an eight-sided stone lantern 3 metres wide with a narrow pointed window in each side, "
                  "roofed by a small ribbed dome of blue slate with brass ribs, crowned by a brass armillary sphere on a short post; about 11 metres tall in all. Its base is cut flat and level.",
    'octbay': "a great bay window that stands against a library wall, three sides of an octagon in plan, 6 metres wide and 9 metres tall to its eaves: a stone plinth, a low ground storey with one small round-headed window in each of its three faces, "
              "a carved stone band, then one very tall pointed traceried window of dark leaded glass filling each of the three faces between slim stone corner piers, a moulded cornice, "
              "and a steep three-sided hipped roof of blue slate with brass ribs on its hips and a brass finial at its peak. Its back is cut flat where it joins the wall, and its base is cut flat and level.",
    'observatory': "a glazed observatory lantern that stands on the top of a tower: an eight-sided stone base ring 4 metres wide and 0.8 metres high with a moulded cornice, on it an eight-sided room of tall clear glass panes in a slim brass frame, 2.6 metres high, "
                   "with a brass telescope on a stand visible inside, and over it a shallow eight-sided roof of blue slate with brass ribs and a brass finial; about 6 metres tall in all. Its base is cut flat and level.",
    'portico': "a classical entrance portico that stands against a library wall, 7 metres wide, 3.5 metres deep and 8 metres tall: three broad stone steps across its whole front, four stout round stone columns with carved leafy capitals in a row along the front, "
               "a plain stone entablature, and a triangular stone pediment carrying a carved brass emblem of an open book in a laurel wreath, under a low gabled roof of blue slate with a brass finial. Behind the columns is open shade. Its back is cut flat where it joins the wall, and its base is cut flat and level.",
    'lantern': "a roof lantern that stands on the top of a tower roof: an eight-sided stone drum 2.4 metres wide with a tall narrow leaded window of dark glass in each side between slim stone piers, "
               "a moulded stone cornice, and a steep eight-sided cap of blue slate with a brass finial; about 5 metres tall in all. Its base is cut flat and level",
    'dormer': "a roof dormer that stands on a slate roof slope: a small stone-fronted window house 1.5 metres wide and 2.2 metres tall with one leaded window of dark glass in a stone surround, "
              "its own little gabled roof of blue slate with a brass finial, and plain stone cheeks; seen straight from the front. Its back and base are cut flat where it would meet the roof",
    'truss': "the timber gable end of a roof, to stand on top of a stone wall: an upright triangle 6 metres wide at its base and 3.6 metres tall, of dark oak framing "
             "(two sloping bargeboards along its upper edges, a horizontal tie beam along its base, a king post up the middle and two curved braces), the panels between the timbers filled with pale cream plaster, "
             "and a small brass finial at the apex. It is 0.4 metres thick and flat, seen straight from the front; its base is perfectly straight and level",
    'bellcote': "a small bell turret that stands on a roof ridge: a square stone base 1.4 metres wide, four slim stone posts with a round arch between each pair, one brass bell hanging inside, "
                "and a steep little pyramid roof of blue slate with a brass finial; about 4.5 metres tall in all. Its base is cut flat and square where it would sit on the roof",
    'chimney': "a workshop chimney stack that stands on a roof: a square shaft of dressed sandstone 1 metre wide and 3.5 metres tall, a projecting stone band near the top, and two short clay pots; "
               "its base is cut flat and square where it would meet the roof. No smoke",
}

def save(name, text):
    open(os.path.join(here, f'{name}.txt'), 'w', encoding='utf-8', newline='\n').write(text + '\n')

head = lambda name: f"Generate one image with your image generation tool, then save it as {name}.png in the current directory. Reply with just the file name."
for name, (w, ratio, what) in PIECES.items():
    if name in PROPS:
        save(name, f"{head(name)}\n\n{STYLE}\n\nIsolate and generate a single modular game asset: {PROPS[name]}.\n\n{VIEW}")
    else:
        save(name, f"{head(name)}\n\n{STYLE}\n\nIsolate and generate a single modular game asset: one bay of one storey of this building's wall.\n\n{MODULE.format(w=w, ratio=ratio)}\n\n{what}\n\n{VIEW}")

save('sheet', f"""{head('sheet')}

{STYLE}

Paint a kit sheet for building this workshops building out of a small set of repeated modular pieces, on a plain solid light grey background, with no text or labels.

Top row, each piece alone, front-on, evenly spaced, all at the same scale (each wall piece is one storey, 4 metres tall, cut with straight square edges): (1) an open archway bay between two stone piers, 2.4 metres wide; (2) a wall bay with one leaded window, 2.4 metres wide; (3) a narrow plain wall piece, 1.2 metres wide; (4) a wall bay with a plank door, 2.4 metres wide; (5) a wide bay with a pair of big workshop doors under a low arch, 3.6 metres wide; (6) a small bell turret for a roof ridge; (7) a stone chimney stack; (8) a square of blue slate roofing.

Bottom row, wide across the sheet: the workshops building assembled from exactly those pieces and nothing else, seen from high up and a little to one side: a long two-storey range with a row of the archway bays along the ground floor and a row of the window bays above, a blue slate roof with a long glazed strip, the bell turret on the ridge; at its right end a taller three-storey block with its gable to the front; at its left end a low smithy with its gable to the front, the big doors and the chimney. A small wizard in a red robe, 1.8 metres tall, stands at the door for scale.

The repeats should be visible and still look good: this picture is to judge whether a building made of repeated bays reads as one handsome building. Clean solid structure, nothing growing on it, no smoke.""")
save('tall', f"{head('tall')}\n\n{STYLE}\n\nIsolate and generate a single modular game asset: one bay of a great hall's wall.\n\n{TALL}\n\n{VIEW}")
print('wrote', len(PIECES) + 2, 'prompts')
