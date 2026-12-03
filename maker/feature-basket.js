import {features} from './tower-features.js';
const el=id=>document.getElementById(id);
const storage='lagos-green-maker.feature-basket.v1';
export function featureBasket({pick,preview,apply,combine,remove,undo}){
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
      const image=document.createElement('img');image.src='data/tower-cards/feature-'+f.id+'.webp';image.alt='';
      b.prepend(image);b.dataset.feature=f.id;b.setAttribute('aria-pressed',String(bag.includes(f.id)));
      b.append(document.createTextNode(bag.includes(f.id)?' ✓':' +'));return b;
    }));
    el('featureBagTitle').textContent='Tower-feature basket · '+bag.length;
    el('featureItems').replaceChildren(...bag.map(id=>{
      const row=document.createElement('div'),f=features.find(x=>x.id===id);
      const label=document.createElement('strong');label.textContent=f.name;
      row.append(label,button('Try alone',()=>preview(id)),button('Apply to selected bays',()=>apply(id)),button('Remove from selected bays',()=>remove(id)),button('Remove from basket',()=>toggle(id)));
      return row;
    }));
    if(bag.length>1)el('featureItems').append(button('Alternate basket styles across selected bays',()=>combine(bag)));
    el('featureHelp').textContent=bag.length?'Select bays, then apply a feature. Each bay can have one balcony and one support.':'Add a feature, then choose where it goes.';
  }
  el('pickFeatureBays').onclick=pick;el('undoFeature').onclick=undo;render();
}
