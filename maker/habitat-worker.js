import {anchor,defaultConfig,fit,holderDimensions,includesHost,occupancy,shuffled,slotsFor,spec} from './rules.js';

// Keep only the slots for the current bay in memory for each species.
function* candidates(plant, hosts, seed, report){
  for(const type of ['Reference assembly',...plant.options]){
    const config=defaultConfig(plant);
    if(type!==config.type)Object.assign(config,{type},holderDimensions(plant,type));
    const size=spec(plant,config);
    for(const host of hosts){
      if(fit(size,host))continue;
      report.hasSupport=true;
      for(const point of shuffled(slotsFor([host],size,'bay',host),seed+host.id)){
        yield {config,size,host,point};
      }
    }
  }
}

onmessage=({data})=>{
  const {plants,hosts,selected,scope,twisted,seed,quantity,fixed,catalogue}=data;
  const region=hosts.filter(h=>includesHost(h,scope,hosts[selected]));
  const space=occupancy(fixed),added=[];
  const reports=plants.map(p=>({id:p.id,count:0,hasSupport:false,exhausted:false}));
  let active=shuffled(plants.map((plant,i)=>({
    report:reports[i],points:candidates(plant,shuffled(region,seed+i),seed+i,reports[i])
  })),seed);
  while(active.length && added.length<quantity){
    const next=[];
    for(const entry of active){
      if(added.length>=quantity)break;
      let placed=false;
      for(let result=entry.points.next();!result.done;result=entry.points.next()){
        const {point,host,config,size}=result.value;
        const pose={...anchor(host,size,twisted,point.u,point.v),s:size};
        if(space.blocked(pose))continue;
        const id=JSON.stringify([catalogue,config.plant,config.type,host.id,point.u,point.v]);
        added.push({...point,config,catalogue,pinned:false,id:'mix-'+id});
        space.remember(pose);entry.report.count++;placed=true;next.push(entry);break;
      }
      if(!placed)entry.report.exhausted=true;
    }
    active=next;
  }
  postMessage({added,reports});
};
