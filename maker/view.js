import {splitBalcony} from './tower-features.js';
import * as T from '../tower_preview/vendor/three.module.js';
import {OrbitControls} from '../tower_preview/vendor/OrbitControls.js';
import {warp,hostPoint,anchor,spec} from './rules.js';

import {palette} from './surface-grid.js';
import {FoliageViews} from './foliage-view.js';
const V=T.Vector3, Z=new V(0,0,1);
function geom(points,colors){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  if(points.length%9===0)g.computeVertexNormals();g.computeBoundingSphere();return g;
}
export function architecture(data,twist){
  const receivers=[];
  const mass=[],supports=[],wire=[],removed=new Set(data.removed.map(v=>v.join(',')));
  const world=p=>warp(...p,twist);
  const tri=(dst,a,b,c)=>dst.push(...world(a),...world(b),...world(c));
  const quad=(dst,a,b,c,d)=>{tri(dst,a,b,c);tri(dst,a,c,d);};
  function receiver(kind,face,a,b,c){
    const v=[a,b,c].map(world);
    if(kind!=='Wall'&&((v[1][0]-v[0][0])*(v[2][1]-v[0][1])-(v[1][1]-v[0][1])*(v[2][0]-v[0][0]))<0)v.reverse();
    receivers.push([kind,face,...v]);
  }
  const edgesDrawn=new Set();
  const line=(a,b)=>{
    const start=a.join(','),end=b.join(','),key=start<end?start+'|'+end:end+'|'+start;
    if(edgesDrawn.has(key))return;
    edgesDrawn.add(key);wire.push(...world(a),...world(b));
  };
  const pt=(f,u,d,z)=>[[u,-d,z],[32+d,u,z],[32-u,32+d,z],[-d,32-u,z]][f];
  for(let k=0;k<25;k++)for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    if(removed.has([x,y,k].join(',')))continue;
    const z=k*4,ring=[[x*4,y*4],[(x+1)*4,y*4],[(x+1)*4,(y+1)*4],[x*4,(y+1)*4]];
    for(const [i,dx,dy] of [[0,0,-1],[1,1,0],[2,0,1],[3,-1,0]]){
      if(x+dx>=0&&x+dx<8&&y+dy>=0&&y+dy<8&&!removed.has([x+dx,y+dy,k].join(',')))continue;
      const a=ring[i],b=ring[(i+1)%4],step=twist?2:4;
      for(let h=z;h<z+4;h+=step){const p=[...a,h],q=[...b,h],r=[...b,h+step],s=[...a,h+step];quad(mass,p,q,r,s);receiver('Wall',i,p,q,r);receiver('Wall',i,p,r,s);line([...a,h],[...a,h+step]);}
      line([...a,z],[...b,z]);line([...a,z+4],[...b,z+4]);
    }
    for(const dk of [-1,1]){
      if(k+dk>=0&&k+dk<25&&!removed.has([x,y,k+dk].join(',')))continue;
      const r=(dk===1?ring:ring.slice().reverse()).map(v=>[...v,z+(dk===1?4:0)]);
      quad(mass,...r);
      if(dk===1){const margins=[y,7-x,7-y,x],face=margins.indexOf(Math.min(...margins));
        receiver('Roof / terrace',face,r[0],r[1],r[2]);receiver('Roof / terrace',face,r[0],r[2],r[3]);}
      for(let i=0;i<4;i++)line(r[i],r[(i+1)%4]);
    }
  }
  const groupDecks=new Set(),groupBeams=new Set(),tinted=[];
  for(const group of data.facadeGroups||[]){
    for(const i of group.decks)groupDecks.add(i);
    for(const i of group.beams)groupBeams.add(i);
  }
  for(const [deckIndex,[poly,z]] of data.decks.entries()){
    const begin=supports.length;
    const cx=poly.reduce((t,p)=>t+p[0],0)/poly.length,cy=poly.reduce((t,p)=>t+p[1],0)/poly.length;
    const edges=[cy,32-cx,32-cy,cx],face=edges.indexOf(Math.min(...edges));
    const pts=poly.map(([x,y])=>new T.Vector2(x,y));
    for(const t of T.ShapeUtils.triangulateShape(pts,[])){
      receiver('Platform',face,...t.map(i=>[...poly[i],z]));tri(supports,...t.map(i=>[...poly[i],z]));tri(supports,...t.slice().reverse().map(i=>[...poly[i],z-.2]));
    }
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length];
      quad(supports,[...a,z],[...b,z],[...b,z-.2],[...a,z-.2]);line([...a,z],[...b,z]);
    }
    if(groupDecks.has(deckIndex))tinted.push([begin,supports.length]);
  }
  function beam(a,b,width,frameFace=null){
    const p=new V(...a),q=new V(...b),v=q.clone().sub(p).normalize();
    const u=v.clone().cross(Math.abs(v.z)>.9?new V(0,1,0):Z).normalize().multiplyScalar(width/2);
    const t=v.clone().cross(u).normalize().multiplyScalar(width/2);
    const step=twist?Math.max(1,Math.ceil(Math.abs(a[2]-b[2])/2)):1;
    const ring=n=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>p.clone().lerp(q,n/step).addScaledVector(u,i).addScaledVector(t,j).toArray());
    let r=ring(0);quad(supports,...r);
    for(let n=1;n<=step;n++){
      const s=ring(n);for(let i=0;i<4;i++){
        const j=(i+1)%4;quad(supports,r[i],r[j],s[j],s[i]);
        if(frameFace!==null&&Math.abs(a[2]-b[2])<.001&&Math.min(r[i][2],r[j][2])>a[2]+.001){
          receiver('Platform',frameFace,r[i],r[j],s[j]);receiver('Platform',frameFace,r[i],s[j],s[i]);
        }
      }
      r=s;
    }
    quad(supports,...r);
  }
  for(const [i,[a,b,size,face]] of data.beams.entries()){
    const begin=supports.length;beam(a,b,size,face??null);
    if(groupBeams.has(i))tinted.push([begin,supports.length]);
  }
  for(const poly of data.guards)for(let i=1;i<poly.length;i++)beam(poly[i-1],poly[i],.035);
  const frameStart=supports.length;
  if(data.frame)for(const [f,u,d,z] of data.slots)for(const [a,b,w] of data.frame){
    const pos=v=>pt(f,u+v[0],d+v[1],z+v[2]);beam(pos(a),pos(b),w,f);
  }
  if(data.facadeGroups?.some(g=>g.frame)&&supports.length>frameStart)tinted.push([frameStart,supports.length]);
  let colours;
  if(tinted.length){
    colours=new Float32Array(supports.length).fill(1);
    const ink=new T.Color('#83ad91');
    for(const [lo,hi] of tinted)for(let i=lo;i<hi;i+=3){colours[i]=ink.r;colours[i+1]=ink.g;colours[i+2]=ink.b;}
  }
  const shell=new Float32Array(mass.length+supports.length);shell.set(mass);shell.set(supports,mass.length);
  return {receivers,mass:geom(mass),supports:geom(supports,colours),wire:geom(wire),shell};
}
const modelCache=new Map(),rawCache=new Map(),rawSizes=new Map();
const cacheBudget=96*1024*1024;
async function sourceModel(p,c){
  const file=`data/plant-meshes/${p.id}-0${c.stage+1}-${c.type==='Reference assembly'?'assembly':'plant'}.bin.gz`;
  if(!rawCache.has(file))rawCache.set(file,(async()=>{
    const r=await fetch(file);if(!r.ok)throw Error('Plant stage mesh is unavailable.');
    const packed=await r.arrayBuffer(),magic=new Uint8Array(packed,0,2);
    const b=magic[0]===31&&magic[1]===139?await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():packed;
    const head=new DataView(b),n=head.getUint32(0,true),ni=head.getUint32(4,true);
    if(b.byteLength!==8+n*15+ni*4||ni%3)throw Error('Incomplete plant mesh.');
    rawSizes.set(file,b.byteLength);
    let total=0;for(const bytes of rawSizes.values())total+=bytes;
    for(const [name,bytes] of rawSizes){
      if(total<=cacheBudget&&rawSizes.size<=12)break;
      total-=bytes;rawCache.delete(name);rawSizes.delete(name);
    }
    return {xyz:new Float32Array(b,8,n*3),idx:new Uint32Array(b,8+n*12,ni),rgb:new Uint8Array(b,8+n*12+ni*4,n*3)};
  })().catch(err=>{rawCache.delete(file);throw err;}));
  return rawCache.get(file);
}
export async function model(p,c,specimenOnly=false){
  if(specimenOnly)c={...c,type:"Specimen",size:1,height:0};
  const key=JSON.stringify(c);if(modelCache.has(key))return modelCache.get(key);
  const raw=await sourceModel(p,c),s=spec(p,c),xyz=[],rgb=[];
  let cx=0,cy=0,sx=1,sy=1,zAt=z=>z;
  if(s.ref){cx=(s.lo[0]+s.hi[0])/2;cy=(s.lo[1]+s.hi[1])/2;}
  else{
    const mins=[Infinity,Infinity,Infinity],maxs=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<raw.xyz.length;i+=3)for(let j=0;j<3;j++){mins[j]=Math.min(mins[j],raw.xyz[i+j]);maxs[j]=Math.max(maxs[j],raw.xyz[i+j]);}
    cx=(mins[0]+maxs[0])/2;cy=(mins[1]+maxs[1])/2;
    // Keep the registered Blender-stage envelope after browser mesh reduction.
    // A submerged root or a hanging shoot keeps its own side of the attachment plane.
    const [width,depth,low,high]=p.stages[c.stage].dims;
    sx=width/(maxs[0]-mins[0]);sy=depth/(maxs[1]-mins[1]);
    if(mins[2]<0&&maxs[2]>0&&low<0&&high>0){
      zAt=z=>z*(z<0?low/mins[2]:high/maxs[2]);
    }else{
      const scaleZ=(high-low)/(maxs[2]-mins[2]);zAt=z=>low+(z-mins[2])*scaleZ;
    }
  }
  const scale=s.ref?1:c.size,base=new Float32Array(raw.xyz.length);
  for(let i=0;i<raw.xyz.length;i+=3){
    base[i]=(raw.xyz[i]-cx)*sx*scale;base[i+1]=(raw.xyz[i+1]-cy)*sy*scale;base[i+2]=zAt(raw.xyz[i+2])*scale+(s.ref?0:c.height);
  }
  if(!s.ref&&!specimenOnly){
    const round=/pot|basket|basin/i.test(c.type),sides=round?32:4;
    const verts=(z,factor)=>Array.from({length:sides},(_,i)=>{
      if(!round)return [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([x,y])=>[x*c.width*factor,y*c.depth*factor,z])[i];
      const a=i*Math.PI*2/sides;return [Math.cos(a)*c.width*.5*factor,Math.sin(a)*c.depth*.5*factor,z];
    });
    const lower=verts(0,round?.79:1),upper=verts(c.height,1),soil=verts(c.height-.015,.94);
    const face=(a,b,z,col)=>{xyz.push(...a,...b,...z);rgb.push(...col,...col,...col);};
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides,clay=[.48,.36,.24],earth=[.14,.095,.055];
      face(lower[i],lower[j],upper[j],clay);face(lower[i],upper[j],upper[i],clay);
      face(upper[i],upper[j],soil[j],clay);face(upper[i],soil[j],soil[i],clay);
      face(soil[i],soil[j],[0,0,c.height-.015],earth);face(lower[j],lower[i],[0,0,0],clay);
    }
    function timber(x,y,z,w,d,h){
      const g=new T.BoxGeometry(w,d,h).toNonIndexed().translate(x,y,z),v=g.attributes.position.array;
      for(let i=0;i<v.length;i+=3){xyz.push(v[i],v[i+1],v[i+2]);rgb.push(.25,.18,.10);}g.dispose();
    }
    if(/wall|board/i.test(c.type))timber(0,c.depth*.47,c.height*.65,c.width,.04,c.height*1.3);
    if(/rail|hanging|basket/i.test(c.type)){
      for(const x of [-c.width*.28,c.width*.28])timber(x,c.depth*.42,c.height*.78,.025,.04,c.height*.48);
    }
    if(/trellis/i.test(c.type)){
      const pole=(x,z,w,h)=>timber(x,c.depth*.46,z,w,.045,h);
      const h=Math.max(.6,s.h-c.height);for(const x of [-c.width*.43,c.width*.43])pole(x,c.height+h/2,.045,h);
      for(let j=1;j<=3;j++)pole(0,c.height+h*j/3,c.width*.89,.035);
    }
  }
  const merged=(a,b)=>{if(!b.length)return a;const out=new Float32Array(a.length+b.length);out.set(a);out.set(b,a.length);return out;};
  const g=new T.BufferGeometry();
  let inks=raw.rgb;
  if(rgb.length){inks=new Uint8Array(raw.rgb.length+rgb.length);inks.set(raw.rgb);inks.set(Uint8Array.from(rgb,v=>Math.round(v*255)),raw.rgb.length);}
  g.setAttribute('position',new T.BufferAttribute(merged(base,xyz),3));g.setAttribute('color',new T.BufferAttribute(inks,3,true));
  let idx=raw.idx;
  if(xyz.length){idx=new Uint32Array(raw.idx.length+xyz.length/3);idx.set(raw.idx);for(let i=0;i<xyz.length/3;i++)idx[raw.idx.length+i]=base.length/3+i;}
  g.setIndex(new T.BufferAttribute(idx,1));g.computeVertexNormals();g.computeBoundingSphere();
  const bytes=Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,g.index.array.byteLength);
  const z0=zAt(0);
  const solarSource={id:Number(p.id.slice(4)),stage:c.stage+1,assembly:s.ref,indices:raw.idx.length,
    transform:[cx,cy,sx*scale,sy*scale,(z0-zAt(-1))*scale,(zAt(1)-z0)*scale,z0*scale+(s.ref?0:c.height)],
    holder:new Float32Array(xyz)};
  const result={g,key,s,bytes,solarSource};modelCache.set(key,result);
  let total=0;for(const entry of modelCache.values())total+=entry.bytes;
  for(const [name,entry] of modelCache){
    if(modelCache.size<=1||(modelCache.size<=16&&total<=cacheBudget))break;
    entry.g.dispose();modelCache.delete(name);total-=entry.bytes;
  }
  return result;
}
const surfaceMat=col=>new T.MeshStandardMaterial({color:col,roughness:.94,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
function disposeGroup(group){for(const m of [...group.children]){group.remove(m);if(!m.userData.shared)m.geometry?.dispose();if(m.isInstancedMesh)m.dispose();}}
export class TowerView{
  constructor(canvas,choose){
    this.canvas=canvas;this.scene=new T.Scene();this.scene.background=new T.Color('#e8eee7');
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    this.camera=new T.OrthographicCamera(-55,55,60,-60,.05,1200);this.camera.up.copy(Z);
    this.controls=new OrbitControls(this.camera,canvas);this.controls.enableDamping=false;
    this.controls.minZoom=.4;this.controls.maxZoom=55;this.controls.addEventListener('change',()=>{
      this.keepTowerInDepthRange();
      if(!this.adaptive){this.draw();return;}
      if(!this.plantFrame)this.plantFrame=requestAnimationFrame(()=>{this.plantFrame=0;this.refreshDetail();});
    });
    this.controls.addEventListener('end',()=>this.refreshDetail());
    this.shellGroup=new T.Group();this.green=new T.Group();this.markers=new T.Group();this.selection=new T.Group();
    this.scene.add(this.shellGroup,this.green,this.markers,this.selection);
    const sky=new T.HemisphereLight(0xffffff,0xc3c3c3,2.35);sky.position.copy(Z);this.scene.add(sky);
    const sun=new T.DirectionalLight(0xffffff,1.85);sun.position.set(-40,-50,130);this.scene.add(sun);
    const grid=new T.GridHelper(180,45,0xc6d0c2,0xd5dfd2);grid.rotation.x=Math.PI/2;grid.position.set(16,16,-.2);this.scene.add(grid);
    this.mats={mass:surfaceMat('#ffffff'),supports:surfaceMat('#ffffff'),wire:new T.LineBasicMaterial({color:'#929795',transparent:true,opacity:.52}),
      selected:new T.MeshBasicMaterial({color:'#ef8e36',side:T.DoubleSide,transparent:true,opacity:.58,depthWrite:false}),
      plant:new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1})};
    this.foliageViews=new FoliageViews(this.renderer,this.mats.plant,sky,sun);
    this.hit=new T.Raycaster();let down;
    canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
    canvas.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;
      const r=canvas.getBoundingClientRect();this.hit.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),this.camera);
      if(this.heat){
        const hit=this.hit.intersectObject(this.heat)[0];
        const solid=this.hit.intersectObjects([...this.shellGroup.children.filter(m=>m.isMesh),...this.green.children],false)[0];
        if(hit&&(!solid||hit.distance<=solid.distance+.05)){document.getElementById('status').textContent=this.heat.userData.read(hit.faceIndex);return;}
      }
      const obj=this.hit.intersectObjects(this.green.children,false)[0],surface=this.hit.intersectObjects(this.shellGroup.children.filter(m=>m.isMesh),false)[0];
      if(obj&&(!surface||obj.distance<=surface.distance+.1)){choose(obj.object.userData.hosts[obj.instanceId],obj.object.userData.ids[obj.instanceId]);return;}
      const pads=this.pick?this.hit.intersectObject(this.pick,false):[];
      const near=pads.find(h=>!surface||h.distance<surface.distance+.25);
      const pickAt=(id,point)=>{
        const h=this.hosts[id],middle=this.center(h),a=h.face*Math.PI/2+(this.twist?h.z*Math.PI/400:0);
        const x=point.x-middle.x,y=point.y-middle.y;
        choose(id,null,{u:x*Math.cos(a)+y*Math.sin(a),v:x*Math.sin(a)-y*Math.cos(a)});
      };
      if(near){pickAt(this.pick.userData.hosts[near.instanceId],near.point);return;}
      if(surface){let distance=Infinity,found;
        for(const h of this.hosts){const p=this.center(h),v=p.distanceTo(surface.point);if(v<distance){distance=v;found=h;}}
        if(found&&distance<6)pickAt(found.id,surface.point);
      }
    });
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas.parentElement);
    this.home();this.resize();
  }
  center(h){const p=hostPoint(h,this.twist);if(h.kind==='Wall')p[2]+=h.h/2;return new V(...p);}
  home(){this.camera.position.set(112,-144,115);this.controls.target.set(16,16,49);this.camera.zoom=1;this.camera.updateProjectionMatrix();this.controls.update();this.refreshDetail();this.draw();}
  focus(h){const c=this.center(h),a=h.face*Math.PI/2+(this.twist?h.z*Math.PI/400:0);
    this.controls.target.copy(c);this.camera.position.copy(c).add(new V(34*Math.sin(a+.28),-34*Math.cos(a+.28),15));this.camera.zoom=6;this.camera.updateProjectionMatrix();this.controls.update();this.refreshDetail();this.draw();}
  resize(){const {width:w,height:h}=this.canvas.parentElement.getBoundingClientRect();if(w<5||h<5)return;
    const half=Math.max(61,34*h/w);this.camera.top=half;this.camera.bottom=-half;this.camera.right=half*w/h;this.camera.left=-this.camera.right;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);this.refreshDetail();this.draw();}
  keepTowerInDepthRange(){
    if(!this.depthBounds)return;
    // An orthographic zoom changes scale independently of eye distance. Keep
    // the entire building in front of the eye when orbiting a façade bay.
    const camera=this.camera,back=new V(0,0,1).applyQuaternion(camera.quaternion);
    const depth=new V().subVectors(camera.position,this.depthBounds.center).dot(back);
    const retreat=Math.max(0,this.depthBounds.radius+3-depth);
    if(retreat)camera.position.addScaledVector(back,retreat);
    const far=Math.max(240,Math.ceil(depth+retreat+this.depthBounds.radius+150));
    if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix();}
    camera.updateMatrixWorld();
  }
  draw(){this.renderer.render(this.scene,this.camera);}
  setTowerColour(colour){
    this.mats.mass.color.set(colour);
    this.mats.supports.color.set(colour);
    this.draw();
  }
  load(data,hosts,twist){
    this.hosts=hosts;this.twist=twist;this.currentData=data;this.styleSignature=null;this.outlines=data.outlines||{};this.decks=data.decks;disposeGroup(this.shellGroup);
    const g=architecture(data,twist);this.shell=g.shell;this.receivers=g.receivers;this.clearSolar();
    this.buildingBounds=g.mass.boundingSphere.clone();
    if(g.supports.attributes.position.count)this.buildingBounds.union(g.supports.boundingSphere);
    this.depthBounds=this.buildingBounds.clone();
    this.removedVoxels=new Set(data.removed.map(cell=>cell.join(',')));
    this.keepTowerInDepthRange();
    this.mats.supports.vertexColors=!!g.supports.getAttribute('color');this.mats.supports.needsUpdate=true;
    this.shellGroup.add(new T.Mesh(g.mass,this.mats.mass),new T.Mesh(g.supports,this.mats.supports),new T.LineSegments(g.wire,this.mats.wire));
    this.draw();
  }
  colourBalconies(order,enabled){
    const data=this.currentData;if(!data)return;
    const signature=order.join(',');
    if(this.styleSignature!==signature){
      this.styleSignature=signature;
      if(!this.styleLayer){this.styleLayer=new T.Group();this.scene.add(this.styleLayer);}
      disposeGroup(this.styleLayer);
      if(!this.styleMaterial)this.styleMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
      const vertices=[],rgb=[],inks=['#519a7f','#dbaa69','#8999a3'].map(c=>new T.Color(c));
      for(const part of data.featureParts||[]){
        if(part.slot!=='deck'||!order.length)continue;
        const [poly,z]=data.decks[part.deckStart],joined=part.id.startsWith('hybrid-');
        const ids=joined?part.id.split('-').slice(1):[part.id],pieces=joined?splitBalcony(poly,part):[poly];
        pieces.forEach((points,i)=>{
          const index=order.indexOf(ids[i]),ink=inks[index<0?2:index];
          for(const t of T.ShapeUtils.triangulateShape(points.map(p=>new T.Vector2(...p)),[]))for(const j of t){
            vertices.push(...warp(...points[j],z+.012,this.twist));rgb.push(ink.r,ink.g,ink.b);
          }
        });
      }
      if(vertices.length)this.styleLayer.add(new T.Mesh(geom(vertices,rgb),this.styleMaterial));
    }
    this.styleEnabled=enabled;this.styleLayer.visible=enabled&&!this.heat;this.draw();
  }
  clearSolar(){
    if(this.styleLayer)this.styleLayer.visible=!!this.styleEnabled;
    if(this.heat){this.scene.remove(this.heat);this.heat.geometry.dispose();this.heat.material.dispose();this.heat=null;}
  }
  solarMap(grid,values,lo,hi,format){
    this.clearSolar();
    const positions=grid.triangles.slice(),colors=new Float32Array(positions.length);
    const ramp=palette.map(hex=>new T.Color(hex)),ink=new T.Color();
    values.forEach((v,i)=>{
      const t=hi===lo?0:Math.min(1,Math.max(0,(v-lo)/(hi-lo)))*(ramp.length-1);
      ink.lerpColors(ramp[Math.floor(t)],ramp[Math.ceil(t)],t%1);
      for(let j=0;j<3;j++)for(let k=0;k<3;k++){
        const at=9*i+3*j+k;positions[at]+=.015*grid.points[i][3+k];colors[at]=[ink.r,ink.g,ink.b][k];
      }
    });
    this.heat=new T.Mesh(geom(positions,colors),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
    this.heat.userData.read=i=>grid.kinds[i]+' · cell '+(i+1)+' · '+format(values[i]);
    this.scene.add(this.heat);this.draw();
  }
  pads(eligible,selected,regionValues=null,highlightMatches=false){
    disposeGroup(this.markers);disposeGroup(this.selection);
    const arr=regionValues?this.hosts.filter(h=>regionValues.has(h.id)):eligible.slice();if(selected&&!arr.includes(selected))arr.push(selected);
    const mat=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,transparent:true,opacity:.49,depthWrite:false});
    this.padMat?.dispose();this.padMat=mat;
    const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,arr.length);mesh.userData.hosts=arr.map(h=>h.id);
    const obj=new T.Object3D();
    arr.forEach((h,i)=>{
      const a=h.face*Math.PI/2+(this.twist?h.z*Math.PI/400:0),wall=h.kind==='Wall',p=this.center(h);
      if(wall){p.x+=Math.sin(a)*.09;p.y-=Math.cos(a)*.09;}else p.z+=.10;
      obj.position.copy(p);obj.rotation.set(0,0,a);if(wall)obj.rotateX(Math.PI/2);
      obj.scale.set(h.w*.93,(wall?h.h:h.d)*.88,1);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
      const val=regionValues?.get(h.id);
      mesh.setColorAt(i,new T.Color(selected===h?'#ef8e36':val===undefined?'#488a59':val>.5?'#f8c340':'#38739c'));
    });
    mesh.computeBoundingSphere();this.pick=mesh;this.markers.add(mesh);
    // Keep every bay pickable even when its colour overlay is switched off.
    mesh.visible=highlightMatches||regionValues!==null;
    const outline=selected&&this.outlines[selected.id];
    if(outline){
      const [points,z]=this.decks[outline.deck],poly=points.map(p=>new T.Vector2(...p));
      const vertices=T.ShapeUtils.triangulateShape(poly,[]).flatMap(t=>t.flatMap(i=>warp(...points[i],z+.045,this.twist)));
      this.selection.add(new T.Mesh(geom(vertices),this.mats.selected));
      if(mesh.visible){obj.scale.set(0,0,0);obj.updateMatrix();mesh.setMatrixAt(arr.indexOf(selected),obj.matrix);}
    }else if(!mesh.visible&&selected){
      const marker=new T.Mesh(mesh.geometry,this.mats.selected);
      marker.userData.shared=true;
      mesh.getMatrixAt(arr.indexOf(selected),marker.matrix);
      marker.matrixAutoUpdate=false;this.selection.add(marker);
    }
    this.draw();
  }
  async placements(items,plants,version){
    this.version=version;
    const models=new Map();
    for(const item of items){const key=JSON.stringify(item.config);if(!models.has(key))models.set(key,await model(plants.get(item.config.plant),item.config));}
    if(version!==this.version)return null;
    const records=[];
    for(const it of items){
      const key=JSON.stringify(it.config),m=models.get(key),h=this.hosts[it.host];if(!h)continue;
      const location=anchor(h,m.s,this.twist,it.u,it.v);
      const matrix=new T.Matrix4().makeRotationZ(location.a).setPosition(...location.p);
      const bounds=m.g.boundingSphere.clone().applyMatrix4(matrix);
      const record={...location,matrix,bounds,key,host:h.id,id:it.id,probe:[location.p[0],location.p[1],location.p[2]+m.s.h+.04]};
      records.push(record);
    }
    if(version!==this.version)return;
    this.adaptive=records.length>32||records.reduce((n,r)=>n+models.get(r.key).g.index.count,0)>24000000;
    this.depthBounds=this.buildingBounds.clone();
    for(const r of records)this.depthBounds.union(r.bounds);
    this.keepTowerInDepthRange();
    this.models=models;this.records=records;this.renderPlants();return records;
  }
  refreshDetail(){if(this.adaptive)this.renderPlants();}
  renderPlants(){
    disposeGroup(this.green);
    const dense=this.adaptive,camera=this.camera;
    camera.updateMatrixWorld();
    const clip=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const frustum=new T.Frustum().setFromProjectionMatrix(clip);
    const pixelsPerMetre=this.canvas.height*camera.zoom/(camera.top-camera.bottom);
    const eye=new V(0,0,1).applyQuaternion(camera.quaternion),groups=new Map();
    this.foliageViews.begin();
    const visible=dense?this.records.filter(r=>frustum.intersectsSphere(r.bounds)):this.records;
    const closeCounts=new Map();
    for(const r of visible)if(r.bounds.radius*2*pixelsPerMetre>=72)closeCounts.set(r.key,(closeCounts.get(r.key)||0)+1);
    for(const r of visible){
      const model=this.models.get(r.key);
      const pixels=r.bounds.radius*2*pixelsPerMetre;
      const manyFaces=(closeCounts.get(r.key)||0)*model.g.index.count/3>8000000;
      const distant=dense&&(pixels<72||(pixels<700&&manyFaces));
      const form=distant?this.foliageViews.get(model,r.a,eye,camera,pixels):model;
      if(!groups.has(form))groups.set(form,[]);
      groups.get(form).push(r);
    }
    const temp=new T.Object3D();
    for(const [form,list] of groups){
      const distant=!!form.target;
      if(distant)list.sort((a,b)=>a.bounds.center.dot(eye)-b.bounds.center.dot(eye));
      const mesh=new T.InstancedMesh(distant?this.foliageViews.plane:form.g,distant?form.material:this.mats.plant,list.length);
      mesh.userData={shared:true,hosts:list.map(i=>i.host),ids:list.map(i=>i.id)};
      list.forEach((r,i)=>{
        if(!distant){mesh.setMatrixAt(i,r.matrix);return;}
        temp.position.copy(r.bounds.center);temp.quaternion.copy(camera.quaternion);temp.scale.setScalar(form.diameter);
        temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);
      });
      if(distant){
        // Picking and sensor inspection still intersect the plant's actual leaves.
        const picker=new T.Mesh(this.models.get(list[0].key).g,this.mats.plant);
        mesh.raycast=(ray,hits)=>list.forEach((r,i)=>{
          if(!ray.ray.intersectsSphere(r.bounds))return;
          picker.matrixWorld.copy(r.matrix);
          const exact=[];picker.raycast(ray,exact);
          for(const hit of exact){hit.instanceId=i;hit.object=mesh;hits.push(hit);}
        });
      }
      mesh.computeBoundingSphere();this.green.add(mesh);
    }
    this.foliageViews.end();
    this.draw();
  }
}
export function solarTriangles(m){
  const pos=m.g.attributes.position.array,indices=m.g.index.array,tri=new Float32Array(indices.length*3);
  for(let i=0;i<indices.length;i++){const j=indices[i]*3;tri[i*3]=pos[j];tri[i*3+1]=pos[j+1];tri[i*3+2]=pos[j+2];}
  return tri;
}
export function solarGeometry(m){
  return solarTriangles(m);
}
export class PlantInspection{
  constructor(canvas){
    this.canvas=canvas;this.renderer=new T.WebGLRenderer({canvas,antialias:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    this.scene=new T.Scene();this.scene.background=new T.Color('#f2f3ec');
    this.scene.add(new T.HemisphereLight(0xffffff,0xb2ada2,1.8));
    const sun=new T.DirectionalLight(0xfff9eb,2);sun.position.set(4,-5,7);this.scene.add(sun);
    this.mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.88});
    this.cam=new T.PerspectiveCamera(34,1,.01,1000);this.cam.up.copy(Z);this.controls=new OrbitControls(this.cam,canvas);
    this.controls.addEventListener('change',()=>this.renderer.render(this.scene,this.cam));
  }
  async display(p,c,withHolder){
    const token=this.token=Symbol();const m=await model(p,{...c,type:'Reference assembly',size:1},!withHolder);
    if(this.token!==token)return;
    if(this.mesh)this.scene.remove(this.mesh);this.mesh=new T.Mesh(m.g,this.mat);this.scene.add(this.mesh);
    const {width,height}=this.canvas.parentElement.getBoundingClientRect(),ball=m.g.boundingSphere;
    this.renderer.setSize(width,height,false);this.cam.aspect=width/height;
    const direction=new V(1,-2,.85).normalize(),right=new V().crossVectors(Z,direction).normalize(),up=new V().crossVectors(direction,right);
    const tanY=Math.tan(17*Math.PI/180),tanX=tanY*this.cam.aspect,vertex=new V(),position=m.g.getAttribute('position');
    let distance=ball.radius*.25;
    for(let i=0;i<position.count;i++){
      vertex.fromBufferAttribute(position,i).sub(ball.center);
      const frame=Math.max(Math.abs(vertex.dot(right))/tanX,Math.abs(vertex.dot(up))/tanY);
      distance=Math.max(distance,vertex.dot(direction)+frame*1.12);
    }
    this.cam.near=Math.max(.001,distance/1500);this.cam.far=distance*12;this.cam.updateProjectionMatrix();
    this.controls.target.copy(ball.center);this.cam.position.copy(ball.center).addScaledVector(direction,distance);
    this.controls.minDistance=ball.radius*.14;this.controls.maxDistance=distance*4;
    this.controls.update();this.renderer.render(this.scene,this.cam);
    m.g.computeBoundingBox();return m.g.boundingBox.getSize(new V());
  }
}
