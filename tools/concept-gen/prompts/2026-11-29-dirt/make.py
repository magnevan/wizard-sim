"""Write the dirt batch's prompts (docs/threads/dirt-look.md): one repaint per kind of bare ground, a vocabulary sheet
and two game tiles. usage: python tools/concept-gen/prompts/2026-11-29-dirt/make.py"""
from pathlib import Path

HERE = Path(__file__).parent

HEAD = ("Generate one image with your image generation tool, then save it as {name}.png in the current directory. "
        "Reply with just the file name.\n\n")
SCENE = ("The first attached image is a frame from our game, at the game camera (high, looking down at about 46 degrees). "
         "Repaint this exact frame: keep the camera, the composition and {keep} exactly where they are and the same size. "
         "Change only the bare ground, the earth and sand, and where they meet the grass, paving and water, so the whole "
         "picture reads as one hand-painted, warm, sunlit stylised scene. The second attached image is our concept art: "
         "match its painted colours and brushwork.\n\n")
EARTH = ("Paint the earth so it never reads as a flat coloured plane: it has relief and several scales of detail. Broad "
         "soft swells and dips in value over a few metres; at about the size of a boot, lumps, clods, small stones and "
         "pebbles each lit on their sunward (upper) side with a small dark shadow under them; between them a fine crumbly "
         "grain. Colour varies from place to place: drier, paler and greyer where it is packed hard and walked on, darker, "
         "richer and browner where it is damp, freshly turned or shaded. Where earth meets grass the edge is never a clean "
         "line: grass thins out in tufts and single blades over a hand's width, the earth creeps into the grass in fingers, "
         "and a little loose soil lies on the grass's edge. Leave out any people, animals or text.\n\n")

SHOTS = {
    'd1-fields': ('before-fields.png', 'every field, its crop rows, the tents, the paving and the glowing green line',
        "The fields are worked ground, tended by hand this season. Rich dark chocolate-brown turned earth, hilled into a "
        "ridge under each crop row with thin dark shadowed furrows between; the crests a little paler and drier, the "
        "furrows damp and dark. Crumbly clods, a few small stones, a dropped hoe's marks, footprints along the furrows. "
        "The crops grow out of the ridges. At each field's ends a few bare freshly hoed rows. Around every field a grassy "
        "headland a stride wide with taller uncut tufts and weeds, and between neighbouring fields narrow trodden paths "
        "of paler packed earth worn through the grass, wider where they meet. A cart track of two pale wheel ruts with "
        "a grassy crown runs along the fields' east side to the paving."),
    'd2-paths': ('before-paths.png', 'the boiler house, the stone tower, the bushes, the lamp posts, the tents and the road',
        "The lawn is lived in. The worn footpaths from the boiler house's doors become real trodden earth: packed pale "
        "and smooth along the middle where feet go, darker and lumpier at its sides, a few flat stones and a muddy dip "
        "with a small puddle; wider and more trampled right in front of each door. Elsewhere, random bare patches of "
        "earth break through the lawn here and there, of different sizes and shapes: a scuffed patch round the foot of "
        "the lamp posts, thin worn ground in the dry shade under the bushes with leaf litter, two or three small "
        "molehills of fresh dark soil, a dry yellowed patch where the grass is thin. The patches are soft-edged, the "
        "grass thinning into them, never cut out."),
    'd3-road': ('before-road.png', 'the boiler house, the tower, the lamp posts, the bushes and the cobbled road',
        "The cobbled road is old and used: earth packed into its joints, a little dirt and dust washed across the stones "
        "along its edges, the grass verge beside it worn to a strip of bare packed earth where carts and feet step off "
        "the road, with tufts holding on between. From the road, a dirt track branches off down into the lawn at the "
        "bottom: two pale wheel ruts, a grassy crown between them, a dark damp hollow with a small puddle reflecting the "
        "sky. The worn paths to the boiler house's doors are trodden earth joining the road."),
    'd4-beach': ('before-beach.png', 'the cliffs, the purifier tower, the jetty and its drum, the balustrades and the sea',
        "The beach is a real shore. Along the water a band of dark wet sand, glossy where the last wave drew back, with "
        "the foam's lace on it; above it a line of drift: dark seaweed, small shells, a few pebbles and a bleached stick; "
        "above that the dry pale sand, rippled by wind, with footprints toward the jetty. At the foot of the cliffs the "
        "sand is darker and damp in their shade, with fallen stones and rock scree, small tough grass tufts and a few "
        "pebbles banked against the rock. Where the sand runs up to the walls' foot it drifts against them. The water "
        "over the shallow sand is clear and sand-coloured before turning blue."),
    'd5-joints': ('before-joints.png', 'the tents, the cots, the crates, the glowing green lines, the paving and the lawn',
        "The paving is worn in by use: earth and moss packed into its joints, more where fewer feet go; a few stones "
        "missing with bare earth in their place; dusty trodden earth carried onto the paving where the lawn meets it "
        "and in the busy lanes between the tents; a scuffed bare patch of earth on the lawn's edge where people step off "
        "the paving onto the grass. The lawn's edge against the paving is ragged, grass and earth fraying into the "
        "outer stones."),
}

SHEET = ("Generate one image with your image generation tool, then save it as d6-vocabulary.png in the current directory. "
    "Reply with just the file name.\n\n"
    "The attached image is our concept art. Paint a sheet of nine square ground swatches in a 3 by 3 grid, each seen from "
    "high above at about 46 degrees as in a top-down game, each about four metres across, with a small wizard figure "
    "about 1.7 m tall standing in the middle swatch for scale, in the concept's warm, hand-painted style. In reading "
    "order: freshly hoed field earth in ridges and furrows; a trodden footpath of packed earth with grass fraying in at "
    "both edges; a rutted dirt cart track with a grassy crown and a puddle; dry cracked earth with sparse yellowed tufts; "
    "a bare scuffed patch in a lawn with a molehill; dark damp earth under trees with fallen leaves and moss; earth "
    "between broken paving stones; dry beach sand meeting wet sand at the waterline with a drift line of seaweed; "
    "pebbles and coarse grit at the foot of a cliff. Every swatch has relief: lumps and stones lit from the upper left "
    "with soft shadows under them. No labels or text.\n")

TILES = {
    't-earth': "a seamless tiling texture of packed, trodden earth, about three metres across: warm grey-brown, "
               "broad soft pale and darker patches, small embedded pebbles and grit each lit on its upper-left side with a "
               "small shadow under it, faint hairline cracks, a fine crumbly grain. No grass, no leaves, no large stones.",
    't-soil': "a seamless tiling texture of freshly dug garden soil, about two metres across: rich dark chocolate-brown "
              "crumbly earth, clods of several sizes each lit on its upper-left side with a dark crevice under it, "
              "a few small pale stones, damp darker hollows. No furrows or rows, no plants.",
    't-wetsand': "a seamless tiling texture of beach sand, about three metres across, half dry and half damp in soft "
                 "irregular drifts: pale warm dry sand with fine wind ripples, darker damp sand with a slight sheen, "
                 "scattered tiny shells and grit. No seaweed, no water.",
}


def main():
    out = []
    for name, (ref, keep, ask) in SHOTS.items():
        (HERE / f'{name}.txt').write_text(HEAD.format(name=name) + SCENE.format(keep=keep) + ask + '\n\n' + EARTH, encoding='utf-8')
        out.append(name)
    (HERE / 'd6-vocabulary.txt').write_text(SHEET, encoding='utf-8')
    for name, what in TILES.items():
        (HERE / f'{name}.txt').write_text(
            HEAD.format(name=name) + "The attached image is our concept art: paint in its warm, hand-painted style, as "
            "seen from straight above. Paint " + what + " The texture must tile seamlessly in both directions, evenly "
            "lit with no single strong feature that would show as a repeat. Square image.\n", encoding='utf-8')
    print('\n'.join(out + ['d6-vocabulary', *TILES]))


if __name__ == '__main__':
    main()
