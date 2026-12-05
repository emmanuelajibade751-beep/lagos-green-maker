'use strict';
const $=id=>document.getElementById(id),canvas=$('game'),ctx=canvas.getContext('2d');
const environment=createDuctWorld(canvas);
const stations=[{x:3,drop:3,name:'Lantern',activity:'reading nook'},{x:12,drop:6,name:'Gallery',activity:'home studio'},{x:21,drop:9,name:'Garden',activity:'kitchen garden'}];
const port=(kind,i=0)=>({kind,i});
let mission,at,mirrors,gates,history,motion,lit,position,trail,request=0;
let riding=false,hints=true;
let yaw=.37,pitch=.34,zoom=1,orbit=null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const target=()=>stations[mission];
function point(n){
  const s=stations[n.i];
  if(n.kind==='start')return [-.46,0,0];
  if(n.kind==='junction')return [s.x,0,0];
  if(n.kind==='gate')return [s.x,0,-.5];
  if(n.kind==='elbow')return [s.x,0,-s.drop];
  if(n.kind==='end')return [s.x+3,0,-s.drop];
  return [s.x+1,0,0];
}
function reset(){
  mission=0;lit=new Set();startLeg();
}
function startLeg(){
  motion=null;at=port('start');position=point(at);trail=[position];history=[];
  mirrors=stations.map(()=>false);gates=stations.map(()=>false);zoom=1;
  ui();
}
function next(){
  const {kind,i}=at;
  if(kind==='start')return port('junction');
  if(kind==='junction')return mirrors[i]?port('gate',i):i<mission?port('junction',i+1):port('dead',i);
  if(kind==='gate' && gates[i])return port('elbow',i);
  if(kind==='elbow')return port('end',i);
  return null;
}
function guide(){
  if(motion)return 'Follow the pulse. It stops at the next decision.';
  if(at.kind==='start')return 'Press Launch pulse. Your destination is '+target().name+'’s '+target().activity+', marked with a diamond.';
  if(at.kind==='junction'){
    const branch=stations[at.i].name;
    if(mirrors[at.i])return 'Mirror in the duct. The next move sends your pulse down toward '+branch+'.';
    if(!hints)return 'Junction '+(at.i+1)+' · mirror retracted · shaft to '+branch+'.';
    return 'Junction '+(at.i+1)+' leads to '+branch+'. '+(at.i===mission?'Set the mirror to turn the pulse down.':'Leave the mirror retracted and continue straight.');
  }
  if(at.kind==='gate')return gates[at.i]?'The halves have slid apart. Travel through the open channel.':'Two solid halves block the shaft. Open the shutter to clear a passage.';
  if(at.kind==='elbow')return 'The lower mirror turns the pulse toward '+stations[at.i].name+'. Send it to the receiver.';
  if(at.kind==='dead')return 'The duct ends here. Backtrack one move and set the mirror to take the shaft.';
  if(at.i!==mission)return 'You reached '+stations[at.i].name+'. Backtrack to its junction and continue toward '+target().name+'.';
  return mission===2?'All three homes have daylight. The last beam reaches the resident’s kitchen garden.':'Daylight reaches the '+target().activity+'. Launch the next pulse for the next home.';
}
function ui(){
  const arrived=at.kind==='end'&&at.i===mission;
  $('objective').textContent='Destination · '+target().name+' / '+target().activity;
  $('score').textContent=lit.size+' / 3 receivers lit';
  $('message').textContent=guide();
  $('travel').textContent=arrived?(mission===2?'Play again':'Next receiver'):at.kind==='start'?'Launch pulse':at.kind==='junction'?(mirrors[at.i]?'Travel down':'Travel straight'):at.kind==='elbow'?'Light receiver':'Travel';
  $('travel').disabled=!!motion||(!arrived&&!next());
  $('operate').disabled=!!motion||!['junction','gate'].includes(at.kind);
  $('operate').textContent=at.kind==='gate'?(gates[at.i]?'Close shutter':'Open shutter'):(mirrors[at.i]?'Retract mirror':'Set mirror');
  $('back').disabled=!!motion||!history.length||arrived;
  for(const id of ['travel','operate','back'])$(id).classList.remove('primary');
  const suggested=at.kind==='dead'||(at.kind==='end'&&!arrived)?'back':
    (at.kind==='junction'&&mirrors[at.i]!== (at.i===mission))||(at.kind==='gate'&&!gates[at.i])?'operate':'travel';
  if(hints||at.kind==='start')$(suggested).classList.add('primary');
  redraw();
}
function move(to,reverse=false){
  if(!to||motion)return;
  const start=point(at),finish=point(to);
  motion={to,start,finish,reverse,time:performance.now(),duration:reduced.matches?0:Math.max(260,Math.hypot(...finish.map((v,i)=>v-start[i]))*155)};
  ui();
}
function travel(){
  if($('travel').disabled)return;
  if(at.kind==='end'){if(mission===2)reset();else{mission++;startLeg();}return;}
  move(next());
}
function operate(){
  if($('operate').disabled)return;
  if(at.kind==='gate')gates[at.i]=!gates[at.i];else mirrors[at.i]=!mirrors[at.i];
  ui();
}
function tick(now){
  request=0;
  if(motion){
    const m=motion,t=m.duration?Math.min(1,(now-m.time)/m.duration):1;
    position=m.start.map((v,i)=>v+(m.finish[i]-v)*t);
    if(t>=1){
      if(m.reverse){history.pop();trail.pop();}
      else{history.push(at);trail.push(m.finish);}
      at=m.to;motion=null;
      if(at.kind==='end'&&at.i===mission)lit.add(mission);
      ui();
    }else redraw();
  }
  draw();
}
function redraw(){if(!request)request=requestAnimationFrame(tick);}
const topology=[[0,1,2],[3,4,5],[0,1,4,3],[1,2,5,4],[2,0,3,5]];
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const ratio=Math.min(devicePixelRatio,2);
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);}
  ctx.setTransform(ratio,0,0,ratio,0,0);
  if(environment){
    ctx.clearRect(0,0,w,h);
    const to=next();
    environment.render({w,h,stations,mission,mirrors,gates,lit,position,at,motion,trail,riding,yaw,pitch,zoom,
      destination:to?point(to):null,theme:$('theme').value},ctx);
    return;
  }
  ctx.fillStyle='#1b3028';ctx.fillRect(0,0,w,h);
  const faces=[],dots=[],labels=[],points=[];
  let direction=[1,0,0];
  const destination=motion?.finish || (next()&&point(next()));
  const start=motion?.start || position;
  if(destination){
    const v=destination.map((n,i)=>n-start[i]),l=Math.hypot(...v);
    if(l>0)direction=v.map(n=>n/l);
  }else if(at.kind==='gate')direction=[0,0,-1];
  const camera=position.map((n,i)=>n-.34*direction[i]);
  const project=([x,y,z])=>riding?[
    y-camera[1],(x-camera[0])*direction[2]-(z-camera[2])*direction[0],
    (x-camera[0])*direction[0]+(z-camera[2])*direction[2]]:[x*Math.cos(yaw)-y*Math.sin(yaw),-z*Math.cos(pitch)-(x*Math.sin(yaw)+y*Math.cos(yaw))*Math.sin(pitch),z*Math.sin(pitch)-(x*Math.sin(yaw)+y*Math.cos(yaw))*Math.cos(pitch)];
  function cell(x,z,type,i=-1){
    for(const upper of [false,true]){
      const solid=type==='shutter'||type==='lower'&&!upper||type==='junction'&&upper||type==='wall';
      let yShift=0;
      if(type==='junction'&&upper&&!mirrors[i])yShift=1.08;
      if(type==='shutter'&&gates[i])yShift=upper?1.08:-1.08;
      const tri=upper?[[0,1],[1,1],[1,0]]:[[0,0],[0,1],[1,0]];
      const verts=[-.5,.5].flatMap(y=>tri.map(([u,v])=>project([x+u-.5,y+yShift,z+v-.5])));
      points.push(...verts);
      for(const [k,indices] of topology.entries()){
        const poly=indices.map(j=>verts[j]);
        const mirror=(type==='junction'&&upper&&k===4)||(type==='lower'&&!upper&&k===3);
        faces.push({poly,depth:poly.reduce((n,p)=>n+p[2],0)/poly.length,
          fill:mirror?'#d3f3ee':solid?['#74897b','#99a996','#7c9484','#92a08f','#84998a'][k]:'#79d7b70b',
          stroke:mirror?'#f0fff4':solid?'#53665b':'#7bbb9d76'});
      }
    }
    // Retracted solids leave an open passage at the junction or shutter.
  }
  for(let x=0;x<=target().x+1;x++){
    const i=stations.findIndex(s=>s.x===x);
    cell(x,0,i>=0?'junction':'open',i);
  }
  cell(target().x+2,0,'wall');
  for(let i=0;i<=mission;i++){
    const s=stations[i];
    cell(s.x,-1,'shutter',i);
    for(let d=2;d<s.drop;d++)cell(s.x,-d,'open');
    cell(s.x,-s.drop,'lower');
    for(let x=s.x+1;x<=s.x+3;x++)cell(x,-s.drop,'open');
    dots.push({p:project(point(port('end',i))),lit:lit.has(i),active:i===mission});
    labels.push([project([s.x,0,.65]),'J'+(i+1)],[project([s.x+3,0,-s.drop-.75]),s.name]);
  }
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const k=Math.min((w-76)/(maxX-minX+.4),(h-86)/(maxY-minY+.4))*zoom;
  const screen=p=>riding?[w/2+p[0]*Math.min(w,h)*.72/Math.max(.055,p[2]),h/2+p[1]*Math.min(w,h)*.72/Math.max(.055,p[2])]:[w/2+(p[0]-(minX+maxX)/2)*k,h/2+(p[1]-(minY+maxY)/2)*k];
  function path(poly,color,width,fill){
    if(riding){
      // Clip before perspective division when the camera is inside an open prism.
      const out=[],near=.055;
      for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length];
        if(a[2]>=near)out.push(a);
        if((fill||i+1<poly.length)&&(a[2]>=near)!==(b[2]>=near)){
          const t=(near-a[2])/(b[2]-a[2]);out.push(a.map((v,j)=>v+t*(b[j]-v)));
        }
      }
      poly=out;if(poly.length<2)return;
    }
    ctx.beginPath();poly.forEach((p,i)=>{const [x,y]=screen(p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  faces.sort((a,b)=>riding?b.depth-a.depth:a.depth-b.depth);for(const f of faces)path(f.poly,f.stroke,.85,f.fill);
  const trace=motion?.reverse?trail.slice(0,-1):trail;
  path([...trace,position].map(project),'#ffd273',2.7);
  for(const d of dots){
    if(riding&&d.p[2]<.055)continue;
    const [x,y]=screen(d.p);ctx.beginPath();ctx.moveTo(x,y-9);ctx.lineTo(x+9,y);ctx.lineTo(x,y+9);ctx.lineTo(x-9,y);ctx.closePath();
    ctx.fillStyle=d.lit?'#fcda82':'#192d24';ctx.fill();ctx.strokeStyle=d.active?'#ffc357':'#a8c6b0';ctx.lineWidth=2.4;ctx.stroke();
  }
  ctx.font='600 13px system-ui';ctx.textAlign='center';
  for(const [p,text] of labels){
    if(riding&&p[2]<.055)continue;
    const [x,y]=screen(p);ctx.lineWidth=4;ctx.strokeStyle='#1b3028';ctx.strokeText(text,x,y);ctx.fillStyle='#eaf4e7';ctx.fillText(text,x,y);
  }
  const [x,y]=screen(project(position));ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fillStyle='#ffbf5366';ctx.fill();ctx.beginPath();ctx.arc(x,y,4.8,0,Math.PI*2);ctx.fillStyle='#ffedaa';ctx.fill();
}
$('travel').onclick=travel;$('operate').onclick=operate;$('reset').onclick=reset;
$('back').onclick=()=>{if(!$('back').disabled)move(history.at(-1),true);};
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Space'&&e.target.tagName==='BUTTON')return;
  const id={Space:'travel',KeyE:'operate',KeyB:'back'}[e.code];
  if(id){e.preventDefault();$(id).click();}
});
canvas.onpointerdown=e=>{if(e.isPrimary&&e.button===0){orbit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};canvas.setPointerCapture(e.pointerId);canvas.focus();}};
canvas.onpointermove=e=>{if(orbit?.id===e.pointerId){yaw=orbit.yaw+(e.clientX-orbit.x)*.009;pitch=Math.max(-1.25,Math.min(1.25,orbit.pitch+(e.clientY-orbit.y)*.008));redraw();}};
canvas.onpointerup=canvas.onpointercancel=()=>{orbit=null;};
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.6,Math.min(3,zoom*Math.exp(-e.deltaY*.001)));redraw();},{passive:false});
$('ride').onclick=()=>{
  riding=!riding;$('ride').setAttribute('aria-pressed',riding);
  $('ride').textContent=riding?'Return to overview':'Ride with pulse';redraw();
};
$('hints').onclick=()=>{
  hints=!hints;$('hints').setAttribute('aria-pressed',hints);
  $('hints').textContent=hints?'Hints on':'Hints off';ui();
};
$('theme').onchange=redraw;
if(!environment){$('theme').disabled=true;$('theme').parentElement.textContent='Schematic mode · WebGL unavailable';}
new ResizeObserver(redraw).observe(canvas);reset();
