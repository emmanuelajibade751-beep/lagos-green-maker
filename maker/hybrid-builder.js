import {balconyEdge,deckProfiles} from './tower-features.js';
import {balconyPreview} from './balcony-preview.js';
import {faces} from './rules.js';

const el=id=>document.getElementById(id);
const name=id=>deckProfiles.find(f=>f.id===id)?.name.split(' ')[0]||id;
const faceOf=id=>Math.floor(id/200),floorOf=id=>Math.floor(id%200/8)+1;
const describe=id=>faces[faceOf(id)]+' face · floor '+floorOf(id)+' · bay '+(id%8+1);
function profileDrawing(canvas,id,colour){
  canvas.width=160;canvas.height=76;
  const ctx=canvas.getContext('2d'),edge=balconyEdge(id),poly=[[0,0],...edge,[4,0]];
  const xy=([u,v],z=0)=>[24+u*24+v*9,13-u*1.1+v*13-z*12];
  const path=(points,fill)=>{
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#4d5a50';ctx.lineWidth=1.5;ctx.stroke();
  };
  path(poly.map(p=>xy(p)) ,colour);
  for(let i=1;i<edge.length;i++)path([xy(edge[i-1]),xy(edge[i]),xy(edge[i],-.25),xy(edge[i-1],-.25)],'#b3b9aa');
}
export function hybridBuilder({read,pick,apply,inspect,undo,remember}){
  const first=el('hybridFirst'),second=el('hybridSecond'),layout=el('hybridLayout'),target=el('hybridTarget');
  const division=el('hybridDivision'),split=el('hybridSplit'),fa=el('hybridFaceA'),fb=el('hybridFaceB');
  for(const field of [fa,fb])faces.forEach((f,i)=>field.add(new Option(f,i)));fb.value='1';
  const fields=[first,second,layout,target,division,split,fa,fb];
  const cards=[[],[]];
  for(const [i,input] of [first,second].entries())for(const f of deckProfiles){
    input.add(new Option(name(f.id),f.id));
    const b=document.createElement('button'),c=document.createElement('canvas');
    b.type='button';c.setAttribute('aria-hidden','true');profileDrawing(c,f.id,i?'#e7cda5':'#b8d2bb');
    b.append(c,document.createTextNode(name(f.id)));b.dataset.profile=f.id;b.onclick=()=>{
      const other=i?first:second;if(f.id===other.value)other.value=input.value;
      input.value=f.id;before=false;refresh();
    };
    (i?el('hybridSecondCards'):el('hybridFirstCards')).append(b);cards[i].push(b);
  }
  first.value='straight';second.value='zigzag';
  let previousCase,context='',lastShownKey,previousLayout,viewMode='whole',before=false,renderer,request=0,picking=null;
  let zones=[[],[]],draft,visible=false;
  const panel=el('hybrid'),status=el('hybridStatus');
  function selectDraft(state){
    const type=layout.value,a=first.value,b=second.value,assignments=new Map();
    const available=state.available,anchor=state.anchor;
    let message='',invalid='',counts=[0,0];
    const add=(id,secondZone)=>{assignments.set(id,secondZone?b:a);counts[Number(secondZone)]++;};
    if(type==='zones'){
      if(division.value==='floors'){
        for(const id of available)add(id,floorOf(id)>=Number(split.value));
        message=name(a)+' on floors 1–'+(Number(split.value)-1)+' · '+name(b)+' on floors '+split.value+'–25';
      }else if(division.value==='faces'){
        for(const id of available)if([fa.value,fb.value].includes(String(faceOf(id))))add(id,faceOf(id)===Number(fb.value));
        message=name(a)+' on '+faces[fa.value]+' · '+name(b)+' on '+faces[fb.value];
      }else{
        const allowed=new Set(available);
        for(const [i,ids] of zones.entries())for(const id of ids)if(allowed.has(id)){
          if(assignments.has(id))invalid='The regions overlap. Edit one highlight so each bay has one style.';
          add(id,!!i);
        }
        message=counts[0]+' bays in the first region · '+counts[1]+' in the second';
      }
      if(!invalid&&(!counts[0]||!counts[1]))invalid='Select at least one available bay for each style.';
    }else{
      const hybrid='hybrid-'+a+'-'+b;
      for(const [i,id] of state.cells.entries())type==='joined'?assignments.set(id,hybrid):add(id,!!(i%2));
      if(!assignments.size)invalid='Highlight at least one bay on the tower.';
      if(type==='alternate'&&assignments.size<2)invalid='Choose two or more bays to alternate the styles.';
      message=state.cells.length===1?describe(state.cells[0]):state.cells.length+' bays'+(target.value==='ring'?' on floor '+floorOf(anchor):target.value==='face'?' on the '+faces[faceOf(anchor)]+' face':'');
    }
    const nearest=(id)=>Math.abs(floorOf(id)-floorOf(anchor))*8+Math.abs(id%8-anchor%8)+(faceOf(id)===faceOf(anchor)?0:300);
    const example=assignments.has(anchor)?anchor:[...assignments.keys()].sort((x,y)=>nearest(x)-nearest(y))[0]??anchor;
    return {assignments,example,first:a,second:b,orientation:type==='zones'&&division.value==='faces'?Number(fa.value):faceOf(example),
      invalid,message,token:[type,a,b,...assignments.entries()].join('|')};
  }
  function draw(){
    if(!panel.open)return;
    const state=read();if(!state.ready)return;
    try{
      renderer??=balconyPreview(el('hybridCanvas'));renderer.show(state,draft,viewMode,before);
    }catch(error){status.textContent='The 3D preview could not draw. '+error.message;}
  }
  function refresh(){
    const state=read();
    if(state.ready&&state.key!==previousCase){
      previousCase=state.key;lastShownKey=state.saved?.last||null;zones=state.saved?.zones||[[],[]];
      fields.forEach((field,i)=>{const value=state.saved?.fields?.[i];if(value!==undefined)field.value=value;});
      context='';status.textContent='';
    }
    if(previousLayout!==layout.value){viewMode=layout.value==='joined'?'detail':'whole';previousLayout=layout.value;}
    draft=selectDraft(state);
    const newContext=[state.key,state.version,draft.token].join('/');
    if(context!==newContext){el('hybridResolution').replaceChildren();status.textContent='';context=newContext;}
    const z=layout.value==='zones';
    el('hybridZones').hidden=!z;el('hybridLocal').hidden=z;
    el('hybridFloors').hidden=division.value!=='floors';el('hybridFaces').hidden=division.value!=='faces';el('hybridManual').hidden=division.value!=='manual';
    el('splitValue').textContent=split.value;
    for(const [i,input] of [first,second].entries()){
      const label=z?(division.value==='floors'?(i?'Upper floors':'Lower floors'):division.value==='faces'?faces[i?fb.value:fa.value]+' façade':(i?'Second region':'First region')):layout.value==='joined'?(i?'Right half':'Left half'):(i?'Every second bay':'First bay');
      el(i?'hybridSecondLabel':'hybridFirstLabel').textContent=label;
      for(const b of cards[i])b.setAttribute('aria-pressed',String(input.value===b.dataset.profile));
    }
    el('hybridCaption').replaceChildren(...[first,second].map(f=>{const s=document.createElement('span');s.textContent=name(f.value);return s;}));
    el('hybridBase').textContent=state.ready?'Base · '+state.baseName:'';
    el('balconyModelTitle').textContent=before?'Saved tower':viewMode==='detail'?'Balcony detail':'Tower preview';
    for(const [id,on] of [['hybridBefore',before],['hybridAfter',!before],['wholeHybrid',viewMode==='whole'],['detailHybrid',viewMode==='detail']])el(id).setAttribute('aria-pressed',String(on));
    el('hybridLocation').textContent=[draft.message,draft.invalid].filter(Boolean).join('. ');
    const applied=draft.assignments.size>0&&[...draft.assignments].every(([id,style])=>state.layers[id]?.deck===style);
    el('applyHybrid').disabled=!state.ready||!!draft.invalid||applied;
    el('applyHybrid').textContent=applied?'Applied to tower':layout.value==='joined'?'Apply joined balcony':z?'Apply both zones':'Apply alternating balconies';
    el('undoHybrid').disabled=!state.canUndo;
    if(lastShownKey&&!state.keys.includes(lastShownKey))lastShownKey=null;
    el('inspectHybrid').hidden=!lastShownKey&&!state.joinedKeys.length;
    el('hybridSaved').textContent=state.deckCount?state.deckCount+' added balcon'+(state.deckCount===1?'y':'ies')+' on this tower.':'';
    cancelAnimationFrame(request);if(panel.open&&state.ready)request=requestAnimationFrame(draw);
  }
  for(const field of fields)field.onchange=()=>{
    if(first.value===second.value)(field===first?second:first).value=deckProfiles.find(p=>p.id!==field.value).id;
    if(fa.value===fb.value)(field===fa?fb:fa).value=(Number(field.value)+1)%4;
    before=false;refresh();
  };
  split.oninput=()=>{before=false;refresh();};
  for(const [id,i] of [['hybridPick',-1],['hybridPickA',0],['hybridPickB',1]])el(id).onclick=()=>{
    if(i===-1)target.value='picked';picking=i;pick(i<0?null:zones[i]);refresh();
  };
  for(const [id,b] of [['hybridBefore',true],['hybridAfter',false]])el(id).onclick=()=>{before=b;refresh();};
  for(const [id,m] of [['wholeHybrid','whole'],['detailHybrid','detail']])el(id).onclick=()=>{viewMode=m;refresh();renderer?.reset();};
  el('applyHybrid').onclick=()=>{
    const state=read();draft=selectDraft(state);if(!state.ready||draft.invalid)return;
    const current=draft,caseKey=state.key;
    apply(current.assignments,cells=>{
      if(read().key!==caseKey||!cells.length)return;
      const bay=cells.includes(current.example)?current.example:cells[0];lastShownKey='feature-'+bay+'-deck';
      remember(lastShownKey,{fields:fields.map(f=>f.value),zones,last:lastShownKey});
      before=false;refresh();status.textContent='Applied to '+cells.length+' bay'+(cells.length===1?'':'s')+'. '+describe(bay)+' is selected for planting.';
    });
  };
  el('inspectHybrid').onclick=()=>{const key=lastShownKey||read().joinedKeys[0];if(key)inspect(key);};
  el('undoHybrid').onclick=()=>{if(undo()){lastShownKey=null;refresh();status.textContent='Previous tower features restored.';}};
  const hideDock=()=>document.documentElement.classList.toggle('hybrid-editing',visible&&panel.open);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;hideDock();}).observe(panel);
  panel.ontoggle=()=>{hideDock();if(panel.open)refresh();};
  refresh();return {refresh,open(mode){layout.value=mode;before=false;refresh();},finishPick(ids){if(picking===null)return;if(picking>=0)zones[picking]=[...ids];picking=null;refresh();}};
}
