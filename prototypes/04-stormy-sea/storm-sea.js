// The stormy sea as GLSL, written so it can move into the game's kit-water.ts.
// It reads the shore's distance field the way kit-water.ts does (wSdf), and never its own clock for the wave that hits:
// `wCrest` is that wave's place along `wGo` (u), passed in from outside. wTime only drifts foam and ripples.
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
  uniform vec2 wGo;          // the way the swell travels on the ground (unit)
  uniform float wCrest;      // where the wave that hits is, along wGo (u): from the game, the same on every screen
  uniform float wLam;        // from crest to crest (u)
  uniform float wEvery;      // one crest in this many is a wave that hits
  uniform float wCount;      // how many have hit so far: keeps each crest its own shape
  uniform float wLand;       // the stone's edge along wGo (u)
  uniform float wStorm, wWild, wTime;   // 0 calm .. 1 storm; 0 rolling (A) .. 1 wild (C)
  uniform vec2 wCore;        // the lighthouse: the storm is strongest round it
  float stormAt(vec2 p){ return wStorm*mix(1.0,0.42,smoothstep(16.0,42.0,distance(p,wCore)+0.5*p.y)); }
  // where a point is in the train of swells: x crests ahead of the wave that hits, y how much of the storm, z how much the wave that hits has risen here
  vec3 place(vec2 p){
    float s=dot(p,wGo), c=dot(p,vec2(-wGo.y,wGo.x));
    float bend=4.6*(vn(vec2(c*0.095,s*0.03))-0.5)+1.7*(vn(vec2(c*0.30+9.0,s*0.09))-0.5);
    return vec3((s+bend-wCrest)/wLam, stormAt(p), smoothstep(wLand-17.0,wLand-6.0,s)*(1.0-smoothstep(wLand+7.0,wLand+17.0,s))*smoothstep(0.15,0.6,wStorm)); }
  // one swell: x height (u), y 0 at the crest .. 1 in the trough, z the side (+1 the face ahead, -1 the back), w how much it is the wave that hits
  vec4 swell(vec3 at, float c, out float beyond, out float amp, out float id){
    float k=floor(at.x), f=at.x-k;
    const float A=0.36;                                    // the face ahead is short and steep, the back long
    float x=f/A, side=1.0;
    if(f>A){ x=(1.0-f)/(1.0-A); side=-1.0; k+=1.0; }
    id=k-wCount*wEvery; float nth=mod(k+0.5,wEvery)-0.5;    // each crest its own number, for good
    float big=abs(nth)<0.25?at.z:0.0;
    vec2 n=texture2D(wNoise,vec2(c*0.14+id*5.7,id*3.1)/64.0).gb;   // a crest is higher here, lower there
    float own=0.25+n.x;
    amp=mix(0.10+0.06*own, own*mix(0.72,1.05,wWild), at.y);
    amp=mix(amp,mix(1.95,2.35,wWild)*(0.74+0.42*n.y),big);
    float cs=0.5+0.5*cos(3.14159*x), h=amp*pow(cs,mix(1.2,1.9,at.y));
    beyond=side>0.0?0.0:(1.0-f)*wLam;                       // u behind the crest
    return vec4(h,x,side,big);
  }`;
export const waterVertex = /* glsl */ `
  uniform sampler2D wSdf; uniform vec4 wBox;
  varying vec2 vP; varying vec3 vN, vAt;
  ${NOISE}${SWELL}
  float shoreD(vec2 p){ return texture2D(wSdf,(p-wBox.xy)/wBox.zw).r*8.0-4.0; }
  vec3 lift(vec2 p){ float b,a,i; vec4 w=swell(place(p),dot(p,vec2(-wGo.y,wGo.x)),b,a,i); float d=shoreD(p);
    float h=w.x; h=min(h,mix(1.45,3.0,smoothstep(0.0,1.6,d))); h*=smoothstep(-1.2,0.5,d);
    float lean=mix(0.16,0.34,wWild)*h*smoothstep(0.2,1.2,h);
    return vec3(p.x+wGo.x*lean,h-0.28*stormAt(p),p.y+wGo.y*lean); }
  void main(){
    vec2 p=(modelMatrix*vec4(position,1.0)).xz; vP=p;
    vec3 a=lift(p),b=lift(p+vec2(0.3,0)),c=lift(p+vec2(0,0.3));
    vN=normalize(cross(c-a,b-a)); vAt=place(p); vec3 q=vec3(a.x,a.y+modelMatrix[3].y,a.z);
    gl_Position=projectionMatrix*viewMatrix*vec4(q,1.0);
  }`;
export const waterFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D wSdf; uniform vec4 wBox; uniform vec3 wSun;
  varying vec2 vP; varying vec3 vN, vAt;
  ${NOISE}${SWELL}
  float shoreD(vec2 p){ return texture2D(wSdf,(p-wBox.xy)/wBox.zw).r*8.0-4.0; }
  // a lace of foam: bright where two drifting noises cross their middle; "much" 0..1 fills its holes
  float lace(vec2 p, float much){
    vec2 q=p+0.9*tn2(p*0.6+4.0)+0.22*tn2(p*3.1);
    float r=1.0-abs(2.0*tn(q*0.8)-1.0), r2=1.0-abs(2.0*tn(q*1.7+5.0)-1.0);
    float tear=tn(p*vec2(1.3,2.4)+17.0), n=max(r,r2*0.95)-0.42*(1.0-smoothstep(0.30,0.62,tear))+0.08*(tn(q*7.0)-0.5);
    return smoothstep(1.0-0.60*much,1.05-0.46*much,n)*smoothstep(0.02,0.12,much); }
  void main(){
    float s=dot(vP,wGo), c=dot(vP,vec2(-wGo.y,wGo.x)), back,amp,id; vec4 w=swell(vAt,c,back,amp,id); float st=vAt.y, d=shoreD(vP);
    float x=w.y, ahead=step(0.0,w.z), hit=w.w, k=smoothstep(0.0,1.0,st), lit=dot(normalize(vN),wSun), fine=0.5;
    vec2 drift=wTime*vec2(0.10,0.07); vec3 col=vec3(0.0);
    // ---- the calm sea (drawn only where it shows)
    if(k<0.5){
      float far=smoothstep(0.0,4.0,d), band=fb(vec2(c*0.16,s*0.42)-drift*1.5);
      vec3 calm=mix(vec3(0.090,0.655,0.640),vec3(0.020,0.390,0.590),far*smoothstep(0.12,0.80,band*0.40+0.60*(1.0-smoothstep(6.0,26.0,distance(vP,vec2(-12.0,-9.0))))));
      calm*=0.90+0.13*fb(vec2(c*0.30,s*1.1)+drift*2.0)+0.13*(1.0-smoothstep(0.1,1.0,x))*(0.4+0.6*max(ahead,(1.0-smoothstep(0.0,0.5,x))));
      float gl=smoothstep(0.80,0.90,tn(vP*0.42+drift*2.0)); if(gl>0.0) gl*=smoothstep(0.76,0.90,tn(vec2(c*1.5,s*5.0)+wTime*vec2(0.4,0.9)));
      col=calm+vec3(1.0,0.78,0.42)*gl*0.8;
    }
    float foam=0.0;
    // ---- the storm, by height, face and light
    if(k>0.05){
      // brush strokes drawn up the wave: long along the way it goes
      float brush=fb(vec2(c*1.25,s*0.30)+drift); fine=fb(vec2(c*3.2,s*0.85)-drift*1.7);
      float up=clamp(w.x/2.1,0.0,1.0), t=clamp(up*1.15+0.30*(brush-0.5)+0.10,0.0,1.0);
      vec3 deep=vec3(0.020,0.165,0.285), mid=vec3(0.030,0.315,0.430), teal=vec3(0.075,0.560,0.575), glow=mix(vec3(0.26,0.80,0.66),vec3(0.30,0.84,0.40),wWild);
      vec3 storm=mix(deep,mid,smoothstep(0.02,0.38,t));
      float over=max(ahead,(1.0-smoothstep(0.0,0.24,x)));                             // the light goes on a little over the top
      float face=over*(1.0-smoothstep(0.25,0.95,x))*smoothstep(0.12,0.75,amp+0.9*hit);
      storm=mix(storm,teal,face*smoothstep(0.10,0.52,t+0.30*(fine-0.5)));
      storm=mix(storm,glow,face*smoothstep(0.30,0.80,up+0.45*(brush-0.5))*(1.0-smoothstep(0.20,0.80,x))*mix(0.60,1.0,wWild));   // light through the thin top
      storm*=1.0-0.26*smoothstep(mix(0.80,0.62,ahead),1.0,x);                                                              // the dark foot
      storm*=0.80+0.42*clamp(lit,0.0,1.0); storm+=vec3(0.05,0.055,0.03)*smoothstep(0.55,0.75,fine)*(1.0-up);
      // toward the sunny side the storm's water clears to turquoise
      vec3 sunny=mix(vec3(0.03,0.50,0.53),vec3(0.10,0.72,0.64),smoothstep(0.1,0.8,t+0.3*(brush-0.4)));
      float near=st/max(wStorm,0.001);
      col=mix(col,mix(sunny,storm,smoothstep(0.42,0.85,near)),smoothstep(0.05,0.5,k));
      // ---- foam. Quiet water ahead of the wave that hits, so it is easy to pick out, however wild the rest
      float toHit=mod(s-wCrest+8.0,wLam*wEvery)-8.0, g=smoothstep(wLand-17.0,wLand-8.0,s)*(1.0-smoothstep(wLand+3.0,wLand+12.0,s));
      float hush=1.0-0.88*g*smoothstep(-1.0,1.5,toHit)*(1.0-smoothstep(6.5,10.0,toHit));
      float size=smoothstep(0.35,1.05,amp);                                  // small crests hardly break
      // the crest: thick and torn on top, fingers falling down the face. Only looked at near a crest
      float tip=x*wLam*0.36, off=ahead>0.5?tip:-back;                        // u ahead of this crest: its foam rides with it
      if(off<2.4&&off>-4.2){
        float ragged=tn(vec2(c*1.5+id*3.0,off*0.9+wTime*0.5)), fing=tn(vec2(c*0.9+id*3.0,wTime*0.9)), crest;
        if(ahead>0.5){ float fall=mix(0.26,0.55,wWild)*size+(0.10+0.75*fing*fing)*hit, e=fall*(0.35+1.1*ragged); crest=1.0-smoothstep(e-0.08,e+0.08,tip); }
        else { float wide=mix(0.45,1.0,wWild)*size+mix(0.30,0.45,wWild)*hit*(0.4+1.2*fing), e=wide*(0.2+1.5*fb(vec2(c*1.1,back*0.9)+vec2(hit,0.0))); crest=1.0-smoothstep(e-0.1,e+0.12,back); }
        if(crest>0.0){ crest*=smoothstep(0.12,0.42,size+0.55*hit+0.35*(ragged-0.5));
          crest*=1.0-0.75*smoothstep(0.50,0.74,fb(vec2(c*2.3+id*3.0,off*0.75+wTime*0.4)))*smoothstep(0.15,0.8,max(back,tip*1.3)); foam=crest; }
      }
      // what it leaves behind: lace on the water, opening up and thinning as it ages
      if(foam<0.99){
        float left=(0.25+0.85*smoothstep(0.22,0.70,tn(vec2(c*0.42,s*0.30)+21.0)))*(1.0-ahead)*exp(-back/mix(2.2,3.8,wWild))*mix(0.62,0.92,wWild)*clamp(size+hit,0.0,1.0);
        left=max(left,mix(0.10,0.34,wWild)*smoothstep(0.35,0.75,tn(vP*vec2(0.13,0.16)+3.0)));
        float much=clamp(left*hush,0.0,1.0);
        if(much>0.02) foam=max(foam,lace(vec2(c*0.62,s*1.05)+0.7*tn2(vP*0.35)+drift*0.6,much)*mix(0.35,1.0,smoothstep(0.42,0.8,near))*0.92);
        // the wild sea's wind-torn streaks
        if(wWild>0.01){ float torn=smoothstep(0.35,0.7,tn(vP*0.21+drift))*0.75*hush*wWild; if(torn>0.0) foam=max(foam,torn*smoothstep(0.66,0.80,fb(vec2(c*2.6,s*0.45)+drift*2.0))); }
      }
      foam*=smoothstep(0.05,0.55,k);
    }
    // ---- round stone and posts
    if(d<2.6){
      float slap=exp(-max(0.0,fract((wCrest-s)/(wLam*wEvery))*wLam*wEvery)/5.0)*wStorm;
      float rim=smoothstep(0.0,0.10,(mix(0.16,0.30,k)+1.1*slap)*(0.10+1.5*tn(vP*1.7+drift*5.0)*tn(vP*0.7-drift*3.0+4.0)*1.6)-d);
      rim*=mix(1.0,smoothstep(0.25,0.50,fb(vP*vec2(2.6,3.4)-drift*3.0)+0.35*(1.0-smoothstep(0.0,0.5,d))),k); foam=max(foam,rim*mix(0.75,0.95,k));
      float ringy=smoothstep(0.90,0.97,0.5+0.5*sin(d*5.0+wTime*1.3+3.0*tn(vP)))*(1.0-smoothstep(0.3,1.1,d))*(1.0-k); foam=max(foam,ringy*0.5);
    }
    vec3 white=mix(vec3(0.70,0.86,0.86),vec3(1.0,0.975,0.90),clamp(0.35+0.75*lit+0.45*(fine-0.45),0.0,1.0));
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
    float s=dot(vP,wGo), c=dot(vP,vec2(-wGo.y,wGo.x)), per=wLam*wEvery;
    float gone=wCrest-vS-0.6, age=mod(gone,per)/wSpeed, nth=wCount+floor(gone/per);                          // s since the wave came over the edge here
    float lobes=0.72+0.50*vn(vec2(c*0.36,nth*3.7))+0.18*(tn(vec2(c*1.3,nth+5.0))-0.5)+0.45*(tn(vP*0.75+nth*1.7)-0.5);
    float R=wReach*lobes, inT=1.05, outT=2.5;
    float run=1.0-pow(1.0-clamp(age/inT,0.0,1.0),2.2), ebb=clamp((age-inT-0.15)/outT,0.0,1.0);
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
  attribute vec4 aRnd; uniform float wSpeed, uPx; varying float vA; varying float vKind; varying float vSeed;
  ${NOISE}${SWELL}
  void main(){
    vec2 e=aAt.xy; float per=wLam*wEvery, big=step(0.55,aRnd.w);          // 1: a small drop, 0: a puff
    float late=aRnd.x*mix(0.14,0.28,big), age=mod(wCrest-dot(e,wGo)+0.9,per)/wSpeed-late;
    float life=mix(0.85,1.15,big)*(0.7+0.5*aRnd.y), a=age/life;
    float vy=mix(7.4,12.0,big)*(0.22+0.95*aRnd.z)*mix(0.85,1.42,wWild), gr=mix(9.5,15.0,big);
    vec2 go=wGo*mix(1.3,2.0,aRnd.y)+aAt.zw*(aRnd.x-0.35)*1.6;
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
