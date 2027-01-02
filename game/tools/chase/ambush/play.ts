/** Plays the ambush twelve times for each kind of wizard, prints how it went, and films the first three for strip.py. Run by watch.mjs: soft,luck,who (who 1: blinks out, 2: stays and fights, 3: burns the ropes, 4: burns and blinks, 5: goes for the captain). */
import { writeFileSync } from 'node:fs';
import * as M from './model';
const N=['quiet','shut','bows','clear','guard','all','run'];
for (const [soft,luck,bl] of (process.argv[2]??'1,0,0').split('/').map(q=>q.split(',').map(Number))) { const ends:string[]=[]; let ropeAt=0,tries=0;
 for (let s=1;s<=12;s++){ const w=M.create(s,!!luck),mem={exit:2,t:0}; const film:any[]=[]; let k=0, was=[false,false,false,false];
  while(w.t<75&&w.you.out<0&&w.you.hp>0&&(w.order===0||w.gang.some(q=>q.hp>0&&!q.gone))){ M.step(w,bl===2||bl===5?M.fighter(w,bl===5):M.player(w,mem,!!soft,bl===1||bl===4,bl>=3)); if(k++%3===0&&s<=3)film.push(snap(w));
   for(const e of [1,2,3]){const near=M.dist(w.you,M.EXITS[e])<5; if(near&&!was[e]&&w.order!==6){tries++; if(w.teams.some((t,i)=>t.kind==='rope'&&t.exit===e&&t.ready>0.5))ropeAt++;} was[e]=near;} }
  ends.push(`${w.you.out>=0?'out'+w.you.out:w.you.hp<=0?'DEAD':w.order===6?'beaten':'on'}@${w.t.toFixed(0)} hp${w.you.hp.toFixed(0)} trip${w.you.trips} lost${w.you.lost.toFixed(0)} cuts${w.cuts} left${w.gang.filter(q=>q.hp>0&&!q.gone).length}`);
  if(s<=2)console.log(w.log.map((l,i)=>N[l.order]+' '+((w.log[i+1]?.t??w.t)-l.t).toFixed(1)).join(' | '));
  if(s<=3)writeFileSync(`${process.argv[3]}/${bl===5?'hunts':bl===2?'fights':soft?'flees':'escapes'}${luck?'-luck':''}${bl===2||bl===5?'':['','-blink','','-fire','-both'][bl]}-${s}.json`,JSON.stringify({ground:[],film}));
 } console.log({soft,luck,bl},'roped when reached',ropeAt,'/',tries,'\n ',ends.join('; ')); }
function snap(w:M.World){return {t:w.t,x:w.you.x,y:w.you.y,vx:w.you.vx,vy:w.you.vy,held:w.you.held>0,plan:w.order,who:w.gang.filter(q=>q.hp>0&&!q.gone).map(q=>({i:q.id,role:q.role,x:q.x,y:q.y,down:q.down>0,in:M.indoors(q),team:q.team,aim:q.role==='crossbow'&&q.does===1?q.aim:q.role==='captain'&&q.does===1?{x:w.you.x,y:w.you.y}:null,says:q.role==='captain'&&w.order>0&&(w.word?true:w.since<0.8&&w.order!==1)})),doors:M.shields(w).map(d=>[d.a.x,d.a.y,d.b.x,d.b.y]),shots:w.bolts.map(b=>[b.x,b.y]),ropes:w.teams.filter(t=>t.kind==='rope'&&!(t.burnt>0&&t.burnt<M.FIRE.rope-M.FIRE.through)).map(t=>({e:t.exit,taut:t.taut>=0.5})),kegs:w.kegs.filter(k=>!k.gone).map(k=>[k.x,k.y,k.lit]),fires:w.fires.filter(b=>b.t>=0).map(b=>[b.x,b.y]),booms:w.booms.map(b=>[b.x,b.y,b.r]),coach:w.coach}}
