"""One picture every `step` s from above: strip.py <film.json> <from s> <step s> <out.png> [pictures] [w]. `w` writes the order in each (not for readers)."""
import json,sys
from PIL import Image,ImageDraw,ImageFont
f=json.load(open(sys.argv[1]))['film'];a=float(sys.argv[2]);st=float(sys.argv[3]);out=sys.argv[4];n=int(sys.argv[5]) if len(sys.argv)>5 else 12;words='w' in sys.argv
C={'crossbow':'#c2461f','roper':'#2f7d4f','door':'#7a3fa0','fencer':'#1f6f8f','captain':'#b8860b'}
S=9;W,H=62*S,36*S;A=4;ft=ImageFont.load_default(18)
OX,OY,G=27,14,3
B=[[-29,-16,30,2],[7,-16,22,2],[-29,14,22,2],[-1,14,30,2],[-29,-14,2,11],[-29,3,2,11],[27,-14,2,11],[27,3,2,11],[-21,-9,3.4,1.4],[-21.5,8,3.4,1.4],[18,-9.5,3.4,1.4],[17.5,8,3.4,1.4]]
E={1:((1,-14),(7,-14)),2:((27,-3),(27,3)),3:((-7,14),(-1,14)),0:((-27,-3),(-27,3))}
im=Image.new('RGB',(A*W,-(-n//A)*H))
X=lambda x:(x+31)*S;Y=lambda y:(y+18)*S
N=['','Shut the road!','Bows!','Get clear!','To me!','All of you, now!','Run!']
for q in range(n):
  t=a+q*st;k=min(range(len(f)),key=lambda j:abs(f[j]['t']-t));w=f[k]
  if t>f[-1]['t']+st:break
  c=Image.new('RGB',(W,H),'#dfe8c8');d=ImageDraw.Draw(c)
  for b in B:d.rectangle([X(b[0]),Y(b[1]),X(b[0]+b[2]),Y(b[1]+b[3])],fill='#8b8f7a',outline='#555')
  d.rectangle([X(-12),Y(-5),X(12),Y(5)],fill='#cbb89b',outline='#4a3a28',width=4)
  for x,y,h in((-12,0,1),(12,0,1),(4,-5,0),(-4,5,0)):d.rectangle([X(x-(.3 if h else 1)),Y(y-(1 if h else .3)),X(x+(.3 if h else 1)),Y(y+(1 if h else .3))],fill='#f2e6c8')
  if w['coach']>0:d.rectangle([X(-28),Y(-3),X(-26),Y(-3+6*w['coach'])],fill='#6b4423')
  for kx,ky,l in w['kegs']:d.rectangle([X(kx)-5,Y(ky)-6,X(kx)+5,Y(ky)+6],fill='#f08a00' if l else '#7c5a2c',outline='#3a2a14')
  for bx,by in w['fires']:d.ellipse([X(bx-2.2),Y(by-2.2),X(bx+2.2),Y(by+2.2)],fill='#f6b26b')
  for bx,by,r in w['booms']:d.ellipse([X(bx-r),Y(by-r),X(bx+r),Y(by+r)],outline='#f08a00',width=3)
  tr={}
  for h in f[max(0,k-int(st*10)):k+1]:
    tr.setdefault('y',[]).append((X(h['x']),Y(h['y'])))
    for b in h['who']:tr.setdefault(b['i'],[]).append((X(b['x']),Y(b['y'])))
  who={b['i']:b for b in w['who']}
  for i,p in tr.items():
    if len(p)>1 and(i=='y' or i in who):d.line(p,fill='#2b6cff' if i=='y' else C[who[i]['role']],width=2)
  for r in w['ropes']:
    (p,z)=E[r['e']];d.line([X(p[0]),Y(p[1]),X(z[0]),Y(z[1])],fill='#8a4b12',width=6 if r['taut'] else 2)
  for s in w['doors']:d.line([X(s[0]),Y(s[1]),X(s[2]),Y(s[3])],fill='#4b2366',width=6)
  for b in w['who']:
    x,y=X(b['x']),Y(b['y'])
    if b['aim']:d.line([x,y,X(b['aim']['x']),Y(b['aim']['y'])],fill='#e0a090',width=1)
    if b.get('says'):
      import math
      for z in range(8):d.line([x+11*math.cos(z*.785),y+11*math.sin(z*.785),x+20*math.cos(z*.785),y+20*math.sin(z*.785)],fill='#b8860b',width=3)
    d.ellipse([x-7,y-7,x+7,y+7],fill=None if b['in'] else('#999' if b['down'] else C[b['role']]),outline=C[b['role']],width=2)
  for x,y in w['shots']:d.ellipse([X(x)-3,Y(y)-3,X(x)+3,Y(y)+3],fill='#000')
  x,y=X(w['x']),Y(w['y']);d.ellipse([x-9,y-9,x+9,y+9],fill='#fff' if w['held'] else '#2b6cff',outline='#1b3f99',width=3)
  d.text((8,4),f"{w['t']:.1f}s"+('  '+N[w['plan']] if words else ''),fill='#000',font=ft);d.rectangle([0,0,W-1,H-1],outline='#000')
  im.paste(c,(q%A*W,q//A*H))
im.save(out)
