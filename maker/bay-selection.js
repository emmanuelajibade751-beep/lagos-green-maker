import {Vector3,BufferGeometry,Float32BufferAttribute,MeshBasicMaterial,Mesh,DoubleSide} from '../tower_preview/vendor/three.module.js';
import {warp} from './rules.js';

export function facadePoint(face,u,depth,z){
  return [[u,-depth,z],[32+depth,u,z],[32-u,32+depth,z],[-depth,32-u,z]][face];
}
export function bayId(host){
  const u=[host.x,host.y,32-host.x,32-host.y][host.face];
  const column=Math.min(7,Math.max(0,Math.floor(u/4)));
  return host.face*200+Math.min(24,Math.max(0,Math.floor(host.z/4)))*8+column;
}
const inside=(p,b)=>p.x>=b.l&&p.x<=b.r&&p.y>=b.t&&p.y<=b.b;
function inPolygon(p,poly){
  let yes=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes;
  }
  return yes;
}
function crosses(a,c,b){
  let lo=0,hi=1;
  for(const [start,end,min,max] of [[a.x,c.x,b.l,b.r],[a.y,c.y,b.t,b.b]]){
    const step=end-start;
    if(!step){if(start<min||start>max)return false;continue;}
    const t=(min-start)/step,u=(max-start)/step;
    lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
  }
  return hi>=lo;
}
export function boxSelect(polygons,start,end){
  const b={l:Math.min(start.x,end.x),r:Math.max(start.x,end.x),t:Math.min(start.y,end.y),b:Math.max(start.y,end.y)};
  if(Math.hypot(end.x-start.x,end.y-start.y)<4){
    const first=polygons.filter(p=>inPolygon(end,p.points)).sort((a,c)=>a.depth-c.depth)[0];
    return first?[first.id]:[];
  }
  return polygons.filter(({points})=>end.x>=start.x?points.every(p=>inside(p,b)):
    points.some((p,i)=>crosses(p,points[(i+1)%points.length],b))||inPolygon({x:b.l,y:b.t},points)).map(p=>p.id);
}
export function baySelection(view,changed){
  const canvas=document.getElementById('bayOverlay'),pen=canvas.getContext('2d');
  const button=document.getElementById('selectBays'),mode=document.getElementById('selectionOp');
  let working=false,selected=new Set(),polys=[],start,end;
  // Use the same 2 m vertical subdivisions as the twisted wall mesh.
  const available=(face,col,floor)=>{
    const xy=[[col,0],[7,col],[7-col,7],[0,7-col]][face];
    return !view.removedVoxels?.has([xy[0],xy[1],floor].join(','));
  };
  const point3=(face,col,floor)=>warp(...facadePoint(face,4*col,.025,4*floor),view.twist);
  const tint=new Mesh(new BufferGeometry(),new MeshBasicMaterial({color:0x207ab6,transparent:true,opacity:.48,
    side:DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  view.scene.add(tint);
  let suggested=[];
  function tintSelection(){
    const vertices=[];
    for(const id of working?selected:suggested){
      const face=Math.floor(id/200),col=id%8,floor=Math.floor(id%200/8);
      const step=view.twist ? 0.5 : 1;
      for(let k=floor;k<floor+1;k+=step){
        const a=point3(face,col,k),b=point3(face,col+1,k),c=point3(face,col+1,k+step),d=point3(face,col,k+step);
        vertices.push(...a,...b,...c,...a,...c,...d);
      }
    }
    tint.geometry.dispose();tint.geometry=new BufferGeometry();
    tint.geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
    tint.visible=!!vertices.length;view.draw();
  }
  function draw(){
    if(!working)return;
    const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
    if(w<1||h<1)return;
    const scale=Math.min(devicePixelRatio,2);
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    pen.setTransform(scale,0,0,scale,0,0);polys=[];
    for(let face=0;face<4;face++)for(let floor=0;floor<25;floor++)for(let col=0;col<8;col++){
      if(!available(face,col,floor))continue;
      const corners=[[col,floor],[col+1,floor]];
      if(view.twist)corners.push([col+1,floor+.5]);
      corners.push([col+1,floor+1],[col,floor+1]);
      if(view.twist)corners.push([col,floor+.5]);
      const points=corners.map(([u,z])=>{
        const v=new Vector3(...point3(face,u,z)).project(view.camera);
        return {x:(1+v.x)*w/2,y:(1-v.y)*h/2,z:v.z};
      });
      const a=points[0],b=points[1],c=points[2];
      if((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)>=0)continue;
      const id=face*200+floor*8+col;
      polys.push({id,points,depth:points.reduce((t,p)=>t+p.z,0)/points.length});
    }
    if(start&&end){
      const crossing=end.x<start.x;
      pen.fillStyle=crossing?'#28b77233':'#278ed633';pen.strokeStyle=crossing?'#148a4c':'#1667b4';
      pen.setLineDash(crossing?[5,3]:[]);pen.lineWidth=1.6;
      const args=[start.x,start.y,end.x-start.x,end.y-start.y];pen.fillRect(...args);pen.strokeRect(...args);pen.setLineDash([]);
    }
  }
  function notify(touched=null){document.getElementById('pickedCount').textContent=selected.size+' bays selected';changed(selected,touched);tintSelection();draw();}
  function enable(on){
    working=on;start=null;end=null;canvas.hidden=!on;mode.hidden=!on;
    button.setAttribute('aria-pressed',String(on));button.textContent=on?'Orbit tower':'Select bays';
    document.getElementById('boxHelp').hidden=!on;tintSelection();draw();
  }
  const point=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
  canvas.onpointerdown=e=>{if(e.button!==0||!e.isPrimary)return;start=end=point(e);canvas.setPointerCapture(e.pointerId);draw();};
  canvas.onpointermove=e=>{if(start){end=point(e);draw();}};
  canvas.onpointercancel=()=>{start=end=null;draw();};
  canvas.onpointerup=e=>{
    if(!start)return;
    const hits=boxSelect(polys,start,point(e));
    const op=e.altKey?'remove':e.shiftKey?'add':mode.value;
    if(op==='replace')selected=new Set();
    for(const id of hits)op==='remove'?selected.delete(id):selected.add(id);
    start=end=null;notify(hits.filter(id=>selected.has(id)).at(-1));
  };
  new ResizeObserver(draw).observe(canvas.parentElement);view.controls.addEventListener('change',draw);
  button.onclick=()=>enable(!working);document.getElementById('clearBays').onclick=()=>{selected.clear();notify();};
  function hitAt(clientX,clientY){
    const rect=view.canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return null;
    view.hit.setFromCamera({x:2*(clientX-rect.left)/rect.width-1,y:1-2*(clientY-rect.top)/rect.height},view.camera);
    const hit=view.hit.intersectObjects(view.shellGroup.children.filter(o=>o.isMesh),false)[0];
    if(!hit)return null;
    const {x,y,z}=hit.point,theta=view.twist?-Math.PI*z/400:0;
    const px=16+(x-16)*Math.cos(theta)-(y-16)*Math.sin(theta),py=16+(x-16)*Math.sin(theta)+(y-16)*Math.cos(theta);
    const edges=[py,32-px,32-py,px],face=edges.indexOf(Math.min(...edges));
    return bayId({x:px,y:py,z:Math.max(0,Math.min(99.999,z)),face});
  }
  return {enable,hitAt,hint(ids){suggested=ids;tintSelection();},values:()=>[...selected],restore(ids){
    selected=new Set((ids||[]).filter(id=>Number.isInteger(id)&&id>=0&&id<800&&available(Math.floor(id/200),id%8,Math.floor(id%200/8))));
    notify();
  },draw};
}
