import * as T from '../tower_preview/vendor/three.module.js';
import {OrbitControls} from '../tower_preview/vendor/OrbitControls.js';
import {warp} from './rules.js';
import {facadePoint} from './bay-selection.js';
import {composeFeatures,splitBalcony} from './tower-features.js';

const inks=['#468e75','#ce975b','#e2e0d8'];
const V=(...p)=>new T.Vector3(...p);
export function balconyPreview(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0xf1f0e9);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,900);
  camera.up.set(0,0,1);
  const controls=new OrbitControls(camera,canvas);controls.enablePan=false;controls.enableZoom=false;
  controls.minPolarAngle=.12;controls.maxPolarAngle=Math.PI*.70;
  scene.add(new T.HemisphereLight(0xfffcf4,0xb7c0ba,2.1));
  const sun=new T.DirectionalLight(0xfff9e9,2.3);sun.position.set(-45,-65,120);scene.add(sun);
  const mass=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({color:'#e4e3db',roughness:1,side:T.DoubleSide}));
  scene.add(mass);
  const materials=inks.map(color=>new T.MeshStandardMaterial({color,roughness:.88,side:T.DoubleSide}));
  const lines=inks.map((_,i)=>new T.LineBasicMaterial({color:['#315e4d','#88643d','#a9aca5'][i],transparent:true,opacity:i===2?.49:.9}));
  const group=new T.Group();scene.add(group);
  let frame=53,signature='',lastView='',centroid=V(16,16,50),radial=V(1,-1,.6);
  const paint=()=>renderer.render(scene,camera);
  controls.addEventListener('change',paint);
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const span=Math.max(frame,frame*.73*h/w);
    camera.top=span;camera.bottom=-span;camera.left=-span*w/h;camera.right=-camera.left;
    camera.updateProjectionMatrix();renderer.setSize(w,h,false);paint();
  }
  new ResizeObserver(resize).observe(canvas);
  function reset(){
    controls.target.copy(centroid);camera.position.copy(centroid).addScaledVector(radial,180);camera.lookAt(centroid);controls.update();resize();
  }
  function show(state,draft,mode,before){
    const changes=draft.assignments,chosen=draft.example;
    const geomKey=state.key+'|'+state.version+'|'+draft.token+'|'+before;
    if(geomKey!==signature){
      signature=geomKey;mass.geometry=state.mass;
      for(const obj of [...group.children]){group.remove(obj);obj.geometry.dispose();}
      const layers=structuredClone(state.layers);
      if(!before)for(const [id,style] of changes)(layers[id]??={}).deck=style;
      const {data}=composeFeatures(state.base,layers),styleFor=new Map(),vertices=[[],[],[]],wire=[[],[],[]];
      for(const p of data.featureParts)styleFor.set(p.deckStart,p);
      const world=([x,y],z)=>warp(x,y,z,state.twist);
      const segment=(dst,a,b)=>dst.push(...a,...b);
      function slab(poly,z,k){
        if(poly.length<3)return;
        const top=poly.map(p=>world(p,z)),low=poly.map(p=>world(p,z-.2));
        for(const [a,b,c] of T.ShapeUtils.triangulateShape(poly.map(p=>new T.Vector2(...p)),[])){
          vertices[k].push(...top[a],...top[b],...top[c],...low[c],...low[b],...low[a]);
        }
        for(let i=0;i<poly.length;i++){const j=(i+1)%poly.length;
          vertices[k].push(...top[i],...low[i],...top[j],...top[j],...low[i],...low[j]);
          segment(wire[k],top[i],top[j]);
        }
      }
      const col=p=>{
        if(!p||p.slot!=='deck'||!changes.has(Number(p.bay)))return 2;
        if(p.id===draft.first)return 0;
        if(p.id===draft.second)return 1;
        return p.id==='hybrid-'+draft.first+'-'+draft.second?0:2;
      };
      for(const [i,[poly,z]] of data.decks.entries()){
        const part=styleFor.get(i),k=col(part);
        if(k!==2&&part.id.startsWith('hybrid-')){
          const halves=splitBalcony(poly,part);
          halves.forEach((half,i)=>slab(half,z,i));
        }else slab(poly,z,k);
      }
      const guardColours=new Map();
      for(const p of data.featureParts)for(let i=p.guardStart;i<p.guardEnd;i++)guardColours.set(i,col(p));
      for(const [i,line] of data.guards.entries())for(let j=1;j<line.length;j++)
        segment(wire[guardColours.get(i)??2],warp(...line[j-1],state.twist),warp(...line[j],state.twist));
      for(const [a,b] of data.beams)segment(wire[2],warp(...a,state.twist),warp(...b,state.twist));
      if(data.frame)for(const [f,u,d,z] of data.slots)for(const [a,b] of data.frame){
        const w=p=>warp(...facadePoint(f,u+p[0],d+p[1],z+p[2]),state.twist);
        segment(wire[2],w(a),w(b));
      }
      for(let k=0;k<3;k++)for(const [list,isLine] of [[vertices[k],false],[wire[k],true]]){
        if(!list.length)continue;
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(list,3));
        if(!isLine)g.computeVertexNormals();
        group.add(isLine?new T.LineSegments(g,lines[k]):new T.Mesh(g,materials[k]));
      }
    }
    const viewKey=state.key+'|'+mode+'|'+(mode==='detail'?chosen:draft.orientation);
    if(lastView!==viewKey){
      lastView=viewKey;
      const face=Math.floor((chosen??0)/200),level=Math.floor((chosen??0)%200/8),u=((chosen??0)%8)*4+2;
      const z=4*level,angle=(mode==='detail'?face:draft.orientation)*Math.PI/2+(state.twist?(mode==='detail'?z:50)*Math.PI/400:0);
      if(mode==='detail'){
        const v=facadePoint(face,u,2.8,z+.4);centroid=V(...warp(...v,state.twist));frame=5.6;
      }else{centroid=V(16,16,50);frame=62;}
      radial=V(Math.sin(angle+.48),-Math.cos(angle+.48),mode==='detail'?.78:.51).normalize();reset();
    }else paint();
  }
  return {show,reset};
}
