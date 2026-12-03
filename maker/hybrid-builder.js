import {balconyEdge,deckProfiles} from './tower-features.js';
import {faces} from './rules.js';

const el=id=>document.getElementById(id);
function describeBay(bay){
  return faces[Math.floor(bay/200)]+' face · floor '+(Math.floor(bay%200/8)+1)+' · bay '+(bay%8+1);
}
function drawPlan(first,second,joined){
  const canvas=el('hybridPlan'),ctx=canvas.getContext('2d');
  const width=canvas.clientWidth,height=canvas.clientHeight;if(!width||!height)return;
  const scale=Math.min(devicePixelRatio,2);
  canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  ctx.setTransform(scale,0,0,scale,0,0);
  const half=Math.min((width-30)/2,joined?55:96),gap=joined?0:12;
  const x0=width/2-half-gap/2;
  for(const [i,id] of [first,second].entries()){
    const x=x0+i*(half+gap),yscale=joined?half/2:half/4;
    ctx.beginPath();ctx.moveTo(x,10);
    for(const [u,v] of balconyEdge(id))ctx.lineTo(x+half*u/4,10+v*Math.min(yscale,25));
    ctx.lineTo(x+half,10);ctx.closePath();
    ctx.fillStyle=i?'#b4ceaf':'#e0e9d8';ctx.fill();ctx.strokeStyle='#41604c';ctx.lineWidth=1.5;ctx.stroke();
  }
  canvas.setAttribute('aria-label',el('hybridCaption').textContent);
}

export function hybridBuilder({read,pick,apply,inspect,undo}){
  const first=el('hybridFirst'),second=el('hybridSecond'),layout=el('hybridLayout'),target=el('hybridTarget');
  const name=id=>deckProfiles.find(f=>f.id===id).name.split(' ')[0];
  for(const field of [first,second])for(const f of deckProfiles)field.add(new Option(name(f.id),f.id));
  first.value='straight';second.value='zigzag';
  let previousCase,lastShownKey,previousContext;
  function refresh(){
    const state=read(),joined=layout.value==='joined';
    if(previousCase!==state.key){previousCase=state.key;lastShownKey=null;el('hybridStatus').textContent='';}
    const cells=state.cells,context=[state.key,first.value,second.value,layout.value,target.value,cells.join(','),state.version].join('|');
    if(context!==previousContext){el('hybridResolution').replaceChildren();el('hybridStatus').textContent='';previousContext=context;}
    const same=first.value===second.value;
    for(const o of second.options)o.disabled=o.value===first.value;
    for(const o of first.options)o.disabled=o.value===second.value;
    el('hybridCaption').textContent=joined?name(first.value)+' on the left and '+name(second.value).toLowerCase()+' on the right · one 4 m slab.':
      name(first.value)+' and '+name(second.value).toLowerCase()+' · one 4 m balcony per bay.';
    drawPlan(first.value,second.value,joined);
    const needs=joined?1:2;
    el('hybridLocation').textContent=cells.length===1?describeBay(cells[0]):cells.length+' bays'+(target.value==='ring'?' on floor '+(1+Math.floor(state.anchor%200/8)):target.value==='face'?' on the '+faces[Math.floor(state.anchor/200)].toLowerCase()+' face':'');
    if(cells.length<needs)el('hybridLocation').textContent+=' · '+(joined?'Highlight at least one bay.':'Choose at least two bays to alternate.');
    el('applyHybrid').disabled=!state.ready||same||cells.length<needs;
    el('applyHybrid').textContent=joined?'Apply hybrid balcony':'Apply alternating balconies';
    el('undoHybrid').disabled=!state.canUndo;
    if(lastShownKey&&!state.keys.includes(lastShownKey))lastShownKey=null;
    el('inspectHybrid').hidden=!lastShownKey&&!state.joinedKeys.length;
    el('hybridSaved').textContent=state.joinedKeys.length?state.joinedKeys.length+' joined hybrid balcon'+(state.joinedKeys.length===1?'y':'ies')+' on this tower.':'';
  }
  for(const field of [first,second,layout,target])field.onchange=refresh;
  el('hybridPick').onclick=()=>{target.value='picked';refresh();pick();};
  el('applyHybrid').onclick=()=>{
    const state=read(),joined=layout.value==='joined';
    const ids=joined?['hybrid-'+first.value+'-'+second.value]:[first.value,second.value];
    if(!state.ready||state.cells.length<(joined?1:2))return;
    apply(ids,state.cells,(cells)=>{
      lastShownKey='feature-'+cells[0]+'-deck';
      refresh();
      el('hybridStatus').textContent=(joined?'Joined '+name(first.value)+' + '+name(second.value).toLowerCase():'Alternated '+name(first.value)+' and '+name(second.value).toLowerCase())+' across '+cells.length+' bay'+(cells.length===1?'':'s')+'.';
    });
  };
  el('inspectHybrid').onclick=()=>{const s=read(),key=lastShownKey||s.joinedKeys[0];if(key)inspect(key);};
  el('undoHybrid').onclick=()=>{if(undo()){lastShownKey=null;refresh();el('hybridStatus').textContent='Previous tower features restored.';}};
  el('hybrid').ontoggle=()=>{if(el('hybrid').open)refresh();};
  new ResizeObserver(()=>{if(el('hybrid').open)drawPlan(first.value,second.value,layout.value==='joined');}).observe(el('hybridPlan'));
  refresh();
  return {refresh};
}
