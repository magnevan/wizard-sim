"""How often each of the highwaymen does their job, beside the same rope or door turned to a random side of the wizard.
python jobs.py <film.json>   (watch.mjs runs it)"""
import json
import math
import random
import sys

random.seed(1)
NAMES = ['roper', 'door', 'crossbow', 'fencer', 'captain']
TAUT = 2
fights, seen = json.load(open(sys.argv[1])), {}


def note(name, value):
    seen.setdefault(name, []).append(value)


def side(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def crosses(p, q, a, b):
    return side(p, q, a) * side(p, q, b) < 0 and side(a, b, p) * side(a, b, q) < 0


def turned(p, c, by):
    x, y = p[0] - c[0], p[1] - c[1]
    return c[0] + x * math.cos(by) - y * math.sin(by), c[1] + x * math.sin(by) + y * math.cos(by)


def widest_gap(bearings):
    """The widest gap in degrees between neighbours on the circle."""
    a = sorted(bearings)
    return math.degrees(max((a[(i + 1) % len(a)] - a[i]) % (2 * math.pi) for i in range(len(a)))) if len(a) > 1 else 360


def ways_out(c, rock):
    ends = [(c[0] + 9 * math.cos(z * math.pi / 16), c[1] + 9 * math.sin(z * math.pi / 16)) for z in range(32)]
    return [q for q in ends if not any(crosses(c, q, s[:2], s[2:]) for s in rock)]


dead = []
for fight in fights:
    last, since, first = None, 0, len(fight['film'][0]['who'])
    called = 0
    dead.append(next((f['t'] for f in fight['film'] if len(f['who']) <= first / 2), None))
    for f in fight['film']:
        if f['plan'] != last:
            if last:
                note('order', f['t'] - since)
            called += f['plan'] > 0
            last, since = f['plan'], f['t']
        if f['t'] < 2 or not f['who']:
            continue
        c, v = (f['x'], f['y']), math.hypot(f['vx'], f['vy'])
        who = {k['i']: k for k in f['who']}
        for k in f['who']:
            k['far'], k['at'] = math.dist(c, (k['x'], k['y'])), math.atan2(k['y'] - c[1], k['x'] - c[0])
            if v > 2:
                note('ahead ' + k['role'], ((k['x'] - c[0]) * f['vx'] + (k['y'] - c[1]) * f['vy']) > 0.5 * k['far'] * v)
                note('behind ' + k['role'], ((k['x'] - c[0]) * f['vx'] + (k['y'] - c[1]) * f['vy']) < -0.5 * k['far'] * v)
        near = [k['at'] for k in f['who'] if k['far'] < 14]
        if near:
            note('open', widest_gap(near))
        bows = [k for k in f['who'] if k['role'] == 'crossbow']
        if len(bows) == 3:
            note('bows', 360 - widest_gap([k['at'] for k in bows]))
        for k in f['who']:
            if k['role'] == 'roper' and k['does'] == TAUT and k['with'] in who and k['i'] < k['with']:
                a, b, out = (k['x'], k['y']), (who[k['with']]['x'], who[k['with']]['y']), ways_out(c, fight['ground'])
                by = random.random() * 2 * math.pi
                if out:
                    note('rope', sum(crosses(c, q, a, b) for q in out) / len(out))
                    note('rope?', sum(crosses(c, q, turned(a, c, by), turned(b, c, by)) for q in out) / len(out))
        for s in f['doors']:
            for k in bows:
                if k['far'] < 14:
                    by = random.random() * 2 * math.pi
                    note('door', crosses(c, (k['x'], k['y']), s[:2], s[2:]))
                    note('door?', crosses(c, (k['x'], k['y']), turned(s[:2], c, by), turned(s[2:], c, by)))
    note('called', called)


def mean(name, times=1):
    v = seen.get(name)
    return f'{sum(v) / len(v) * times:.0f}' if v else '-'


orders = seen.get('order', [])  # the ones that ended; the last of a fight is only counted as called
minutes = sum(f['film'][-1]['t'] for f in fights) / 60
print(f"rope held tight     crosses {mean('rope', 100)}% of the wizard's ways out, at a random side {mean('rope?', 100)}%")
print(f"door                is between wizard and crossbow {mean('door', 100)}% of the time, at a random side {mean('door?', 100)}%")
print(f"three crossbows     stand within {mean('bows')} degrees of the circle (evenly spread: 240)")
print(f"ahead of the wizard {', '.join(f'{n} ' + mean('ahead ' + n, 100) + '%' for n in NAMES)} (all round: 33%)")
print(f"behind the wizard   {', '.join(f'{n} ' + mean('behind ' + n, 100) + '%' for n in NAMES)} (all round: 33%)")
print(f"widest open side    {mean('open')} degrees with nobody in it")
print(f"orders              {sum(seen['called']) / minutes:.1f} a minute, each stands {sum(orders) / max(1, len(orders)):.1f} s")
print(f"half of them gone   after {', '.join('never' if t is None else f'{t:.0f} s' for t in dead)}")
