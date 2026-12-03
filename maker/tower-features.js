import {warp} from './rules.js';
import {facadePoint,bayId} from './bay-selection.js';

export const features=[
  {id:'straight',name:'Straight balcony',slot:'deck'},
  {id:'zigzag',name:'Zigzag balcony',slot:'deck'},
  {id:'spline',name:'Curved balcony',slot:'deck'},
  {id:'frame',name:'Hanging frame',slot:'support'},
  {id:'scaffold',name:'Detached scaffold',slot:'support'},
  {id:'spine',name:'Garden spine',slot:'support'}
];
export const deckProfiles=features.filter(f=>f.slot==='deck');
const hybrids=deckProfiles.flatMap(left=>deckProfiles.filter(right=>right!==left).map(right=>({
  id:'hybrid-'+left.id+'-'+right.id,slot:'deck',profiles:[left.id,right.id],
  name:'Hybrid balcony · '+left.name.split(' ')[0]+' + '+right.name.split(' ')[0].toLowerCase()
})));
export const featureTypes=[...features,...hybrids];
const byId=new Map(featureTypes.map(f=>[f.id,f]));
function profileEdge(id,width){
  if(id==='straight')return [[0,2.4],[width,2.4]];
  if(id==='zigzag')return [[0,1.6],[width/2,3],[width,1.6]];
  return Array.from({length:9},(_,i)=>[width*i/8,1.6+1.4*Math.sin(Math.PI*i/8)]);
}
export function balconyEdge(id){
  const pair=byId.get(id)?.profiles;
  if(!pair)return profileEdge(id,4);
  const a=profileEdge(pair[0],2),b=profileEdge(pair[1],2).map(([x,y])=>[2+x,y]);
  if(Math.abs(a.at(-1)[1]-b[0][1])<1e-8)b.shift();
  return [...a,...b];
}

// Each module occupies one 4 m bay. All coordinates precede the tower twist.
export function composeFeatures(base,layers){
  const data={...base,decks:[...base.decks],beams:[...base.beams],guards:[...base.guards],hosts:[...base.hosts]};
  data.featureParts=[];data.hybrids={};
  const keys=base.hosts.map((_,i)=>'base-'+i);
  const edges=new Map();
  if(Object.keys(layers).length)for(const [kind,face,x,y,z,,depth] of base.hosts){
    if(!['Balcony','Court','Terrace'].includes(kind))continue;
    const bay=bayId({face,x,y,z}),out=[-y,x-32,y-32,-x][face]+depth/2;
    edges.set(bay,Math.max(edges.get(bay)||0,out));
  }
  for(const [bay,parts] of Object.entries(layers)){
    const interior=bay.startsWith('host-')?base.hosts[Number(bay.slice(5))]:null;
    if(bay.startsWith('host-')&&!interior)continue;
    const cell=Number(bay),face=interior?interior[1]:Math.floor(cell/200),level=Math.floor((cell%200)/8),col=cell%8;
    const z=interior?interior[4]+.2:level*4,u=col*4;
    const p=(x,d,h)=>{
      if(!interior)return facadePoint(face,u+x,d+(edges.get(cell)||0),z+h);
      const du=x-2,dv=d-interior[6]/2;
      const [dx,dy]=[[du,-dv],[dv,du],[-du,dv],[-dv,-du]][face];
      return [interior[2]+dx,interior[3]+dy,z+h];
    };
    function beam(a,b,w){data.beams.push([p(...a),p(...b),w]);}
    function host(kind,x,depth,h,width,reach,height,rail,slot){
      data.hosts.push([kind,face,...p(x,depth,h),width,reach,interior?Math.min(height,interior[7]-.2-h):height,Number(rail)]);
      keys.push('feature-'+bay+'-'+slot);
    }
    for(const id of Object.values(parts)){
      const part=byId.get(id);if(!part)continue;
      const deckStart=data.decks.length,beamStart=data.beams.length;
      if(part.slot==='deck'){
        const edge=balconyEdge(id);
        const outline=[[0,0],...edge,[4,0]];
        data.decks.push([outline.map(([x,d])=>p(x,d,0).slice(0,2)),z]);
        data.guards.push(edge.map(([x,d])=>p(x,d,1.05)));
        for(const [x,d] of [edge[0],edge.at(-1)])beam([x,d,0],[x,d,1.05],.055);
        const depth=id==='straight'?2.4:1.6;
        host('Balcony',2,depth/2,0,4,depth,3.8,true,'deck');
        if(part.profiles){
          data.hybrids[data.hosts.length-1]={name:part.name,deck:deckStart};
          data.hosts.at(-1).push(edge.map(([x,v])=>[x-2,v-depth/2]));
        }
      }else{
        const detached=id==='scaffold',spine=id==='spine';
        const left=spine?1.2:.25,right=4-left,near=detached?2.8:.14,far=near+(spine?.8:1);
        for(const x of [left,right]){
          beam([x,near,0],[x,near,4],.095);
          beam([x,near,.65],[x,far,.65],.09);
          if(detached){beam([x,far,0],[x,far,4],.095);beam([x,0,.65],[x,near,.65],.09);}
        }
        for(const h of [.65,2.2,3.95])beam([left,near,h],[right,near,h],.085);
        if(detached)beam([left,near,0],[right,near,4],.08);
        data.decks.push([[[left,near],[right,near],[right,far],[left,far]].map(([x,d])=>p(x,d,0).slice(0,2)),z+.65]);
        host(detached?'Scaffold':spine?'Spine':'Frame',2,(near+far)/2,.65,right-left,far-near,3.25,true,'support');
      }
      data.featureParts.push({id,bay,slot:part.slot,face,host:data.hosts.length-1,deckStart,beamStart,beamEnd:data.beams.length});
    }
  }
  return {data,keys};
}
// Boxes are in the same world frame as planting envelopes. Subdivide sloping members
// to keep the empty space behind a diagonal available for planting.
export function featureBarriers(data,twist){
  const result=[];
  for(const part of data.featureParts||[]){
    const {id,bay,slot,face,host}=part;
    function box(points,pad=0){
      const world=points.map(([x,y,z])=>warp(x,y,z,twist));
      const zs=world.map(p=>p[2]),low=Math.min(...zs)-pad,high=Math.max(...zs)+pad;
      const a=face*Math.PI/2+(twist?(high+low)*Math.PI/800:0),c=Math.cos(a),s=Math.sin(a);
      const u=world.map(p=>p[0]*c+p[1]*s),v=world.map(p=>-p[0]*s+p[1]*c);
      const minU=Math.min(...u)-pad,maxU=Math.max(...u)+pad,minV=Math.min(...v)-pad,maxV=Math.max(...v)+pad;
      const x=(minU+maxU)/2,y=(minV+maxV)/2;
      result.push({supportHost:host,id,bay,slot,p:[c*x-s*y,s*x+c*y,low],a,s:{bottom:0,h:high-low,w:maxU-minU,d:maxV-minV}});
    }
    const [outline,z]=data.decks[part.deckStart];
    box(outline.flatMap(([x,y])=>[[x,y,z],[x,y,z-.18]]));
    for(let i=part.beamStart;i<part.beamEnd;i++){
      const [a,b,width]=data.beams[i],n=Math.max(1,Math.ceil(Math.abs(b[2]-a[2])));
      const lerp=t=>a.map((v,k)=>v+(b[k]-v)*t);
      for(let j=0;j<n;j++)box([lerp(j/n),lerp((j+1)/n)],width/2);
    }
  }
  return result;
}
export function assignFeatures(layers,ids,bays){
  const next=structuredClone(layers);
  for(const bay of bays)for(const id of ids){
    const f=byId.get(id);if(f)(next[bay]??={})[f.slot]=id;
  }
  return next;
}
