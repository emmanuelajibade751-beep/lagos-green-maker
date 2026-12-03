import {anchor,collides,defaultConfig,fit,holderDimensions,spec,unpack,floorRange,slotsFor,railFitsAt} from './rules.js';

export function localPoint(face,x,y){
  return [[x,-y],[y,x],[-x,y],[-y,-x]][face];
}
function within(point,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [x,y]=polygon[i],[u,v]=polygon[j];
    if((y>point[1])!==(v>point[1])&&point[0]<(u-x)*(point[1]-y)/(v-y)+x)inside=!inside;
  }
  return inside;
}
export function plantingSites(data,hosts,keys,tower){
  const slabs=new Map(),sites=new Map();
  data.decks.forEach(([polygon,z],id)=>{
    if(!slabs.has(z))slabs.set(z,[]);
    slabs.get(z).push({polygon,id});
  });
  const terrace=/setback|terrace|corner cut/i.test(tower.name)||/^T[12]/.test(tower.code);
  for(const h of hosts){
    const deck=['Balcony','Spine'].includes(h.kind)&&!keys[h.id].startsWith('feature-')?
      slabs.get(h.z)?.find(s=>within([h.x,h.y],s.polygon)):null;
    const id=deck?'deck-'+deck.id:keys[h.id];
    const kind=h.kind==='Court'?(terrace?'Setback terrace':'Court floor'):h.kind;
    if(!sites.has(id))sites.set(id,{id,kind,face:h.face,z:h.z,level:h.level,members:[],polygon:deck?.polygon.map(([x,y])=>localPoint(h.face,x,y))});
    const hybrid=data.outlines?.[h.id]||data.hybrids?.[h.id];
    if(hybrid){
      sites.get(id).style=hybrid.name;
      sites.get(id).polygon=data.decks[hybrid.deck][0].map(([x,y])=>localPoint(h.face,x,y));
    }
    const site=sites.get(id),[u,v]=localPoint(h.face,h.x,h.y);
    site.members.push({h,u,v});
  }
  for(const s of sites.values()){
    const rectangles=s.members.flatMap(({h,u,v})=>[[u-h.w/2,v-h.d/2],[u+h.w/2,v+h.d/2]]);
    const points=s.polygon||rectangles,us=points.map(p=>p[0]),vs=points.map(p=>p[1]);
    const a=Math.min(...us),b=Math.max(...us),c=Math.min(...vs),d=Math.max(...vs);
    Object.assign(s,{u:(a+b)/2,v:(c+d)/2,w:b-a,d:d-c});
    s.polygon??=[[a,c],[b,c],[b,d],[a,d]];
  }
  return [...sites.values()];
}
export function configurations(plant){
  return [...new Set([...plant.options,'Reference assembly'])].map(type=>{
    const c=defaultConfig(plant);
    if(type!==c.type)Object.assign(c,{type},holderDimensions(plant,type));return c;
  });
}
export function configFor(plant,site){
  const configs=configurations(plant);
  return configs.find(c=>site.members.some(({h})=>!fit(spec(plant,c),h)))||configs[0];
}
function poseAt(site,entry,byPlant,twist){
  const size=spec(byPlant.get(entry.config.plant),entry.config);
  const x=site.u+entry.x*site.w,y=site.v+entry.y*site.d;
  let best,problem='Position is outside the usable planting surface';
  for(const {h,u,v} of site.members){
    const issue=fit(size,h);if(issue){if(!best)problem=issue;continue;}
    const du=x-u,dv=y-v,mu=(h.w-size.w)/2,mv=(h.d-size.d)/2;
    if(Math.abs(du)>mu+.005)continue;
    if(size.mount==='rail'&&!railFitsAt(size,h,du)){problem='Needs a rail at this position';continue;}
    if(size.mount==='floor'){
      const [lo,hi]=floorRange(h,size,du);
      if(dv<lo-.005||dv>hi+.005)continue;
    }
    const actual=anchor(h,size,twist,du,dv),edge=actual.railV??(size.mount==='rail'?Math.max(0,mv)+(size.overhang||0):size.mount==='wall'?size.d/2:dv);
    const delta=Math.abs(dv-edge);
    if(!best||delta<best.delta)best={host:h.id,u:du,v:dv,displayX:(u+(actual.railU??du)-site.u)/site.w,displayY:(v+edge-site.v)/site.d,delta,pose:{...actual,s:size}};
  }
  return best||{problem};
}
export function positionOnPilot(site,entry,byPlant,twist=false){return poseAt(site,entry,byPlant,twist);}
export function arrangeNew(site,config,entries,plants,twist){
  const size=spec(plants.get(config.plant),config);
  const previous=entries.map(e=>poseAt(site,e,plants,twist).pose).filter(Boolean);
  for(const {h,u,v} of site.members){
    if(fit(size,h))continue;
    if((h.backProfile&&size.mount==='floor')||(h.railRanges&&size.mount==='rail')){
      for(const slot of slotsFor([h],size,'bay',h)){
        const e={config,x:(u+slot.u-site.u)/site.w,y:(v+slot.v-site.v)/site.d},placed=poseAt(site,e,plants,twist);
        if(placed.pose&&!previous.some(p=>collides(p,placed.pose)))return e;
      }
      continue;
    }
    const nx=Math.max(1,Math.min(32,Math.floor(h.w/Math.max(.15,size.w))));
    const ny=size.mount==='floor'?Math.max(1,Math.min(24,Math.floor(h.d/Math.max(.15,size.d)))):1;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const e={config,x:(u+((i+.5)/nx-.5)*h.w-site.u)/site.w,y:(v+((j+.5)/ny-.5)*h.d-site.v)/site.d};
      const placed=poseAt(site,e,plants,twist);
      if(placed.pose&&!previous.some(p=>collides(p,placed.pose))){e.y=placed.displayY;return e;}
    }
  }
  return {config,x:0,y:0};
}
// Smaller supports can shrink the usable edge margins even when the plant itself fits.
export function refitRecipe(site,entries,plants,twist){
  const next=[],occupied=[];
  for(const entry of entries){
    let target={...entry},pose=poseAt(site,target,plants,twist).pose;
    if(!pose||occupied.some(p=>collides(p,pose))){
      target=arrangeNew(site,entry.config,next,plants,twist);
      pose=poseAt(site,target,plants,twist).pose;
    }
    next.push(target);if(pose)occupied.push(pose);
  }
  return next;
}
export function planPilot(sites,entries,state){
  const {byPlant,hosts,twist,items}=state,accepted=[],rejected=[],bins=new Map(),replaced=new Set();
  const levels=p=>[Math.floor((p.p[2]+p.s.bottom)/4),Math.floor((p.p[2]+p.s.h)/4)];
  function reserve(p){
    const [lo,hi]=levels(p);
    for(let k=lo;k<=hi;k++){if(!bins.has(k))bins.set(k,[]);bins.get(k).push(p);}
  }
  for(const b of state.barriers||[])reserve(b);
  for(const it of items){
    const h=hosts[it.host],plant=byPlant.get(it.config.plant);if(!h||!plant)continue;
    const s=spec(plant,it.config);reserve({...anchor(h,s,twist,it.u,it.v),s,item:it});
  }
  for(const site of sites){
    const group=[],errors=new Map();
    for(const entry of entries){
      const p=poseAt(site,entry,byPlant,twist),id=entry.config.plant;
      if(p.problem){errors.set(id,p.problem);continue;}
      const [lo,hi]=levels(p.pose);
      let obstruction=false,blocked=group.some(other=>collides(p.pose,other.pose));
      for(let k=lo;!blocked&&k<=hi;k++)blocked=bins.get(k)?.some(other=>{
        if(other.item&&(replaced.has(other.item)||(!other.item.pinned&&other.item.pilotSite===site.id)))return false;
        const hit=collides(p.pose,other);
        if(hit&&other.supportHost!==undefined)obstruction=true;
        return hit;
      });
      if(blocked){errors.set(id,obstruction?'The planting intersects an added tower feature':'Plant envelopes overlap');continue;}
      group.push({...p,config:entry.config});
    }
    if(!errors.size&&accepted.length+group.length>1000)errors.set('', '1,000 placements per application');
    if(errors.size||!group.length){rejected.push({site,errors});continue;}
    for(const item of items)if(!item.pinned&&item.pilotSite===site.id)replaced.add(item);
    for(const p of group){reserve(p.pose);accepted.push({host:p.host,u:p.u,v:p.v,config:{...p.config},pilotSite:site.id,pinned:false});}
  }
  return {accepted,rejected,replaced,complete:sites.length-rejected.length};
}
export function unpackComposition(composition){return composition.data.hosts.map(unpack);}
