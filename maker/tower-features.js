import {facadePoint,bayId} from './bay-selection.js';

export const features=[
  {id:'straight',name:'Straight balcony',slot:'deck'},
  {id:'zigzag',name:'Zigzag balcony',slot:'deck'},
  {id:'spline',name:'Curved balcony',slot:'deck'},
  {id:'frame',name:'Hanging frame',slot:'support'},
  {id:'scaffold',name:'Detached scaffold',slot:'support'},
  {id:'spine',name:'Garden spine',slot:'support'}
];
const byId=new Map(features.map(f=>[f.id,f]));

// Each module occupies one 4 m bay. All coordinates precede the tower twist.
export function composeFeatures(base,layers){
  const data={...base,decks:[...base.decks],beams:[...base.beams],guards:[...base.guards],hosts:[...base.hosts]};
  const keys=base.hosts.map((_,i)=>'base-'+i);
  const edges=new Map();
  if(Object.keys(layers).length)for(const [kind,face,x,y,z,,depth] of base.hosts){
    if(!['Balcony','Court','Terrace'].includes(kind))continue;
    const bay=bayId({face,x,y,z}),out=[-y,x-32,y-32,-x][face]+depth/2;
    edges.set(bay,Math.max(edges.get(bay)||0,out));
  }
  for(const [bay,parts] of Object.entries(layers)){
    const cell=Number(bay),face=Math.floor(cell/200),level=Math.floor((cell%200)/8),col=cell%8;
    const z=level*4,u=col*4;
    const p=(x,d,h)=>facadePoint(face,u+x,d+(edges.get(cell)||0),z+h);
    function beam(a,b,w){data.beams.push([p(...a),p(...b),w]);}
    function host(kind,x,depth,h,width,reach,height,rail,slot){
      data.hosts.push([kind,face,...p(x,depth,h),width,reach,height,Number(rail)]);
      keys.push('feature-'+cell+'-'+slot);
    }
    for(const id of Object.values(parts)){
      const part=byId.get(id);if(!part)continue;
      if(part.slot==='deck'){
        const edge=id==='straight'?[[0,2.4],[4,2.4]]:id==='zigzag'?[[0,1.6],[2,3],[4,1.6]]:
          Array.from({length:9},(_,i)=>[i/2,1.6+1.4*Math.sin(Math.PI*i/8)]);
        const outline=[[0,0],...edge,[4,0]];
        data.decks.push([outline.map(([x,d])=>p(x,d,0).slice(0,2)),z]);
        data.guards.push(edge.map(([x,d])=>p(x,d,1.05)));
        for(const [x,d] of [edge[0],edge.at(-1)])beam([x,d,0],[x,d,1.05],.055);
        const depth=id==='straight'?2.4:1.6;
        host('Balcony',2,depth/2,0,4,depth,3.8,true,'deck');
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
    }
  }
  return {data,keys};
}
export function assignFeatures(layers,ids,bays){
  const next=structuredClone(layers);
  for(const bay of bays)for(const id of ids){
    const f=byId.get(id);if(f)(next[bay]??={})[f.slot]=id;
  }
  return next;
}
