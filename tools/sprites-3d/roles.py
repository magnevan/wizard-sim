"""Each character's clips and attack timing, shared by pack.py (baked sheets) and render.py --export (live 3D models).
Plain Python, so Blender's Python can import it too.

ROLES: per character, which clip plays each move (a substring of the clip's name). `tune` overrides an attack's timing
per clip, in 12 fps frames (scaled to any rate): `hit` where the hand's fastest step isn't the hit (a bow's is the reach
for the arrow), `cut` a still hold to leave out (never retimed), `first` / `end`. `grade` tints a texture off the
band's palette (baked sheets only).
"""
import math

# the smaller goblins' other falls (2026-12-23, output/<slug>/fall-deaths.glb), so a crowd killed at once doesn't fall as one:
# off its feet and over backwards, down on its face, turning onto its side (which plays when: art/death-falls.ts)
BAND = {'rise': 'fall_arise', 'fallover': 'shot_and_blown_back', 'fallface': 'shot_and_fall_forward', 'fallside': 'shot_and_slow_fall_backward'}

ROLES = {
    'raider-hooded': {'walk': 'walking', 'run': 'sprint', 'attack': ['left_slash', 'thrust_slash', 'slash_home'], 'death': 'knock_down', 'loops': BAND},
    'raider-goggles': {'walk': 'walking', 'run': 'sprint', 'attack': ['left_slash', 'thrust_slash', 'right_hand_sword_slash'], 'death': 'knock_down', 'loops': BAND},
    # the goblin with a torch (2026-12-23): the band's moves, and bones for his ears (ears.py), and since 2026-12-24 a creep, a run, a skip and three ways to stand of his own (more-torch.glb). His straw and his torch are the game's own (torch_gear.py)
    'torchbearer': {'walk': 'crouch_walk_with_torch', 'run': 'run_03', 'attack': ['left_slash', 'thrust_slash', 'right_hand_sword_slash'], 'death': 'knock_down', 'loops': {**BAND, 'rise': 'arise', 'skip': 'skip_forward', 'hop': 'hop_with_arms', 'cheer': 'cheer_with_one', 'look': 'torch_look'}, 'ears': (0.42, 0.62), 'skin': (6, 1.35, 1.25)},
    # the goblin that holds magic (2026-12-24): the band's legs and falls; his bolt is a push of both hands, and `haul` is a tug of war's
    # stance for a portal he holds open. The crest reaches as wide as his ears, so these get no bones of their own. His staff is a file of its own
    'shaman': {'walk': 'walking', 'run': 'sprint', 'attack': ['mage_soell_cast_3'], 'tune': {'mage_soell_cast_3': {'hit': 11, 'end': 22}}, 'death': 'knock_down', 'loops': {**BAND, 'rise': 'arise', 'haul': '01a2a59a_a443'}, 'skin': (6, 1.35, 1.25)},
    # the archer's shot: the arrow leaves at clip frame 39 (render.py --release); the full draw held before it (34..38)
    # is left out, so the game's 1 s wind-up shows the draw rising into the shot
    'archer': {'walk': 'walking', 'run': 'running', 'attack': ['archery_shot'], 'death': 'knock_down', 'loops': BAND,
               'tune': {'archery_shot': {'hit': 39, 'cut': (34, 38)}}},
    # the shieldbearer's thrust: Meshy's Thrust Slash thrusts (frames 0..8), then turns away and lunges into an overhead
    # slash; only the thrust is kept (the user, 2026-11-17: "seems like two combined things"), easing back to the legs after
    'shieldbearer': {'walk': 'walking', 'run': 'running', 'attack': ['thrust_slash', 'shield_push'], 'death': 'knock_down', 'loops': BAND,
                     'tune': {'thrust_slash': {'hit': 8, 'end': 10}}},
    'hooker': {'walk': 'walking', 'run': 'running', 'attack': ['crouch_pull_and_throw'], 'death': 'knock_down', 'loops': {**BAND, 'lug': 'lug'}, 'grade': (0.84, 0.93, 0.9)},
    'chieftain': {'walk': 'walking', 'run': 'running', 'attack': ['hammer_down'], 'tune': {'hammer_down': {'hit': 14}}, 'death': 'knock_down', 'loops': {'rise': 'fall_arise', 'hurl': 'overarm'}},
    # the dead and the sun cult (2026-12-25): carry_moves.py puts their moves in one file, and makes or speeds up the attacks
    # whose hits are set here
    **{k: {'walk': 'walk', 'run': 'run', 'attack': ['slash_home' if k == 'cultist' else 'attack'], 'death': 'fall', 'loops': {'rise': 'rise', **({'kneel': 'kneel', 'kneelup': 'kneelup'} if k == 'dead-knight' else {})}, **({'tune': {'attack': {'hit': hit}}} if hit else {})}
       for k, hit in (('skeleton', 4.4), ('cultist', 0), ('cult-bruiser', 6), ('cult-priest', 0), ('necromancer', 0), ('dead-knight', 7.3))},
    # the wizard: the staff's shove and weapon Strike as its attack; spell moves as one-shots with a release frame
    # (`casts`, found like an attack's hit), gathering as a loop (`loops`, the whole clip)
    'wizard': {'walk': 'walking_man', 'run': 'running', 'attack': ['right_hand_sword_slash'], 'death': 'knock_down',
               'casts': {'cast': 'mage_soell_cast_3', 'area': 'charged_ground_slam', 'self': 'mage_soell_cast',
                         # weapon blows (round 4): a two-handed thrust for the spear and trident, the lash for the whip, a draw and release for the bow
                         'thrust': 'attack_thrust', 'jab': 'attack_jab', 'lash': 'attack_whip', 'shoot': 'archery_shot',
                         # the maul's two-handed overhead smash (2026-11-20, text-to-motion: output/wizard/attack-maul.glb)
                         'smash': 'attack_maul',
                         # its combo's second blow, a flat two-handed swing from right to left (output/wizard/attack-maul-swing.glb)
                         'swing': 'attack_maul_swing',
                         # the Arcane wand's bolt (2026-11-21, text-to-motion: output/wizard/attack-wand.glb): the hand up by
                         # the ear, flicked out to point ahead at shoulder height, held, lowered
                         'bolt': 'attack_wand'},
               # the bow's draw is long and still: its release (the archer's, 3.25 s) and the draw before it, set by hand;
               # the wand's flick lands at 0.6 s (clip-paths.mjs: the hand reaches 0.37 out at shoulder height)
               'cast_times': {'shoot': {'first': 2.0, 'hit': 3.25, 'last': 4.75}, 'bolt': {'first': 0.2, 'hit': 0.6, 'last': 1.9}},
               # the guard clips (round 3): Meshy text-to-motion, a buckler held across the chest (output/wizard/guard-block.glb) and a
               # crouch braced behind a tower shield (guard-brace.glb); the library's boxing guards held it under the hat brim
               'loops': {'gather': 'mage_soell_cast_8', 'block': 'guard_block', 'brace': 'guard_brace',
                         # up from a knockdown (output/wizard/fall-rise.glb, library Arise): flat on the back, a hand, a knee, up
                         'rise': 'fall_arise'}},
    # the infirmary's people (2026-12-05): scenery, no attacks and no death; each clip a loop the scene picks by name
    'nurse': {'walk': 'walking', 'run': 'running', 'attack': [],
              'loops': {'idle': 'idle', 'kneel': 'kneel_on_one_knee', 'fetch': 'crouch_pick_up', 'look': 'long_breathe'}},
    # the guard is also the ally soldier (2026-12-18, output/guard/attack-clips.glb): the raiders' sword slash and the
    # thrust (cut to its thrust, as the shieldbearer's), a hit reaction (`hurt`, played on a full hit) and Knock Down
    'guard': {'walk': 'walking', 'run': 'running', 'attack': ['right_hand_sword_slash', 'thrust_slash'], 'death': 'knock_down',
              'tune': {'thrust_slash': {'hit': 8, 'end': 10}},
              'loops': {'idle': 'idle', 'wave': 'wave_for_help', 'hurt': 'hit_reaction', 'rise': 'fall_arise'}},
    # the guards' yard's sergeant (2026-12-22): her moves are made by sergeant_moves.py, both hands on the maul; the game
    # plays them by her phase (view3d/bout.ts)
    'sergeant': {'walk': 'sgt_walk', 'run': 'sgt_run', 'attack': [],
                 'loops': {k: 'sgt_' + k for k in ('idle', 'smash', 'rock', 'thrust', 'kneel', 'shove', 'stand', 'stride')}},
    # the yard's three soldiers and the start court's people (2026-12-22): scenery, their moves made by people_moves.py;
    # what the soldiers' are for is in view3d/townsfolk.ts. The graduates run out ahead and the young soldier leads the way; the rest only walk, so the run every model must name is the walk
    **{k: {'walk': 'walking', 'run': 'running' if k.startswith('graduate') or k == 'young-soldier' else 'walking', 'attack': [], 'loops': {m: 'slash_home' if m == 'strike' else m for m in moves}} for k, moves in {
        'old-soldier': ('teach', 'hurt', 'rest', 'groan', 'standup', 'floor', 'idle', 'hop', 'strike', 'fall', 'rise', 'beat', 'point', 'push'), 'young-soldier': ('practise', 'scared', 'rest', 'standup', 'floor', 'limp', 'idle', 'wave', 'leg', 'ward', 'draped'),
        'sling-soldier': ('sit', 'tense'),
        # the start court's teacher and two graduates (view3d/teaching.ts)
        'master': ('read', 'say'), 'graduate-1': ('watch', 'after', 'cheer'), 'graduate-2': ('watch', 'after', 'cheer'),
        # the water well's keeper
        'well-keeper': ('idle', 'say', 'shake', 'point', 'mend')}.items()},
    'groundskeeper': {'walk': 'walking', 'run': 'running', 'attack': [],
                      'loops': {'idle': 'idle', 'weed': 'pull_radish', 'look': 'long_breathe', 'point': 'point'}},
    # the country people of the villages and lonely houses (2026-12-27, view3d/villagers.ts): Meshy bodies whose moves all come in one file
    **{k: {'walk': 'walk', 'run': 'run', 'attack': [], 'loops': {m: m for m in ('idle', 'weed', 'bench', 'cower', 'point', 'wave') + (('tied', 'getup') if k in ('farmwife', 'farmhand', 'shepherd') else ())}}   # (only these three sit well; sim FOLK.sits)
       for k in ('farmwife', 'farmhand', 'oldwoman', 'smith', 'miller', 'innkeeper', 'shepherd', 'reeve', 'child')},
    # the four who wait by the shadow town's last lamp (2026-12-28, view3d/villagers.ts)
    **{k: {'walk': 'walk', 'run': 'run', 'attack': [], 'loops': {m: m for m in moves}} for k, moves in {
        'lamplighter': ('idle',), 'gravedigger': ('idle', 'lean'), 'town-nurse': ('idle', 'hips', 'folded'), 'mayor': ('idle', 'proud', 'tremble')}.items()},
    # the travelling merchant's horse (2026-12-26, view3d/townsfolk.ts): Meshy's four-legged rig and moves
    'horse': {'walk': 'horse_idle', 'run': 'horse_idle', 'attack': [], 'loops': {'idle': 'horse_idle', 'look': 'horse_idle1'}},   # (it only stands about: no walk)
    # the wounded: Toss_and_Turn lies the other way round from the other bed clips (head to the feet's end; README)
    **{w: {'walk': 'walking', 'run': 'running', 'attack': [],
           'loops': {'sleep': 'sleep_normally', 'groan': 'groan_holding', 'toss': 'toss_and_turn', 'sitlie': 'sit_lie_bed',
                     'standup': 'stand_up', 'idle': 'idle', 'floor': 'floor', 'limp': 'limp', 'hobble': 'hobble',
                     **pair}} for w, pair in (('wounded', {'held': 'held', 'carry': 'carry'}), ('wounded2', {'holds': 'holds'}))},   # (pair_moves.py, gate_moves.py)
}
LEAD = 1.2   # seconds of clip kept before an attack's hit: the longest game wind-up (the brute's 1.1)


def beats(hand):
    """(start, strike, end) frame positions of an attack clip from the weapon hand's path (one point a frame): the
    strike is its fastest step."""
    pts = list(hand)
    n = len(pts)
    if n < 4 or any(p is None for p in pts): return 0, n * 0.5, n - 1
    sp = [math.dist(pts[k], pts[k + 1]) for k in range(n - 1)]
    lo, hi = int(n * 0.1), max(int(n * 0.1) + 1, int(n * 0.9))
    s = max(range(lo, hi), key=lambda k: sp[k])
    peak = sp[s] or 1
    start = 0
    for k in range(s, -1, -1):   # back to where the wind-up begins: the hand first moves with intent
        if sp[k] < 0.08 * peak: start = k; break
    # back from the clip's end to the last step that still moves: the recovery is over there. (Searching forward for the
    # first still step stopped at holds, like an archer's pause after the shot, and cut the return to rest; the sprite
    # then snapped back.)
    end = n - 1
    for k in range(n - 2, s, -1):
        if sp[k] >= 0.05 * peak: end = k + 1; break
    end = min(n - 1, max(end, s + 4) + 1)
    return start, s + 0.5, end


def window(hand, fps, tune):
    """An attack clip's (first, hit, last, cut) frames at `fps`: trimmed to the wind-up's start and the end of the
    recovery, keeping at least LEAD seconds before the hit (the client starts a clip one game wind-up before its hit,
    and a trimmed start would hold its first frame through the rest); `hit` is the contact frame, just after the
    hand's fastest step; `cut` an inclusive range to leave out, or (1, 0) for none."""
    b = beats(hand)
    at = lambda v: round(v * fps / 12)
    first, last = at(tune['first']) if 'first' in tune else int(b[0]), at(tune['end']) if 'end' in tune else int(b[2])
    hit = min(last, at(tune['hit']) if 'hit' in tune else round(b[1] + 0.5))
    if 'first' not in tune: first = max(0, min(first, hit - round(LEAD * fps)))
    cut = tuple(at(v) for v in tune['cut']) if 'cut' in tune else (1, 0)
    return first, hit, last, cut, b
