import {plantName} from './catalogue.js';
import {faces,spec,stageNames} from './rules.js';
import {refitRecipe,arrangeNew,configFor,configurations,plantingSites,positionOnPilot,planPilot} from './pilot-layout.js';
import {editTargets} from './pilot-picker.js';

const $=id=>document.getElementById(id);
const mk=(tag,label)=>{const e=document.createElement(tag);if(label)e.textContent=label;return e;};
const btn=(label,fn)=>{const b=mk('button',label);b.type='button';b.onclick=fn;return b;};
const n=v=>Number(v.toFixed(2));
const siteName=s=>(s.style||s.kind)+' · '+faces[s.face]+' · '+(s.z>=100?'roof':'floor '+s.level)+' · '+n(s.w)+' × '+n(s.d)+' m · '+s.id;
const svgNS='http://www.w3.org/2000/svg';
function svg(tag,attrs){const el=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;}

export function pilotStudio({read,commit,undo,modelPreview,provisions,previewPart,buildPart,openTower,closeTower}){
  let state,sites=[],bySite=new Map(),sample,entries=[],selected=new Set(),choice=0,mode='single',scope='sample';
  let basketKey='',caseKey='',oldHosts,oldItems,brush,showing=false,plan,receipt;
  let storedPilot,preferred;
  const section=$('pilotStudio'),modeSelect=$('placementMode'),sampleSelect=$('pilotSample'),list=$('recipeList'),stage=$('pilotPlan');
  const msg=text=>{$('pilotMessage').textContent=text;};
  const hideExtras=()=>{$('provisionList').replaceChildren();};
  function save(){
    if(!sample||!caseKey)return;
    const value={sample:sample.id,entries,selected:[...selected],scope,mode};
    try{localStorage.setItem('lagos.pilot.'+caseKey,JSON.stringify(value));}catch{}
  }
  function allowed(){
    return sites.filter(s=>s.kind!=='Wall'||sample?.kind==='Wall');
  }
  function setScope(value){
    scope=value;
    selected=new Set(allowed().filter(s=>{
      if(value==='sample')return s===sample;
      if(value==='whole')return true;
      if(value.startsWith('face'))return s.face===Number(value.slice(4))&&s.kind!=='Roof';
      return s.kind===value;
    }).map(s=>s.id));
    updateTargets();
  }
  function updateTargets(){
    plan=null;receipt=null;hideExtras();
    $('pilotResults').replaceChildren();$('approvePilot').hidden=true;$('undoPilot').hidden=true;
    $('pilotRegion').value=scope;
    $('pilotSelection').textContent=selected.size+' target'+(selected.size===1?'':'s')+' · '+entries.length+' per target · '+(selected.size*entries.length).toLocaleString()+' requested';
    $('checkPilot').disabled=!entries.length||!selected.size;
    save();
  }
  function chooseSample(id,keep=true){
    const site=bySite.get(id);if(!site)return;
    sample=site;sampleSelect.value=id;choice=0;
    if(!keep||!entries.length){
      entries=[];
      for(const id of state.members){const plant=state.byPlant.get(id);entries.push(arrangeNew(site,configFor(plant,site),entries,state.byPlant,state.twist));}
    }
    $('pilotDimensions').textContent=siteName(site);
    if(scope==='sample')selected=new Set([site.id]);
    drawRecipe();updateTargets();
  }
  function sync(force=false){
    state=read();
    if(!state.ready||!state.data||!state.members.length){
      section.hidden=true;$('pilotModeRow').hidden=true;
      $('singlePlacement').hidden=!!state.source;$('mixPanel').hidden=!state.source;
      basketKey='';return;
    }
    const source=state.source||'',key=state.key+'|'+(source||'single'),memberKey=state.members.join(',');
    const changedTower=key!==caseKey,changedSites=oldHosts!==state.hosts;
    if(changedTower){
      if(brush)closeTower();
      caseKey=key;entries=[];selected.clear();receipt=null;scope='sample';
      try{storedPilot=JSON.parse(localStorage.getItem('lagos.pilot.'+key));}catch{storedPilot=null;}
      mode=storedPilot?.mode||(source==='My plant basket'?'pilot':'single');
      if(!['single','pilot'].includes(mode))mode='single';
    }
    $('pilotModeRow').hidden=false;modeSelect.value=mode;
    modeSelect.options[0].textContent=source?'Distribute a total':'Place individual plants';
    section.hidden=mode!=='pilot';$('mixPanel').hidden=mode==='pilot'||!source;$('singlePlacement').hidden=mode==='pilot'||!!source;
    if(changedSites){
      sites=plantingSites(state.data,state.hosts,state.keys,state.tower);bySite=new Map(sites.map(s=>[s.id,s]));
      sampleSelect.replaceChildren(...sites.map(s=>new Option(siteName(s),s.id)));
      $('pilotTargetList').replaceChildren(...sites.map(s=>new Option(siteName(s),s.id)));
      oldHosts=state.hosts;
    }
    if(!sites.length)return;
    if(changedTower||changedSites||memberKey!==basketKey||force){
      hideExtras();
      const last=changedTower?storedPilot:null;
      const best=sites.find(s=>s.members.some(m=>m.h.id===state.selected)&&s.kind!=='Wall')||sites.find(s=>s.kind!=='Wall')||sites[0];
      const preferredSite=preferred?.key===state.key&&bySite.get(preferred.id);
      sample=preferredSite||bySite.get(last?.sample)||(!changedTower&&bySite.get(sample?.id))||best;
      if(last?.entries&&Array.isArray(last.entries))entries=last.entries.filter(e=>state.members.includes(e.config?.plant)&&Number.isFinite(e.x)&&Number.isFinite(e.y)&&e.config.stage>=0&&e.config.stage<=2);
      entries=entries.filter(e=>state.members.includes(e.config.plant));
      for(const id of state.members)if(!entries.some(e=>e.config.plant===id)){
        const p=state.byPlant.get(id);entries.push(arrangeNew(sample,configFor(p,sample),entries,state.byPlant,state.twist));
      }
      if(last){scope=last.scope||'sample';selected=new Set((last.selected||[]).filter(id=>bySite.has(id)));}
      else selected=new Set([...selected].filter(id=>bySite.has(id)));
      if(preferredSite){scope='sample';entries=refitRecipe(sample,entries,state.byPlant,state.twist);}
      basketKey=memberKey;chooseSample(sample.id,true);
    }else if(oldItems!==state.items){updateTargets();}
    oldItems=state.items;
  }
  function drawRecipe(){
    sampleSelect.value=sample.id;list.replaceChildren();
    for(const id of state.members){
      const p=state.byPlant.get(id),own=entries.filter(e=>e.config.plant===id);
      const row=mk('div');row.className='recipe-row';
      const img=mk('img');img.src='data/plant-cards/'+id+'.webp';img.alt='';
      const label=mk('strong',plantName(p)),qty=mk('input');qty.type='number';qty.min='1';qty.max='1000';qty.value=own.length;
      qty.setAttribute('aria-label',plantName(p)+' per target');qty.onchange=()=>{
        if(!qty.reportValidity()||!Number.isInteger(qty.valueAsNumber))return;
        if(entries.length-own.length+qty.valueAsNumber>1000){qty.value=own.length;msg('A pilot can hold up to 1,000 placements.');return;}
        const others=entries.filter(e=>e.config.plant!==id);const next=[...others,...own.slice(0,qty.valueAsNumber)];
        while(next.length<others.length+qty.valueAsNumber)next.push(arrangeNew(sample,own[0]?.config||configFor(p,sample),next,state.byPlant,state.twist));
        entries=next;choice=Math.min(choice,entries.length-1);drawRecipe();updateTargets();
      };
      const holder=mk('select');holder.ariaLabel=plantName(p)+' holder';
      for(const c of configurations(p))holder.add(new Option(c.type,c.type));
      holder.value=own[0]?.config.type||'';
      holder.onchange=()=>{
        const c={...configurations(p).find(c=>c.type===holder.value),stage:own[0]?.config.stage??2};
        const next=entries.filter(e=>e.config.plant!==id);
        for(let i=0;i<own.length;i++)next.push(arrangeNew(sample,c,next,state.byPlant,state.twist));
        entries=next;drawRecipe();updateTargets();
      };
      const growth=mk('select');growth.setAttribute('aria-label',plantName(p)+' growth stage');
      stageNames.forEach((name,i)=>growth.add(new Option(name,i)));growth.value=own[0]?.config.stage??2;
      growth.onchange=()=>{
        for(const entry of own)entry.config={...entry.config,stage:Number(growth.value)};
        drawRecipe();updateTargets();
      };
      row.append(img,label,holder,growth,qty);list.append(row);
    }
    $('pilotPlant').replaceChildren(...entries.map((e,i)=>new Option((i+1)+' · '+plantName(state.byPlant.get(e.config.plant)),i)));
    $('pilotPlant').value=choice;drawPlan();
  }
  const screen={left:32,top:25,w:656,h:182,scale:1,x0:0,y0:0};
  function drawPlan(){
    if(!sample)return;
    const {w,d}=sample;const k=Math.min(screen.w/w,screen.h/d);
    screen.scale=k;screen.x0=360-w*k/2;screen.y0=117-d*k/2;
    const at=(u,v)=>[screen.x0+(u-sample.u+w/2)*k,screen.y0+(v-sample.v+d/2)*k];
    const polygon=svg('polygon',{points:sample.polygon.map(p=>at(...p).join(',')).join(' '),fill:'#edf2e8',stroke:'#35654e','stroke-width':2});
    stage.replaceChildren(polygon);
    for(const {h,u,v} of sample.members){
      const [x,y]=at(u-h.w/2,v-h.d/2);stage.append(svg('rect',{x,y,width:h.w*k,height:h.d*k,fill:'none',stroke:'#b4c4b8','stroke-dasharray':'4 4'}));
    }
    const coords=[];
    entries.forEach((e,i)=>{
      const p=state.byPlant.get(e.config.plant),s=spec(p,e.config),point=positionOnPilot(sample,e,state.byPlant,state.twist);
      const x=360+(point.displayX??e.x)*w*k,y=117+(point.displayY??e.y)*d*k;
      const item=svg('g',{'data-entry':i,class:'pilot-item'});
      item.append(svg('rect',{x:x-s.w*k/2,y:y-s.d*k/2,width:s.w*k,height:s.d*k,rx:2,transform:'rotate('+((point.pose?.railAngle||0)*180/Math.PI)+' '+x+' '+y+')',fill:point.problem?'#f2c4ac':i===choice?'#9ccaae':'#c6dbc7',stroke:i===choice?'#143f30':'#658673','stroke-width':i===choice?2:1}));
      const reach=Math.max(9,Math.min(14,s.w*k/2));item.append(svg('circle',{cx:x,cy:y,r:reach,fill:point.problem?'#9b3c23':i===choice?'#184d39':'#476a50'}));
      const text=svg('text',{x,y:y+4,'text-anchor':'middle',fill:'white','font-size':11});text.textContent=i+1;item.append(text);coords.push(item);
    });
    for(const item of coords)stage.append(item);
    if(coords[choice])stage.append(coords[choice]);
    const e=entries[choice],p=e&&state.byPlant.get(e.config.plant);
    $('pilotNudge').textContent=p?plantName(p)+' · '+e.config.type+(spec(p,e.config).mount==='rail'?' · fixed to rail':''):'';
  }
  let drag=null;
  stage.onpointerdown=e=>{
    const item=e.target.closest('[data-entry]');if(!item)return;
    choice=Number(item.dataset.entry);drag=e.pointerId;stage.setPointerCapture(drag);$('pilotPlant').value=choice;drawPlan();
  };
  stage.onpointermove=e=>{
    if(drag!==e.pointerId)return;const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform(stage.getScreenCTM().inverse());
    const entry=entries[choice];entry.x=Math.max(-.5,Math.min(.5,(pos.x-360)/(sample.w*screen.scale)));
    entry.y=Math.max(-.5,Math.min(.5,(pos.y-117)/(sample.d*screen.scale)));drawPlan();
  };
  stage.onpointerup=stage.onpointercancel=()=>{if(drag!==null){drag=null;updateTargets();}};
  $('pilotPlant').onchange=()=>{choice=Number($('pilotPlant').value);drawPlan();};
  for(const [id,x,y] of [['pilotLeft',-.1,0],['pilotRight',.1,0],['pilotIn',0,-.1],['pilotOut',0,.1]]){
    $(id).onclick=()=>{const e=entries[choice];if(!e)return;e.x=Math.max(-.5,Math.min(.5,e.x+x/sample.w));e.y=Math.max(-.5,Math.min(.5,e.y+y/sample.d));drawPlan();updateTargets();};
  }
  modeSelect.onchange=()=>{mode=modeSelect.value;sync();save();};sampleSelect.onchange=()=>{preferred=null;chooseSample(sampleSelect.value);};
  $('pilotRegion').onchange=()=>{if($('pilotRegion').value==='custom'){scope='custom';updateTargets();}else setScope($('pilotRegion').value);};
  $('pilotStartPick').onclick=()=>pick(false);$('pilotChooseSurface').onclick=()=>pick(true);
  function pick(pilotMode){
    openTower();endBrush();
    brush=editTargets({view:state.view,sites:pilotMode?sites:allowed(),selected:pilotMode?[sample.id]:selected,pilotMode,
      onChange:ids=>{if(pilotMode){preferred=null;chooseSample(ids[0]);}else{scope='custom';selected=new Set(ids);updateTargets();}},
      onDone:()=>{endBrush();closeTower();}});
  }
  function endBrush(){brush?.();brush=null;}
  $('pilotAddTarget').onclick=()=>{scope='custom';selected.add($('pilotTargetList').value);updateTargets();};
  $('pilotRemoveTarget').onclick=()=>{scope='custom';selected.delete($('pilotTargetList').value);updateTargets();};
  $('pilotClearTargets').onclick=()=>{scope='custom';selected.clear();updateTargets();};
  function inspectPlan(){
    const targets=[...selected].map(key=>bySite.get(key)).filter(Boolean);
    return planPilot(targets,entries,state);
  }
  function showReport(){
    plan=inspectPlan();hideExtras();
    const out=$('pilotResults');out.replaceChildren(mk('strong',plan.complete+' of '+selected.size+' targets fit · '+plan.accepted.length+' placements'));
    if(plan.rejected.length){
      const details=mk('details');details.append(mk('summary','Review '+plan.rejected.length+' skipped targets'));
      const byFailure=new Map();
      for(const {site,errors} of plan.rejected)for(const [id,reason] of errors){
        const p=state.byPlant.get(id),why=(p?plantName(p)+' · ':'')+reason;
        if(!byFailure.has(why))byFailure.set(why,{id,site,count:0,reason});byFailure.get(why).count++;
        details.append(mk('p',siteName(site)+' — '+why));
      }
      for(const {id,site,count,reason} of byFailure.values()){
        const p=state.byPlant.get(id),layout=/overlap|position is outside|intersects/i.test(reason);
        const description=layout?(p?plantName(p)+': ':'')+reason+'. Move the pot in the pilot or choose another target.':(p?site.kind+' cannot support '+plantName(p)+' here. ':'')+reason;
        out.append(mk('p',description+' · '+count+' target'+(count===1?'':'s')));
        if(p&&!layout&&!/ground|1,000/i.test(reason))out.append(btn('Make provision for '+plantName(p),()=>suggest(site,p)));
      }
      out.append(details);
    }
    $('approvePilot').hidden=!plan.complete;$('approvePilot').textContent='Apply to '+plan.complete+' fitting target'+(plan.complete===1?'':'s');
    return plan;
  }
  $('checkPilot').onclick=showReport;
  $('approvePilot').onclick=()=>{
    if(!plan)return;
    const check=inspectPlan();if(!check.accepted.length||check.accepted.length!==plan.accepted.length){showReport();return;}
    const {complete,accepted,replaced}=check;
    const fresh=accepted.map(x=>({...x,id:'pilot-'+crypto.randomUUID()}));
    receipt=commit(state.items.filter(it=>!replaced.has(it)).concat(fresh));plan=null;
    $('approvePilot').hidden=true;$('pilotResults').replaceChildren(mk('strong',fresh.length+' placements applied to '+complete+' targets.'));$('undoPilot').hidden=false;
  };
  $('undoPilot').onclick=()=>{if(receipt&&receipt===read().undo){undo();msg('Restored the previous planting.');}receipt=null;$('undoPilot').hidden=true;};
  $('inspectPilot').onclick=()=>{
    const check=planPilot([sample],entries,state);
    if(!check.complete){scope='sample';selected=new Set([sample.id]);updateTargets();showReport();return;}
    showing=true;modelPreview(sample,check);msg('Previewing this pilot on the tower.');
  };
  function suggest(site,p){
    const box=$('provisionList');box.replaceChildren(mk('h3','Make provision for '+plantName(p)),mk('p',siteName(site)));
    const options=provisions(site,p,entries);
    if(!options.length){box.append(mk('p','No additional style fits the complete planting mix here with these holders and clearances. Try a different holder, growth stage or location.'));return;}
    for(const option of options){
      const card=mk('div');card.className='provision-card';const image=mk('img');image.src=option.image;image.alt=option.name;
      card.append(image,mk('strong',option.name),mk('small',option.dimensions),btn('Preview on tower',()=>previewPart(option)),btn('Add beside existing style',()=>{
        const id=buildPart(option);if(!id){msg('The tower changed. Check this placement again.');hideExtras();return;}
        sync(true);entries=option.recipe;chooseSample(id,true);setScope('sample');showReport();msg('New support added. Review the fitting arrangement before applying it.');
      }));box.append(card);
    }
  }
  const handle=$('pilotDrag');
  handle.ondragstart=e=>{e.dataTransfer.setData('application/x-lagos-pilot','pilot');e.dataTransfer.effectAllowed='copy';$('towerWindow').classList.add('drop-ready');};
  handle.ondragend=()=>$('towerWindow').classList.remove('drop-ready');
  const dock=$('towerWindow');
  dock.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('application/x-lagos-pilot')){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
  dock.addEventListener('drop',e=>{
    if(!e.dataTransfer.types.includes('application/x-lagos-pilot'))return;e.preventDefault();dock.classList.remove('drop-ready');
    // Keep the drop provisional. Use the same depth-tested picking pass as a click.
    const point={x:e.clientX,y:e.clientY},reader=editTargets({view:state.view,sites:allowed(),selected:[],onChange:()=>{},pilotMode:true,probeOnly:true,onDone:()=>{}});
    const key=reader.hitAt(point.x,point.y);reader();
    if(!key){msg('Drop onto a visible receiving surface, or use Highlight on tower.');return;}
    scope='custom';selected=new Set([key]);updateTargets();showReport();
  });
  return {sync,endBrush,prefer(id,key){preferred={id,key};sync(true);},finishPreview(){if(showing){showing=false;return true;}return false;}};
}
