'use strict';
const routePrisms=(()=>{
  const get=id=>document.getElementById(id),svg=get('prismModel');
  const topology=[[0,1,2],[3,4,5],[0,1,4,3],[1,2,5,4],[2,0,3,5]];
  let view='route',separate=false,yaw=.46,pitch=.31,drag=null,current;
  function cells(r){
    const result=[];
    for(let x=0;x<=r.turn;x++)result.push([x,r.drop,x===r.turn?'upper':'open']);
    for(let z=r.drop-1;z>0;z--)result.push([r.turn,z,r.open?'open':'blocked']);
    for(let x=r.turn;x<=Math.floor(r.end);x++)result.push([x,0,x===r.turn?'lower':'open']);
    return result;
  }
  function solid(x,z,upper,spread){
    const triangle=upper?[[0,1],[1,1],[1,0]]:[[0,0],[0,1],[1,0]];
    const offset=spread?(upper ? .20 : -.20):0;
    const spacing=spread?1.5:1;
    return [0,1].flatMap(y=>triangle.map(([u,h])=>[x*spacing+u+offset,y,z*spacing+h+offset]));
  }
  function node(tag,attrs,text){
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    if(text)n.textContent=text;svg.append(n);return n;
  }
  const coords=points=>points.map(p=>p.slice(0,2).join(',')).join(' ');
  function draw(){
    if(!current)return;
    const r=current,detail=view==='bend';

    for(const b of document.querySelectorAll('[data-prism-view]'))b.setAttribute('aria-pressed',b.dataset.prismView===view);
    get('separatePrisms').setAttribute('aria-pressed',separate);

    const faces=[],verts=[];
    const project=([x,y,z])=>{
      const across=x*Math.cos(yaw)-y*Math.sin(yaw),depth=x*Math.sin(yaw)+y*Math.cos(yaw);
      return [across,-z*Math.cos(pitch)-depth*Math.sin(pitch),z*Math.sin(pitch)-depth*Math.cos(pitch)];
    };
    for(const [x,z,type] of detail?[[r.turn,r.drop,'upper']]:cells(r)){
      for(const upper of [false,true]){
        const points=solid(x,z,upper,separate).map(project);
        verts.push(...points);
        const closed=type==='blocked'||type===(upper?'upper':'lower');
        for(const [k,indices] of topology.entries()){
          const face=indices.map(i=>points[i]);
          const mirror=closed && ((upper&&type==='upper'&&k===4)||(!upper&&type==='lower'&&k===3&&r.mirror));
          faces.push({face,closed,mirror,k,depth:face.reduce((n,p)=>n+p[2],0)/face.length});
        }
      }
    }
    const xs=verts.map(p=>p[0]),ys=verts.map(p=>p[1]);
    const xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
    const scale=Math.min(545/Math.max(xmax-xmin,.5),219/Math.max(ymax-ymin,.5));
    const screen=p=>[320+(p[0]-(xmin+xmax)/2)*scale,146+(p[1]-(ymin+ymax)/2)*scale];
    svg.replaceChildren();
    faces.sort((a,b)=>a.depth-b.depth || Number(a.mirror)-Number(b.mirror));
    for(const f of faces){
      node('polygon',{points:coords(f.face.map(screen)),fill:f.mirror?'#dbefef':f.closed?['#9ca795','#6f7f70','#96a493','#66796e','#acb8ab'][f.k]:'#86e5c6',
        'fill-opacity':f.closed?1:.045,stroke:f.mirror?'#fff':f.closed?'#51665b':'#7dc1a8','stroke-opacity':f.closed?1:.6,'stroke-width':f.mirror?2:1});
    }
    if(!separate && r.incoming>0){
      // Equal-area samples across the 1 m² aperture reflect from the same two planes.
      for(let row=0;row<5;row++)for(let col=0;col<5;col++){
        const offset=(row+.5)/5,y=(col+.5)/5,x=r.turn+1-offset;
        const beam=[[detail?r.turn:0,y,r.drop+offset],[x,y,r.drop+offset]];
        if(r.reflectance>0){
          beam.push([x,y,detail||!r.open?r.drop:offset]);
          if(!detail&&r.open&&r.mirror)beam.push([r.end,y,offset]);
        }
        for(let j=1;j<beam.length;j++){
          const strength=r.incoming*r.reflectance**(j-1)/20000;
          node('polyline',{points:coords(beam.slice(j-1,j+1).map(project).map(screen)),fill:'none',stroke:'#ffcf67','stroke-width':1.35,opacity:.12+.88*Math.sqrt(strength)});
        }
      }
    }
    const caption=detail?'Upper bend · one open half + one closed half · 1 m³':(faces.length/5)+' triangular prisms · façade to '+('Voxel_'+String(r.id).padStart(4,'0'));
    node('text',{x:14,y:285,fill:'#ddede4','font-size':13},caption+(separate?' · exploded view':''));
  }
  for(const b of document.querySelectorAll('[data-prism-view]'))b.onclick=()=>{view=b.dataset.prismView;draw();};
  get('separatePrisms').onclick=()=>{separate=!separate;draw();};
  get('resetPrism').onclick=()=>{yaw=.46;pitch=.31;draw();};
  svg.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};svg.setPointerCapture(e.pointerId);};
  svg.onpointermove=e=>{if(drag?.id!==e.pointerId)return;yaw=drag.yaw+(e.clientX-drag.x)*.012;pitch=Math.max(-1.4,Math.min(1.4,drag.pitch+(e.clientY-drag.y)*.008));draw();};
  svg.onpointerup=svg.onpointercancel=()=>{drag=null;};
  return {cells,solid,topology,show(r){current=r;draw();}};
})();
