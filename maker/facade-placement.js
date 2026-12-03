import {facadePoint} from './bay-selection.js';

const cache=new Map();
export async function facadeSource(id){
  if(!cache.has(id)){
    const request=fetch('data/facade-tiles/'+id+'.json').then(r=>{
      if(!r.ok)throw Error('Could not open façade study '+id+'. Please try again.');
      return r.json();
    }).catch(e=>{cache.delete(id);throw e;});
    cache.set(id,request);
  }
  return cache.get(id);
}

export const address=(face,col,k)=>face*200+k*8+col;
export function parts(id){return {f:Math.floor(id/200),c:id%8,k:Math.floor(id%200/8)};}
const all=Array.from({length:800},(_,id)=>id);
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const mod=(v,n)=>((v%n)+n)%n;
const xyz=(f,c,k,r)=>[[c,r,k],[7-r,c,k],[7-c,7-r,k],[r,7-c,k]][f];
const depthColumn=(f,x,y)=>[[x,y],[y,7-x],[7-x,7-y],[7-y,x]][f];
export function facadeTargets(mode,anchor,settings={},picked=[]){
  const {f,c,k}=parts(anchor);
  if(mode==='one')return [anchor];
  if(mode==='picked')return [...new Set(picked)].filter(id=>all.includes(id));
  if(mode==='floor')return all.filter(id=>parts(id).k===k);
  if(mode==='face')return all.filter(id=>parts(id).f===f);
  if(mode==='opposite')return all.filter(id=>parts(id).f%2===f%2);
  if(mode==='column')return all.filter(id=>parts(id).f===f&&parts(id).c===c);
  if(mode!=='spiral')return all;
  const {bands,pitch,width,phase,up,clockwise,first,last}=settings;
  const result=new Set(),lo=Math.min(first,last)-1,hi=Math.max(first,last)-1;
  for(let z=lo;z<=hi;z++){
    const step=up?z-lo:hi-z;
    for(let i=0;i<bands;i++){
      const start=Math.floor(f*8+c+phase/360*32+(clockwise?-1:1)*32*step/pitch+32*i/bands+.000001);
      for(let j=0;j<width;j++){
        const pos=mod(start+j,32);result.add(address(Math.floor(pos/8),pos%8,z));
      }
    }
  }
  return [...result];
}

export const facadeKind=id=>id===1?'reference':id>=210&&id<=255?'opening':(id>=114&&id<=185)||id===256?'structure':'slab';
const tileCount=(tile,key)=>(tile?.[key]||[]).length;
function indexed(source){
  if(source.index)return source.index;
  const list=Object.keys(source.grid).map(Number);
  const byFace=[[],[],[],[]];
  const exterior=new Map();
  for(const [x,y,k] of source.removed){
    for(let f=0;f<4;f++){
      const [c,r]=depthColumn(f,x,y),id=address(f,c,k);
      if(!exterior.has(id))exterior.set(id,[]);
      exterior.get(id).push(r);
    }
  }
  for(const id of (source.removed.length?exterior.keys():list))byFace[parts(id).f].push(id);
  const value=id=>{const t=source.tiles[source.grid[id]];return tileCount(t,'f')*100+tileCount(t,'h')*10+tileCount(t,'d');};
  // Detached scaffold ties can occupy bays without a frame. A single drop uses a complete frame.
  const units=list.filter(id=>source.frame?tileCount(source.tiles[source.grid[id]],'f')>0:value(id)>0);
  const score=byFace.map(ids=>source.removed.length?ids.filter(id=>exterior.get(id).includes(0)).length:ids.length);
  source.index={byFace,exterior,units,preferred:score.indexOf(Math.max(...score))};
  return source.index;
}
function nearest(ids,desired){
  const a=parts(desired);
  let cost=Infinity,picked;
  for(const id of ids){
    const p=parts(id),w=(p.f===a.f?0:80)+Math.abs(p.k-a.k)*.7+Math.abs(p.c-a.c)*1.5;
    if(w<cost){picked=id;cost=w;}
  }
  return picked;
}
function matchedCell(source,dest,turn,exact){
  const {f,c,k}=parts(dest),id=address(mod(f-turn,4),c,k),index=indexed(source);
  if(source.removed.length){
    if(exact)return index.exterior.has(id)?id:null;
    const face=parts(id).f,near=index.byFace[face].filter(b=>index.exterior.get(b).includes(0));
    const fallback=index.byFace[index.preferred].filter(b=>index.exterior.get(b).includes(0));
    return nearest(near.length?near:fallback.length?fallback:index.byFace[face],id);
  }
  if(exact)return source.grid[id]!==undefined?id:null;
  const t=source.tiles[source.grid[id]];
  if(source.frame?t?.f?.length:t?.h?.length||t?.d?.length)return id;
  return nearest(index.units,id);
}

// Store recipes, rather than expanded geometry, so designs survive browser storage limits.
export function planFacade(source,edit){
  const {mode,anchor,caseId}=edit,kinds=facadeKind(caseId);
  const exact=mode==='study'||(edit.spacing==='study'&&['face','opposite','picked','tower'].includes(mode));
  const targets=facadeTargets(mode,anchor,edit.spiral,edit.picked);
  const turn=['study','tower','picked'].includes(mode)?0:mod(parts(anchor).f-indexed(source).preferred,4);
  const cells=new Map(),cuts=new Map(),reserved=new Set();
  for(const dest of targets){
    const rotation=mode==='opposite'?mod(parts(dest).f-indexed(source).preferred,4):turn;
    let from=matchedCell(source,dest,rotation,exact);
    if(kinds==='opening'&&!exact){
      const idx=indexed(source),roof=caseId>=251&&caseId<=254;
      const through=(caseId>=218&&caseId<=221)||(caseId>=236&&caseId<=238)||(caseId>=245&&caseId<=247);
      if(roof||through){
        const valid=[...idx.exterior.keys()].filter(id=>roof?parts(id).k===24:idx.exterior.get(id).length===8);
        if(valid.length)from=nearest(valid,address(idx.preferred,parts(dest).c,parts(dest).k));
      }
    }
    if(from==null)continue;
    const {f,c,k}=parts(dest);
    if(kinds==='opening'){
      let depths=indexed(source).exterior.get(from);
      // A repeated through-court crosses the tower. Other operations reuse the connected opening depth.
      if(!exact){
        depths=[...depths].sort((a,b)=>a-b);
        if(depths[0]===0&&!(caseId>=251&&caseId<=254)){
          let length=1;while(length<depths.length&&depths[length]===length)length++;
          depths=depths.slice(0,length);
        }
      }
      for(const depth of depths){
        const top=!exact&&caseId>=251&&caseId<=254?24:k;
        for(let z=k;z<=top;z++){const cut=xyz(f,c,z,depth);cuts.set(cut.join(','),cut);}
      }
    }else{
      const t=source.tiles[source.grid[from]];
      if(source.frame&&!exact){
        const frame=source.bounds??=source.frame.reduce((b,[a,p])=>[Math.max(b[0],Math.abs(a[0]),Math.abs(p[0])),Math.max(b[1],a[2],p[2])],[0,0]);
        const across=Math.ceil(frame[0]*2/4),high=Math.ceil((frame[1]+(t.f?.[0]?.[2]||0))/4);
        const startC=mode==='one'?Math.min(c,8-across):c,startK=mode==='one'?Math.min(k,25-high):k;
        if(startK+high>25||startC+across>8)continue;
        const bays=[];for(let i=0;i<across;i++)for(let j=0;j<high;j++)bays.push(address(f,startC+i,startK+j));
        if(bays.some(n=>reserved.has(n)))continue;
        bays.forEach(n=>reserved.add(n));
        cells.set(bays[0],{from,shift:2*across-t.f[0][0],span:bays});
      }else if(t.f?.length){
        const span=new Set();
        for(const [offset,,h] of t.f)for(const b of frameFootprint(f,c*4+offset,k*4+h,source.frame).span)span.add(b);
        cells.set(dest,{from,shift:0,span:[...span]});
      }else cells.set(dest,{from,shift:0});
    }
  }
  if(mode==='study'&&kinds==='opening')return {cells,cuts:new Map(source.removed.map(p=>[p.join(','),p]))};
  return {cells,cuts};
}

function frameFootprint(f,u,z,frame){
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(const [a,b,size] of frame)for(const p of [a,b]){
    left=Math.min(left,u+p[0]-size/2);right=Math.max(right,u+p[0]+size/2);
    bottom=Math.min(bottom,z+p[2]-size/2);top=Math.max(top,z+p[2]+size/2);
  }
  const span=[];
  for(let k=clamp(Math.floor((bottom+.001)/4),0,24);k<=clamp(Math.floor((top-.001)/4),0,24);k++)
    for(let c=clamp(Math.floor((left+.001)/4),0,7);c<=clamp(Math.floor((right-.001)/4),0,7);c++)span.push(address(f,c,k));
  return {span,left,right,bottom,top};
}
function hostCells(h){
  const [kind,f,x,y,z,w]=h,u=[x,y,32-x,32-y][f],k=clamp(Math.floor(z/4),0,24);
  const lo=clamp(Math.floor((u-w/2+.001)/4),0,7),hi=clamp(Math.floor((u+w/2-.001)/4),0,7);
  return Array.from({length:hi-lo+1},(_,i)=>address(f,lo+i,k));
}
function surfaceCells(h){
  const [,f,x,y,,w,d]=h,dx=(f%2?d:w)/2,dy=(f%2?w:d)/2,cells=[];
  for(let i=clamp(Math.floor((x-dx+.001)/4),0,7);i<=clamp(Math.floor((x+dx-.001)/4),0,7);i++)
    for(let j=clamp(Math.floor((y-dy+.001)/4),0,7);j<=clamp(Math.floor((y+dy-.001)/4),0,7);j++)cells.push([i,j]);
  return cells;
}
export async function buildFacade(base,baseId,edits){
  if(!edits?.length)return base;
  // A full study on the bare tower uses the original geometry, including multi-storey frames
  // and continuous roof openings. Further edits can target the same study bay by bay.
  const first=edits[0];
  if(baseId===1&&first.mode==='study'){
    const response=await fetch('data/cases/'+first.caseId+'.json');
    if(!response.ok)throw Error('The original tower study could not be loaded.');
    const model=await response.json(),same=new Map(base.hosts.map((h,i)=>[JSON.stringify(h),base.hostKeys?.[i]||'base-'+i]));
    model.hostKeys=model.hosts.map((h,i)=>same.get(JSON.stringify(h))||'atlas-'+first.caseId+'-'+i);
    model.facadeGroups=[{id:first.caseId,decks:model.decks.map((_,i)=>i),beams:model.beams.map((_,i)=>i),frame:!!model.frame}];
    model.atlasBase=first.caseId;
    return buildFacade(model,first.caseId,edits.slice(1));
  }
  const ids=[...new Set([baseId,...edits.map(e=>e.caseId)])];
  const loaded=await Promise.all(ids.map(facadeSource)),sources=new Map(ids.map((id,i)=>[id,loaded[i]]));
  const owners={slab:new Map(),structure:new Map()},removed=new Map(base.removed.map(v=>[v.join(','),v]));
  for(const edit of edits){
    const {cells,cuts}=planFacade(sources.get(edit.caseId),edit),kind=facadeKind(edit.caseId);
    for(const [key,v] of cuts)removed.set(key,v);
    if(kind==='opening')continue;
    const slots=owners[kind];
    for(const [bay,p] of cells){
      const span=p.span||[bay];
      for(const b of span){
        const prior=slots.get(b);
        if(prior)for(const n of prior.span)slots.delete(n);
      }
      const record={...p,bay,span,caseId:edit.caseId};
      for(const b of span)slots.set(b,record);
    }
  }
  if(removed.size===1600)throw Error('This arrangement removes the entire tower. Use fewer floors, a narrower band or a smaller region.');
  const had=new Set(base.removed.map(p=>p.join(',')));
  const newlyCut=id=>{const {f,c,k}=parts(id),key=xyz(f,c,k,0).join(',');return removed.has(key)&&!had.has(key);};
  const empty=id=>{const {f,c,k}=parts(id);return removed.has(xyz(f,c,k,0).join(','));};
  const original=facadeKind(baseId),baseTiles=sources.get(baseId),rewrite=owners[original]?.size>0||removed.size!==had.size;
  const data={...base,removed:[...removed.values()],decks:rewrite?[]:[...base.decks],guards:rewrite?[]:[...base.guards],
    beams:rewrite?[]:[...base.beams],frame:rewrite?null:base.frame,slots:rewrite?[]:base.slots,hosts:[],hostKeys:[],facadeGroups:[],facadeOwners:owners};
  const appendHost=(h,key)=>{data.hosts.push(h);data.hostKeys.push(key);};
  const blocked=(x,y,k)=>removed.has([x,y,k].join(','));
  const floorCovered=new Set(),skippedFrames=new Set(),frameZones=[[],[],[],[]];
  const frameKey=(f,u,z)=>[f,u.toFixed(4),z.toFixed(4)].join('/');
  if(rewrite&&base.frame)for(const [f,u,,z] of base.slots){
    const bounds=frameFootprint(f,u,z,base.frame);
    if(bounds.span.some(b=>owners.structure.has(b)||newlyCut(b))){
      skippedFrames.add(frameKey(f,u,z));frameZones[f].push(bounds);
    }
  }
  for(const [i,h] of base.hosts.entries()){
    if(['Court','Roof','Terrace'].includes(h[0])){
      const k=Math.round(h[4]/4),cells=surfaceCells(h);
      if(removed.size!==had.size&&cells.some(([x,y])=>blocked(x,y,k-1)))continue;
      for(const [x,y] of cells)floorCovered.add([x,y,k].join(','));
    }else{
      if(h[0]==='Frame'||h[0]==='Scaffold'){
        const [,f,x,y,z]=h,u=[x,y,32-x,32-y][f];
        if(frameZones[f].some(b=>u>b.left&&u<b.right&&z>b.bottom&&z<b.top))continue;
      }
      const bays=hostCells(h);
      if(bays.some(newlyCut)||h[0]!=='Wall'&&bays.some(b=>owners[original]?.has(b)))continue;
    }
    appendHost(h,base.hostKeys?.[i]||'base-'+i);
  }
  if(removed.size!==had.size){
    for(let x=0;x<8;x++)for(let y=0;y<8;y++){
      if(blocked(x,y,24)||floorCovered.has([x,y,25].join(',')))continue;
      const ds=[y,7-x,7-y,x],f=ds.indexOf(Math.min(...ds));
      appendHost(['Roof',f,x*4+2,y*4+2,100,4,4,1000,0],'roof-'+x+'-'+y);
    }
    for(const [x,y,k] of removed.values()){
      if(k===0||blocked(x,y,k-1)||floorCovered.has([x,y,k].join(',')))continue;
      let top=k+1;while(top<25&&blocked(x,y,top))top++;
      const depths=[y,7-x,7-y,x],f=depths.indexOf(Math.min(...depths));
      appendHost(['Court',f,x*4+2,y*4+2,k*4,4,4,top===25?1000:(top-k)*4,0],'court-'+[x,y,k].join('-'));
    }
  }
  const ends=new Map(),labels=new Map();
  function drawTile(bay,source,from,caseId,shift,isNew){
    const {f,c,k}=parts(bay),t=source.tiles[source.grid[from]];
    if(!t)return;
    const pt=(x,d,h)=>facadePoint(f,c*4+x+shift,d,k*4+h);
    const group=labels.get(caseId)||{id:caseId,decks:[],guards:[],beams:[]};
    if(isNew)labels.set(caseId,group);
    const push=(key,entry)=>{if(isNew)group[key].push(data[key].length);data[key].push(entry);};
    for(const [poly,h,role] of t.d||[]){
      push('decks',[poly.map(([x,d])=>pt(x,d,h).slice(0,2)),k*4+h,role]);
      if(['Balcony','Solid deck','Continuous walk','Outer deck strip'].includes(role)){
        for(const [edge,side] of [[0,0],[4,1]]){
          if(c!==(side?7:0))continue;
          const depths=poly.filter(p=>Math.abs(p[0]-edge)<.0001).map(p=>p[1]);
          if(depths.length>1){
            const key=[k*4+h,f,side].join('/');
            ends.set(key,Math.max(ends.get(key)||0,...depths));
          }
        }
      }
    }
    for(const [a,b] of t.g||[])push('guards',[pt(...a),pt(...b)]);
    for(const [a,b,w] of t.b||[])push('beams',[pt(...a),pt(...b),w]);
    for(const [u,gap,h] of t.f||[]){
      if(!isNew&&skippedFrames.has(frameKey(f,4*c+u,4*k+h)))continue;
      for(const [a,b,w] of source.frame||[]){
        const member=p=>pt(u+p[0],gap+p[1],h+p[2]);push('beams',[member(a),member(b),w,f]);
      }
    }
    if(isNew)for(const [j,h] of (t.h||[]).entries()){
      const [kind,u,d,z,w,depth,clear,rail]=h;
      const p=pt(u,d,z);
      appendHost([kind,f,...p,w,depth,clear,rail],'facade-'+caseId+'-'+bay+'-'+from+'-'+j);
    }
  }
  if(rewrite&&original!=='opening')for(const [key] of Object.entries(baseTiles.grid)){
    const b=+key;if(owners[original]?.has(b)||newlyCut(b))continue;
    drawTile(b,baseTiles,b,baseId,0,false);
  }
  for(const placements of Object.values(owners))for(const p of new Set(placements.values())){
    if(p.span.some(empty))continue;
    drawTile(p.bay,sources.get(p.caseId),p.from,p.caseId,p.shift,true);
  }
  // Fill the square between adjoining balcony runs using the real end depth on each face.
  for(const [key,a] of ends){
    const [z,f,side]=key.split('/').map(Number);if(side!==1)continue;
    const b=ends.get([z,(f+1)%4,0].join('/'));if(!a||!b)continue;
    const poly=[[32,0],[32+b,0],[32+b,a],[32,a]].map(([u,d])=>facadePoint(f,u,d,z).slice(0,2));
    data.decks.push([poly,z,'Corner connection']);
  }
  data.facadeGroups=[...(!rewrite?(base.facadeGroups||[]):[]),...labels.values()];
  return data;
}
