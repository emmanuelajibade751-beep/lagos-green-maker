import {solver} from './solar.js';
self.onmessage=({data})=>{
  try{
    const {shell,meshes,settings,items,probes,alternatives=[],fixed=[]}=data;
    const values=new Float64Array(probes.length+alternatives.length);
    if(settings.rays.some(([direction])=>direction[2]>=0)){
      const light=solver(shell,meshes,settings);
      for(let i=0;i<probes.length;i++){
        values[i]=light(probes[i],items);
        if(!alternatives.length&&i%512===0)self.postMessage({completed:i});
      }
      alternatives.forEach((variant,i)=>{
        const scene=fixed.concat(variant.items);
        values[probes.length+i]=variant.items.reduce((total,it)=>total+light(it.probe,scene),0)/variant.items.length;
        if(i%4===0)self.postMessage({completed:i+1});
      });
    }
    self.postMessage({values},[values.buffer]);
  }catch(e){self.postMessage({error:e.message});}
};
