// Pictures of the wild animals' models without the game: node tools/wildlife/look.mjs <folder of .glb> <out.jpg> <name>[,<name>] [<move>,<move> ...]
// With no moves: each from the side, the front and the back quarter, and from the game's height. With moves: eight moments of each, from the side and from the game's height.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const game = fileURLToPath(new URL('../../game/', import.meta.url)), three = join(createRequire(join(game, 'packages/client/')).resolve('three'), '../..');
const { launchChrome } = await import(new URL('../../game/scripts/serve.mjs', import.meta.url));
const [dir, out, names, moves = ''] = process.argv.slice(2);
const html = `<body style="margin:0"><script type="importmap">{"imports":{"three":"/t/build/three.module.js","three/addons/":"/t/examples/jsm/"}}</script><script type="module">
import * as T from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const names=${JSON.stringify(names.split(','))}, moves=${JSON.stringify(moves ? moves.split(',') : [])}, C=230;
const shots=moves.length?names.flatMap(n=>moves.map(m=>[n,m])):names.map(n=>[n,null]), cols=moves.length?8:5, rows=moves.length?shots.length*2:shots.length;
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}); r.setSize(C*cols,C*rows); r.setScissorTest(true); r.shadowMap.enabled=true; document.body.append(r.domElement);
const load=n=>new Promise((ok,no)=>new GLTFLoader().load('/m/'+n+'.glb',ok,undefined,no));
const view=(s,x,y,eye,mid,h)=>{const c=new T.OrthographicCamera(-h/2,h/2,h/2,-h/2,.01,50); c.position.copy(mid).add(eye); c.lookAt(mid); r.setViewport(x*C,(rows-1-y)*C,C,C); r.setScissor(x*C,(rows-1-y)*C,C,C); r.render(s,c);};
try { for (const [i,[n,m]] of shots.entries()) { const g=await load(n), s=new T.Scene(); s.background=new T.Color(0x8fa070); s.add(new T.HemisphereLight(0xffffff,0x8a8a78,2.1)); const l=new T.DirectionalLight(0xfff2dd,2.2); l.position.set(4,7,3); l.castShadow=true; l.shadow.camera.left=l.shadow.camera.bottom=-3; l.shadow.camera.right=l.shadow.camera.top=3; l.shadow.bias=-.002; s.add(l);
 const f=new T.Mesh(new T.PlaneGeometry(30,30),new T.MeshStandardMaterial({color:0x8fa070})); f.rotation.x=-Math.PI/2; f.receiveShadow=true; s.add(f);
 g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;}}); s.add(g.scene); const b=new T.Box3().setFromObject(g.scene), z=b.getSize(new T.Vector3()), mid=b.getCenter(new T.Vector3()), h=Math.max(z.y,z.z,z.x)*(m?1.75:1.25);
 const game=new T.Vector3(7,9.6,0);
 if(!m){ view(s,0,i,new T.Vector3(10,0,0),mid,h); view(s,1,i,new T.Vector3(0,0,10),mid,h); view(s,2,i,new T.Vector3(6,5,-8),mid,h); view(s,3,i,new T.Vector3(5,9.6,5),mid,h); view(s,4,i,new T.Vector3(3,9.6,-6),mid,h); }
 else { const x=new T.AnimationMixer(g.scene), c=g.animations.find(a=>a.name===m); if(!c) throw new Error(n+' has no '+m); x.clipAction(c).play(); for(let k=0;k<8;k++){ x.setTime(c.duration*k/8); view(s,k,i*2,new T.Vector3(10,1.2,0),mid,h); view(s,k,i*2+1,game,mid,h); } } }
 window.done='ok'; } catch(e) { window.done=String(e.stack??e); }
</script>`;
const srv = createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); try { if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(html); } const f = u.startsWith('/t/') ? join(three, u.slice(3)) : join(resolve(dir), u.slice(3)); s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); s.end(readFileSync(f)); } catch { s.statusCode = 404; s.end(); } }).listen(0);
const br = await launchChrome({ headless: true, renderSlot: false, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try { const p = await br.newPage(); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.done', { timeout: 60000 }); const d = await p.evaluate('window.done'); if (d !== 'ok') throw new Error(d);
  writeFileSync(out, Buffer.from((await p.evaluate(() => document.querySelector('canvas').toDataURL('image/jpeg', 0.9))).split(',')[1], 'base64')); } finally { await br.close(); srv.close(); }
