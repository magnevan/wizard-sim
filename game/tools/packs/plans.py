"""Reads shots/tmp/plans-*.jsonl: what each plan costs (healths lost, one more for a fall or a fight not won in time), the best plan with how sure that is, and what always playing one plan costs over picking the best. Plans that play the same in a pack (snipe and person with nobody at the back) share a win."""
import json, glob, random
R = {}
for f in glob.glob('shots/tmp/plans-?.jsonl'):
    for l in open(f): r = json.loads(l); R.setdefault((r['name'], r['where']), {})[r['way']] = [q['lost'] + q['fell'] + (not q['fell'] and not q['won']) for q in r['fights']]; R[r['name'], r['where']].setdefault('_', {})[r['way']] = r['fights']
W = [w for w in ('stand', 'person', 'saver', 'lingerer', 'kite', 'snipe', 'dive', 'breakout') if any(w in v for v in R.values())]; mean = lambda a: sum(a) / len(a)
random.seed(1); print('%-54s' % '', ' '.join('%-11s' % w for w in W), 'best (how often, resampled)')
for (n, g), v in sorted(R.items(), key=lambda q: q[0][0]):
    N = len(v[W[0]]); wins = dict.fromkeys(W, 0)
    for _ in range(1000):
        i = [random.randrange(N) for _ in range(N)]; c = {w: sum(v[w][j] for j in i) for w in W}; ties = [w for w in W if c[w] == min(c.values())]
        for w in ties: wins[w] += 100 / 1000 / len(ties)
    top = sorted(W, key=lambda w: -wins[w])[:2]
    print('%-54s' % f'{n} | {g}', ' '.join('%.2f f%2d %2d' % (mean(v[w]), 100 * mean([q['fell'] for q in v['_'][w]]), mean([q['secs'] for q in v['_'][w]])) for w in W), ' ', ', '.join('%s %d%%' % (w, wins[w]) for w in top))
print('\nalways this plan, against the best for each:', {w: round(mean([mean(v[w]) for v in R.values()]) - mean([min(mean(v[u]) for u in W) for v in R.values()]), 2) for w in W}, 'best for each', round(mean([min(mean(v[u]) for u in W) for v in R.values()]), 2))
