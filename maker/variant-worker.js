import {defaultConfig,holderDimensions,holderLimits,seedRandom,shuffled,anchor,spec} from './rules.js';
import {buildTrial} from './variant-trial.js';
import {studyRays} from './sunpath.js';
import {nativeSun} from './native-sun.js';
import {composeFeatures} from './tower-features.js';

const cases=new Map(),controller=new AbortController();
async function geometry(id){
  if(!cases.has(id)){
    const response=await fetch('data/cases/'+id+'.json',{signal:controller.signal});
    if(!response.ok)throw Error('Could not load tower '+id+'.');
    const data=await response.json();if(cases.size>=8)cases.delete(cases.keys().next().value);
    cases.set(id,data);
  }
  return cases.get(id);
}
function randomConfig(plant,random){
  const cfg=defaultConfig(plant),holders=['Reference assembly',...plant.options];
  cfg.type=holders[Math.floor(random()*holders.length)];cfg.stage=Math.floor(random()*3);
  if(cfg.type!=='Reference assembly'){
    const dims=holderDimensions(plant,cfg.type);
    for(const k of Object.keys(dims)){
      const max=Math.max(holderLimits[k],dims[k]);
      const value=random()<.8?dims[k]*(.65+.85*random()):.01+(max-.01)*random();
      cfg[k]=Math.min(max,Math.max(.01,Math.round(value*100)/100));
    }
    cfg.size=(10+Math.floor(random()*21))/20;
  }
  return cfg;
}
async function crownSun(data,trial,layout,plants,settings){
  const {architecture,model,solarGeometry}=await import('./view.js');
  const tower=architecture(data,trial.twist),meshes={},items=[],probes=[],candidateIds=new Set(layout.added.map(p=>p.id));
  try{
    for(const it of layout.items){
      const plant=plants.get(it.config.plant),key=JSON.stringify(it.config),s=spec(plant,it.config);
      if(!meshes[key])meshes[key]=solarGeometry(await model(plant,it.config));
      const pos=anchor(layout.hosts[it.host],s,trial.twist,it.u,it.v);items.push({...pos,key});
      if(candidateIds.has(it.id))probes.push([pos.p[0],pos.p[1],pos.p[2]+s.h+.04]);
    }
    const values=await nativeSun({shell:tower.shell,meshes,settings,items,probes},controller.signal,()=>{});
    return values.reduce((a,v)=>a+v,0)/values.length;
  }finally{tower.mass.dispose();tower.supports.dispose();tower.wire.dispose();}
}
async function run(opts){
  const random=seedRandom(opts.seed),deal=list=>shuffled(list,Math.floor(random()*4294967296));
  const plants=new Map(opts.plants.map(p=>[p.id,p])),forms=opts.designs.flatMap(id=>[{id,twist:false},{id,twist:true}]);
  const catalogue=opts.species?[opts.species]:(opts.members||[...plants.keys()]),seeds=Array.from({length:101},(_,i)=>i);
  let formDeck=[],plantDeck=[],seedDeck=[],best=[],completed=0,fitted=0;
  const seen=new Set(),settings=opts.settings;
  let latest=null;
  const publish=(type,last)=>postMessage({type,best,completed,fitted,forms:seen.size,last,latest});
  const direction=opts.goal==='shade'?-1:1;
  const compare=(a,b)=>b.count-a.count||direction*(b.exposure-a.exposure)||b.faces-a.faces||b.levels-a.levels||b.bays-a.bays||a.iteration-b.iteration;
  try{
    if(settings)settings.rays=await studyRays(settings);
    for(let i=1;i<=opts.iterations;i++){
      controller.signal.throwIfAborted();
      if(!formDeck.length)formDeck=deal(forms);if(!plantDeck.length)plantDeck=deal(catalogue);if(!seedDeck.length)seedDeck=deal(seeds);
      const form=formDeck.pop(),key=form.id+(form.twist?'-T':'-S');
      const trial={...form,iteration:i,key,config:randomConfig(plants.get(plantDeck.pop()),random),layoutSeed:seedDeck.pop(),quantity:opts.quantity};
      const original=await geometry(form.id),layers=opts.features?.[key];
      const data=layers?composeFeatures(original,layers).data:original;
      const layout=buildTrial(data,trial,plants,opts.saved[key]||[]);
      trial.count=layout.added.length;trial.exposure=0;
      if(trial.count){
        if(settings){publish('progress','Tracing sunlight for trial '+i);trial.exposure=await crownSun(data,trial,layout,plants,settings);}
        const used=layout.added.map(it=>layout.hosts[it.host]);
        trial.faces=new Set(used.map(h=>h.face)).size;trial.levels=new Set(used.map(h=>h.level)).size;trial.bays=new Set(used.map(h=>h.id)).size;
        latest=trial;best.push(trial);best.sort(compare);best.length=Math.min(10,best.length);fitted++;
      }
      completed++;seen.add(key);
      if(i%8===0||i===1||(fitted===1&&trial.count)){publish('progress','');await new Promise(r=>setTimeout(r,0));}
    }
    publish('done','');
  }catch(e){if(controller.signal.aborted)publish('stopped','');else publish('error',e.message);}
}
onmessage=({data})=>{if(data.type==='stop')controller.abort();else run(data);};
