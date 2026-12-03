import * as T from '../tower_preview/vendor/three.module.js';
import {warp} from './rules.js';

function corners(site,twist){
  if(site.style&&site.polygon){
    const c=[1,0,-1,0][site.face],s=[0,1,0,-1][site.face];
    const vertices=site.polygon.map(([u,v])=>warp(c*u+s*v,s*u-c*v,site.z+.045,twist));
    return T.ShapeUtils.triangulateShape(site.polygon.map(p=>new T.Vector2(...p)),[]).map(t=>t.map(i=>vertices[i]));
  }
  // The receiving patch, including recessed courts, is drawn at its model coordinates.
  const points=[];
  for(const {h} of site.members){
    const c=[1,0,-1,0][h.face],s=[0,1,0,-1][h.face],wall=h.kind==='Wall';
    const at=(u,v)=>warp(h.x+c*u+s*(wall?.04:v),h.y+s*u-c*(wall?.04:v),h.z+(wall?v:.045),twist);
    const y0=wall?0:-h.d/2,y1=wall?h.h:h.d/2;
    points.push([at(-h.w/2,y0),at(h.w/2,y0),at(h.w/2,y1),at(-h.w/2,y1)]);
  }
  return points;
}
export function editTargets({view,sites,selected,onChange,onDone,pilotMode=false,probeOnly=false}){
  const windowEl=document.getElementById('towerWindow'),viewport=document.getElementById('viewport');
  if(!probeOnly)windowEl.classList.add('pilot-picking');
  const bar=document.createElement('div');bar.className='pilot-pickbar';
  const prompt=document.createElement('strong');prompt.textContent=pilotMode?'Pick one pilot surface':'Highlight planting surfaces';
  const ops=document.createElement('select');ops.ariaLabel='How to change the selection';
  for(const [id,title] of [['add','Add to selection'],['remove','Subtract'],['replace','Replace']])ops.add(new Option(title,id));
  const clear=document.createElement('button');clear.textContent='Clear';
  const orbit=document.createElement('button');orbit.textContent='Orbit';
  const done=document.createElement('button');done.textContent='Use selection';done.className='pick-done';
  const help=document.createElement('span');help.textContent=pilotMode?'Click the receiving surface.':'Click, or drag → inside (blue) / ← touching (green).';
  const count=document.createElement('output');
  bar.append(prompt,help);if(!pilotMode)bar.append(ops,clear,count);bar.append(orbit,done);
  if(!probeOnly)viewport.before(bar);
  const overlay=document.createElement('canvas');overlay.className='support-brush';overlay.ariaLabel='Select planting surfaces';if(!probeOnly)viewport.append(overlay);
  const ctx=overlay.getContext('2d'),rect=()=>probeOnly?view.canvas.getBoundingClientRect():overlay.getBoundingClientRect();
  const idScene=new T.Scene(),geoms=[],meshes=[],parts=[],map=new Map(sites.map(s=>[s.id,s]));
  const depth=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:2});
  for(const obj of view.shellGroup.children.filter(o=>o.isMesh)){
    const clone=new T.Mesh(obj.geometry,depth);clone.renderOrder=-2;idScene.add(clone);
  }
  const pos=[],inks=[],display=[];
  for(const [i,site] of sites.entries()){
    const color=i+1,coords=corners(site,view.twist),start=pos.length;
    for(const poly of coords)for(const p of poly.length===3?poly:[poly[0],poly[1],poly[2],poly[0],poly[2],poly[3]]){
      pos.push(...p);inks.push((color&255)/255,((color>>8)&255)/255,((color>>16)&255)/255);
      display.push(0,0,0,0);
    }
    parts.push({site,start:start/3,end:pos.length/3,coords});
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(inks,3));
  const ids=new T.ShaderMaterial({vertexColors:true,side:T.DoubleSide,vertexShader:'varying vec3 id; void main(){id=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 id;void main(){gl_FragColor=vec4(id,1.);}'});
  idScene.add(new T.Mesh(geo,ids));geoms.push(geo);
  const surface=new T.BufferGeometry();surface.setAttribute('position',geo.attributes.position.clone());surface.setAttribute('color',new T.Float32BufferAttribute(display,4));
  const shade=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const mask=new T.Mesh(surface,shade);view.scene.add(mask);geoms.push(surface);meshes.push(depth,ids,shade);
  const chosen=new Set([...selected].filter(id=>map.has(id)));
  const target=new T.WebGLRenderTarget(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  let start=null,end=null,moving=false,closed=false;
  function paint(){
    for(const part of parts){
      const on=chosen.has(part.site.id);
      for(let i=part.start;i<part.end;i++)surface.attributes.color.setXYZW(i,on?.04:.17,on?.36:.68,on?.67:.36,on?.9:.35);
    }
    surface.attributes.color.needsUpdate=true;count.textContent=chosen.size+' selected';view.draw();
  }
  function windowBox(){
    const b=rect();overlay.width=Math.round(b.width);overlay.height=Math.round(b.height);
    if(!start||!end)return;
    const crossing=end.x<start.x;ctx.fillStyle=crossing?'#208f4b39':'#2277b33b';ctx.strokeStyle=crossing?'#137641':'#1f66a1';
    ctx.setLineDash(crossing?[5,3]:[]);ctx.fillRect(start.x,start.y,end.x-start.x,end.y-start.y);ctx.strokeRect(start.x,start.y,end.x-start.x,end.y-start.y);
  }
  function hits(a,b){
    const w=overlay.width,h=overlay.height;
    if(!w||!h)return [];
    const pixel=(n,max)=>Math.max(0,Math.min(max-1,Math.floor(n)));
    const single=Math.hypot(a.x-b.x,a.y-b.y)<4;
    const left=pixel(single?b.x:Math.min(a.x,b.x),w),right=pixel(single?b.x:Math.max(a.x,b.x),w);
    const top=pixel(single?b.y:Math.min(a.y,b.y),h),bottom=pixel(single?b.y:Math.max(a.y,b.y),h);
    target.setSize(w,h);const renderer=view.renderer,prev=renderer.getRenderTarget(),oldColor=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
    const rw=right-left+1,rh=bottom-top+1,pixels=new Uint8Array(rw*rh*4);
    try{
      renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();renderer.render(idScene,view.camera);
      renderer.readRenderTargetPixels(target,left,h-bottom-1,rw,rh,pixels);
    }finally{renderer.setRenderTarget(prev);renderer.setClearColor(oldColor,alpha);}
    const found=new Set();
    for(let i=0;i<pixels.length;i+=4){const n=pixels[i]+256*pixels[i+1]+65536*pixels[i+2];if(n&&n<=parts.length)found.add(n-1);}
    if(!single&&a.x<=b.x){
      for(const i of found){
        const inside=parts[i].coords.every(q=>q.every(p=>{
          const v=new T.Vector3(...p).project(view.camera),x=(1+v.x)*w/2,y=(1-v.y)*h/2;
          return x>=left&&x<=right+1&&y>=top&&y<=bottom+1;
        }));if(!inside)found.delete(i);
      }
    }
    return [...found].map(i=>parts[i].site.id);
  }
  const xy=e=>{const r=rect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
  overlay.onpointerdown=e=>{if(e.button!==0||!e.isPrimary)return;start=end=xy(e);overlay.setPointerCapture(e.pointerId);windowBox();};
  overlay.onpointermove=e=>{if(start){end=xy(e);windowBox();}};
  overlay.onpointercancel=()=>{start=end=null;windowBox();};
  overlay.onpointerup=e=>{
    if(!start)return;
    const p=xy(e),found=hits(pilotMode?p:start,p);
    start=end=null;windowBox();
    if(pilotMode){if(found.length){onChange([found[0]]);done.click();}return;}
    const op=e.altKey?'remove':e.shiftKey?'add':ops.value;if(op==='replace')chosen.clear();
    for(const key of found)op==='remove'?chosen.delete(key):chosen.add(key);
    paint();onChange([...chosen]);
  };
  clear.onclick=()=>{chosen.clear();paint();onChange([]);};
  orbit.onclick=()=>{moving=!moving;overlay.style.pointerEvents=moving?'none':'auto';orbit.textContent=moving?'Resume highlighting':'Orbit';};
  done.onclick=onDone;
  const observer=new ResizeObserver(windowBox);observer.observe(viewport);paint();windowBox();
  const release=()=>{if(closed)return;closed=true;observer.disconnect();bar.remove();overlay.remove();if(!probeOnly)windowEl.classList.remove('pilot-picking');
    view.scene.remove(mask);geoms.forEach(g=>g.dispose());meshes.forEach(m=>m.dispose());target.dispose();view.draw();};
  release.hitAt=(x,y)=>{const r=rect();if(x<r.left||x>r.right||y<r.top||y>r.bottom)return null;const p={x:x-r.left,y:y-r.top};return hits(p,p)[0];};
  return release;
}
