"""Prints the rows of places.probe.ts: python3 tools/packs/places.py sides|spread|count (from game/)."""
import glob, json, sys
part = sys.argv[1]
rows = [json.loads(l) for f in sorted(glob.glob(f'shots/tmp/places-{part}-*.jsonl')) for l in open(f)]
for r in sorted(rows, key=lambda r: (r.get('archers', 0), r.get('m', 0), r['name'], r.get('narrow', False), r['way'], r.get('gap', 0), ['one', 'two', 'round'].index(r.get('side', 'one')))):
    where = ' '.join(str(r[k]) for k in ('side', 'gap') if k in r) + (' narrow' if r.get('narrow') else '')
    print(f"{r['name']:34} {r['way']:8} {where:12} lost {r['lost']:5.2f} ±{r['sd'] / 10 ** .5:4.2f}  {r['secs']:3.0f} s  won {r['won']:4.2f}  fell {r.get('fell', 0):4.2f}  runes {r['runes']:4.1f}  at once {r['most']:4.1f}")
