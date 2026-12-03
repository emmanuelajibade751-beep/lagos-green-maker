import {baySelection,bayId} from './bay-selection.js';
import {facadeStudio} from './facade-studio.js';
import {buildFacade,facadeSource,facadeKind,planFacade,parts as facadeAddress} from './facade-placement.js';
import {towerCatalogue} from './visual-catalogue.js';
import {pilotStudio} from './pilot-studio.js';
import {localPoint,plantingSites,refitRecipe,planPilot} from './pilot-layout.js';
import {solarImpact} from './sun-impact.js';
import {composeFeatures,assignFeatures,features,featureTypes,featureBarriers} from './tower-features.js';
import {hybridBuilder} from './hybrid-builder.js';
import {featureBasket} from './feature-basket.js';
import {plantName,plantShelf,towerWindow,checkpoints} from './catalogue.js';
import {habitatCatalogues} from './habitat-catalogues.js';
import {bindVariantSearch} from './variant-search.js';
import {bindControlHelp} from './control-help.js';
import {studyRays} from './sunpath.js';
import {sensorGrid} from './surface-grid.js';
import {nativeSun} from './native-sun.js';
import {TowerView,model,solarGeometry,PlantInspection} from './view.js';
import {faces,stageNames,metres,unpack,defaultConfig,holderDimensions,holderLimits,restoreHolder,spec,fit,anchor,includesHost,slotsFor,distribute,collides,hostPoint,railFitsAt} from './rules.js';

const $=id=>document.getElementById(id), val=id=>$(id).value;
const write=(id,t)=>{$(id).textContent=t;},show=(id,b)=>{$(id).hidden=!b;};
const option=(v,t)=>new Option(t,String(v));
const options=(id,list)=>$(id).replaceChildren(...list);
const numeric=id=>Number(val(id));
const storage='lagos-green-maker.planting.v1';
const appearanceKey='lagos-green-maker.appearance.v1';
const configKey=c=>JSON.stringify(c);
let atlas,plants,byPlant,view,tower,hosts=[],selected=null,cfg,twisted=false,items=[],surfaceMatches=[];
let active='choose',editing=null,draft=null,manual=false,loaded=false,request=0,frame=0,timer=null;
let nativeController=null,inspector=null,solarTimer,undoState,gesture,placedInRegion=false;
let result=null,proposal=null,drawPromise,revision=0,mapValues=null;
let book={cases:{}};
let picker,baseGeometry,hostKeys=[],featureUndo,featureViewer,featurePreviewToken=0;
let towerGallery,pilot,composedData,hybrid,hybridAnchor=null,featureVersion=0;
let facadeShop,originalTower;
const facadeUndo=new Map();
let shelf, mix, dock, goTo, batch=new Set(), basketItems;
const tab=id=>goTo?.(id);
try{const prior=JSON.parse(localStorage.getItem(storage));if(prior?.cases)book=prior;}catch{}
const snapshotKey=()=>tower.id+(twisted?'-T':'-S');
const species=()=>byPlant.get(cfg.plant),selectedHost=()=>hosts[selected];
const region=()=>val('region'),inside=h=>includesHost(h,region(),selectedHost());
const asMeters=a=>a.map(metres).join(' × ')+' m';
const clearance=h=>h.h>=1000?'open above in plan':metres(h.h)+' m nominal headroom';
const displayDepth=h=>h.backProfile?Math.max(...h.railProfile.map(p=>p[1]))-Math.min(...h.backProfile.map(p=>p[1])):h.d;
const hostName=h=>`${composedData?.hybrids?.[h.id]?.name||h.kind} · ${faces[h.face]} · ${h.z>=100?'roof':'L'+Math.min(25,h.level)} · ${metres(h.w)} × ${metres(displayDepth(h))} m · #${h.id+1}`;
const txt=(tag,str)=>{const n=document.createElement(tag);n.textContent=str;return n;};
const tell=t=>write('status',t);
const fail=e=>{
  if(e.name==='AbortError')return;
  console.error(e);
  const message=e.message||String(e);
  tell(message);write('solarResult',message);write('dockCaption',message);
  if(!shelf)write('shelfCount',message);
};
function save(){
  book.last={id:tower.id,twist:twisted,plant:cfg.plant};
  book.cases[snapshotKey()]=items;
  (book.controls??={})[snapshotKey()]={config:{...cfg},selected,region:region(),seed:numeric('seed'),quantity:numeric('quantity'),batch:[...batch]};
  try{localStorage.setItem(storage,JSON.stringify(book));write('saved','Saved locally');}catch{write('saved','Storage unavailable');}
}
function stopPlay(){clearInterval(timer);timer=null;write('play','Play stages');}
function stopJob(){if(nativeController){nativeController.abort();nativeController=null;}show('stopSolar',false);$('run').disabled=false;$('opt').disabled=false;}
function queueSun(){
  clearTimeout(solarTimer);
  if(active!=='evaluate'||!loaded||selected===null||!$('liveSolar').checked)return;
  write('solarResult','Waiting for the latest edit…');
  solarTimer=setTimeout(()=>evaluate().catch(fail),450);
}
function stale(live=true){
  solarImpact.clear();
  clearTimeout(solarTimer);stopJob();revision++;proposal=null;
  if(mapValues){mapValues=null;view.clearSolar();pads();}show('exportSolar',false);
  show('comparison',false);write('optText','');
  if(result){
    write('solarResult','Layout or study settings changed. Run again for this state.');
    tell('Solar study needs updating.');
  }
  result=null;
  if(live)queueSun();
}
function enterCheckpoint(target){
  const previous=active;
  active=target;
  if(target!=='evaluate'){clearTimeout(solarTimer);if(nativeController||(previous==='evaluate'&&!result))stale(false);}
  if(['evaluate','solve'].includes(target)&&draft){draft=null;draw();}
  if(target!=='evaluate'&&mapValues){mapValues=null;view.clearSolar();pads();}
  if(target==='evaluate'){
    if(result){mapValues=true;pads();drawSolarScale();}
    else queueSun();
  }
  if(target!=='evaluate'&&proposal){proposal=null;show('comparison',false);draw();}
  if(target!=='holder'&&target!=='arrange')stopPlay();
  updateHost();
}
function pickPlant(id){
  if(!loaded||!byPlant.has(id))return;
  cfg=defaultConfig(byPlant.get(id));editing=null;draft=null;placedInRegion=false;batch.clear();gesture=null;
  stopPlay();stale();autoSurface();
  write('capacity','');updateProfile();syncInputs();refreshFit();draw();save();
}
function chooseHolder(type){
  if(!loaded)return;
  if(!editing){batch.clear();placedInRegion=false;}
  draft=null;chooseContainer(type);
  if(!editing)autoSurface();
  syncInputs();refreshFit();preview();
}
function holderCards(){
  const p=species(),types=['Reference assembly',...p.options];
  const container=$('holderOptions');
  if(container.dataset.species!==p.id){
    container.dataset.species=p.id;
    container.replaceChildren(...types.map(type=>{
      const button=txt('button',type),d=holderDimensions(p,type);
      button.dataset.holder=type;
      button.append(txt('small',type==='Reference assembly'?p.holder:asMeters([d.width,d.depth,d.height])));
      button.onclick=()=>chooseHolder(type);
      return button;
    }));
  }
  for(const b of container.children)b.setAttribute('aria-pressed',String(b.dataset.holder===cfg.type));
  write('placingWhat',plantName(p)+' · '+cfg.type);
}
function updateBasket(){
  const count=items.length,summary=count.toLocaleString()+(count===1?' placement':' placements');
  const previewing=draft?.valid&&!placedInRegion&&!editing;
  const caption=previewing?'Preview · '+draft.items.length.toLocaleString()+' on tower':
    count?count.toLocaleString()+' placed':surfaceMatches.length.toLocaleString()+' matching surfaces';
  write('dockCaption',caption);
  write('towerCount',summary);write('basketCount',' · '+summary);show('basketEmpty',!count);
  if(!$('basket').open||items===basketItems)return;
  basketItems=items;
  const groups=new Map();
  for(const item of items){
    const c=item.config,face=faces[hosts[item.host].face],key=JSON.stringify([c.plant,c.type,face]);
    if(!groups.has(key))groups.set(key,{title:plantName(byPlant.get(c.plant))+' · '+c.type+' · '+face,list:[]});
    groups.get(key).list.push(item);
  }
  $('basketRows').replaceChildren(...Array.from(groups.values(),({title,list})=>{
    const row=txt('div',''),label=txt('label',title+' ('+list.length+')'),locations=document.createElement('select');
    row.className='basket-row';
    for(const [i,item] of list.entries())locations.add(option(i,hostName(hosts[item.host])+' · '+(i+1)));
    const edit=txt('button','Edit placement');
    edit.onclick=()=>{const it=list[Number(locations.value)];selectSurface(it.host,it.id);view.focus(hosts[it.host]);tab('arrange');dock.expand();};
    label.append(locations);row.append(label,edit);return row;
  }));
}
function updateProfile(){
  const p=species();write('plantName',plantName(p));write('latin',p.latin);write('plantID',p.id+'  /  '+p.category.replaceAll('_',' '));
  shelf?.select(p.id);write('holderFor',plantName(p)+' · '+p.latin);
  const img=document.createElement('img');img.loading='lazy';img.alt='Source growth stage';img.src=photoURL();
  $('referenceBody').replaceChildren(img,txt('p',p.light||p.route),txt('p',p.note+'. '+p.route+'.'),txt('p','Source model · '+p.source.split('/').at(-1)));
  const url=p.lightSources?.split(' | ')[0];
  if(url&&/^https?:\/\//.test(url)){const link=txt('a','Source for light guidance ↗');link.href=url;link.target='_blank';link.rel='noopener';$('referenceBody').append(link);}
}
function photoURL(){return '../growth_previews/comparison_'+cfg.plant+'_0'+(cfg.stage+1)+'.webp';}
function syncInputs(){
  const p=species();holderCards();
  const nominal=holderDimensions(p,cfg.type);
  for(const [key,max] of Object.entries(holderLimits)){
    const range=$(key);range.min=.01;range.max=Math.max(max,nominal[key]);range.step=.01;range.value=cfg[key];
  }
  $('stage').value=cfg.stage;$('size').value=cfg.size;
  if(numeric('quantityExact')!==numeric('quantity'))$('quantityExact').value=val('quantity');
  const custom=cfg.type!=='Reference assembly';show('dimensions',custom);show('scaler',custom);
  write('quantityLabel',custom?'Containers':p.id==='LAG-983'?'Two-rail assemblies':'Source assemblies');
  const labels={width:metres(cfg.width)+' m',depth:metres(cfg.depth)+' m',height:metres(cfg.height)+' m',
    stage:stageNames[cfg.stage],size:Math.round(cfg.size*100)+'%',seed:val('seed')};
  for(const [id,label] of Object.entries(labels))document.querySelector('output[for="'+id+'"]').textContent=label;
  const dims=spec(p,cfg);
  const holder=p.id==='LAG-983'?'Two hanging rails with 13 pots on each rail.':p.holder;
  const dimensions=custom?asMeters([cfg.width,cfg.depth,cfg.height])+' · container only':
    asMeters([dims.w,dims.d,dims.h-Math.min(0,dims.bottom)])+' · plant and holder at this stage';
  $('profile').replaceChildren(txt('p',custom?cfg.type:holder),txt('p',dimensions));
  const stageImage=$('referenceBody').querySelector('img');
  if(stageImage)stageImage.setAttribute('src',photoURL());
  show('quantity',!editing);$('quantity').parentElement.hidden=!!editing;$('seed').parentElement.hidden=!!editing;
}
function chooseContainer(type){
  cfg.type=type;cfg.size=1;
  Object.assign(cfg,holderDimensions(species(),type));
}
function autoSurface(){
  const s=spec(species(),cfg);
  if(selectedHost()&&!fit(s,selectedHost()))return;
  const h=hosts.find(h=>!fit(s,h)&&h.kind!=='Roof')||hosts.find(h=>!fit(s,h));if(h)selected=h.id;
}
function dimensionFit(s,signature){const [kind,w,d,h,rail]=signature;return !fit(s,{kind,w,d,h,rail:!!rail});}
function refreshFit(){
  if(!loaded)return;
  const s=spec(species(),cfg);
  surfaceMatches=hosts.filter(h=>!fit(s,h));
  const fits=atlas.cases.filter(c=>c.hosts.some(h=>dimensionFit(s,h)));
  const families=new Map();for(const c of fits){if(!families.has(c.family))families.set(c.family,[]);families.get(c.family).push(c);}
  const opts=Array.from(families,([name,cases])=>{const group=document.createElement('optgroup');group.label=name;
    for(const c of cases)group.append(option(c.id,c.code+' · '+c.name+(c.stage?' · '+c.stage:'')));return group;});
  options('suggestions',opts);if(fits.includes(tower))$('suggestions').value=tower.id;
  $('openMatch').disabled=!fits.length;
  $('inspect').disabled=!surfaceMatches.length;
  write('matches',surfaceMatches.length?`${surfaceMatches.length} candidate surfaces here. ${fits.length} of 256 designs match the selected assembly.`:
    `No matching surface on this tower. ${fits.length?fits.length+' other designs have candidates.':s.ground?'This stage requires connected ground.':'Check the support or try a different container.'}`);
  if(surfaceMatches.length){const examples=new Map();for(const h of surfaceMatches)if(!examples.has(h.kind))examples.set(h.kind,h);
    $('matches').append(txt('strong',[...examples.values()].slice(0,3).map(h=>h.kind+' '+metres(h.w)+' × '+metres(h.d)+' m').join(' · ')));}
  const sorted=[...surfaceMatches,...hosts.filter(h=>fit(s,h))];
  options('host',sorted.map(h=>option(h.id,hostName(h)+(fit(s,h)?' · '+fit(s,h):''))));
  if(selected!==null)$('host').value=selected;
  updateHost();pads();
}
function pads(){
  if(!loaded)return;
  view.pads(mapValues?[]:surfaceMatches,mapValues?null:selectedHost(),null,$('showMatches').checked);
  show('fitKey',!mapValues);show('selectedKey',!mapValues);show('solarKey',!!mapValues);
}
function updateHost(){
  if($('hybrid').open)hybrid?.refresh();
  if(!loaded)return;
  const h=selectedHost(),p=species(),s=spec(p,cfg);
  write('hostInfo',h?hostName(h)+' · '+clearance(h):'Select a surface on the tower.');
  const problem=h?fit(s,h):'Select a surface';
  let note=problem||'Fits the nominal support envelope.';
  if(h&&!problem){
    if(s.mount==='rail'&&p.id==='LAG-983'&&s.ref)note+=' Check end clearance, rail fixings and the recorded 25 mm outer overhang.';
    else if(h.kind==='Scaffold'||h.kind==='Frame')note+=' Check bearing across the shelf bars and fixing capacity.';
    else if(s.mount==='wall')note+=' Check wall recess, drainage and fixings.';
    else note+=' Check access, wet load and drainage.';
    if(twisted)note+=' The face rotates above this level. Check swept clearance.';
  }
  if(!s.ref)note+=' Adjustable container study. Dimensions are design inputs.';
  if(s.ref&&cfg.stage<2&&p.ground)note+=' Plan for the developed ground-connected stage.';
  const displayed=proposal?.showB?proposal.items:draft?.items||items;
  write('fitNote',note);write('evalScope',h?$('studyRegion').selectedOptions[0].text+' · '+displayed.filter(it=>includesHost(hosts[it.host],val('studyRegion'),h)).length+' plant placements':'Select a receiving surface.');
  $('vary').options[1].disabled=s.ref;if(s.ref)$('vary').value='positions';
  write('opt',val('vary')==='footprints'?'Compare up to 303 layouts':'Compare 101 layouts');
  const item=items.find(it=>it.id===editing);show('editing',!!item);if(item){write('selectedItem',byPlant.get(item.config.plant).name+' · '+item.config.type+(item.override?' · Manual exception: '+item.override:''));write('pin',item.pinned?'Unpin placement':'Pin placement');}
  const scoped=displayed.filter(it=>inside(hosts[it.host])),custom=scoped.filter(it=>it.config.type!=='Reference assembly');
  const litres=custom.reduce((sum,it)=>{const c=it.config;return sum+c.width*c.depth*c.height*1000*(/pot|basket|basin/i.test(c.type)?Math.PI/4:1);},0);
  const fixes=scoped.filter(it=>it.pinned).length;
  $('geometryReadout').replaceChildren(txt('p',`${scoped.length} placed assemblies or containers · ${fixes} pinned · ${new Set(scoped.map(it=>it.config.plant)).size} species.`),
    txt('p',custom.length?`${Math.round(litres)} L gross external container envelope across ${custom.length} custom holders. Usable growing volume depends on wall thickness and drainage.`:'Reference assemblies retain their authored holders.'),
    txt('p',h?`Selected support · ${asMeters([h.w,h.d])}, ${clearance(h)}. Nominal spare width beside one selected assembly · ${metres(Math.max(0,h.w-s.w))} m.`:''));
  updateBasket();mix?.refresh();pilot?.sync();write('apply',editing?'Update this placement':placedInRegion?'Update arrangement':'Place on tower');
  $('cancelDraft').disabled=!undoState;
  $('focus').disabled=!h;$('apply').disabled=!h||draft?.valid===false;$('place').disabled=!h;
}
function syncTowerMenus(id){
  const c=atlas.cases.find(c=>c.id===id);
  $('family').value=c.family;
  options('tower',atlas.cases.filter(x=>x.family===c.family).map(x=>option(x.id,x.code+' · '+x.name+(x.stage?' · '+x.stage:''))));
  $('tower').value=c.id;
}
async function loadTower(id,twist=twisted,copyForm=true){
  mix?.clear();
  pilot?.endBrush();$('featureResolution').replaceChildren();$('hybridResolution').replaceChildren();
  const carry=copyForm&&tower?.id===id&&twisted!==twist?items.map(it=>({...it,supportKey:hostKeys[it.host],config:{...it.config}})):[];
  const token=++request;batch=new Set();stopPlay();loaded=false;stale(false);undoState=null;gesture=null;placedInRegion=false;draft=null;editing=null;manual=false;selected=null;
  tell('Loading tower geometry…');view.canvas.style.opacity='.45';view.version=++frame;
  const c=atlas.cases.find(x=>x.id===id);syncTowerMenus(id);
  const res=await fetch('data/cases/'+id+'.json');if(!res.ok)throw Error('Tower geometry could not load.');
  const received=await res.json();if(token!==request)return;
  const assembled=await buildFacade(received,id,book.facades?.[id+(twist?'-T':'-S')]);
  if(token!==request)return;originalTower=received;baseGeometry=assembled;
  for(const g of assembled.facadeGroups||[]){const c=atlas.cases.find(x=>x.id===g.id);g.label=c.code+' · '+c.name;}
  const caseKey=id+(twist?'-T':'-S');hybridAnchor=book.picks?.[caseKey]?.at(-1)??null;
  const {data,keys}=composeFeatures(baseGeometry,book.features?.[caseKey]||{});
  composedData=data;barriers=featureBarriers(data,twist);hostKeys=keys;featureUndo=null;$('undoFeature').disabled=true;write('featureStatus','');
  tower=c;twisted=twist;towerGallery?.select(id,twist);hosts=data.hosts.map(unpack);items=(book.cases[snapshotKey()]||carry.map(it=>({...it,host:keys.indexOf(it.supportKey)}))).filter(it=>hosts[it.host]&&byPlant.has(it.config?.plant));
  const saved=book.controls?.[snapshotKey()];
  if(saved?.config?.plant===cfg.plant){cfg={...saved.config};$('region').value=saved.region;$('seed').value=saved.seed;$('quantity').value=saved.quantity;updateProfile();}
  batch=new Set((saved?.config?.plant===cfg.plant?saved.batch:null)||[]);placedInRegion=batch.size>0;
  syncInputs();
  view.load(data,hosts,twisted);colourAppliedBalconies();picker.restore(book.picks?.[caseKey]);loaded=true;view.canvas.style.opacity='1';
  const s=spec(species(),cfg);const best=hosts.filter(h=>!fit(s,h));
  const first=(best.length?best:hosts).slice().sort((a,b)=>Math.abs(a.z-48)+a.face*15-Math.abs(b.z-48)-b.face*15)[0];
  selected=saved?.config?.plant===cfg.plant&&hosts[saved.selected]?saved.selected:first?.id??null;
  facadeShop?.refresh();
  write('caseName',tower.name.replaceAll(' - ',' · '));write('caseCode',tower.code+'   /   '+(tower.stage||tower.family)+'   /   '+(twisted?'45° twist':'Straight'));
  $('straight').setAttribute('aria-pressed',String(!twisted));$('twist').setAttribute('aria-pressed',String(twisted));
  write('solarResult','');refreshFit();await draw();if(token!==request)return;save();tell('Drag to orbit · Scroll to zoom · Click a surface to inspect');queueSun();
}
let barriers=[];
function colourAppliedBalconies(){
  const recipe=book.hybridDrafts?.[snapshotKey()],order=recipe?.fields?.slice(0,2)||[];
  const available=order.length&&composedData?.featureParts?.some(p=>p.slot==='deck');
  $('deckStyleKey').hidden=!available;
  view.colourBalconies(available?order:[],!!(available&&$('deckStyleToggle').checked));
}
function setFeatures(next,statusId='featureStatus',newBase=baseGeometry){
  const edit=composeFeatures(newBase,next),index=new Map(edit.keys.map((key,i)=>[key,i]));
  const prior=book.features?.[snapshotKey()]||{};
  const nextHosts=edit.data.hosts.map(unpack),picked=new Set(picker.values());
  const nextBarriers=featureBarriers(edit.data,twisted),newBarriers=nextBarriers.filter(b=>prior[b.bay]?.[b.slot]!==b.id);
  const placed=items.map(it=>({...it,host:index.get(hostKeys[it.host])}));
  for(const [i,it] of placed.entries()){
    const h=nextHosts[it.host],key=hostKeys[items[i].host],part=/^feature-(.+)-(deck|support)$/.exec(key);
    const size=spec(byPlant.get(it.config.plant),it.config);
    if(h&&size.mount==='rail'&&!railFitsAt(size,h,it.u||0)&&railFitsAt(size,hosts[items[i].host],it.u||0)){
      write(statusId,'This addition would open a guardrail that holds '+plantName(byPlant.get(it.config.plant))+' on the '+faces[h.face].toLowerCase()+' face, floor '+h.level+'. Move that rail planter or choose other bays.');return false;
    }
    if(part&&prior[part[1]]?.[part[2]]!==next[part[1]]?.[part[2]]){
      write(statusId,'This style already holds plants. Move them before replacing or removing it.');return false;
    }
    if(!h||(hostKeys[items[i].host].startsWith('feature-')&&fit(spec(byPlant.get(it.config.plant),it.config),h))){
      write(statusId,'Move planting off the affected support before changing it.');return false;
    }
  }
  for(const it of placed){
    const s=spec(byPlant.get(it.config.plant),it.config),pose={...anchor(nextHosts[it.host],s,twisted,it.u,it.v),s};
    if(newBarriers.some(b=>collides(b,pose))){
      write(statusId,'This feature intersects existing planting. Move the affected plants or choose a different bay.');return false;
    }
  }
  baseGeometry=newBase;barriers=nextBarriers;featureVersion++;
  stopPlay();stale(false);draft=null;editing=null;undoState=null;gesture=null;placedInRegion=false;batch.clear();
  selected=index.get(hostKeys[selected])??0;hosts=nextHosts;items=placed;hostKeys=edit.keys;composedData=edit.data;
  for(const h of hosts)h.picked=picked.has(bayId(h));
  (book.features??={})[snapshotKey()]=next;
  view.load(edit.data,hosts,twisted);colourAppliedBalconies();syncInputs();refreshFit();draw();save();queueSun();return true;
}
function facadeState(){
  const removed=view?.removedVoxels||new Set();
  return {ready:loaded,twist:twisted,key:tower?snapshotKey():'',picked:picker?.values()||[],removed,
    history:tower?book.facades?.[snapshotKey()]||[]:[],canUndo:tower&&(facadeUndo.has(snapshotKey())||book.facades?.[snapshotKey()]?.length>0),empty(id){
      const {f,c,k}=facadeAddress(id);
      return removed.has([[c,0],[7,c],[7-c,7],[0,7-c]][f].concat(k).join(','));
    }};
}
async function changeFacade(edit,key,index=null){
  const revisionAtStart=featureVersion,token=request,history=book.facades?.[key]||[];
  const valid=()=>loaded&&key===snapshotKey()&&request===token&&featureVersion===revisionAtStart;
  if(!valid())throw Error('Choose a tower first.');
  if(index!==null&&!history[index])throw Error('This placement has changed. Open the saved arrangement again.');
  const undo=!edit&&index===null;
  if(undo&&!history.length&&!facadeUndo.has(key))return 'There are no façade placements to undo.';
  const next=index!==null?(edit?history.map((old,i)=>i===index?edit:old):history.filter((_,i)=>i!==index)):
    edit?[...history,edit]:(facadeUndo.get(key)||history.slice(0,-1));
  let count;
  if(edit){
    const src=await facadeSource(edit.caseId);
    if(!valid())throw Error('The tower changed. Place the study again.');
    const {cells,cuts}=planFacade(src,edit),s=facadeState();
    count=facadeKind(edit.caseId)==='opening'?(index!==null?cuts.size:[...cuts.keys()].filter(k=>!s.removed.has(k)).length):[...cells].filter(([b,p])=>!(p.span||[b]).some(s.empty)).length;
    if(!count)throw Error('No matching geometry at this location. Choose another bay or change the distribution.');
    if(history.length&&JSON.stringify(edit)===JSON.stringify(index===null?history.at(-1):history[index]))return 'This placement is already on the tower.';
  }
  const base=await buildFacade(originalTower,tower.id,next);
  if(!valid())throw Error('The design changed while loading. Try the placement again.');
  const layers=book.features?.[key]||{};
  {
    const removed=new Set(base.removed.map(p=>p.join(',')));
    for(const bay of Object.keys(layers)){
      if(bay.startsWith('host-')){const i=+bay.slice(5);if(!base.hosts[i]||(base.hostKeys?.[i]||'base-'+i)!==(baseGeometry.hostKeys?.[i]||'base-'+i))throw Error('This change affects a fitted interior support. Undo that support or choose another area.');continue;}
      const {f,c,k}=facadeAddress(+bay),p=[[c,0],[7,c],[7-c,7],[0,7-c]][f];
      if(removed.has([...p,k].join(',')))throw Error('This cut crosses an added balcony or support. Move that feature or choose another area.');
    }
  }
  for(const g of base.facadeGroups||[]){const c=atlas.cases.find(x=>x.id===g.id);g.label=c.code+' · '+c.name;}
  if(!setFeatures(layers,'fcStatus',base))throw Error($('fcStatus').textContent);
  if(undo)facadeUndo.delete(key);else facadeUndo.set(key,history);
  (book.facades??={})[key]=next;featureUndo=null;$('undoFeature').disabled=true;
  picker.restore(picker.values());hybrid?.refresh();save();
  return edit?(atlas.cases.find(c=>c.id===edit.caseId).code+(index===null?' applied · ':' updated · ')+count+(facadeKind(edit.caseId)==='opening'?' voxels removed.':' placements.')):undo?'Last façade edit undone.':'Placement removed.';
}
function applyFeature(id){applyStyles([id]);}
function applyStyles(ids,remove=false,custom){
  if(!loaded)return;
  const cells=(custom?.cells||picker.values()).slice().sort((a,b)=>a-b),prior=book.features?.[snapshotKey()]||{},caseKey=snapshotKey();
  const statusId=custom?'hybridStatus':'featureStatus',box=$(custom?'hybridResolution':'featureResolution');box.replaceChildren();
  if(!cells.length){write(statusId,'Highlight the target bays first.');dock.expand();picker.enable(true);return;}
  const desired=structuredClone(prior),free=structuredClone(prior),conflicts=new Set();
  for(const slot of ['deck','support']){
    const styles=ids.filter(id=>featureTypes.find(f=>f.id===id)?.slot===slot);if(!styles.length)continue;
    cells.forEach((bay,i)=>{
      const id=custom?.assignments?.get(bay)??styles[i%styles.length],old=prior[bay]?.[slot];
      if(remove){
        if(old!==id)return;
        for(const target of [free,desired]){delete target[bay][slot];if(!Object.keys(target[bay]).length)delete target[bay];}
      }else{
        (desired[bay]??={})[slot]=id;
        if(old&&old!==id)conflicts.add(bay);else (free[bay]??={})[slot]=id;
      }
    });
  }
  function apply(next){
    if(caseKey!==snapshotKey()||JSON.stringify(prior)!==JSON.stringify(book.features?.[caseKey]||{})){
      box.replaceChildren();write(statusId,'The tower changed. Select the styles again.');return;
    }
    if(JSON.stringify(prior)===JSON.stringify(next)){box.replaceChildren();write(statusId,'No changes on the selected bays.');return;}
    if(setFeatures(next,statusId)){
      featureUndo=prior;$('undoFeature').disabled=false;box.replaceChildren();
      const changed=cells.filter(b=>JSON.stringify(prior[b])!==JSON.stringify(next[b]));
      hybrid?.refresh();write(statusId,(remove?'Removed':'Applied')+' features on '+changed.length+' bays.');
      custom?.done(changed);
    }
  }
  if(!conflicts.size){apply(free);return;}
  write(statusId,conflicts.size+' selected bays already have a different style in the same position.');
  for(const [label,fn] of [['Show conflicting bays',()=>{picker.restore([...conflicts]);dock.expand();picker.enable(true);}],
      ['Keep existing styles and apply elsewhere',()=>apply(free)],['Replace conflicting styles',()=>apply(desired)]]){
    const button=txt('button',label);button.onclick=fn;box.append(button);
  }
}
function undoFeatures(statusId='featureStatus'){
  if(!featureUndo||!setFeatures(featureUndo,statusId))return false;
  featureUndo=null;$('undoFeature').disabled=true;hybrid?.refresh();write(statusId,'Previous tower features restored.');return true;
}
function hybridState(){
  const ready=!!(loaded&&tower&&selectedHost()),layers=ready?(book.features?.[snapshotKey()]||{}):{};
  const scope=val('hybridTarget'),picked=picker?.values()||[];
  const eligible=id=>{
    const col=id%8,face=Math.floor(id/200),floor=Math.floor(id%200/8);
    const [x,y]=[[col,0],[7,col],[7-col,7],[0,7-col]][face];
    return !view.removedVoxels?.has([x,y,floor].join(','));
  };
  const available=ready?Array.from({length:800},(_,id)=>id).filter(eligible):[];
  let anchor=ready?(hybridAnchor??bayId(selectedHost())):99;
  if(ready&&!eligible(anchor)){
    const alternatives=available.slice();
    const score=id=>Math.abs(id%8-anchor%8)+2*Math.abs(Math.floor(id%200/8)-Math.floor(anchor%200/8))+(Math.floor(id/200)===Math.floor(anchor/200)?0:55);
    anchor=alternatives.sort((a,b)=>score(a)-score(b))[0]??anchor;
  }
  let cells=[];
  if(ready){
    if(scope==='one')cells=eligible(anchor)?[anchor]:[];
    else if(scope==='picked')cells=picked.filter(eligible);
    else cells=Array.from({length:800},(_,id)=>id).filter(id=>eligible(id)&&(scope==='ring'?
      Math.floor(id%200/8)===Math.floor(anchor%200/8):Math.floor(id/200)===Math.floor(anchor/200)));
  }
  const joinedKeys=Object.entries(layers).filter(([,p])=>p.deck?.startsWith('hybrid-')).map(([bay])=>'feature-'+bay+'-deck');
  return {ready,key:ready?snapshotKey():'',canUndo:!!featureUndo,anchor,cells,available,keys:hostKeys,joinedKeys,version:featureVersion,
    saved:ready?book.hybridDrafts?.[snapshotKey()]:null,deckCount:Object.values(layers).filter(p=>p.deck).length,
    twist:twisted,base:baseGeometry,baseName:tower?.name,layers,mass:view?.shellGroup?.children[0]?.geometry};
}
function provisionOptions(site,plant,recipe){
  if(!loaded)return [];
  const member=site.members[Math.floor(site.members.length/2)].h,sourceKey=hostKeys[member.id];
  const interior=['Court','Roof'].includes(member.kind);
  if(interior&&items.some(it=>it.host===member.id))return [];
  const cell=interior?'host-'+member.id:bayId(member);
  if(!interior){
    const col=cell%8,face=Math.floor(cell/200),floor=Math.floor(cell%200/8);
    const [x,y]=[[col,0],[7,col],[7-col,7],[0,7-col]][face];
    if(member.z>=100||view.removedVoxels?.has([x,y,floor].join(',')))return [];
  }
  const prior=book.features?.[snapshotKey()]||{},options=[];
  for(const f of features){
    if(prior[cell]?.[f.slot])continue;
    const depth={straight:2.4,zigzag:3,spline:3,frame:1.14,spine:.94,scaffold:3.8}[f.id];
    if(interior&&(member.w<4||member.d<depth||member.h<(f.slot==='deck'?1.3:4.2)))continue;
    const next=assignFeatures(prior,[f.id],[cell]),candidate=composeFeatures(baseGeometry,next);
    const key='feature-'+cell+'-'+f.slot,index=candidate.keys.indexOf(key);
    if(index<0)continue;
    const h=unpack(candidate.data.hosts[index],index);
    const current=recipe.find(e=>e.config.plant===plant.id)?.config;
    // Keep the holder selected by the designer. A different holder is an explicit choice.
    if(!current||fit(spec(plant,current),h))continue;
    const nextHosts=candidate.data.hosts.map(unpack),target=plantingSites(candidate.data,nextHosts,candidate.keys,tower).find(s=>s.id===key);
    if(!target)continue;
    const updated=refitRecipe(target,recipe,byPlant,twisted),byKey=new Map(candidate.keys.map((k,i)=>[k,i]));
    const moved=items.map(it=>({...it,host:byKey.get(hostKeys[it.host])}));
    const obstacles=featureBarriers(candidate.data,twisted);
    if(moved.some(it=>{
      const s=spec(byPlant.get(it.config.plant),it.config),pose={...anchor(nextHosts[it.host],s,twisted,it.u,it.v),s};
      return obstacles.some(b=>b.bay===String(cell)&&b.id===f.id&&collides(b,pose));
    }))continue;
    if(!planPilot([target],updated,{byPlant,hosts:nextHosts,twist:twisted,items:moved,barriers:obstacles}).complete)continue;
    options.push({name:f.name,id:f.id,key,cell,sourceKey,prior,recipe:updated,caseKey:snapshotKey(),
      dimensions:metres(h.w)+' × '+metres(h.d)+' m · '+metres(h.h)+' m clear',
      image:'data/tower-cards/feature-'+f.id+'.webp'});
  }
  return options;
}
async function previewProvision(option){
  if(!loaded||snapshotKey()!==option.caseKey)return;
  const prior=book.features?.[snapshotKey()]||{},c=composeFeatures(baseGeometry,assignFeatures(prior,[option.id],[option.cell]));
  const previewHosts=c.data.hosts.map(unpack),id=c.keys.indexOf(option.key);
  write('featurePreviewName',option.name+' on '+tower.name);write('featurePreviewCaption','Proposed support on your current tower · drag to orbit');
  if(!$('featureDialog').open)$('featureDialog').showModal();
  featureViewer??=new TowerView($('featureCanvas'),()=>{});
  featureViewer.setTowerColour(val('towerColour'));featureViewer.load(c.data,previewHosts,twisted);featureViewer.resize();featureViewer.focus(previewHosts[id]);
  const remap=new Map(c.keys.map((k,i)=>[k,i]));
  await featureViewer.placements(items.map(it=>({...it,host:remap.get(hostKeys[it.host])})),byPlant,++featurePreviewToken).catch(fail);
}
function applyProvision(option){
  const prior=book.features?.[snapshotKey()]||{},part=features.find(f=>f.id===option.id);
  if(!loaded||snapshotKey()!==option.caseKey||prior[option.cell]?.[part.slot])return null;
  if(!setFeatures(assignFeatures(prior,[option.id],[option.cell])))return null;
  featureUndo=prior;$('undoFeature').disabled=false;return option.key;
}
async function previewFeature(id){
  const token=++featurePreviewToken;
  const bare=await fetch('data/cases/1.json').then(r=>r.json());
  if(token!==featurePreviewToken)return;
  const picked=picker.values();
  const layers=assignFeatures({},[id],picked.length?picked:Array.from({length:800},(_,i)=>i));
  const {data}=composeFeatures(bare,layers);
  write('featurePreviewName',features.find(f=>f.id===id).name);write('featurePreviewCaption','Feature on a bare tower · drag to orbit');
  if(!$('featureDialog').open)$('featureDialog').showModal();
  featureViewer??=new TowerView($('featureCanvas'),()=>{});
  featureViewer.setTowerColour(val('towerColour'));featureViewer.load(data,data.hosts.map(unpack),twisted);
  featureViewer.home();featureViewer.resize();await featureViewer.placements([],byPlant,token);
}
function draw(){
  if(!loaded)return Promise.resolve();
  const list=proposal?.showB?proposal.items:draft?.items||items;
  drawPromise=view.placements(list,byPlant,++frame).catch(fail);return drawPromise;
}
function configPose(it){
  const s=spec(byPlant.get(it.config.plant),it.config);
  return {...anchor(hosts[it.host],s,twisted,it.u,it.v),s};
}
function catalogueState(name,scope){
  const state={picked:picker?.values().length||0,ready:loaded&&selected!==null,token:request,plant:cfg.plant,selected,items,undo:undoState,
    towerName:tower?tower.code+' · '+(twisted?'45° twist':'Straight'):'',bayName:selectedHost()?hostName(selectedHost()):''};
  if(!name||!state.ready)return state;
  const fixed=items.filter(it=>it.catalogue!==name||it.pinned||!includesHost(hosts[it.host],scope,selectedHost()));
  return {...state,hosts,twisted,fixed,poses:fixed.map(configPose).concat(barriers)};
}
function applyCatalogue(next){
  const before=snapshot();
  stopPlay();stale();items=next;editing=null;gesture=null;draft=null;batch.clear();placedInRegion=false;undoState=before;
  write('capacity','');syncInputs();refreshFit();draw();save();
  tell('Catalogue applied · '+items.length.toLocaleString()+' placements on the tower.');
  return before;
}
function splitRegion(source=items,scope=region()){
  const movable=source.filter(it=>!it.pinned&&it.config.plant===cfg.plant&&includesHost(hosts[it.host],scope,selectedHost()));
  const ids=new Set(movable.map(it=>it.id));return {movable,fixed:source.filter(it=>!ids.has(it.id))};
}
function prepareLayout(fixed,config=cfg,scope=region()){
  const s=spec(species(),config);
  return {hosts,twisted,slots:slotsFor(hosts,s,scope,selectedHost()),poses:fixed.map(configPose).concat(barriers),s};
}
function snapshot(){
  const controls=book.controls?.[snapshotKey()];
  return {items,config:{...(controls?.config||cfg)},region:controls?.region||region(),quantity:controls?.quantity??numeric('quantity'),
    seed:controls?.seed??numeric('seed'),selected:controls?.selected??selected,editing,batch:[...batch]};
}
function preview(commit=placedInRegion||!!editing){
  if(!loaded||selected===null)return;
  stale();const before=gesture||snapshot(),current=items.find(it=>it.id===editing);
  if(current){
    const changed={...current,config:{...cfg}},s=spec(species(),cfg),error=fit(s,hosts[current.host]);
    const overlap=barriers.some(b=>collides(b,configPose(changed)))||items.some(it=>it.id!==current.id&&collides(configPose(it),configPose(changed)));
    const valid=!error&&!overlap;
    draft={items:valid?items.map(it=>it.id===current.id?changed:it):items,valid};
    write('capacity',valid?'Placement updated.':(error||'Envelope overlaps a placement')+'. Showing the last valid placement.');
  }else{
    const fixed=items.filter(it=>it.pinned||!batch.has(it.id)||!inside(hosts[it.host])),count=numeric('quantity'),added=distribute(numeric('seed'),count,prepareLayout(fixed),cfg);
    draft={items:added.length?fixed.concat(added):items,valid:added.length>0};
    const pots=cfg.plant==='LAG-983'&&cfg.type==='Reference assembly'?' · '+added.length*26+' pots':'';
    write('capacity',`${added.length.toLocaleString()} of ${count.toLocaleString()} ${cfg.type==='Reference assembly'?'assemblies':'containers'} fit${pots}`+(added.length<count?' · region capacity reached':'')+
      (!added.length&&items.length?' · keeping existing placements':''));
    if(commit&&added.length){placedInRegion=true;batch=new Set(added.map(it=>it.id));}
  }
  if(!commit){
    tell(draft.valid?'Preview · Choose Place on tower to keep this arrangement.':'Adjust the holder or choose a matching surface.');
    syncInputs();updateHost();draw();return;
  }
  if(draft.valid){
    items=draft.items;draft=null;undoState=before;save();
    tell('Planting updated · '+items.length.toLocaleString()+' placements on this tower.');
  }else tell('Adjust the size, holder or receiving surface.');
  syncInputs();updateHost();draw();
}
function undoPlanting(){
  if(!undoState)return;
  const prior=undoState;undoState=null;gesture=null;draft=null;manual=false;placedInRegion=false;stopPlay();stale();
  items=prior.items;batch=new Set(prior.batch||[]);placedInRegion=batch.size>0;cfg={...prior.config};selected=prior.selected;editing=prior.editing;
  $('region').value=prior.region;$('quantity').value=prior.quantity;$('seed').value=prior.seed;
  updateProfile();syncInputs();refreshFit();draw();save();
  write('capacity','Restored · '+items.length.toLocaleString()+' placements on this tower.');tell('Last planting edit undone.');
}
function selectSurface(id,placement,offset){
  if(!loaded)return;
  if(manual&&!placement){
    const it={id:'manual-'+crypto.randomUUID(),host:id,u:offset?.u||0,v:offset?.v||0,pinned:true,config:{...cfg}};
    const reason=fit(spec(species(),cfg),hosts[id]),overlap=barriers.some(b=>collides(b,configPose(it)))||items.some(old=>collides(configPose(old),configPose(it)));
    if(reason||overlap){if(!window.confirm('Keep as a manual study placement? '+(reason||'Envelopes overlap')+'.'))return;it.override=reason||'Overlap';}
    undoState=snapshot();items=items.concat(it);manual=false;write('place','Place by hand');placement=it.id;save();tell('Manual placement saved and pinned.');
  }
  selected=id;editing=placement||null;draft=null;gesture=null;placedInRegion=false;batch.clear();stale();
  if(editing){const item=items.find(it=>it.id===editing);if(item){cfg={...item.config};updateProfile();}else editing=null;}
  syncInputs();
  refreshFit();$('host').value=id;write('capacity','');write('apply',editing?'Update this placement':'Place on tower');draw();save();
  if(!dock.expanded()&&editing)tab('arrange');
}
function selectMatching(){
  const h=surfaceMatches.includes(selectedHost())?selectedHost():surfaceMatches.find(h=>h.face===0&&h.z>=32)||surfaceMatches[0];
  if(h){selectSurface(h.id);dock.expand();view.focus(h);}
}
function hour(id){const [h,m]=val(id).split(':').map(Number);return h+m/60;}
function study(){
  const s={mode:val('mode'),date:val('date'),endDate:val('endDate')||val('date'),hour:hour('clock'),start:hour('from'),end:hour('to'),scope:val('studyRegion'),target:val('target'),grid:numeric('grid'),offset:numeric('offset'),north:numeric('north'),timestep:numeric('timestep')};
  if(s.end===0)s.end=24;
  const span=(Date.parse(s.endDate)-Date.parse(s.date))/86400000;
  if(!s.date||!Number.isFinite(span)||(s.mode==='day'&&(!(s.end>s.start)||span<0||span>365))||(s.mode==='instant'&&!Number.isFinite(s.hour)))throw Error('Choose a valid date and time window of up to one year.');
  if(!$('north').checkValidity()||!$('offset').checkValidity()||!val('offset')||!val('north'))throw Error('Check the north angle and sensor offset.');
  return s;
}
const avg=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
const reading=(v,settings)=>settings.mode==='day'?v.toFixed(2)+' h':Math.round(v*100)+'% sunlit';
async function traceStudy(options,progress){
  const controller=new AbortController();
  nativeController=controller;$('run').disabled=true;$('opt').disabled=true;show('stopSolar',true);
  try{return await nativeSun(options,controller.signal,progress);}
  finally{if(nativeController===controller){nativeController=null;$('run').disabled=false;$('opt').disabled=false;show('stopSolar',false);}}
}
async function evaluate(optimize=false){
  if(!loaded||selected===null)return;
  stopPlay();stale(false);proposal=null;show('comparison',false);
  const rev=revision,settings=study();tell('Preparing Ladybug sun directions…');
  settings.rays=await studyRays(settings);if(rev!==revision)return;
  await drawPromise;if(rev!==revision)return;
  const records=view.records||[],meshes=Object.fromEntries([...(view.models||new Map())].map(([key,m])=>[key,solarGeometry(m)]));
  const base={shell:view.shell,meshes,settings,items:records}, scoped=records.filter(r=>includesHost(hosts[r.host],settings.scope,selectedHost()));
  if(optimize){
    const {fixed,movable}=splitRegion(draft?.items||items,settings.scope);
    if(!movable.length){write('optText','Apply an unpinned arrangement of the selected species in this region first.');return;}
    if(movable.some(it=>configKey(it.config)!==configKey(cfg))){write('optText','Choose a region with one container and growth-stage setting for a matched comparison.');return;}
    const variants=new Map(),alternatives=[],footprints=new Set(),refs=new Map(records.map(r=>[r.id,r]));
    show('stopSolar',true);tell('Preparing candidate layouts…');
    const custom=cfg.type!=='Reference assembly',proportions=val('vary')==='footprints'&&custom;
    for(const ratio of proportions?[1,.8,1.25]:[1]){
      const candidate={...cfg,width:cfg.width*ratio,depth:cfg.depth/ratio};
      if(proportions&&['width','depth'].some(k=>candidate[k]<Number($(k).min)||candidate[k]>Number($(k).max)))continue;
      const prepared=prepareLayout(fixed,candidate,settings.scope),key=configKey(candidate);
      const m=await model(species(),candidate);if(rev!==revision)return;meshes[key]=solarGeometry(m);
      for(let seed=0;seed<=100;seed++){
        if(seed%5===0){
          write('optText','Preparing layouts · seed '+seed+' of 100.');
          await new Promise(done=>setTimeout(done,0));if(rev!==revision)return;
        }
        const added=distribute(seed,movable.length,prepared,candidate);
        if(added.length!==movable.length)continue;
        const id=ratio+'-'+seed;
        footprints.add(ratio);
        variants.set(id,{seed,config:candidate,prepared});
        alternatives.push({id,items:added.map(it=>{const pos=configPose(it);return {p:pos.p,a:pos.a,key,probe:[pos.p[0],pos.p[1],pos.p[2]+pos.s.h+.04]};})});
      }
    }
    tell('Tracing candidate planting layouts…');write('optText','Comparing equal-count arrangements inside the selected region.');
    const probes=movable.map(it=>refs.get(it.id).probe);
    if(!alternatives.length){show('stopSolar',false);write('optText','No equal-count layouts fit these settings.');return;}
    const scores=await traceStudy({...base,probes,fixed:fixed.map(it=>refs.get(it.id)),alternatives},n=>{
      if(rev===revision)write('optText',Math.min(n,alternatives.length)+' / '+alternatives.length+' layouts compared in the browser.');
    });
    if(rev!==revision)return;
    const current=avg(scores.subarray(0,probes.length)),direction=val('goal')==='shade'?-1:1;
    let best=current,winner=null;
    alternatives.forEach((alt,i)=>{const score=scores[probes.length+i];if(direction*(score-best)>1e-7){best=score;winner=variants.get(alt.id);}});
    write('optText',`${alternatives.length} layouts compared in the browser with plant shadows. Current ${reading(current,settings)}. ${winner?'Seed '+winner.seed+' gives '+reading(best,settings)+'.':'The current arrangement matches or exceeds the alternatives.'}`+
      (proportions?' '+footprints.size+' container footprint'+(footprints.size===1?'':'s')+' tested at equal volume and plant stage.':'')+
      (winner&&proportions?' Proposed footprint · '+asMeters([winner.config.width,winner.config.depth])+'.':''));
    if(winner){
      const added=distribute(winner.seed,movable.length,winner.prepared,winner.config);
      proposal={seed:winner.seed,config:winner.config,items:fixed.concat(added),batch:added.map(it=>it.id),showB:true};show('comparison',true);updateAB();await draw();
    }
    show('stopSolar',false);tell('Regional comparison complete.');return;
  }
  const grid=sensorGrid(view.receivers,settings,selectedHost(),twisted);
  if(!grid.points.length)throw Error('There are no sensor cells on these surfaces in the selected region. Choose a finer grid or a wider region.');
  const probes=scoped.map(r=>r.probe).concat(grid.points);
  write('solarResult','Starting ray tracing · '+grid.points.length.toLocaleString()+' sensor cells.');tell('Running browser direct sun study…');
  const raw=await traceStudy({...base,probes},n=>{if(rev===revision)write('solarResult',(n?Math.min(99,Math.floor(n*100/probes.length))+'% traced':'Preparing model geometry')+' · '+grid.points.length.toLocaleString()+' cells');});
  if(rev!==revision)return;
  const values=raw.subarray(scoped.length);let lo=Infinity,hi=-Infinity,energy=0,area=0;
  values.forEach((v,i)=>{lo=Math.min(lo,v);hi=Math.max(hi,v);energy+=v*grid.areas[i];area+=grid.areas[i];});
  result={grid,values,settings,lo,hi};mapValues=true;pads();drawSolarScale();
  const format=v=>reading(v,settings);show('exportSolar',true);
  const pane=$('solarResult');pane.className='result';pane.replaceChildren(txt('strong',format(energy/area)),txt('p','Area-weighted mean · '+values.length.toLocaleString()+' cells · '+Math.round(area).toLocaleString()+' m²'),txt('p','Range '+format(lo)+' to '+format(hi)+' · '+settings.rays.filter(r=>r[0][2]>=0).length+' sun-up vectors · browser ray tracing'));
  if(scoped.length)pane.append(txt('p','Crown point mean · '+format(avg(raw.subarray(0,scoped.length)))+' across '+scoped.length+' placements.'));
  solarImpact.ready({grid,settings,values,base:baseGeometry,layers:book.features?.[snapshotKey()]||{},twist:twisted,records:view.records||[],models:view.models,byPlant,caseName:tower.name});
  tell('Solar study complete · Click a coloured cell for its result.');
}
function drawSolarScale(){
  if(!result)return;
  const {grid,values,settings,lo,hi}=result,instant=settings.mode==='instant';
  const fixed=instant||val('legendRange')==='period'||lo===hi;
  const low=fixed?0:lo,high=instant?1:fixed?settings.rays.reduce((sum,pair)=>sum+pair[1],0):hi;
  const format=v=>reading(v,settings);view.solarMap(grid,values,low,high,format);
  write('scaleLow',format(low));write('scaleHigh',format(high));
}
function updateAB(){$('before').setAttribute('aria-pressed',String(!proposal?.showB));$('after').setAttribute('aria-pressed',String(!!proposal?.showB));}
function bind(){
  dock=towerWindow(()=>{pilot?.endBrush();picker.enable(false);hybrid?.finishPick(picker.values());facadeShop?.finishPick();manual=false;write('place','Place by hand');if(pilot?.finishPreview())draw();});
  $('basket').ontoggle=updateBasket;
  $('chooseBay').onclick=()=>{dock.expand();if(region()==='picked')picker.enable(true);};
  $('mixBay').onclick=()=>{dock.expand();if(val('mixScope')==='picked')picker.enable(true);};
  picker=baySelection(view,(ids,touched)=>{
    if(touched!=null)hybridAnchor=touched;
    facadeShop?.picks();
    for(const h of hosts)h.picked=ids.has(bayId(h));
    if(loaded){
      (book.picks??={})[snapshotKey()]=[...ids];
      if(ids.size){$('region').value='picked';$('mixScope').value='picked';}
      if(region()==='picked'){draft=null;write('capacity',ids.size+' façade bays selected.');draw();}
      mix?.clear();updateHost();save();
    }
    write('featureStatus',ids.size+' façade bays selected.');
  });
  $('facades').after($('hybrid'));
  facadeShop=facadeStudio({atlas,state:facadeState,apply:changeFacade,undo:key=>changeFacade(null,key),remove:(i,key)=>changeFacade(null,key,i),restorePicked:ids=>picker.restore(ids),
    pick:()=>{dock.expand();picker.enable(true);},cancelPick:()=>picker.enable(false),openPick:()=>dock.expand(),closePick:()=>dock.collapse(),
    hit:(x,y)=>picker.hitAt(x,y),highlight:ids=>picker.hint(ids)});
  $('deckStyleToggle').onchange=()=>{book.showBalconyStyles=$('deckStyleToggle').checked;colourAppliedBalconies();save();};
  $('deckStyleToggle').checked=book.showBalconyStyles!==false;
  hybrid=hybridBuilder({read:hybridState,pick:ids=>{if(ids)picker.restore(ids);dock.expand();picker.enable(true);},
    remember:(key,recipe)=>{
      const id=hostKeys.indexOf(key);if(!hosts[id])return;
      (book.hybridDrafts??={})[snapshotKey()]=recipe;hybridAnchor=bayId(hosts[id]);manual=false;
      selectSurface(id);pilot?.prefer(key,snapshotKey());colourAppliedBalconies();save();
    },
    apply:(assignments,done)=>applyStyles([...new Set(assignments.values())],false,{cells:[...assignments.keys()],assignments,done}),undo:()=>undoFeatures('hybridStatus'),
    inspect:key=>{const id=hostKeys.indexOf(key);if(!hosts[id])return;manual=false;selectSurface(id);dock.expand();view.resize();view.focus(hosts[id]);
      const camera=view.camera;camera.zoom=Math.min(14,(camera.right-camera.left)/10,(camera.top-camera.bottom)/10);
      camera.updateProjectionMatrix();view.controls.update();view.refreshDetail();view.draw();}});
  $('hybridFromBasket').onclick=()=>tab('hybrid');
  featureBasket({pick:()=>{dock.expand();picker.enable(true);},preview:id=>previewFeature(id).catch(fail),apply:applyFeature,combine:ids=>applyStyles(ids),remove:id=>applyStyles([id],true),undo:()=>undoFeatures()});
  $('closeFeature').onclick=()=>$('featureDialog').close();
  $('inspect').onclick=selectMatching;
  $('openEntry').onclick=()=>loadTower(numeric('atlasEntry')).catch(fail);
  $('openMatch').onclick=()=>loadTower(numeric('suggestions')).catch(fail);
  $('family').onchange=()=>loadTower(atlas.cases.find(c=>c.family===val('family')).id).catch(fail);
  $('tower').onchange=()=>loadTower(numeric('tower')).catch(fail);
  $('straight').onclick=()=>{if(twisted)loadTower(tower.id,false).catch(fail);};$('twist').onclick=()=>{if(!twisted)loadTower(tower.id,true).catch(fail);};
  function saveAppearance(){
    view.setTowerColour($('towerColour').value);
    try{localStorage.setItem(appearanceKey,JSON.stringify({colour:$('towerColour').value,matches:$('showMatches').checked}));}catch{}
  }
  $('towerColour').oninput=saveAppearance;
  $('whiteTower').onclick=()=>{$('towerColour').value='#ffffff';saveAppearance();};
  $('showMatches').onchange=()=>{pads();saveAppearance();};
  $('host').onchange=()=>selectSurface(numeric('host'));$('focus').onclick=()=>{if(selectedHost())view.focus(selectedHost());};$('home').onclick=()=>view.home();
  $('editBay').onclick=()=>{dock.collapse();tab('arrange');$('region').focus({preventScroll:true});if(selectedHost())view.focus(selectedHost());};
  $('region').onchange=()=>{editing=null;gesture=null;preview();};
  for(const key of ['width','depth','height','stage','size','seed','quantity'])$(key).oninput=()=>{
    if(key in cfg){cfg[key]=numeric(key);refreshFit();}preview();
  };
  $('quantityExact').oninput=()=>{
    const n=$('quantityExact');if(!n.value||!n.validity.valid)return;
    $('quantity').value=n.value;preview();
  };
  $('quantityExact').onchange=()=>{$('quantityExact').value=val('quantity');};
  for(const input of document.querySelectorAll('#singlePlacement input,#holder input')){
    input.addEventListener('pointerdown',()=>{gesture=snapshot();});
    input.addEventListener('keydown',()=>{gesture??=snapshot();});
    input.addEventListener('blur',()=>{gesture=null;});
    input.addEventListener('keyup',()=>{gesture=null;});
  }
  window.addEventListener('pointerup',()=>{gesture=null;});
  window.addEventListener('pointercancel',()=>{gesture=null;});
  $('play').onclick=()=>{if(timer){stopPlay();return;}write('play','Stop playback');const next=()=>{cfg.stage=(cfg.stage+1)%3;syncInputs();refreshFit();preview();};next();timer=setInterval(next,1450);};
  $('stagePhoto').onclick=()=>{$('photo').src=photoURL();write('photoCaption',species().name+' · '+stageNames[cfg.stage]);$('photoDialog').showModal();};
  $('closePhoto').onclick=()=>$('photoDialog').close();
  $('apply').onclick=()=>{stopPlay();preview(true);};
  $('cancelDraft').onclick=undoPlanting;
  $('place').onclick=()=>{stopPlay();draft=null;editing=null;manual=!manual;if(manual)dock.expand();draw();write('place',manual?'Cancel hand placement':'Place by hand');tell(manual?'Click a receiving surface to pin a placement.':'Hand placement cancelled.');};
  $('pin').onclick=()=>{const it=items.find(i=>i.id===editing);if(it){undoState=snapshot();items=items.map(x=>x===it?{...x,pinned:!x.pinned}:x);draft=null;stale();save();draw();updateHost();}};
  $('remove').onclick=()=>{undoState=snapshot();items=items.filter(i=>i.id!==editing);editing=null;draft=null;stale();save();syncInputs();pads();draw();updateHost();};
  for(const key of ['date','endDate','mode','from','to','clock','north','offset','grid','timestep','target','studyRegion']){
    $(key).addEventListener('input',()=>{stale();show('period',val('mode')==='day');show('clockLabel',val('mode')==='instant');updateHost();});
  }
  for(const key of ['goal','vary'])$(key).onchange=()=>{
    if(proposal||nativeController){stale();draw();}
    write('optText','');write('opt',val('vary')==='footprints'?'Compare up to 303 layouts':'Compare 101 layouts');
  };
  $('liveSolar').onchange=()=>{
    if($('liveSolar').checked)queueSun();
    else{clearTimeout(solarTimer);if(!result){stale(false);write('solarResult','Automatic updates paused.');tell('Automatic sunlight updates paused.');}}
  };
  $('legendRange').onchange=drawSolarScale;
  $('stopSolar').onclick=()=>{$('liveSolar').checked=false;stale(false);tell('Solar study cancelled.');write('solarResult','Study cancelled.');};
  $('exportSolar').onclick=()=>{
    if(!result)return;const {grid,values,settings:s}=result,unit=s.mode==='day'?'direct_sun_hours':'sunlit_fraction';
    const lines=['cell,surface,x_m,y_m,z_m,nx,ny,nz,area_m2,'+unit+',date,through,from_WAT,until_WAT,instant_hour_WAT,steps_per_hour,north_deg,offset_m,grid_m,tower,twist_deg'];
    values.forEach((v,i)=>lines.push([i+1,grid.kinds[i],...grid.points[i],grid.areas[i],v,s.date,s.mode==='day'?s.endDate:s.date,s.mode==='day'?s.start:'',s.mode==='day'?s.end:'',s.mode==='instant'?s.hour:'',s.timestep,s.north,s.offset,s.grid,tower.code,twisted?45:0].join(',')));
    const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download=tower.code+'-direct-sun-'+s.date+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  async function inspectPlant(){
    const p=species(),stage=numeric('inspectStage');write('plantStudyTitle',plantName(p));write('plantStudyStage',p.latin+' · '+stageNames[stage]);
    inspector??=new PlantInspection($('plantCanvas'));
    write('inspectSize','');
    const withHolder=$('inspectHolder').checked,extent=await inspector.display(p,{...cfg,stage},withHolder);
    if(extent){
      const unit=Math.max(extent.x,extent.y,extent.z)<1?'cm':'m',k=unit==='cm'?100:1;
      const length=v=>Number((v*k).toFixed(unit==='cm'?1:2));
      write('inspectSize',(withHolder?'With holder':'Specimen')+' · Spread '+length(extent.x)+' × '+length(extent.y)+' '+unit+' · Height '+length(extent.z)+' '+unit);
    }
  }
  $('plantStudy').onclick=()=>{$('inspectStage').value=cfg.stage;$('plantDialog').showModal();inspectPlant().catch(fail);};
  $('closePlant').onclick=()=>$('plantDialog').close();$('inspectStage').onchange=$('inspectHolder').onchange=()=>inspectPlant().catch(fail);
  $('run').onclick=()=>evaluate().catch(fail);$('opt').onclick=()=>evaluate(true).catch(fail);
  $('before').onclick=()=>{if(proposal){proposal.showB=false;updateAB();draw();}};$('after').onclick=()=>{if(proposal){proposal.showB=true;updateAB();draw();}};
  $('accept').onclick=()=>{if(!proposal)return;undoState=snapshot();items=proposal.items;batch=new Set(proposal.batch);placedInRegion=true;cfg={...proposal.config};$('seed').value=proposal.seed;draft=null;stale();save();syncInputs();refreshFit();draw();updateHost();tell('Solar-informed arrangement applied.');};
}
async function init(){
  const [atlasData,plantData,habitats]=await Promise.all(['atlas','plants','habitat-catalogues'].map(k=>fetch('data/'+k+'.json').then(r=>r.json())));
  atlas=atlasData;plants=plantData;
  byPlant=new Map(plants.map(p=>[p.id,p]));cfg=defaultConfig(byPlant.get(book.last?.plant)||byPlant.get('LAG-983'));
  let repaired=false;
  for(const entry of [...Object.values(book.controls||{}),...Object.values(book.cases).flat()]){
    if(entry?.config&&restoreHolder(entry.config,byPlant.get(entry.config.plant)))repaired=true;
  }
  if(repaired){
    try{if(!localStorage.getItem(storage+'.before-size-repair'))localStorage.setItem(storage+'.before-size-repair',localStorage.getItem(storage));}catch{}
  }
  view=new TowerView($('canvas'),selectSurface);
  try{
    const pref=JSON.parse(localStorage.getItem(appearanceKey));
    if(/^#[\da-f]{6}$/i.test(pref?.colour))$('towerColour').value=pref.colour;
    $('showMatches').checked=pref?.matches===true;
  }catch{}
  view.setTowerColour($('towerColour').value);shelf=plantShelf(plants,pickPlant,cfg.plant);updateProfile();syncInputs();
  options('family',[...new Set(atlas.cases.map(c=>c.family))].map(f=>option(f,f)));
  options('atlasEntry',atlas.entries.map(e=>option(e.pair,e.id+' · '+e.family+' · '+e.section)));
  $('date').value=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  bindVariantSearch(()=>({atlas,plants,cfg,tower,book,study,members:mix?.members()}),async(trial,layout)=>{
    await loadTower(trial.id,trial.twist,false);
    if(tower.id!==trial.id||twisted!==trial.twist)return;
    undoState=snapshot();cfg={...trial.config};items=layout.items;
    selected=layout.added[0].host;$('region').value='tower';$('quantity').value=trial.quantity;$('seed').value=trial.layoutSeed;
    batch=new Set(layout.added.map(it=>it.id));placedInRegion=true;
    updateProfile();syncInputs();stale();refreshFit();tab('arrange');await draw();save();
    write('capacity',trial.count+' of '+trial.quantity+' applied from trial '+trial.iteration+'.');tell('Solver arrangement applied.');
  });
  towerGallery=towerCatalogue(atlas.cases,(id,twist)=>loadTower(id,twist).catch(fail));
  bindControlHelp();bind();await loadTower(atlas.cases.some(c=>c.id===book.last?.id)?book.last.id:5,book.last?.twist===true);
  goTo=checkpoints(enterCheckpoint);
  mix=habitatCatalogues(habitats,plants,shelf,pickPlant,catalogueState,applyCatalogue,undoPlanting);
  pilot=pilotStudio({read:()=>({ready:loaded,data:composedData,hosts,barriers,keys:hostKeys,tower,items,byPlant,twist:twisted,key:snapshotKey(),
    source:val('placementSource'),members:mix.members()||[cfg.plant],selected,undo:undoState,view}),commit:applyCatalogue,undo:undoPlanting,
    modelPreview:(site,check)=>{
      dock.expand();picker.enable(false);view.resize();
      const [x,y]=localPoint(site.face,site.u,site.v);
      view.focus({...site.members[0].h,x,y});
      const camera=view.camera;
      camera.zoom=Math.min(6,(camera.right-camera.left)*.78/(site.w+2),(camera.top-camera.bottom)*.75/(site.d+5));
      camera.updateProjectionMatrix();view.refreshDetail();view.draw();
      const sample=check.accepted.map((it,i)=>({...it,id:'preview-'+i}));
      drawPromise=view.placements(items.filter(it=>!check.replaced.has(it)).concat(sample),byPlant,++frame).catch(fail);
    },provisions:provisionOptions,previewPart:previewProvision,buildPart:applyProvision,
    openTower:()=>{dock.expand();picker.enable(false);},closeTower:()=>dock.collapse()});
  document.addEventListener('maker-catalogue-change',()=>pilot.sync());
  pilot.sync();
  const openLinkedView=()=>{
    const section=location.hash.slice(1);
    if(section==='facades'){tab('design');$('facades').scrollIntoView({block:'start'});return;}
    if(section==='hybrid-zones'||section==='hybrid-joined'){
      tab('hybrid');hybrid.open(section==='hybrid-zones'?'zones':'joined');return;
    }
    if(['design','choose','holder','features','hybrid','arrange','evaluate','solve'].includes(section)){tab(section);return;}
    const id=new URLSearchParams(location.hash.slice(1)).get('plant');
    if(id&&byPlant.has(id)){
      mix.include(id);
      $('search').value=id;$('plantGroup').value='';$('search').dispatchEvent(new Event('input'));
      tab('choose');pickPlant(id);
    }
  };
  openLinkedView();addEventListener('hashchange',openLinkedView);
  if(repaired)tell('Restored out-of-range container dimensions to their catalogue sizes.');
}
init().catch(fail);
