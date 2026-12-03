import {towerCardImage,cataloguePager} from './visual-catalogue.js';
import {parts,address,facadeKind,facadeSource,planFacade} from './facade-placement.js';
import {faces} from './rules.js';

const $=id=>document.getElementById(id);
const featured=[5,29,53,77,101,141,169,185,197,209,221,255,254,231,244];
const kindLabel={slab:'Balcony',structure:'Structure',opening:'Opening'};
const make=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
const scopeNames={one:'Single bay',face:'One face',opposite:'Opposite faces',picked:'Highlighted bays',floor:'All around one floor',
  spiral:'Spiral',column:'Vertical column',tower:'Whole tower',study:'Original study layout'};
function searchText(c,aliases){
  const words=[c.code,c.name,c.family,c.stage,...(aliases.get(c.id)||[])];
  if(facadeKind(c.id)==='slab')words.push('slab balcony balconies');
  if(c.family==='Hanging frames')words.push('hanger hangers hanging basket frame scaffolding');
  if(c.family==='Detached scaffolds')words.push('scaffolding hanger frame');
  if(c.family.includes('spines'))words.push('vertical garden spine');
  if(facadeKind(c.id)==='opening')words.push('opening carve void');
  if(c.family==='Spline balconies')words.push('curved');
  if(c.family==='Continuous balconies')words.push('straight normal plain');
  return words.join(' ').toLowerCase();
}

export function facadeStudio({atlas,state,apply,undo,remove,pick,restorePicked,cancelPick,hit,highlight,openPick,closePick}){
  const aliases=new Map();
  for(const a of atlas.entries){if(!aliases.has(a.pair))aliases.set(a.pair,[]);aliases.get(a.pair).push(a.id);}
  const cases=atlas.cases.filter(c=>c.id!==1).map(c=>({...c,terms:searchText(c,aliases)}));
  let editingIndex=null,editingKey=null;
  let selected=5,page=0,armed=false,dragging=false,locked=false,draftSeq=0,browsed=false,selectionMode=false;
  const pager=cataloguePager('façade studies',n=>{page=n;renderCards();});
  $('fcPager').append(pager.bar);
  const family=$('fcFamily');
  for(const name of new Set(cases.map(c=>c.family)))family.add(new Option(name,name));
  const mode=$('fcMode');
  for(const [key,value] of Object.entries(scopeNames))mode.add(new Option(value,key));
  const current=()=>cases.find(c=>c.id===selected);
  const status=text=>{$('fcStatus').textContent=text;};
  const getAnchor=()=>address(+$('fcFace').value,+$('fcBay').value-1,+$('fcLevel').value-1);
  function setAnchor(anchor){
    const {f,c,k}=parts(anchor);$('fcFace').value=f;$('fcBay').value=c+1;$('fcLevel').value=k+1;
  }
  for(const [i,name] of faces.entries())$('fcFace').add(new Option(name,i));
  const num=id=>Number($(id).value);
  function recipe(){
    return {caseId:selected,mode:mode.value,anchor:getAnchor(),spacing:$('fcSpacing').value,picked:mode.value==='picked'?state().picked:[],
      spiral:{bands:num('fcBands'),pitch:num('fcPitch'),width:num('fcWidth'),phase:num('fcPhase'),first:num('fcFirst'),last:num('fcLast'),
        up:$('fcUp').value==='up',clockwise:$('fcHand').value==='cw'}};
  }
  function arm(on){
    armed=on;$('fcTap').setAttribute('aria-pressed',String(on));$('fcTap').textContent=on?'Cancel tower pick':'Pick on tower';
    $('viewport').classList.toggle('fc-armed',on);
  }
  async function showDraft(showMap=true){
    const rev=++draftSeq,edit=recipe(),type=facadeKind(selected),item=current(),s=state();
    $('fcTitle').textContent=item.name.replaceAll(' - ',' · ');
    $('fcCode').textContent=[item.code,item.stage,kindLabel[type]].filter(Boolean).join(' · ');
    $('fcSpiral').hidden=mode.value!=='spiral';$('fcRegionPick').hidden=mode.value!=='picked';
    $('fcSpacingLabel').hidden=!['face','opposite','picked','tower'].includes(mode.value);
    const anchorless=['study','picked','tower'].includes(mode.value);
    $('fcAnchor').hidden=anchorless;$('fcTap').hidden=anchorless;
    $('fcLevel').parentElement.hidden=!['one','floor'].includes(mode.value);
    $('fcBay').parentElement.hidden=!['one','column','spiral'].includes(mode.value);
    $('fcFace').parentElement.hidden=mode.value==='floor';
    if(anchorless)arm(false);
    $('fcUndo').disabled=locked||!s.canUndo;
    for(const input of $('fcSpiral').querySelectorAll('input')){
      const out=$(input.id+'Value');if(out)out.value=input.value+(input.id==='fcPhase'?'°':'');
    }
    $('fcHelp').textContent=mode.value==='study'?'Place the original study arrangement on this tower.':mode.value==='picked'?'Highlight bays on the live tower, then apply your selection.':
      mode.value==='spiral'?'The anchor sets the starting bay. Pitch is the number of floors per complete turn.':
      type==='opening'?'This study cuts the tower mass. A custom placement uses a bay-wide section of its opening.':
      'Drag the card onto the tower, or choose a location and click Apply.';
    if(!s.ready){$('fcApply').disabled=true;return;}
    try{
      const data=await facadeSource(selected);
      if(rev!==draftSeq)return;
      const {cells,cuts}=planFacade(data,edit);
      const effective=[...cells].filter(([bay,p])=>!(p.span||[bay]).some(b=>s.empty(b)));
      const count=type==='opening'?(editingIndex!==null?cuts.size:[...cuts.keys()].filter(k=>!s.removed.has(k)).length):effective.length;
      const info=type==='opening'?count+(editingIndex===null?' new':'')+' tower voxel'+(count===1?'':'s')+' to remove':count+' placement'+(count===1?'':'s');
      $('fcCount').textContent=info;
      $('fcApply').disabled=locked||!count;
      if(showMap){
        const preview=type==='opening'?Array.from(new Set([...cuts.values()].flatMap(([x,y,k])=>[
          ...(y===0?[address(0,x,k)]:[]),...(x===7?[address(1,y,k)]:[]),...(y===7?[address(2,7-x,k)]:[]),...(x===0?[address(3,7-y,k)]:[])]))):effective.flatMap(([b,p])=>p.span||[b]);
        highlight(preview);
      }
    }catch(e){if(rev===draftSeq){status(e.message);$('fcApply').disabled=true;}}
  }
  function select(id,render=true){
    selected=id;
    if(render)for(const card of $('fcGrid').children)card.setAttribute('aria-pressed',String(+card.dataset.facade===id));
    status('');showDraft();
  }
  function finishEdit(){
    editingIndex=null;editingKey=null;$('fcApply').textContent='Apply to tower';$('fcCancelEdit').hidden=true;
  }
  function listEdits(){
    const s=state();if(editingKey&&editingKey!==s.key)finishEdit();
    $('fcPlaced').hidden=!s.history?.length;$('fcPlacedCount').textContent='Placements on this tower · '+(s.history?.length||0);
    $('fcPlacedList').replaceChildren(...(s.history||[]).map((edit,i)=>{
      const item=cases.find(c=>c.id===edit.caseId),row=make('div',''),name=make('span',[item.code,item.name.replaceAll(' - ',' · '),scopeNames[edit.mode]].join(' · '));
      const change=make('button','Edit'),del=make('button','Remove');change.type=del.type='button';
      change.onclick=()=>{
        selected=edit.caseId;mode.value=edit.mode;setAnchor(edit.anchor);$('fcSpacing').value=edit.spacing||'study';
        if(edit.mode==='picked')restorePicked(edit.picked);
        const v=edit.spiral||{};
        for(const [id,key] of [['Bands','bands'],['Pitch','pitch'],['Width','width'],['Phase','phase'],['First','first'],['Last','last']])if(v[key]!=null)$('fc'+id).value=v[key];
        if(v.up!=null)$('fcUp').value=v.up?'up':'down';if(v.clockwise!=null)$('fcHand').value=v.clockwise?'cw':'ccw';
        editingIndex=i;editingKey=s.key;renderCards();$('fcApply').textContent='Update placement';$('fcCancelEdit').hidden=false;
        showDraft();status('Editing '+item.code+'. Update to replace its previous arrangement.');$('fcSettings').scrollIntoView({block:'center'});
      };
      del.onclick=async()=>{
        if(locked)return;locked=true;
        try{status(await remove(i,s.key));finishEdit();}catch(e){status(e.message);}
        finally{locked=false;listEdits();showDraft(false);highlight([]);}
      };
      row.append(name,change,del);return row;
    }));
  }
  function renderCards(){
    const q=$('fcSearch').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let list=cases.filter(c=>(!family.value||c.family===family.value)&&q.every(w=>c.terms.includes(w)));
    if(!q.length&&!family.value)list=[...featured.map(id=>list.find(c=>c.id===id)).filter(Boolean),...list.filter(c=>!featured.includes(c.id))];
    const pages=Math.ceil(list.length/8);page=Math.max(0,Math.min(pages-1,page));
    const cards=list.slice(page*8,page*8+8).map(c=>{
      const b=make('button','');b.type='button';b.draggable=true;b.dataset.facade=c.id;b.className='fc-card';
      b.setAttribute('aria-pressed',String(selected===c.id));b.title='Select or drag '+c.code+' · '+c.name+' onto the live tower';
      const img=make('img','');img.src=towerCardImage(c.id,state().twist);img.alt='';img.draggable=false;
      const cap=make('span','');cap.append(make('small',[c.code,c.stage].filter(Boolean).join(' · ')),make('strong',c.name.replaceAll(' - ',' · ')));
      b.append(img,cap);b.onclick=()=>{select(c.id);if(matchMedia('(max-width:700px)').matches)$('fcSettings').scrollIntoView({block:'center'});};
      b.ondragstart=e=>{select(c.id);dragging=true;e.dataTransfer.setData('application/x-lagos-facade',String(c.id));e.dataTransfer.effectAllowed='copy';};
      b.ondragend=()=>{dragging=false;$('viewport').classList.remove('fc-over');};return b;
    });
    $('fcGrid').replaceChildren(...cards);pager.update(page,pages);
    $('fcFound').textContent=list.length?(page*8+1)+'–'+Math.min(page*8+8,list.length)+' of '+list.length+' studies':'No matching studies';
  }
  async function commit(anchor){
    if(locked||!state().ready)return;
    if(anchor!=null)setAnchor(anchor);
    arm(false);locked=true;$('fcApply').disabled=true;$('fcUndo').disabled=true;
    const edit=recipe(),key=state().key;
    try{
      const msg=await apply(edit,key,editingIndex);
      finishEdit();listEdits();status(msg);
    }catch(e){status(e.message);}
    finally{locked=false;showDraft(false);highlight([]);}
  }
  const viewport=$('viewport'),accept=e=>dragging||e.dataTransfer?.types.includes('application/x-lagos-facade');
  viewport.addEventListener('dragover',e=>{if(accept(e)){e.preventDefault();e.dataTransfer.dropEffect='copy';viewport.classList.add('fc-over');}});
  viewport.addEventListener('dragleave',e=>{if(!viewport.contains(e.relatedTarget))viewport.classList.remove('fc-over');});
  viewport.addEventListener('drop',e=>{
    if(!accept(e))return;e.preventDefault();e.stopImmediatePropagation();viewport.classList.remove('fc-over');dragging=false;
    const id=Number(e.dataTransfer.getData('application/x-lagos-facade'));
    if(!cases.some(c=>c.id===id))return;
    select(id);const b=hit(e.clientX,e.clientY);
    if(b==null){status('Drop onto the visible tower surface.');return;}
    commit(b);
  },true);
  let start;
  viewport.addEventListener('pointerdown',e=>{if(armed)start=[e.clientX,e.clientY];},true);
  viewport.addEventListener('pointerup',e=>{
    if(!armed||!start)return;
    const [x,y]=start;start=null;if(Math.hypot(x-e.clientX,y-e.clientY)>5)return;
    const b=hit(e.clientX,e.clientY);if(b==null){status('Tap a visible façade bay.');return;}
    e.stopImmediatePropagation();setAnchor(b);arm(false);closePick();status('Location selected. Choose Apply to place the study.');showDraft();
  },true);
  $('fcSearch').oninput=family.onchange=()=>{page=0;renderCards();};
  $('fcSettings').addEventListener('input',()=>{status('');showDraft();});
  $('fcTap').onclick=()=>{cancelPick();arm(!armed);if(armed&&matchMedia('(max-width:700px)').matches)openPick();};
  $('fcRegionPick').onclick=()=>{arm(false);selectionMode=true;pick();};
  $('fcApply').onclick=()=>commit();
  $('fcCancelEdit').onclick=()=>{finishEdit();status('');showDraft();};
  $('fcUndo').onclick=async()=>{if(locked)return;locked=true;try{status(await undo(state().key));finishEdit();}catch(e){status(e.message);}finally{locked=false;listEdits();showDraft(false);highlight([]);}};
  $('fcGrid').addEventListener('keydown',e=>{if(e.key==='Escape')arm(false);});
  const observer=new IntersectionObserver(entries=>{
    browsed=entries[0].isIntersecting;
    if(!browsed&&!$('towerWindow').classList.contains('expanded')){arm(false);highlight([]);}
  });observer.observe($('facades'));
  renderCards();showDraft(false);
  return {refresh(){listEdits();renderCards();showDraft(false);},picks(){if(mode.value==='picked')showDraft(browsed&&!selectionMode);},
    finishPick(){if(selectionMode){selectionMode=false;showDraft();}},clear(){arm(false);highlight([]);}};
}
