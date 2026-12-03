import {architecture} from './view.js';
import {composeFeatures,featureTypes} from './tower-features.js';
import {plantName} from './catalogue.js';

const noMass=[];
for(let z=0;z<25;z++)for(let y=0;y<8;y++)for(let x=0;x<8;x++)noMass.push([x,y,z]);
function triangles(base,changes,twist,part){
  const built=architecture({...base,removed:noMass,decks:[],guards:[],beams:[],slots:[],frame:null,...changes},twist);
  const points=built[part].attributes.position.array;
  for(const geo of [built.mass,built.supports,built.wire])geo.dispose();
  return points;
}

// Keep the panel positions and normals from the completed heat map fixed,
// including virtual measuring planes where an omitted balcony would have been.
// For annual previews use area-stratified sampling *within* each surface type.
export function fixedCells(grid,values,limit=Infinity){
  const count=grid.points.length,receivers=[];
  function add(i,area){receivers.push({p:grid.points[i],area,wall:grid.kinds[i]==='Wall',expected:values?.[i]});}
  if(count<=limit){grid.areas.forEach((v,i)=>add(i,v));return receivers;}
  const buckets=new Map();
  grid.kinds.forEach((k,i)=>{if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(i);});
  const total=grid.areas.reduce((a,b)=>a+b,0);
  for(const ids of buckets.values()){
    const area=ids.reduce((sum,i)=>sum+grid.areas[i],0),n=Math.max(1,Math.min(ids.length,Math.round(limit*area/total)));
    if(n===ids.length){ids.forEach(i=>add(i,grid.areas[i]));continue;}
    let j=0,cumulative=grid.areas[ids[0]];
    const weights=new Map();
    for(let k=0;k<n;k++){
      const target=(k+.5)*area/n;
      while(cumulative<target&&j<ids.length-1)cumulative+=grid.areas[ids[++j]];
      weights.set(ids[j],(weights.get(ids[j])||0)+area/n);
    }
    for(const [i,weight] of weights)add(i,weight);
  }
  return receivers;
}

export function impactScene(state){
  const {base,twist,records,models,byPlant,layers}=state;
  const mass=triangles(base,{removed:base.removed},twist,'mass'),groups=[],meshes=[];
  function hardware(label,geometry){
    const tri=triangles(base,geometry,twist,'supports');
    if(tri.length)groups.push({label,triangles:tri});
  }
  if(base.decks.length)hardware('Original decks and balconies',{decks:base.decks});
  if(base.beams.length)hardware('Original structural members',{beams:base.beams});
  if(base.guards.length)hardware('Original guardrails',{guards:base.guards});
  if(base.slots?.length&&base.frame)hardware('Original frame assemblies',{slots:base.slots,frame:base.frame});
  for(const feature of featureTypes){
    const subset={};let count=0;
    for(const [bay,parts] of Object.entries(layers)){
      if(parts[feature.slot]===feature.id){subset[bay]={[feature.slot]:feature.id};count++;}
    }
    if(!count)continue;
    const {data}=composeFeatures(base,subset);
    hardware(feature.name+' · '+count+' added',{decks:data.decks.slice(base.decks.length),
      guards:data.guards.slice(base.guards.length),beams:data.beams.slice(base.beams.length)});
  }
  const species=new Map(),casters=new Set();
  for(const {key,p,a} of records){
    const config=JSON.parse(key),id=config.plant;
    if(!species.has(id))species.set(id,[]);
    species.get(id).push({key,p,a});
    if(casters.has(key))continue;
    const mesh=models.get(key).g;
    meshes.push({key,points:mesh.attributes.position.array,indices:mesh.index.array});casters.add(key);
  }
  const ordered=[...species.keys()].sort((a,b)=>plantName(byPlant.get(a)).localeCompare(plantName(byPlant.get(b)))||a.localeCompare(b));
  for(const id of ordered){
    const instances=species.get(id);
    groups.push({label:plantName(byPlant.get(id))+' with holder · '+instances.length,items:instances});
  }
  return {mass,groups,meshes};
}
