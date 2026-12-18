import sys,glob
from PIL import Image
import numpy as np
for f in sorted(glob.glob(sys.argv[1]+'/*-old.png')):
    a,b=[np.asarray(Image.open(x).convert('RGB')).astype(int) for x in (f,f.replace('-old','-new'))]
    d=np.abs(a-b).max(2); print(f[-12:-8],f'>0 {(d>0).mean()*100:.3f}%  >8 {(d>8).mean()*100:.3f}%  >24 {(d>24).mean()*100:.3f}%  max {d.max()}')
