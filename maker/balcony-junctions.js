// Project a façade onto distance along its edge and distance out from the wall.
function local(face,[x,y]){
  return [[x,-y],[y,x-32],[32-x,y-32],[32-y,-x]][face];
}
const cache=new WeakMap(),eps=1e-6;
function sections(base){
  if(cache.has(base))return cache.get(base);
  const levels=new Map();
  for(const [poly,z] of base.decks)for(let f=0;f<4;f++){
    const pts=poly.map(p=>local(f,p));
    if(!pts.some(p=>p[1]>eps))continue;
    const k=z+'/'+f,lines=levels.get(k)||[];
    pts.forEach((v,i)=>{
      const w=pts[(i+1)%pts.length];
      if(Math.abs(w[0]-v[0])<eps||Math.max(v[1],w[1])<=eps)return;
      lines.push(v[0]<w[0]?[v,w]:[w,v]);
    });
    levels.set(k,lines);
  }
  cache.set(base,levels);return levels;
}
const depth=(seg,u)=>seg[0][1]+(u-seg[0][0])*(seg[1][1]-seg[0][1])/(seg[1][0]-seg[0][0]);
export function rearEdge(base,face,z,start){
  const end=start+4,parts=(sections(base).get(z+'/'+face)||[]).filter(([a,b])=>b[0]>start+eps&&a[0]<end-eps);
  const cuts=[start,end,...parts.flatMap(([a,b])=>[a[0],b[0]]).filter(x=>x>start&&x<end)];
  for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
    const a=parts[i],b=parts[j],lo=Math.max(start,a[0][0],b[0][0]),hi=Math.min(end,a[1][0],b[1][0]);
    if(hi-lo<eps)continue;
    const l=depth(a,lo)-depth(b,lo),h=depth(a,hi)-depth(b,hi);
    if(l*h<0)cuts.push(lo+(hi-lo)*l/(l-h));
  }
  const xs=[...new Set(cuts)].sort((a,b)=>a-b),points=[];
  for(let i=1;i<xs.length;i++){
    const l=xs[i-1],r=xs[i],m=(l+r)/2;
    if(r-l<eps)continue;
    let edge=null,far=0;
    for(const seg of parts)if(seg[0][0]<=m&&seg[1][0]>=m&&depth(seg,m)>far){edge=seg;far=depth(seg,m);}
    for(const x of [l,r]){
      const p=[x-start,edge?Math.max(0,depth(edge,x)):0],last=points.at(-1);
      if(!last||Math.abs(last[0]-p[0])>eps||Math.abs(last[1]-p[1])>eps)points.push(p);
    }
  }
  return points;
}
// Open only the existing front rail covered by an adjoining addition. Preserve
// the untouched pieces, including side rails that merely meet the new deck.
export function openEntrances(guards,openings,cutRails){
  if(!openings.size)return guards;
  const kept=[];
  for(const line of guards){
    let piece=[];
    const finish=()=>{if(piece.length>=2)kept.push(piece);piece=[];};
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],z=4*Math.floor(a[2]/4);
      const gaps=[],at=t=>a.map((v,k)=>v+(b[k]-v)*t);
      if(Math.abs(a[2]-b[2])<eps&&a[2]-z>.75&&a[2]-z<1.6){
        for(let face=0;face<4;face++){
          const [u,v]=local(face,a),[x,y]=local(face,b),du=x-u;
          if(Math.abs(du)<eps||Math.max(v,y)<-eps)continue;
          for(const [p,q] of openings.get(z+'/'+face)||[]){
            if(q[0]-p[0]<eps)continue;
            const lo=Math.max(Math.min(u,x),p[0]),hi=Math.min(Math.max(u,x),q[0]);
            if(hi-lo<eps)continue;
            const rail=d=>v+(y-v)*(d-u)/du;
            if([lo,hi].some(d=>Math.abs(rail(d)-depth([p,q],d))>.06))continue;
            const t=(lo-u)/du,s=(hi-u)/du;gaps.push([Math.min(t,s),Math.max(t,s)]);
            const key=z+'/'+face,list=cutRails.get(key)||[];
            list.push([lo,hi]);cutRails.set(key,list);
          }
        }
      }
      const ts=[...new Set([0,1,...gaps.flat()])].sort((a,b)=>a-b);
      for(let j=1;j<ts.length;j++){
        const l=ts[j-1],r=ts[j];if(r-l<eps)continue;
        if(gaps.some(([t,s])=>(l+r)/2>t&&(l+r)/2<s)){finish();continue;}
        if(!piece.length)piece.push(at(l));piece.push(at(r));
      }
    }
    finish();
  }
  return kept;
}

export function closeRemovedRails(hosts,cutRails){
  return hosts.map(h=>{
    const [kind,face,x,y,z,width]=h;
    if(kind!=='Balcony'||!h[8])return h;
    const gaps=cutRails.get(z+'/'+face);if(!gaps)return h;
    const [u]=local(face,[x,y]),start=u-width/2,end=u+width/2;
    let kept=[[start,end]];
    for(const [a,b] of gaps){
      if(a>=end-eps||b<=start+eps)continue;
      kept=kept.flatMap(([l,r])=>a>=r||b<=l?[[l,r]]:[[l,Math.min(r,a)],[Math.max(l,b),r]].filter(([v,w])=>w>v+eps));
    }
    if(kept.length===1&&kept[0][0]===start&&kept[0][1]===end)return h;
    const row=h.slice();row[8]=Number(kept.length>0);row[11]=kept.map(pair=>pair.map(v=>v-u));return row;
  });
}
