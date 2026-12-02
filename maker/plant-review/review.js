const el=id=>document.getElementById(id);
const stages=['Establishment','Intermediate','Developed'];
const plants=await fetch('../data/plants.json').then(r=>r.json());
const verification=await fetch('verification.json').then(r=>r.ok?r.json():null).catch(()=>null);
const label=group=>group.replaceAll('_',' ').replace(/^./,ch=>ch.toUpperCase());
const displayName=p=>p.name==='Common name not recorded'?p.latin:p.name.split(' · ')[0];
for(const group of [...new Set(plants.map(p=>p.category))].sort())el('group').add(new Option(label(group),group));
function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
function thumb(p,stage,kind){
  const frame=element('span','');frame.className='thumb';
  frame.style.backgroundImage='url(images/'+p.id+'.webp)';
  frame.style.backgroundPosition=(stage*50)+'% '+(kind*100)+'%';
  frame.setAttribute('role','img');frame.setAttribute('aria-label',p.name+', '+stages[stage]+(kind?' with holder':' specimen'));
  return frame;
}
function openPlant(p){
  el('name').textContent=displayName(p);el('latin').textContent=p.latin+' · '+p.id;
  const checks=verification?.models[p.id];
  el('checks').hidden=!checks;
  if(checks){
    const overlap=checks.flatMap(r=>r.silhouetteOverlap);
    el('accuracy').textContent='Across the six models, silhouette overlap with the source was '+(100*Math.min(...overlap)).toFixed(1)+'–'+(100*Math.max(...overlap)).toFixed(1)+'%. Each comparison uses two oblique views and one high view.';
  }
  el('checks').open=false;
  el('openMaker').href='../#plant='+p.id;
  el('stages').replaceChildren(...stages.map((stage,i)=>{
    const col=element('section',''),source=element('a','');source.className='source';
    source.href='../../growth_previews/comparison_'+p.id+'_0'+(i+1)+'.webp';source.target='_blank';source.rel='noopener';
    const img=new Image();img.src=source.href;img.alt='Open the '+stage.toLowerCase()+' source study for '+p.name;source.append(img);
    col.append(element('h3',stage),element('p','Maker specimen'),thumb(p,i,0),element('p','Maker assembly'),thumb(p,i,1),element('p','Original project study ↗'),source);
    return col;
  }));
  el('detail').showModal();
}
function refresh(){
  const query=el('search').value.trim().toLowerCase(),group=el('group').value;
  const found=plants.filter(p=>(!group||p.category===group)&&[p.name,p.latin,p.id].some(s=>s.toLowerCase().includes(query)));
  el('count').textContent=found.length+' of '+plants.length+' species';
  el('grid').replaceChildren(...found.map(p=>{
    const btn=element('button','');btn.type='button';
    const latin=element('i',displayName(p)===p.latin?p.id:p.latin);latin.className='card-note';
    btn.append(thumb(p,Number(el('stage').value),Number(el('kind').value)),element('strong',displayName(p)),latin);
    btn.addEventListener('click',()=>openPlant(p));return btn;
  }));
}
for(const id of ['search','group','stage','kind'])el(id).oninput=refresh;
refresh();
