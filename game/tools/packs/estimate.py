"""How far a simple sum foretells what a pack costs on the bench, and whether heads or total health do better. Needs the rows of
mixes.probe.ts from WAYS=bursts and WAYS=human, joined, as shots/tmp/fit/bursts.jsonl and human.jsonl. From game/: python3 tools/packs/estimate.py.
Kinds: G goblin, A archer, W wheel bearer, S shieldbearer, R grabber, B brute, X ballista, M mender, F other shaman, D drummer, P fire pot."""
import json, numpy as np
from scipy.optimize import nnls
F='shots/tmp/fit/'
L=lambda f:[json.loads(l) for l in open(F+f)]
a={r['name']:r for r in L('bursts.jsonl')};b={r['name']:r for r in L('human.jsonl')}
print('agree', np.corrcoef([a[n]['lost'] for n in a],[b[n]['lost'] for n in a])[0,1])
packs={
'10 goblins':'G10','16 goblins':'G16','today: camp':'G3 S1 R2 F1 A1','today: overlook':'A2 S2 R1','today: callers':'M1 S2 R1 G1','4 archers, 4 goblins':'A4 G4','4 archers, 2 wheels, 2 goblins':'A4 W2 G2','4 archers, 2 shields, 2 goblins':'A4 S2 G2','4 archers, 2 grabbers, 2 goblins':'A4 R2 G2','4 archers, 2 goblins | 2 grabbers':'A4 R2 G2','brute, 6 goblins':'B1 G6','brute, 2 grabbers, 4 goblins':'B1 R2 G4','brute, 4 goblins | 2 grabbers':'B1 R2 G4','brute, mender, 4 goblins':'B1 M1 G4','brute, mender, 2 archers, 2 goblins':'B1 M1 A2 G2','brute, drummer, 6 goblins':'B1 D1 G6','drummer, 3 grabbers, 4 goblins':'D1 R3 G4','ballista, 2 shields, 4 goblins':'X1 S2 G4','ballista, 2 goblins | 3 grabbers':'X1 R3 G2','burner, 2 shields, 4 goblins':'F1 S2 G4','2 pots, 2 grabbers, 4 goblins':'P2 R2 G4','3 archers, 2 wheels, 2 grabbers':'A3 W2 R2','3 archers, 2 shields, 2 grabbers':'A3 S2 R2','brute, mender, 2 grabbers, 2 goblins':'B1 M1 R2 G2','brute, 2 archers, 2 grabbers':'B1 A2 R2'}
Y={n:(a[n]['lost']+b[n]['lost'])/2 for n in packs}
K='G A W S R B C X M F D P'.split()
def row(s,p):
    v=dict((q[0],int(q[1:])) for q in s.split()); return [v.get(k,0)**p if k in v else 0 for k in K]
for p in (.5,.6,.7,.8,1):
    M=np.array([row(packs[n],p) for n in packs],float); y=np.array(list(Y.values())); W=1/(.25+y)
    c,_=nnls(M*W[:,None],y*W); pr=M@c; lo=[]
    for i in range(len(y)):
        m=np.arange(len(y))!=i; ci,_=nnls((M*W[:,None])[m],(y*W)[m]); lo.append(M[i]@ci)
    lo=np.array(lo); print(p,'corr %.2f loo %.2f typical miss x%.2f'%(np.corrcoef(pr,y)[0,1],np.corrcoef(lo,y)[0,1],np.exp(np.median(abs(np.log(np.maximum(lo,.05)/y))))),dict(zip(K,c.round(2))))
hp=dict(G=30,A=68,W=140,S=135,R=90,B=345,C=413,X=140,M=60,F=60,D=70,P=60)
for n in sorted(Y,key=lambda n:-Y[n]):
    v=[(q[0],int(q[1:])) for q in packs[n].split()]
    print('%-40s real %.2f (b %.2f h %.2f)  heads %d hp %d'%(n,Y[n],a[n]['lost'],b[n]['lost'],sum(q[1] for q in v),sum(hp[q[0]]*q[1] for q in v)))
H=[sum(hp[q[0]]*int(q[1:]) for q in packs[n].split()) for n in packs];C=[sum(int(q[1:]) for q in packs[n].split()) for n in packs]
print('hp corr',np.corrcoef(H,list(Y.values()))[0,1],'heads corr',np.corrcoef(C,list(Y.values()))[0,1])
