import {architecture} from './view.js';
import {composeFeatures,featureTypes} from './tower-features.js';
import {plantName} from './catalogue.js';

const noMass=[];
for(let z=0;z<25;z++)for(let y=0;y<8;y++)for(let x=0;x<8;x++)noMass.push([x,y,z]);
function triangles(base,changes,twist,part){
  const built=architecture({...base,removed:noMass,decks:[],guards:[],beams:[],slots:[],frame:null,facadeGroups:[],...changes},twist);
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
  const {data}=composeFeatures(base,layers);
  const facadeDecks=new Set(),facadeBeams=new Set();
  for(const group of base.facadeGroups||[]){
    group.decks.forEach(i=>facadeDecks.add(i));group.beams.forEach(i=>facadeBeams.add(i));
    hardware(group.label||'Façade study '+group.id,{decks:group.decks.map(i=>base.decks[i]),beams:group.beams.map(i=>base.beams[i]),frame:group.frame?base.frame:null,slots:group.frame?base.slots:[]});
  }
  if(base.decks.length)hardware('Original decks and balconies',{decks:base.decks.filter((d,i)=>!facadeDecks.has(i))});
  if(base.beams.length)hardware('Original structural members',{beams:base.beams.filter((b,i)=>!facadeBeams.has(i))});
  if(data.baseGuards.length)hardware(base.facadeGroups?.length?'Tower guardrails':'Original guardrails',{guards:data.baseGuards});
  if(base.slots?.length&&base.frame&&!base.facadeGroups?.some(g=>g.frame))hardware('Original frame assemblies',{slots:base.slots,frame:base.frame});
  for(const feature of featureTypes){
    const parts=data.featureParts.filter(p=>p.id===feature.id);
    if(!parts.length)continue;
    hardware(feature.name+' · '+parts.length+' added',{decks:parts.map(p=>data.decks[p.deckStart]),
      guards:parts.flatMap(p=>data.guards.slice(p.guardStart,p.guardEnd)),beams:parts.flatMap(p=>data.beams.slice(p.beamStart,p.beamEnd))});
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
