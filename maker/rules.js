export const faces=['South','East','North','West'];
export const stageNames=['Establishment','Intermediate','Developed'];
export const groups=['Balcony','Frame','Scaffold','Spine','Court','Roof','Wall'];
export const metres=n=>Number(n.toFixed(2)).toString();
export function unpack(row,id){
  const [kind,face,x,y,z,w,d,h,rail,railProfile,backProfile,railRanges]=row;
  return {id,kind,face,x,y,z,w,d,h,rail:!!rail,railProfile,backProfile,railRanges,level:Math.floor(z/4)+1};
}
export function warp(x,y,z,twist){
  const a=twist?Math.PI*z/400:0,c=Math.cos(a),s=Math.sin(a);
  return [16+(x-16)*c-(y-16)*s,16+(x-16)*s+(y-16)*c,z];
}
export function defaultConfig(p){
  return {plant:p.id,type:'Reference assembly',stage:2,width:p.container[0],depth:p.container[1],
    height:p.container[2],size:1};
}
// The widest receiving bays are 8 × 8 m. Use one storey for the height control.
// Keep the interaction range independent of the value being dragged.
export const holderLimits={width:8,depth:8,height:4};
export function holderDimensions(p,type){
  let [width,depth,height]=p.container;
  if(/trough/i.test(type)){width=Math.max(width,.6)*1.6;depth=Math.max(.2,depth*.72);}
  if(/wall|board/i.test(type)){depth=Math.min(.36,depth);height=Math.max(.22,height);}
  const rounded=n=>Math.round(n*100)/100;
  return {width:rounded(width),depth:rounded(depth),height:rounded(height)};
}
export function restoreHolder(c,p){
  if(!p||c.type==='Reference assembly')return false;
  const nominal=holderDimensions(p,c.type);
  let repaired=false;
  for(const [key,max] of Object.entries(holderLimits)){
    if(!Number.isFinite(c[key])||c[key]<.01||c[key]>Math.max(max,nominal[key])+.000001){
      c[key]=nominal[key];repaired=true;
    }
  }
  return repaired;
}
export function spec(p,c){
  const ref=c.type==='Reference assembly',stage=p.stages[c.stage];
  const bounds=(p.stageBounds||[])[c.stage]||p.bounds;
  if(ref){
    const lo=c.stage===2?p.bounds[0]:bounds[0],hi=c.stage===2?p.bounds[1]:bounds[1];
    return {w:hi[0]-lo[0],d:hi[1]-lo[1],h:Math.max(0,hi[2]),bottom:lo[2],mount:p.mount,
      ground:p.ground&&c.stage===2,ref,lo,hi,overhang:p.mount==='rail'?p.over.outboard:0};
  }
  const mount=/wall|board/i.test(c.type)?'wall':/Rail|Hanging|basket/i.test(c.type)?'rail':'floor';
  const height=c.height+Math.max(0,stage.dims[3])*c.size;
  return {w:Math.max(c.width,stage.dims[0]*c.size),d:Math.max(c.depth,stage.dims[1]*c.size),
    h:height,bottom:Math.min(0,c.height+stage.dims[2]*c.size),mount,ground:c.type==='Ground-connected bed',ref};
}
// Clearance for a complete rectangular footprint across the piecewise-linear slab.
export function floorRange(h,s,u){
  if(!h.backProfile)return [-(h.d-s.d)/2,(h.d-s.d)/2];
  const lo=u-s.w/2,hi=u+s.w/2;
  function extreme(line,front){
    let value=front?Infinity:-Infinity;
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i-1],[a,b]=line[i],l=Math.max(x,lo),r=Math.min(a,hi);
      if(r<=l+1e-8)continue;
      for(const q of [l,r]){
        const v=y+(b-y)*(q-x)/(a-x);
        value=front?Math.min(value,v):Math.max(value,v);
      }
    }
    return value;
  }
  return [extreme(h.backProfile,false)+s.d/2,extreme(h.railProfile,true)-s.d/2];
}
function floorColumns(h,s){
  const n=Math.max(1,Math.min(24,Math.floor((h.w+.005)/Math.max(s.w,.18))));
  const margin=(h.w-s.w)/2;
  const regular=Array.from({length:n},(_,i)=>(i+.5-n/2)*h.w/n);
  if(!h.backProfile)return regular;
  const breaks=[-margin,margin,...h.railProfile.concat(h.backProfile).flatMap(([x])=>[x-s.w/2,x+s.w/2])].filter(u=>Math.abs(u)<=margin+.001).sort((a,b)=>a-b);
  return [...new Set([...regular,...breaks,...breaks.slice(1).map((x,i)=>(breaks[i]+x)/2)])];
}
export function railFitsAt(s,h,du){
  return !h.railRanges||h.railRanges.some(([a,b])=>du-s.w/2>=a-.005&&du+s.w/2<=b+.005);
}
export function fit(s,h){
  if(s.ground) return 'Needs connected ground';
  if(s.mount==='wall'&&h.kind!=='Wall') return 'Needs a wall fixing';
  if(s.mount==='rail'&&!h.rail&&h.kind!=='Frame'&&h.kind!=='Scaffold') return 'Needs a rail or frame';
  if(s.mount==='rail'&&h.railRanges&&!h.railRanges.some(([a,b])=>b-a>=s.w-.005))return 'Needs an uninterrupted rail';
  if(s.mount==='floor'&&h.kind==='Wall') return 'Needs a floor or shelf';
  if(s.w>h.w+.005) return 'Too wide';
  if(s.d>h.d+.005){
    if(s.mount!=='floor'||!h.backProfile||!floorColumns(h,s).some(u=>{const [a,b]=floorRange(h,s,u);return a<=b+.005;}))return 'Too deep';
  }
  if(s.h>h.h+.005) return 'Too tall';
  return '';
}
export function hostPoint(host,twist,du=0,dv=0){
  const a=host.face*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
  return warp(host.x+c*du+s*dv,host.y+s*du-c*dv,host.z,twist);
}
export function anchor(h,s,twist,du=0,dv=0){
  const marginU=Math.max(0,(h.w-s.w)/2),marginV=Math.max(0,(h.d-s.d)/2);
  const lateral=Math.max(-marginU,Math.min(marginU,du));
  if(s.mount==='rail'&&h.railProfile){
    const edge=h.railProfile;
    // Follow the outward rail of the chosen half. The short depth step at
    // the joint connects the halves but cannot seat a holder across the step.
    const i=edge.findIndex(([u],i)=>i>0&&u>edge[i-1][0]&&lateral<=u);
    const [x0,y0]=edge[Math.max(0,i-1)],[x1,y1]=edge[i<0?edge.length-1:i];
    const slope=(y1-y0)/(x1-x0),angle=Math.atan(slope),inset=s.d/2-(s.overhang||0);
    const u=lateral+Math.sin(angle)*inset,v=y0+(lateral-x0)*slope-Math.cos(angle)*inset;
    return {hostId:h.id,p:hostPoint(h,twist,u,v),a:h.face*Math.PI/2+(twist?Math.PI*h.z/400:0)-angle,
      railU:u,railV:v,railAngle:angle};
  }
  if(s.mount==='floor'&&h.backProfile){
    const [lo,hi]=floorRange(h,s,lateral);
    return {hostId:h.id,p:hostPoint(h,twist,lateral,Math.max(lo,Math.min(hi,dv))),a:h.face*Math.PI/2+(twist?Math.PI*h.z/400:0)};
  }
  const depth=s.mount==='rail'?marginV+(s.overhang||0):s.mount==='wall'?s.d/2:Math.max(-marginV,Math.min(marginV,dv));
  return {hostId:h.id,p:hostPoint(h,twist,lateral,depth),a:h.face*Math.PI/2+(twist?Math.PI*h.z/400:0)};
}
export function includesHost(h,region,selected){
  if(region==='picked')return h.picked===true;
  if(!selected) return false;
  if(region==='tower') return true;
  if(region==='bay') return h.id===selected.id;
  if(h.face!==selected.face) return false;
  if(region==='face') return true;
  return Math.abs(h.level-selected.level)<=1&&Math.hypot(h.x-selected.x,h.y-selected.y)<=9;
}
export function seedRandom(seed){
  let a=seed|0;
  return ()=>{a=(a+0x6d2b79f5)|0;let t=Math.imul(a^a>>>15,1|a);
    t=(t+Math.imul(t^t>>>7,61|t))^t;return ((t^t>>>14)>>>0)/4294967296;};
}
export function slotsFor(hosts,s,region,selected){
  const out=[];
  for(const h of hosts){
    if(!includesHost(h,region,selected)||fit(s,h))continue;
    if(h.railRanges&&s.mount==='rail'){
      for(const [a,b] of h.railRanges){
        const n=Math.floor((b-a+.005)/Math.max(s.w,.18));
        for(let i=0;i<n;i++)out.push({host:h.id,u:a+(i+.5)*(b-a)/n,v:0});
      }
      continue;
    }
    if(h.backProfile&&s.mount==='floor'){
      for(const u of floorColumns(h,s)){
        const [lo,hi]=floorRange(h,s,u);if(lo>hi+.005)continue;
        const n=Math.max(1,Math.min(12,1+Math.floor((hi-lo+.005)/Math.max(.18,s.d))));
        for(let i=0;i<n;i++)out.push({host:h.id,u,v:n===1?(lo+hi)/2:lo+i*(hi-lo)/(n-1)});
      }
      continue;
    }
    const nx=Math.min(24,Math.max(1,Math.floor((h.w+.005)/Math.max(.18,s.w))));
    const ny=s.mount==='floor'?Math.min(12,Math.max(1,Math.floor((h.d+.005)/Math.max(.18,s.d)))):1;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)
      out.push({host:h.id,u:(i+.5-nx/2)*h.w/nx,v:(j+.5-ny/2)*h.d/ny});
  }
  return out;
}
export function shuffled(list,seed){
  const result=list.slice(),random=seedRandom(seed);
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
// Separate horizontal oriented rectangles and vertical envelopes in world coordinates.
export function collides(a,b){
  if((a.supportHost!==undefined&&a.supportHost===b.hostId)||(b.supportHost!==undefined&&b.supportHost===a.hostId))return false;
  if(a.p[2]+a.s.h<=b.p[2]+b.s.bottom+.005||b.p[2]+b.s.h<=a.p[2]+a.s.bottom+.005)return false;
  const dx=b.p[0]-a.p[0],dy=b.p[1]-a.p[1];
  for(const axis of [a.a,a.a+Math.PI/2,b.a,b.a+Math.PI/2]){
    const radius=q=>(q.s.w*Math.abs(Math.cos(axis-q.a))+q.s.d*Math.abs(Math.sin(axis-q.a)))/2;
    if(Math.abs(dx*Math.cos(axis)+dy*Math.sin(axis))>=radius(a)+radius(b)-.005)return false;
  }
  return true;
}
export function occupancy(poses){
  const levels=new Map();
  const span=p=>[Math.floor((p.p[2]+p.s.bottom)/4),Math.floor((p.p[2]+p.s.h)/4)];
  function remember(p){
    const [lo,hi]=span(p);
    for(let z=lo;z<=hi;z++){if(!levels.has(z))levels.set(z,[]);levels.get(z).push(p);}
  }
  for(const p of poses)remember(p);
  function blocked(pose){
    const [lo,hi]=span(pose);
    for(let z=lo;z<=hi;z++)if(levels.get(z)?.some(p=>collides(p,pose)))return true;
    return false;
  }
  return {remember,blocked};
}
export function distribute(seed,count,prepared,config){
  const {hosts,twisted}=prepared,added=[],space=occupancy(prepared.poses);
  for(const point of shuffled(prepared.slots,seed)){
    const pose={...anchor(hosts[point.host],prepared.s,twisted,point.u,point.v),s:prepared.s};
    if(space.blocked(pose))continue;
    added.push({...point,id:`auto-${config.plant}-${point.host}-${point.u}-${point.v}`,pinned:false,config:{...config}});
    space.remember(pose);if(added.length>=count)break;
  }
  return added;
}
