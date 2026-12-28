import json,glob,sys
w=sys.argv[1]; R={}
for f in glob.glob(f'shots/tmp/packs-pairs{w}-*.jsonl'):
    for l in open(f): r=json.loads(l); R[r['name']]=r
n=[k for k in R if '+' not in k and k!='none']; b=R['none']['lost']
print('none',round(b,2),R['none']['secs']); print('alone ',' '.join('%s %.2f/%ds'%(k,R[k]['lost'],R[k]['secs']) for k in n))
rows=[]
for k,v in R.items():
    if '+' in k:
        x,y=k.split(' + '); rows.append((v['lost']-R[x]['lost']-R[y]['lost']+b,k,v))
rows.sort(key=lambda r:-r[2]['lost'])
for e,k,v in rows: print('%-28s lost %4.2f±%.2f extra %+5.2f %2ds won %.1f runes %2d held %.1f'%(k,v['lost'],v['sd'],e,v['secs'],v['won'],v['runes'],v['held']))
