import sys,numpy as np
from PIL import Image
for n in sys.argv[3:]:
    a,b=[Image.open(f'shots/ord/{n}-{k}.png').convert('RGB') for k in sys.argv[1:3]]
    A,B=[np.asarray(x).astype(int) for x in (a,b)]; d=np.abs(A-B).max(2)
    print(n,*(f'>{t} {(d>t).mean()*100:.2f}%' for t in (2,8,24,60)))
    # the 480x400 window that differs most
    from itertools import product
    best=max(product(range(0,800,100),range(0,1440,120)),key=lambda p:(d[p[0]:p[0]+400,p[1]:p[1]+480]>24).sum()); y,x=best
    W=Image.new('RGB',(1920,800)); bx=(x,y,x+480,y+400); W.paste(a.crop(bx).resize((960,800),3),(0,0)); W.paste(b.crop(bx).resize((960,800),3),(960,0)); W.save(f'shots/ord/cmp-{n}.png')
