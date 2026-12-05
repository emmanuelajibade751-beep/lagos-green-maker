'use strict';
const by=id=>document.getElementById(id);
const fullMap=new URLSearchParams(location.search).get("study")!=="core";
const sets=fullMap?Array.from({length:24},(_,i)=>({level:i+1,drop:2,turn:2})):[1,5,8,10,13,17,19,21,24].map(level=>{
  if(level===13)return {level,face:'Y min',drop:12,turn:7};
  if(level===21)return {level,face:'X max',drop:8,turn:6};
  return {level,face:'X min',drop:level===5?8:4,turn:5};
});
const lanes=Array.from({length:fullMap?36:4},(_,i)=>i);
let group=0,lane=0;
const settings=sets.map(()=>lanes.map(()=>({})));
const mint='#90c9b9', gold='#ffcb68', dark='#3a5246';
const lighting={face:'X min',lux:10000,rho:.9};
const fmt=n=>n.toLocaleString('en',{maximumFractionDigits:2});
function lightColor(lm){
  return lm>0?'hsl(43 90% '+(33+42*Math.sqrt(lm/20000))+'%)':'#778682';
}
function route(g,i){
  const turn=settings[g][i].turn??sets[g].turn;
  const {level,drop}=sets[g];
  const col=i%6+1,row=Math.floor(i/6)+1,depth=Math.min(col,7-col);
  const z=(level-1)*4+(fullMap ? 0.5 : 2.5);
  const v=fullMap?4*row+depth-.5:14.5+4*(i%2);
  const end=fullMap?4*depth+2.5:14.5;
  const side=sets[g].face;
  const face=fullMap?(col<=3?'X min':'X max'):(i<2?side:side.replace(/min|max/,s=>s==='min'?'max':'min'));
  const world=(u,h)=>face==='X min'?[u,v,h]:face==='X max'?[32-u,v,h]:face==='Y min'?[v,u,h]:[v,32-u,h];
  const pts=[[0,z+drop],[turn+.5,z+drop],[turn+.5,z],[end,z]].map(([u,h])=>world(u,h));
  const cell=pts[3].map(n=>Math.floor(n/4));
  const id=cell[2]*64+cell[1]*8+cell[0]+1;
  const options=settings[g][i],open=options.open!==false,mirror=options.mirror!==false;
  const beam=!open?[pts[0],pts[1],world(turn+.5,z+drop-.5)]:mirror?pts:pts.slice(0,3);
  const incoming=lighting.face==='All openings'||lighting.face===face?lighting.lux:0;
  const delivered=open&&mirror?incoming*lighting.rho**2:0;
  return {reflectance:lighting.rho,incoming,delivered,pts,cell,id,z,v,end,world,open,mirror,beam,level,drop,turn,face};
}
function element(svg,type,attrs,label){
  const n=document.createElementNS('http://www.w3.org/2000/svg',type);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(label!==undefined)n.textContent=label;
  svg.append(n);return n;
}
function line(svg,points,stroke,width=1,dash=''){
  return element(svg,'polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none',stroke,'stroke-width':width,'stroke-dasharray':dash,'stroke-linejoin':'round'});
}
function poly(svg,points,fill,stroke){
  return element(svg,'polygon',{points:points.map(p=>p.join(',')).join(' '),fill,stroke,'stroke-width':.8});
}
function label(svg,x,y,text,size=13,color=dark){
  return element(svg,'text',{x,y,fill:color,'font-size':size},text);
}
const initialCamera={yaw:Math.PI/4,pitch:.30,zoom:1,panX:0,panY:0};
const camera={...initialCamera};
function projection([x,y,z]){
  const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw),k=4.24*camera.zoom;
  x-=16;y-=16;z-=levelOnly?(sets[group].level-1)*4+2:50;
  return [155+camera.panX+k*(x*c-y*s),260+camera.panY-k*((x*s+y*c)*Math.sin(camera.pitch)+z*Math.cos(camera.pitch))];
}
function modelLine(svg,points,color,weight,dash){line(svg,points.map(projection),color,weight,dash);}
let levelOnly=false;
function prismTemplate(defs,r,id){
  const symbol=element(defs,'g',{id});
  const origin=projection(r.world(0,r.z-.5));
  const patches=[],edges=new Set();
  const relative=p=>[+(p[0]-origin[0]).toFixed(2),+(p[1]-origin[1]).toFixed(2)];
  for(const [x,z,type] of routePrisms.cells(r))for(const upper of [false,true]){
    const vertices=routePrisms.solid(x,z,upper,false).map(([u,y,h])=>{
      const p=r.world(u,r.z-.5+h);p[r.face[0]==='X'?1:0]+=y-.5;return p;
    });
    const screen=vertices.map(p=>relative(projection(p)).join(','));
    const closed=type==='blocked'||type===(upper?'upper':'lower');
    for(const [k,face] of routePrisms.topology.entries()){
      if(closed){
        const mirror=(type==='upper'&&k===4)||(type==='lower'&&k===3&&r.mirror);
        const depth=face.reduce((total,i)=>{
          const [a,b,c]=vertices[i];
          return total+c*Math.sin(camera.pitch)-(a*Math.sin(camera.yaw)+b*Math.cos(camera.yaw))*Math.cos(camera.pitch);
        },0)/face.length;
        patches.push({points:face.map(i=>screen[i]).join(' '),depth,mirror,k});
      }
      for(const [j,i] of face.entries()){
        const ends=[screen[i],screen[face[(j+1)%face.length]]].sort();
        edges.add('M'+ends.join('L'));
      }
    }
  }
  element(symbol,'path',{d:[...edges].join(''),fill:'none',stroke:'#90d2b8','stroke-width':.23});
  for(const f of patches.sort((a,b)=>a.depth-b.depth)){
    element(symbol,'polygon',{points:f.points,fill:f.mirror?'#e5fff9':['#99a595','#738575','#acb5a5','#859787','#a0af9c'][f.k],stroke:'#87a999','stroke-width':.13});
  }
  const corner=r.cell.map(c=>4*c);
  const x=Math.sin(camera.yaw)>=0?0:4,y=Math.cos(camera.yaw)>=0?0:4;
  for(const face of [[[0,0,4],[4,0,4],[4,4,4],[0,4,4]],[[x,0,0],[x,4,0],[x,4,4],[x,0,4]],[[0,y,0],[4,y,0],[4,y,4],[0,y,4]]]){
    const points=face.map(p=>relative(projection(p.map((n,i)=>n+corner[i]))).join(','));
    element(symbol,'polygon',{points:points.join(' '),fill:lightColor(r.delivered),'fill-opacity':.38,stroke:lightColor(r.delivered),'stroke-width':.45});
  }
  if(r.incoming)line(symbol,(lighting.rho?r.beam:r.pts.slice(0,2)).map(p=>relative(projection(p))),'#ffcf66',.48);
}
function tower(){
  const svg=by('tower');svg.replaceChildren();
  const bottom=levelOnly?(sets[group].level-1)*4:0,top=levelOnly?Math.min(100,bottom+4+sets[group].drop):100;
  for(let z=bottom;z<=top;z+=4)modelLine(svg,[[0,32,z],[0,0,z],[32,0,z],[32,32,z],[0,32,z]],'#5b786a',.7);
  for(let t=0;t<=32;t+=4){
    for(const [x,y] of [[t,0],[0,t],[32,t],[t,32]])modelLine(svg,[[x,y,bottom],[x,y,top]],'#496355',.6);
    modelLine(svg,[[t,0,top],[t,32,top]],'#698474',.7);
    modelLine(svg,[[0,t,top],[32,t,top]],'#698474',.7);
  }
  const routes=sets.flatMap((_,g)=>lanes.map(i=>({g,i})));
  routes.sort((a,b)=>Number(a.g===group&&a.i===lane)-Number(b.g===group&&b.i===lane));
  const defs=element(svg,'defs',{}),templates=new Map();
  const depth=({g,i})=>{
    const [a,b,c]=route(g,i).pts[3];
    return c*Math.sin(camera.pitch)-(a*Math.sin(camera.yaw)+b*Math.cos(camera.yaw))*Math.cos(camera.pitch);
  };
  const visible=routes.filter(p=>!levelOnly||p.g===group).map(p=>({...p,depth:depth(p)}));
  visible.sort((a,b)=>Number(a.g===group)-Number(b.g===group)||Number(a.i===lane&&a.g===group)-Number(b.i===lane&&b.g===group)||a.depth-b.depth);
  for(const {g,i} of visible){
    const r=route(g,i),selected=g===group&&i===lane;
    const key=[r.face,r.end,r.turn,r.drop,r.open,r.mirror,r.incoming].join('/');
    if(!templates.has(key)){
      const id='assembly-'+templates.size;templates.set(key,id);prismTemplate(defs,r,id);
    }
    const [x,y]=projection(r.world(0,r.z-.5));
    element(svg,'use',{href:'#'+templates.get(key),transform:'translate('+x+' '+y+')',opacity:selected?1:g===group?.73:.30,'data-pick':g+','+i});
  }
  for(const {g,i} of visible){
    if(g!==group&&fullMap)continue;
    const r=route(g,i),selected=g===group&&i===lane;
    if(selected&&r.incoming)modelLine(svg,lighting.rho?r.beam:r.pts.slice(0,2),gold,1.3);
    for(const point of [r.pts[0],r.pts[3]]){
      const [cx,cy]=projection(point);
      element(svg,'circle',{cx,cy,r:3.4,fill:'transparent','data-pick':g+','+i});
      element(svg,'circle',{cx,cy,r:selected?1.9:1,fill:point===r.pts[3]?lightColor(r.delivered):lightColor(r.incoming),'data-pick':g+','+i});
    }
  }
  for(const z of [bottom,top]){const [x,y]=projection([0,0,z]);label(svg,x-34,y,z+' m',10,'#d4e4d8');}
}
const name=r=>'Voxel_'+String(r.id).padStart(4,'0');
function render(){
  const r=route(group,lane);
  by('floorSelect').value=group;
  for(const i of lanes)by('receiver').options[i].textContent=name(route(group,i));
  by('receiver').value=lane;
  by('depth').max=Math.floor(r.end)-1;by('depth').value=r.turn;by('distance').textContent=(r.turn+.5)+' m from façade';
  by('mirror').checked=r.mirror;by('shaft').checked=r.open;
  by('location').textContent='Level '+r.level+' · column '+(r.cell[0]+1)+' · row '+(r.cell[1]+1)+' · '+(4*Math.min(r.cell[0],7-r.cell[0],r.cell[1],7-r.cell[1])+2)+' m from nearest façade to voxel centre';
  const reached=lanes.filter(i=>{const p=route(group,i);return p.open&&p.mirror;}).length;
  by('status').textContent=(r.open?(r.mirror?'Route reaches '+name(r)+'.':'Beam stops at the lower diagonal.'):'Beam stops at the closed shaft.')+' '+reached+' of '+lanes.length+' targets reached on this level.';
  by('quantity').textContent='Designed path '+(r.end+r.drop)+' m · '+(r.z+r.drop)+' m entry → '+r.z+' m receiver';
  const total=settings.flat().filter(s=>s.open!==false && s.mirror!==false).length;
  by('network').textContent=total+' / '+settings.flat().length+' receivers reached · '+sets.length+' target levels';
  let input=0,output=0,lit=0;
  const ductCells=new Set();
  for(const g of sets.keys())for(const i of lanes){
    const p=route(g,i);
    for(const [u,h] of routePrisms.cells(p)){
      const c=p.world(u+.5,p.z+h).map(Math.floor);
      if(c.every((v,j)=>Math.floor(v/4)===r.cell[j]))ductCells.add(c.join(','));
    }
    input+=p.incoming;output+=p.delivered;if(p.delivered>0)lit++;
  }
  by('homeVolume').textContent='Housing study · '+(64-ductCells.size)+' m³ outside the ducts in this 64 m³ voxel. '+ductCells.size+' m³ reserved for light routes. This is gross space before structure, services and access.';
  by('luxValue').textContent=fmt(lighting.lux)+' lx';
  by('rhoValue').textContent=Math.round(lighting.rho*100)+'%';
  by('lightSummary').textContent=fmt(lit)+' / '+settings.flat().length+' illuminated · '+fmt(input)+' lm entering · '+fmt(output)+' lm delivered';
  by('routeTitle').textContent='Voxel '+r.id+' · light path';
  by('patchLux').textContent=fmt(r.delivered)+' lx';
  by('reason').textContent=!r.incoming?(lighting.lux===0?'The opening receives zero light.':'This duct opens onto an unlit façade.'):
    !r.reflectance?'The first mirror returns no light.':!r.open?'Light reaches the upper mirror and stops at the closed shaft.':
    !r.mirror?'The lower mirror is off. Light stops before reaching this voxel.':'Two mirrors deliver light to a 1 m² patch inside this voxel.';
  by('inputFlux').textContent=fmt(r.incoming)+' lm';
  by('firstFlux').textContent=fmt(r.incoming*r.reflectance)+' lm';
  by('endFlux').textContent=fmt(r.delivered)+' lm';
  tower();routePrisms.show(r);
}
function button(parent,text,action){const b=document.createElement('button');b.textContent=text;b.onclick=action;by(parent).append(b);}
if(fullMap){
  by('summary').textContent='864 of 1,600 tower voxels have no face on the roof or an outer façade, assuming opaque ground. Each level below the roof has a 6 × 6 interior. Select a level and a voxel to trace its dedicated 1 m duct.';

  by('closeLevel').textContent='Close all 36 shafts on this level';
  by('openLevel').textContent='Open all 36';
  by('studyLink').href='?study=core';
  by('studyLink').textContent='Original 36-route study';
}
sets.forEach((s,i)=>by('floorSelect').add(new Option('Level '+s.level,i)));
by('floorSelect').onchange=e=>{group=Number(e.target.value);render();};
for(const i of lanes)by('receiver').add(new Option('',i));
by('receiver').onchange=e=>{lane=Number(e.target.value);render();};
for(const [id,open] of [['closeLevel',false],['openLevel',true]]){
  by(id).onclick=()=>{for(const state of settings[group])state.open=open;render();};
}
if(!fullMap){for(const face of ['Y min','Y max'])by('litFace').add(new Option(face,face));}
for(const id of ['litFace','lux','rho'])by(id).oninput=()=>{
  lighting.face=by('litFace').value;lighting.lux=Number(by('lux').value);lighting.rho=Number(by('rho').value)/100;
  render();
};
by('mirror').onchange=e=>{settings[group][lane].mirror=e.target.checked;render();};
by('shaft').onchange=e=>{settings[group][lane].open=e.target.checked;render();};
by('exportMap').onclick=()=>{
  const rows=[['target_voxel','level','column','row','entry_face','route_length_m','beam_reaches_target','entry_lm','delivered_lm','patch_lx','reflectance',
    ...['entry','upper_mirror','lower_mirror','receiver'].flatMap(point=>['x','y','z'].map(axis=>point+'_'+axis+'_m'))]];
  for(const [g] of sets.entries())for(const i of lanes){
    const r=route(g,i);
    rows.push([name(r),r.level,r.cell[0]+1,r.cell[1]+1,r.face,r.end+r.drop,r.open&&r.mirror,r.incoming,r.delivered,r.delivered,lighting.rho,...r.pts.flat()]);
  }
  const url=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}));
  const link=document.createElement('a');link.href=url;link.download='tower-daylight-'+(rows.length-1)+'-routes.csv';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function screenPoint(svg,e){
  return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
}
function changeZoom(factor,x=155,y=260){
  const next=Math.max(.15,Math.min(96,camera.zoom*factor)),ratio=next/camera.zoom;
  camera.panX=(x-155)*(1-ratio)+camera.panX*ratio;
  camera.panY=(y-260)*(1-ratio)+camera.panY*ratio;
  camera.zoom=next;tower();
}
for(const [id,value] of [['allPrisms',false],['levelPrisms',true]]){
  by(id).onclick=()=>{
    levelOnly=value;
    Object.assign(camera,initialCamera,{zoom:value?1.48:1});
    by('allPrisms').setAttribute('aria-pressed',!value);
    by('levelPrisms').setAttribute('aria-pressed',value);
    tower();
  };
}
by('zoomIn').onclick=()=>changeZoom(1.25);
by('zoomOut').onclick=()=>changeZoom(.8);
by('resetView').onclick=()=>{Object.assign(camera,initialCamera,{zoom:levelOnly?1.48:1});tower();};
const model=by('tower');
let orbit=null;
model.addEventListener('wheel',e=>{
  e.preventDefault();const p=screenPoint(model,e);
  changeZoom(Math.exp(-e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?520:1)*.0015),p.x,p.y);
},{passive:false});
model.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0)return;
  orbit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:camera.yaw,pitch:camera.pitch,pick:e.target.dataset.pick,moved:false};
  model.setPointerCapture(e.pointerId);
};
model.onpointermove=e=>{
  if(orbit?.id!==e.pointerId)return;
  const dx=e.clientX-orbit.x,dy=e.clientY-orbit.y;
  if(!orbit.moved && Math.hypot(dx,dy)<4)return;
  orbit.moved=true;camera.yaw=orbit.yaw-dx*.009;
  camera.pitch=Math.max(.04,Math.min(1.48,orbit.pitch+dy*.008));tower();
};
model.onpointerup=e=>{
  if(orbit?.id!==e.pointerId)return;
  if(!orbit.moved && orbit.pick){[group,lane]=orbit.pick.split(',').map(Number);render();}
  orbit=null;
};
model.onpointercancel=()=>{orbit=null;};
function setTurn(value){
  settings[group][lane].turn=Math.max(1,Math.min(Math.floor(route(group,lane).end)-1,Math.round(value)));render();
}
by('depth').oninput=e=>setTurn(Number(e.target.value));
render();
