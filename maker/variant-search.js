import {plantName} from './catalogue.js';
import {composeFeatures} from './tower-features.js';
import {stageNames,metres} from './rules.js';
import {buildTrial} from './variant-trial.js';
import {TowerView} from './view.js';

export function bindVariantSearch(context,apply){
  const el=id=>document.getElementById(id);
  const inputs=['solveScope','solveSpecies','solveGoal','solveQuantity','solveIterations','solveSeed','solveSeedExact'];
  let worker,opts,best=[],viewer,previewRequest=0,latest,watching=false,watchBusy=false,watched=0,chosenTrial=null;
  const selected=()=>best[Number(el('solveRank').value)];
  function describe(){
    el('solveMethod').textContent=el('solveGoal').value==='fit'
      ?'Tries both tower forms, growth stages, holders and layout seeds. Ranks by placements that fit, then by spread across faces, levels and bays.'
      :'Ranks by placements that fit, then by crown exposure using the current sunlight settings. Each fitting trial runs in the browser.';
  }
  function description(t){
    const p=opts.byPlant.get(t.config.plant),c=t.config;
    const exposure=opts.settings?' · Crown mean '+(opts.settings.mode==='instant'?Math.round(t.exposure*100)+'% sunlit':t.exposure.toFixed(2)+' h'):'';
    const dims=c.type==='Reference assembly'?'':` · ${[c.width,c.depth,c.height].map(metres).join(' × ')} m · plant size ${Math.round(c.size*100)}%`;
    return `${plantName(p)} · ${stageNames[c.stage]} · ${c.type}${dims} · layout seed ${t.layoutSeed}. ${t.count}/${t.quantity} placements on ${t.faces} faces and ${t.levels} levels${exposure}.`;
  }
  function detail(){const t=selected();if(t)el('solveDetail').textContent=description(t);}
  function running(b){
    for(const id of inputs)el(id).disabled=b;
    el('startSolve').disabled=b;el('stopSolve').hidden=!b;el('watchSolve').hidden=!b;el('seeSolve').disabled=b;el('useSolve').disabled=b;
  }
  function finish(){worker?.terminate();worker=null;running(false);}
  function progress(data){
    best=data.best;
    el('solveRank').replaceChildren(...best.map((t,i)=>new Option(`${i+1}. ${opts.byCase.get(t.id).code} · ${t.twist?'45° twist':'Straight'} · trial ${t.iteration}`,String(i))));
    const index=best.findIndex(t=>t.iteration===chosenTrial);el('solveRank').selectedIndex=Math.max(0,index);
    if(index<0)chosenTrial=null;
    el('solveResults').hidden=!best.length;detail();
    const state={done:'Complete',stopped:'Stopped',error:'Interrupted',progress:'Searching'}[data.type];
    el('solveProgress').textContent=`${state} · seed ${opts.seed} · ${data.completed}/${opts.iterations} trials · ${data.forms} tower forms tried · ${data.fitted} fitting layouts.`+(data.last?' '+data.last:'');
    latest=data.latest;el('watchProgress').textContent=el('solveProgress').textContent;if(watching)watch();
    if(data.type!=='progress')finish();
  }
  function start(){
    if(worker)return;
    for(const id of inputs)if(!el(id).reportValidity())return;
    const {atlas,plants,cfg,tower,book,study,members}=context(),scope=el('solveScope').value,goal=el('solveGoal').value;
    const designs=atlas.cases.filter(t=>scope==='all'||(scope==='design'?t.id===tower.id:t.family===tower.family)).map(t=>t.id);
    const parameters={seed:Number(el('solveSeed').value),iterations:Number(el('solveIterations').value),quantity:Number(el('solveQuantity').value),
      designs,plants,members,features:{...book.features},saved:{...book.cases},species:el('solveSpecies').value==='current'?cfg.plant:null,goal,settings:goal==='fit'?null:study()};
    if(!parameters.species && members && !members.length){el('solveProgress').textContent='Add at least one species to your plant basket.';return;}
    opts={...parameters,byCase:new Map(atlas.cases.map(t=>[t.id,t])),byPlant:new Map(plants.map(p=>[p.id,p]))};
    best=[];latest=null;watched=0;chosenTrial=null;el('solveResults').hidden=true;el('solveProgress').textContent='Starting search…';running(true);
    worker=new Worker(new URL('./variant-worker.js',import.meta.url),{type:'module'});
    worker.onmessage=e=>progress(e.data);worker.onerror=e=>{el('solveProgress').textContent=e.message;finish();};
    worker.postMessage(parameters);
  }
  async function openResult(use,t=selected()){
    const run=opts,token=++previewRequest;if(!t)return;
    const res=await fetch('data/cases/'+t.id+'.json');if(!res.ok)throw Error('Could not load the trial tower.');
    const original=await res.json();if(token!==previewRequest||opts!==run)return;
    const layers=run.features?.[t.key],data=layers?composeFeatures(original,layers).data:original;
    const saved=run.saved[t.key]||[];
    const layout=buildTrial(data,t,run.byPlant,saved);
    if(use){
      if(JSON.stringify(context().book.features?.[t.key]||{})!==JSON.stringify(layers||{}))throw Error('The tower features changed. Run the search again for this design.');
      if(JSON.stringify(context().book.cases[t.key]||[])!==JSON.stringify(saved))throw Error('The saved planting on this tower has changed. Run the search again to apply a current result.');
      await apply(t,layout);return;
    }
    const dialog=el('solveDialog');if(!dialog.open)dialog.showModal();
    el('watchProgress').hidden=!watching;el('solveTitle').textContent=run.byCase.get(t.id).code+' · '+(t.twist?'45° twist':'Straight')+' · Trial '+t.iteration;
    el('solveCaption').textContent=description(t);viewer??=new TowerView(el('solveCanvas'),()=>{});
    viewer.setTowerColour(el('towerColour').value);viewer.load(data,layout.hosts,t.twist);if(!watching||!watched)viewer.home();viewer.resize();await viewer.placements(layout.items,run.byPlant,token);
  }
  async function watch(){
    if(!watching||watchBusy||!latest||latest.iteration===watched)return;
    watchBusy=true;const candidate=latest;
    try{await openResult(false,candidate);}
    catch(e){el('solveCaption').textContent=e.message;}
    finally{watched=candidate.iteration;watchBusy=false;if(watching&&latest?.iteration!==watched)watch();}
  }
  function changed(){
    if(worker)return;best=[];opts=null;previewRequest++;el('solveResults').hidden=true;el('solveProgress').textContent='';describe();
  }
  for(const id of inputs)el(id).addEventListener('input',changed);
  el('catalogueSelect').addEventListener('change',()=>{if(worker)finish();changed();});
  el('solveSeed').oninput=()=>{el('solveSeedExact').value=el('solveSeed').value;};
  el('solveSeedExact').oninput=()=>{if(el('solveSeedExact').validity.valid&&el('solveSeedExact').value!=='')el('solveSeed').value=el('solveSeedExact').value;};
  el('solveSeedExact').onblur=()=>{el('solveSeedExact').value=el('solveSeed').value;};
  el('solveRank').onchange=()=>{chosenTrial=selected()?.iteration??null;detail();};const failure=e=>{el('solveProgress').textContent=e.message;};
  el('startSolve').onclick=()=>{try{start();}catch(e){finish();failure(e);}};
  el('stopSolve').onclick=()=>{worker?.postMessage({type:'stop'});el('solveProgress').textContent='Stopping after the current trial…';};
  el('watchSolve').onclick=()=>{
    watching=true;watched=0;el('solveTitle').textContent='Live trials';el('solveCaption').textContent='Waiting for a fitting layout…';
    el('watchProgress').hidden=false;el('watchProgress').textContent=el('solveProgress').textContent;el('solveDialog').showModal();watch();
  };
  el('solveDialog').addEventListener('close',()=>{watching=false;previewRequest++;});
  el('seeSolve').onclick=()=>openResult(false).catch(failure);el('useSolve').onclick=()=>openResult(true).catch(failure);
  el('closeSolve').onclick=()=>el('solveDialog').close();describe();
}
