// The stormy sea as GLSL, written so it can move into the game's kit-water.ts.
// The open sea is baked ahead (waves.js) and played by wTime, so screens that share a wTime show the same waves. The shore
// comes from a distance field, as in kit-water.ts (wSdf). The wave that hits never follows a clock of its own: `wCrest` is
// its place along `wGo` (u), passed in from outside.
export const NOISE = /* glsl */ `
  uint sHash(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
  float h12(vec2 p){ uvec2 q=uvec2(ivec2(floor(p))); return float(sHash(q.x+sHash(q.y))>>8u)/16777216.0; }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
  // the same kinds of noise, baked once into a small repeating texture (bakeNoise in sea.js): r three octaves, g one, b another
  uniform sampler2D wNoise;
  float fb(vec2 p){ return texture2D(wNoise,p/64.0).r; }
  float tn(vec2 p){ return texture2D(wNoise,p/64.0).g; }
  vec2 tn2(vec2 p){ return texture2D(wNoise,p/64.0).gb; }
`;
export const SWELL = /* glsl */ `
  uniform vec2 wGo;          // the way the big waves travel on the ground (unit)
  uniform float wCrest;      // where the wave that hits is, along wGo (u): from the game, the same on every screen
  uniform float wPer;        // from one wave that hits to the next (u)
  uniform float wCount;      // how many have hit so far
  uniform float wLand;       // the stone's edge along wGo (u)
  uniform float wHigh;       // how tall the storm's waves are (1: as drawn)
  uniform float wStorm, wWild, wTime;   // 0 calm .. 1 storm; 0 rolling (A) .. 1 wild (C)
`;
const SEA = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2D wSdf; uniform vec4 wBox;
  uniform sampler2DArray wMoveA, wMoveB, wSkinA, wSkinB;   // the baked sea (waves.js): A the big waves, B the chop
  uniform vec4 wFilmA, wFilmB;                              // 1 / size (u), frames, 1 / loop (s), moveBy
  uniform vec2 wCore;        // the lighthouse: the storm is strongest round it
  uniform float wMid;        // the landing's middle, across the way the waves go (u)
  float shoreD(vec2 p){ return texture2D(wSdf,(p-wBox.xy)/wBox.zw).r*8.0-4.0; }
  float stormAt(vec2 p){ return wStorm*mix(1.0,0.42,smoothstep(16.0,42.0,distance(p,wCore)+0.5*p.y)); }
  vec4 film(sampler2DArray t, vec2 uv, vec4 f){ float at=fract(wTime*f.z)*f.y, i=floor(at); return mix(texture(t,vec3(uv,i)),texture(t,vec3(uv,mod(i+1.0,f.y))),at-i); }
  vec2 uvA(vec2 p){ return p*wFilmA.x; }
  vec2 uvB(vec2 p){ return mat2(0.921,-0.390,0.390,0.921)*p*wFilmB.x; }          // turned, so that the two never repeat together
  // the baked sea is lower, and has less foam, just ahead of the wave that hits, so that the eye finds it (hush, 0..1)
  float tall(float st, float hush){ return mix(0.10,mix(0.80,1.18,wWild)*wHigh,st)*(1.0-0.55*hush); }
  // the wave that hits is one more swell: it stands up out of the sea near the landing, tallest in front of it, and sinks away to both sides
  // x its height, y u ahead of its crest (under 0: behind), z how much of it there is here, w the hush ahead of it.
  // All of it is gone before the line where one wave's stretch of sea meets the next one's
  vec4 hitter(vec2 p){
    float s=dot(p,wGo), c=dot(p,vec2(-wGo.y,wGo.x))-wMid;
    float turn=ceil((s-wCrest-0.4*wPer)/wPer), nth=mod(wCount-turn,512.0);     // which of the waves this bit of sea belongs to: each keeps its own shape from start to end
    float bend=(0.3+0.7*smoothstep(1.0,9.0,abs(c)))*(3.4*(vn(vec2(c*0.085+nth*3.7,2.5))-0.5)+1.5*(vn(vec2(c*0.27+nth*5.1,7.5))-0.5))-0.012*c*c;
    float off=s-bend-wCrest-turn*wPer;
    float g=smoothstep(wLand-19.0,wLand-6.0,s)*(1.0-smoothstep(wLand+6.0,wLand+16.0,s))*(1.0-smoothstep(9.0,21.0,abs(c+2.0*vn(vec2(c*0.2,nth)))))*smoothstep(0.15,0.6,wStorm);
    float end=min(10.5,0.4*wPer-2.6), x=clamp(off>0.0?off/3.4:-off/6.5,0.0,1.0), h=max(0.0,0.5+0.5*cos(3.14159*x)), gone=1.0-smoothstep(0.55*end,end,abs(off));
    return vec4(g*mix(1.75,2.25,wWild)*wHigh*(0.72+0.5*vn(vec2(c*0.21+nth*7.3,4.5)))*(pow(h,1.55)-0.12*gone),off,g,g*smoothstep(0.0,2.0,off)*gone); }
`;
export const waterVertex = /* glsl */ `
  varying vec2 vP; varying vec4 vHit; varying vec4 vH;      // the wave that hits: slope along x and z, u ahead of it, how much; height, its part, the storm, the hush
  ${NOISE}${SWELL}${SEA}
  void main(){
    vec2 p=(modelMatrix*vec4(position,1.0)).xz; vP=p; float st=stormAt(p), d=shoreD(p);
    vec4 w=hitter(p); vHit=vec4((hitter(p+vec2(0.3,0)).x-w.x)/0.3,(hitter(p+vec2(0,0.3)).x-w.x)/0.3,w.y,w.z);
    vec3 a=(film(wMoveA,uvA(p),wFilmA).xyz*2.0-1.0)*wFilmA.w, b=(film(wMoveB,uvB(p),wFilmB).xyz*2.0-1.0)*wFilmB.w;
    b.xz=b.xz*mat2(0.921,-0.390,0.390,0.921);
    vec3 m=(a+b)*tall(st,w.w); m.xz*=smoothstep(0.0,2.5,d); m.y+=w.x;
    m.y=min(m.y,mix(1.45,1.0+2.4*max(wHigh,1.0),smoothstep(0.0,1.6,d)))*smoothstep(-1.2,0.5,d); m.xz+=wGo*0.30*w.x*smoothstep(0.4,1.8,w.x)*smoothstep(0.0,2.0,d);
    vH=vec4(m.y,w.x,st,w.w);
    gl_Position=projectionMatrix*viewMatrix*vec4(p.x+m.x,m.y-0.28*st+modelMatrix[3].y,p.y+m.z,1.0);
  }`;
export const waterFragment = /* glsl */ `
  precision highp float;
  uniform vec3 wSun; uniform sampler2D wFoam; uniform float wFoamLod;
  varying vec2 vP; varying vec4 vHit, vH;
  ${NOISE}${SWELL}${SEA}
  // the bubbles, lying on the water and pulled long the way the crests lie; bent by a slow noise so that the picture's repeat doesn't show
  vec2 bubbles(float s, float c){ return textureLod(wFoam,(vec2(c*0.80,s*1.15)+1.1*(tn2(vP*0.22+4.0)-0.5)+0.25*(tn2(vP*1.1)-0.5))/8.0,wFoamLod).rg; }
  void main(){
    float s=dot(vP,wGo), c=dot(vP,vec2(-wGo.y,wGo.x)), d=shoreD(vP), st=vH.z, k=smoothstep(0.0,1.0,st), hit=vHit.w, ahead=vHit.z;
    vec2 drift=wTime*vec2(0.10,0.07); vec3 col=vec3(0.0);
    // ---- the surface here: the baked sea, its chop and the wave that hits are one slope, one height and one foam from now on
    vec4 a=film(wSkinA,uvA(vP),wFilmA), b=film(wSkinB,uvB(vP),wFilmB); float t=tall(st,vH.w);
    vec2 sb=(b.xy*4.0-2.0)*mat2(0.921,-0.390,0.390,0.921), slope=(a.xy*4.0-2.0+sb*0.9)*t+vHit.xy;
    float pinch=clamp(a.z*2.0-0.5,0.35,1.5); vec3 n=normalize(vec3(-slope.x,mix(1.0,pinch,k),-slope.y));
    float lit=dot(n,wSun), fall=-dot(slope,wGo), h=vH.x;                       // fall: over 0 on the side that faces where it is going
    float fine=fb(vec2(c*2.6,s*0.9)-drift*1.7), brush=fb(vec2(c*1.1,s*0.34)+drift);
    // ---- the calm sea
    if(k<0.5){
      float far=smoothstep(0.0,4.0,d), band=fb(vec2(c*0.16,s*0.42)-drift*1.5);
      vec3 calm=mix(vec3(0.090,0.655,0.640),vec3(0.020,0.390,0.590),far*smoothstep(0.12,0.80,band*0.40+0.60*(1.0-smoothstep(6.0,26.0,distance(vP,vec2(-12.0,-9.0))))));
      calm*=0.93+0.13*fb(vec2(c*0.30,s*1.1)+drift*2.0)+1.1*(lit-wSun.y);
      float gl=smoothstep(0.80,0.90,tn(vP*0.42+drift*2.0)); if(gl>0.0) gl*=smoothstep(0.76,0.90,tn(vec2(c*1.5,s*5.0)+wTime*vec2(0.4,0.9)));
      col=calm+vec3(1.0,0.78,0.42)*gl*0.8;
    }
    float foam=0.0, fresh=1.0; vec2 bub=vec2(0.5);
    // ---- the storm
    if(k>0.05){
      float up=clamp(0.40+h*0.36+0.26*(brush-0.5),0.0,1.0), face=smoothstep(0.05,0.85,fall+0.25*(fine-0.5));
      vec3 deep=vec3(0.014,0.150,0.265), mid=vec3(0.024,0.340,0.450), teal=vec3(0.070,0.580,0.590), glow=mix(vec3(0.24,0.78,0.64),vec3(0.27,0.80,0.42),wWild);
      vec3 storm=mix(deep,mid,smoothstep(0.08,0.50,up)); storm=mix(storm,teal,smoothstep(0.38,0.85,up)*(0.30+0.70*face));
      storm=mix(storm,glow,smoothstep(0.58,1.02,up+0.24*(fine-0.5))*face*0.95);                         // light through the thin top
      storm*=0.62+0.62*clamp(lit,0.0,1.0);
      storm+=vec3(0.16,0.25,0.30)*smoothstep(0.50,1.05,n.y)*smoothstep(-0.05,0.65,-fall)*0.75;   // the sky on the backs
      storm+=vec3(1.0,0.80,0.50)*smoothstep(0.955,0.995,dot(n,normalize(wSun+vec3(0.0,0.72,0.69))))*0.14;       // the low sun, on what leans right
      vec3 sunny=mix(vec3(0.02,0.42,0.47),vec3(0.10,0.72,0.64),smoothstep(0.15,0.9,up))*(0.62+0.62*clamp(lit,0.0,1.0));
      float near=st/max(wStorm,0.001);
      col=mix(col,mix(sunny,storm,smoothstep(0.42,0.85,near)),smoothstep(0.05,0.5,k));
      // ---- foam. One amount for all of it: folded water, the chop's own, and what the wave that hits leaves. One pattern then tears it
      float quiet=1.0-0.8*vH.w;
      float old=tn(vec2(c*0.13,s*0.24)-drift*0.3);
      float much=(max(a.w*mix(0.55,0.95,wWild),mix(0.12,0.46,wWild)*smoothstep(0.38,0.80,old+0.25*a.w))+b.w*0.30*smoothstep(0.05,0.5,a.w+0.35*up))*quiet*(0.62+0.62*tn(vec2(c*0.55,s*0.8)+31.0));   // old foam lies about in long drifts
      float ragged=tn(vec2(c*1.3,s*0.5)), top=hit*smoothstep(0.9,1.7,vH.y+0.5*ragged);
      much=max(much,top*(ahead>0.0?1.0-smoothstep(0.15,0.55+1.0*ragged*ragged,ahead):exp(ahead/(1.6+2.2*ragged)))*1.0);
      much=clamp(much*mix(0.78,1.0,smoothstep(0.3,0.9,much))*smoothstep(0.1,0.7,st),0.0,0.97);
      if(much>0.03){
        bub=bubbles(s,c);
        // how fresh it is: 1 where a crest is folding now, 0 for old drifts. Fresh foam is thick and lit, old foam a pale web
        fresh=clamp(max(smoothstep(0.35,0.95,a.w)*0.85,top*1.1),0.0,1.0);
        foam=smoothstep(1.0-much-mix(0.16,0.07,fresh),1.0-much+mix(0.16,0.07,fresh),bub.x)*smoothstep(0.03,0.20,much)*mix(0.50,1.0,smoothstep(0.15,0.85,much));
      }
      foam*=smoothstep(0.05,0.55,k);
    }
    // ---- round stone and posts
    if(d<2.6){
      float slap=exp(-max(0.0,fract((wCrest-s)/wPer)*wPer)/5.0)*wStorm;
      float wide=(mix(0.16,0.42,k)+1.3*slap)*(0.25+2.6*tn(vP*1.7+drift*5.0)*tn(vP*0.7-drift*3.0+4.0)), rim=clamp(1.15-d/max(wide,0.02),0.0,0.95); if(rim>0.0) bub=bubbles(s,c);
      rim=smoothstep(1.0-rim-0.08,1.0-rim+0.08,mix(0.75,bub.x,k))*step(0.001,rim)*mix(0.75,0.95,k); fresh=max(fresh*step(0.01,foam),0.8*rim); foam=max(foam,rim);
      float ringy=smoothstep(0.90,0.97,0.5+0.5*sin(d*5.0+wTime*1.3+3.0*tn(vP)))*(1.0-smoothstep(0.3,1.1,d))*(1.0-k); foam=max(foam,ringy*0.5);
    }
    vec3 white=mix(vec3(0.62,0.80,0.83),vec3(1.0,0.975,0.90),clamp(0.30+0.75*lit+1.5*(bub.y-0.5)*k+0.25*(fine-0.45),0.0,1.0));
    white=mix(mix(col,vec3(0.62,0.86,0.86),0.75),white,0.35+0.65*fresh);                    // the water shows through old foam
    gl_FragColor=vec4(mix(col,white,foam),1.0);
  }`;
// The thin sheet that runs over the floor and drains back. aIn: how far the water has come from the edge to get here (u), and where that bit of edge is along wGo.
export const sheetVertex = /* glsl */ `
  attribute vec2 aIn; varying float vIn, vS; varying vec2 vP;
  void main(){ vIn=aIn.x; vS=aIn.y; vec4 q=modelMatrix*vec4(position,1.0); vP=q.xz; gl_Position=projectionMatrix*viewMatrix*q; }`;
export const sheetFragment = /* glsl */ `
  precision highp float; varying float vIn, vS; varying vec2 vP; uniform float wSpeed, wReach;
  ${NOISE}${SWELL}
  void main(){
    float s=dot(vP,wGo), c=dot(vP,vec2(-wGo.y,wGo.x)), per=wPer;
    float gone=wCrest-vS-0.6, age=mod(gone,per)/wSpeed, nth=wCount+floor(gone/per);                          // s since the wave came over the edge here
    float lobes=0.72+0.50*vn(vec2(c*0.36,nth*3.7))+0.18*(tn(vec2(c*1.3,nth+5.0))-0.5)+0.45*(tn(vP*0.75+nth*1.7)-0.5);
    float R=wReach*lobes, inT=1.05*sqrt(max(wReach/5.0,1.0)), hurry=min(1.0,per/wSpeed/(inT+2.65)), wait=0.15*hurry, outT=2.5*hurry; inT*=hurry;   // waves that come quickly leave less time to drain
    float run=1.0-pow(1.0-clamp(age/inT,0.0,1.0),2.2), ebb=clamp((age-inT-wait)/outT,0.0,1.0);
    float front=R*run*(1.0-ebb*ebb*1.02);
    float inside=front-vIn;                                               // u behind the sheet's edge
    float on=smoothstep(0.0,0.10,inside)*step(0.0001,age);
    float thin=mix(1.0,0.25,ebb);
    vec2 q=vP-wGo*(front*0.8);                                            // the foam rides with the sheet
    float r=1.0-abs(2.0*tn(vec2(dot(q,vec2(-wGo.y,wGo.x))*1.15,dot(q,wGo)*0.75)+0.8*tn(q*0.9))-1.0);
    float net=smoothstep(0.86,0.97,r)*(0.75-0.35*ebb);
    float edge=(1.0-smoothstep(0.10,0.34,inside))*on, line2=(1.0-smoothstep(0.03,0.10,abs(inside-0.75-0.5*tn(vP*0.8))))*0.6*on;
    float burst=(1.0-smoothstep(0.0,0.55,age))*(1.0-smoothstep(0.0,1.6,vIn));
    float foam=max(max(edge*mix(1.0,0.55,ebb),line2),max(net*on,burst*on));
    // where it has been, the floor stays dark and wet a while
    float wetR=R*run, wet=smoothstep(0.0,0.35,wetR-vIn)*(1.0-smoothstep(min(3.0,per/wSpeed-1.0),per/wSpeed,age))*step(0.0001,age);
    float body=(1.0-smoothstep(0.0,max(R,0.01),vIn)); vec3 water=mix(vec3(0.42,0.80,0.70),vec3(0.13,0.66,0.66),body); float a=on*mix(0.22,0.78,body)*thin; vec3 col=water;
    float shine=smoothstep(0.70,0.80,tn(vP*vec2(1.2,2.6)+wTime*0.3))*on*0.35; col+=vec3(0.5,0.45,0.3)*shine;
    float dark=0.26*wet*(1.0-on); col=mix(col,vec3(0.10,0.05,0.06),dark/max(dark+a,0.001)); a=a+dark;
    col=mix(col,vec3(1.0,0.98,0.92),foam); a=max(a,foam*0.95);
    gl_FragColor=vec4(col,a*smoothstep(0.1,0.6,wStorm));
  }`;
// Splash: puffs and drops thrown up where the wave meets the edge. All of it follows from the wave's place, nothing is remembered.
export const splashVertex = /* glsl */ `
  attribute vec4 aAt;      // x, z on the edge; the edge's outward way
  attribute vec4 aRnd; uniform float wSpeed, uPx, wReach; varying float vA; varying float vKind; varying float vSeed;
  ${NOISE}${SWELL}
  void main(){
    vec2 e=aAt.xy; float per=wPer, big=step(0.55,aRnd.w);          // 1: a small drop, 0: a puff
    float late=aRnd.x*mix(0.14,0.28,big), age=mod(wCrest-dot(e,wGo)+0.9,per)/wSpeed-late;
    float life=mix(0.85,1.15,big)*(0.7+0.5*aRnd.y), a=age/life;
    float vy=mix(7.4,12.0,big)*(0.22+0.95*aRnd.z)*mix(0.85,1.42,wWild)*sqrt(wHigh), gr=mix(9.5,15.0,big);
    vec2 go=wGo*mix(1.3,2.0,aRnd.y)*max(1.0,wReach/5.0)+aAt.zw*(aRnd.x-0.35)*1.6;
    vec3 q=vec3(e.x+aAt.z*0.25,-0.75,e.y+aAt.w*0.25)+vec3(go.x,0.0,go.y)*max(age,0.0);
    q.y+=vy*age-0.5*gr*age*age;
    float keep=step(0.0,a)*step(a,1.0)*step(aRnd.x*0.55,0.30+0.32*wWild)*smoothstep(0.2,0.7,wStorm);
    vA=a; vKind=big; vSeed=aRnd.z*31.0;
    vec4 m=viewMatrix*vec4(q,1.0); gl_Position=projectionMatrix*m;
    float size=mix((0.75+1.35*aRnd.y*aRnd.y)*(0.25+1.45*sqrt(max(a,0.0))),0.08+0.15*aRnd.y*aRnd.y,big);
    gl_PointSize=size*uPx/-m.z*keep; if(keep<0.5) gl_Position=vec4(2.0,2.0,2.0,1.0);
  }`;
export const splashFragment = /* glsl */ `
  precision highp float; varying float vA, vKind, vSeed; ${NOISE}
  void main(){ vec2 p=gl_PointCoord*2.0-1.0; float r=length(p);
    if(vKind>0.5){ if(r>1.0) discard; gl_FragColor=vec4(1.0,0.985,0.93,1.0-smoothstep(0.7,1.0,vA)); return; }
    // torn water: streaks thrown upward, thin at the rim, all lit alike so that many read as one sheet of spray
    float n=fb(vec2(p.x*2.7,p.y*1.1+vA*1.6)+vSeed), m=tn(p*vec2(6.0,2.6)+vSeed*1.7);
    float body=1.0-r*r*1.05-1.55*(1.0-n)*(0.30+0.8*vA)-0.35*(1.0-m)-0.45*vA*vA;
    float a=smoothstep(0.0,0.26,body); if(a<0.02) discard;
    vec3 col=mix(vec3(0.76,0.90,0.90),vec3(1.0,0.985,0.93),smoothstep(0.0,0.34,body+0.22*(n-0.5)));
    gl_FragColor=vec4(col,a*0.88); }`;
