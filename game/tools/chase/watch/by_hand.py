"""A fight moved by hand in which each of the highwaymen does their job: the check on the readers, who should see its plan.
python by_hand.py <film.json>   (watch.mjs --by-hand runs it)"""
import json
import math
import sys


def towards(p, goal, speed):
    far = math.dist(p, goal)
    step = min(1, speed / 10 / far) if far > 0.01 else 0
    return p[0] + (goal[0] - p[0]) * step, p[1] + (goal[1] - p[1]) * step


def box(x, y, w, h):
    return [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]]


# A lane with two ways out: the gap at its east end and one in its north wall.
GROUND = box(-16, -9, 19, 2) + box(8, -9, 12, 2) + box(-16, 5, 36, 2) + box(18, -7, 2, 4) + box(18, 1, 2, 4)
EAST, NORTH = [(18.9, -2.7), (18.9, 0.7)], [(3.6, -8), (7.4, -8)]
wizard, captain, door = (-4, -1), (-15, -1.5), (-10, -1)
bows, fencers, ropers = [(-13, -4), (-14, -1), (-13, 2)], [(-9, -4), (-9, 3)], [(1, -5), (1, 3)]
film = []
for n in range(160):
    t, was = n / 10, wizard
    goal = (14.5, -1) if t < 4.5 else (5.5, -5.5) if t < 8 else (9, 2) if t < 10.5 else (4, 2)
    wizard = towards(wizard, goal, 4.6 if t > 0.5 else 0)
    gap = EAST if t < 5.2 else NORTH
    ropers = [towards(p, g, 7.5) for p, g in zip(ropers, gap)]
    taut = all(math.dist(p, g) < 0.3 for p, g in zip(ropers, gap))
    fencers = [towards(p, (wizard[0] - 3.2, wizard[1] + y), 5) for p, y in zip(fencers, (-1.8, 1.8))]
    x = max(-10, wizard[0] - 9)
    door = towards(door, (x + 1.6, -1 + (wizard[1] + 1) * 0.3), 4.5)
    bows = [towards(p, (x - 0.6, -1 + y), 4.5) for p, y in zip(bows, (-1.1, 0, 1.1))]
    captain = towards(captain, (x - 3, -1), 4.5)
    a = math.atan2(wizard[1] - door[1], wizard[0] - door[0])
    c, s = math.cos(a), math.sin(a)
    mx, my = door[0] + c * 0.7, door[1] + s * 0.7
    fly = t % 1.6 / 0.7
    who = [('captain', captain), ('door', door)] + [('crossbow', p) for p in bows] + [('roper', p) for p in ropers] + [('fencer', p) for p in fencers]
    film.append({
        't': t, 'x': wizard[0], 'y': wizard[1], 'vx': (wizard[0] - was[0]) * 10, 'vy': (wizard[1] - was[1]) * 10, 'held': False, 'plan': 0,
        'who': [{'i': i, 'role': r, 'x': p[0], 'y': p[1], 'does': 2 if r == 'roper' and taut else 0, 'down': False, 'with': 11 - i if r == 'roper' else -1} for i, (r, p) in enumerate(who)],
        'doors': [[mx + s * 1.6, my - c * 1.6, mx - s * 1.6, my + c * 1.6]],
        'shots': [towards(bows[1], wizard, 10 * fly * math.dist(bows[1], wizard))] if fly < 1 else [],
    })
json.dump([{'ground': GROUND, 'film': film}], open(sys.argv[1], 'w'))
