import {plantName} from './catalogue.js';
const el=id=>document.getElementById(id);
const preference='lagos-green-maker.working-catalogue.v1';

export function habitatCatalogues(data,plants,shelf,choose,read,apply,undo){
  const byPlant=new Map(plants.map(p=>[p.id,p]));
  const full={name:'Biodiversity · all habitats',members:plants.map(p=>p.id),conditions:[]};
  const records=new Map([full,...data.catalogues].map(c=>[c.name,c]));
  const select=el('catalogueSelect');
  const bag={name:'My plant basket',members:[],conditions:[]},bagKey='lagos-green-maker.plant-basket.v1';
  try{bag.members=[...new Set(JSON.parse(localStorage.getItem(bagKey))||[])].filter(id=>byPlant.has(id));}catch{}
  records.set(bag.name,bag);select.add(new Option(bag.name,bag.name));
  select.add(new Option(full.name,full.name));
  const group=document.createElement('optgroup');group.label='Biodiversity · habitat catalogues';
  for(const c of data.catalogues)group.append(new Option(c.name+' ('+c.members.length+')',c.name));
  select.append(group);
  const source=el('placementSource');
  source.replaceChildren(...Array.from(select.children,node=>node.cloneNode(true)));
  source.options[0].textContent='Selected plant';
  source.onchange=()=>{select.value=source.value;change();};
  let worker,receipt;
  function refresh(){
    const state=read(),regional=el('mixScope').value!=='tower';
    el('undoMix').hidden=!receipt||state.undo!==receipt;
    el('mixBay').hidden=!regional;
    el('mixTarget').textContent=state.towerName+(el('mixScope').value==='picked'?' · '+state.picked+' selected bays':regional?' · '+state.bayName:'');
  }
  function clear(){
    worker?.terminate();worker=null;receipt=null;
    el('applyMix').disabled=!records.get(select.value)?.members.length;el('undoMix').hidden=true;
    el('mixResult').textContent='';el('mixBreakdown').hidden=true;el('mixBreakdown').open=false;
  }
  function change(pick=true){
    clear();
    const c=records.get(select.value);
    source.value=select.value;
    el('singlePlacement').hidden=!!c;
    el('emptyBagLink').hidden=c!==bag||!!bag.members.length;
    el('solveSpecies').options[0].textContent=c?c.name+' ('+c.members.length+' species)':'Whole plant catalogue';
    el('mixPanel').hidden=!c;
    shelf.useCatalogue(c===bag?null:c?.members);
    if(c){
      el('mixName').textContent=c.name;
      el('mixContext').textContent=c.members.length+' species in the catalogue. '+c.conditions.join(' · ');
      const current=read().plant;
      if(pick && c!==bag && !c.members.includes(current))choose(c.members[0]);
      el('applyMix').disabled=!c.members.length;
      el('applyMix').textContent=c===bag?'Apply plant basket':'Apply catalogue';
    }
    refresh();try{localStorage.setItem(preference,select.value);}catch{}
    document.dispatchEvent(new Event('maker-catalogue-change'));
  }
  function run(){
    const c=records.get(select.value),scope=el('mixScope').value;
    if(!c?.members.length||!el('mixQuantity').reportValidity()||!el('mixSeed').reportValidity())return;
    const quantity=el('mixQuantity').valueAsNumber,seed=el('mixSeed').valueAsNumber;
    if(!Number.isInteger(quantity)||!Number.isInteger(seed))return;
    clear();
    const before=read(c.name,scope);
    if(scope==='picked'&&!before.picked){el('mixResult').textContent='Select bays on the tower first.';return;}
    if(!before.ready){el('mixResult').textContent='Wait for the tower to load and select a receiving surface.';return;}
    const members=c.members.map(id=>byPlant.get(id));
    el('applyMix').disabled=true;el('mixResult').textContent='Checking holders and available space…';
    worker=new Worker(new URL('./habitat-worker.js',import.meta.url),{type:'module'});
    worker.onerror=event=>{clear();el('mixResult').textContent=event.message||'The catalogue could not be placed. Try again.';};
    worker.onmessage=({data:{added,reports}})=>{
      clear();
      const now=read();
      if(!now.ready||now.token!==before.token||now.items!==before.items||(scope!=='tower'&&now.selected!==before.selected)){
        el('mixResult').textContent='The tower or region changed. Apply again to use the current layout.';return;
      }
      if(added.length)receipt=apply(before.fixed.concat(added));
      el('undoMix').hidden=!receipt;
      const richness=reports.filter(r=>r.count>0).length;
      el('mixResult').textContent=added.length+' of '+quantity+' placements · '+richness+' of '+members.length+' species represented · seed '+seed+'.'
        +(added.length?'':' Existing placements kept.');
      el('mixList').replaceChildren(...reports.map(r=>{
        const li=document.createElement('li');
        const reason=r.count?r.count+' placed':!r.exhausted?'Target quantity reached':r.hasSupport?'No free space':'No fitting support';
        li.textContent=plantName(byPlant.get(r.id))+' · '+reason;return li;
      }));
      el('mixBreakdown').hidden=false;
    };
    worker.postMessage({plants:members,hosts:before.hosts,twisted:before.twisted,selected:before.selected,
      fixed:before.poses,scope,seed,quantity,catalogue:c.name});
  }
  el('applyMix').onclick=run;
  el('undoMix').onclick=()=>{
    if(!receipt||receipt!==read().undo)return;
    undo();clear();el('mixResult').textContent='Restored the previous planting.';
  };
  select.onchange=()=>change();
  function toggleBag(id){
    bag.members=bag.members.includes(id)?bag.members.filter(x=>x!==id):[...bag.members,id];
    try{localStorage.setItem(bagKey,JSON.stringify(bag.members));}catch{}
    if(select.value===bag.name){
      el('emptyBagLink').hidden=!!bag.members.length;
      clear();el('mixContext').textContent=bag.members.length+' selected species.';
      el('applyMix').disabled=!bag.members.length;
      el('solveSpecies').options[0].textContent=bag.name+' ('+bag.members.length+' species)';
      el('solveSpecies').dispatchEvent(new Event('input'));
    }
    paintBag();
    document.dispatchEvent(new Event('maker-catalogue-change'));
  }
  function paintBag(){
    shelf.basket(bag.members,toggleBag);el('plantBagTitle').textContent='Plant basket · '+bag.members.length;
    el('plantBagItems').replaceChildren(...bag.members.map(id=>{
      const b=document.createElement('button');b.textContent=plantName(byPlant.get(id))+' ×';
      b.ariaLabel='Remove '+plantName(byPlant.get(id))+' from basket';b.onclick=()=>toggleBag(id);return b;
    }));
    el('usePlantBag').disabled=!bag.members.length;
  }
  paintBag();
  function placeFrom(name){
    select.value=name;change(false);
    location.hash='arrange';el('arrange').scrollIntoView({block:'start'});
  }
  el('usePlantBag').onclick=()=>placeFrom(bag.name);
  el('placeChosen').onclick=()=>placeFrom('');
  for(const id of ['mixScope','mixQuantity','mixSeed'])el(id).oninput=()=>{clear();refresh();};
  try{
    const last=localStorage.getItem(preference);
    if(records.has(last)){select.value=last;change();}
  }catch{}
  return {clear,refresh,members:()=>records.get(select.value)?.members,
    include(id){const c=records.get(select.value);if(c&&!c.members.includes(id)){select.value='';change(false);}}};
}
