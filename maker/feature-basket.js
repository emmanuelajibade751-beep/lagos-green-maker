import {features} from './tower-features.js';
const el=id=>document.getElementById(id);
const storage='lagos-green-maker.feature-basket.v1';
const avatars={
  straight:'M4 26 L18 17 L51 17 L38 26 Z',zigzag:'M4 26 L18 17 L51 17 L42 23 L31 21 L20 27 Z',
  spline:'M4 26 L18 17 L51 17 Q32 33 4 26 Z',frame:'M11 29 V7 H43 V29 M11 19 H43 M11 28 H43',
  scaffold:'M7 29 V7 H36 V29 H7 L36 7 M36 7 L45 3 V24 L36 29 M7 16 H36 L45 11',
  spine:'M23 32 V3 H34 V32 M23 11 H34 M23 19 H34 M23 27 H34'
};
export function featureBasket({pick,preview,apply,undo}){
  let bag=[];
  try{bag=[...new Set(JSON.parse(localStorage.getItem(storage))||[])].filter(id=>features.some(f=>f.id===id));}catch{}
  function toggle(id){
    bag=bag.includes(id)?bag.filter(x=>x!==id):[...bag,id];
    try{localStorage.setItem(storage,JSON.stringify(bag));}catch{}
    render();
  }
  const button=(name,action)=>{const b=document.createElement('button');b.textContent=name;b.onclick=action;return b;};
  function render(){
    el('featureShelf').replaceChildren(...features.map(f=>{
      const b=button(f.name,()=>toggle(f.id));
      // A profile diagram identifies the authored part even at catalogue-card size.
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
      svg.setAttribute('viewBox','0 0 56 36');svg.setAttribute('aria-hidden','true');path.setAttribute('d',avatars[f.id]);
      svg.append(path);b.prepend(svg);b.dataset.feature=f.id;b.setAttribute('aria-pressed',String(bag.includes(f.id)));
      b.append(document.createTextNode(bag.includes(f.id)?' ✓':' +'));return b;
    }));
    el('featureBagTitle').textContent='Tower-feature basket · '+bag.length;
    el('featureItems').replaceChildren(...bag.map(id=>{
      const row=document.createElement('div'),f=features.find(x=>x.id===id);
      const label=document.createElement('strong');label.textContent=f.name;
      row.append(label,button('Try alone',()=>preview(id)),button('Apply to selected bays',()=>apply(id)),button('Remove from basket',()=>toggle(id)));
      return row;
    }));
    el('featureHelp').textContent=bag.length?'Select bays, then apply a feature. Each bay can have one balcony and one support.':'Add a feature, then choose where it goes.';
  }
  el('pickFeatureBays').onclick=pick;el('undoFeature').onclick=undo;render();
}
