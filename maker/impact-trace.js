import {RayTree,instanceOccluder} from './solar.js';

// Each band uses its exact horizontal projected solid angle. The weights on
// an unobstructed horizontal receiver sum to one even at this angular resolution.
export function diffuseSky(){
  const patches=[],counts=[30,30,24,24,18,12,6,1];
  for(let i=0;i<counts.length;i++){
    const low=i*12*Math.PI/180,high=Math.min(Math.PI/2,(i+1)*12*Math.PI/180);
    const alt=i===7?Math.PI/2:(high+low)/2,n=counts[i];
    const weight=(Math.sin(high)**2-Math.sin(low)**2)/(n*Math.sin(alt));
    for(let j=0;j<n;j++){
      const az=2*Math.PI*j/n;
      patches.push([[Math.sin(az)*Math.cos(alt),Math.cos(az)*Math.cos(alt),Math.sin(alt)],weight]);
    }
  }
  return patches;
}

export function traceImpact({mass,meshes,groups,receivers,rays,sky},progress=()=>{}){
  const building=new RayTree(mass);
  const plants=new Map(meshes.map(({key,points,indices})=>[key,new RayTree(points,indices)]));
  const additions=groups.map(g=>g.triangles?new RayTree(g.triangles):instanceOccluder(g.items,plants));
  const row=()=>({direct:0,diffuse:0,wall:0,exposure:0});
  const baseline=row(),delivered=row(),shadows=groups.map(row),patches=diffuseSky();
  let maxMapDelta=0,checkedCells=0;
  for(let i=0;i<receivers.length;i++){
    const {p,area,wall,expected}=receivers[i];
    let visibleTime=0;
    function accumulate(d,resource,weight,isSky){
      const cosine=p[3]*d[0]+p[4]*d[1]+p[5]*d[2];
      if(cosine< -1e-12||d[2]<0||building.hit(p,d))return;
      const energy=Math.max(0,cosine)*area*resource;
      const key=isSky?'diffuse':'direct',exposure=isSky?0:weight*area;
      baseline[key]+=energy;baseline.exposure+=exposure;if(wall)baseline.wall+=energy;
      const hit=additions.findIndex(caster=>caster.hit(p,d));
      const target=hit<0?delivered:shadows[hit];
      if(hit<0&&!isSky)visibleTime+=weight;
      target[key]+=energy;target.exposure+=exposure;if(wall)target.wall+=energy;
    }
    for(const [d,weight,energy] of rays)accumulate(d,energy,weight,false);
    if(sky>0)for(const [d,weight] of patches)accumulate(d,sky*weight,0,true);
    if(Number.isFinite(expected)){checkedCells++;maxMapDelta=Math.max(maxMapDelta,Math.abs(visibleTime-expected));}
    if(i===receivers.length-1||i%8===0)progress(i+1,receivers.length);
  }
  return {baseline,delivered,shadows,maxMapDelta,checkedCells};
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=({data})=>{
    try{self.postMessage({result:traceImpact(data,(done,total)=>self.postMessage({done,total}))});}
    catch(e){self.postMessage({error:e.message||String(e)});}
  };
}
