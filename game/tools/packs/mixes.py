import json,glob
R={}; O=[]
for f in glob.glob('shots/tmp/mixes-?.jsonl'):
    for l in open(f): r=json.loads(l); R.setdefault(r['name'],{})[r['way']]=r
for n,v in sorted(R.items(), key=lambda q:-max(q[1].values(),key=lambda r:r['lost'])['lost']):
    h=v.get('human') or next(iter(v.values())); print('%-36s'%n,'  '.join('%s %4.2f±%.1f %2ds w%.1f f%.2f r%2d'%(w[:6],x['lost'],x['sd'],x['secs'],x['won'],x.get('fell',0),x['runes']) for w,x in ((w,v[w]) for w in ('person','bare','human','back','circles') if w in v)),' ',{k:round(q,1) for k,q in h['by'].items() if q>=.05})
