const mid=(a,b)=>a.map((x,i)=>(x+b[i])*.5);
const dist2=(a,b)=>a.reduce((t,x,i)=>t+(x-b[i])**2,0);
const cross=(a,b,c)=>[(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])];
export const palette=['#0000ff','#3500ca','#6b0094','#a0005f','#d60029','#ff0c00','#ff4200','#ff7700','#ffad00','#ffe200','#ffff00'];
function within(p,kind,face,s,h,twist){
  if(s.scope==='tower')return true;
  if(!h||face!==h.face)return false;
  if(s.scope==='face')return true;
  const ang=twist?-Math.PI*p[2]/400:0,c=Math.cos(ang),sn=Math.sin(ang);
  const x=(p[0]-16)*c-(p[1]-16)*sn+16-h.x,y=(p[0]-16)*sn+(p[1]-16)*c+16-h.y;
  if(s.scope==='near')return Math.abs(p[2]-(h.z+(h.kind==='Wall'?2:0)))<=6 && Math.hypot(x,y)<=9;
  if(h.kind==='Wall'){
    if(kind!=='Wall'||p[2]<h.z-.01||p[2]>h.z+h.h+.01)return false;
  }else if(kind==='Wall'||Math.abs(p[2]-h.z)>(['Frame','Scaffold'].includes(h.kind)?.24:.02))return false;
  const du=h.face%2?y:x,dv=h.face%2?x:y;
  return Math.abs(du)<=h.w/2+.01&&Math.abs(dv)<=(h.kind==='Wall'?.1:h.d/2+.01);
}
export function sensorGrid(receivers,s,host,twist){
  const points=[],triangles=[],areas=[],kinds=[],limit=2*s.grid*s.grid;
  for(const [kind,face,one,two,three] of receivers){
    if(s.target!=='all'&&kind!==s.target)continue;
    if(s.scope!=='tower'&&host&&host.face!==face)continue;
    const n=cross(one,two,three),norm=Math.hypot(...n);if(norm<1e-10)continue;
    for(let k=0;k<3;k++)n[k]/=norm;
    const stack=[[one,two,three]];
    while(stack.length){
      const [a,b,c]=stack.pop(),ab=dist2(a,b),bc=dist2(b,c),ca=dist2(c,a);
      if(Math.max(ab,bc,ca)>limit+1e-8){
        if(ab>=bc&&ab>=ca){const m=mid(a,b);stack.push([a,m,c],[m,b,c]);}
        else if(bc>=ca){const m=mid(b,c);stack.push([b,m,a],[m,c,a]);}
        else {const m=mid(c,a);stack.push([c,m,b],[m,a,b]);}
        continue;
      }
      const p=a.map((v,i)=>(v+b[i]+c[i])/3);
      if(!within(p,kind,face,s,host,twist))continue;
      points.push([...p.map((v,i)=>v+n[i]*s.offset),...n]);triangles.push(...a,...b,...c);
      areas.push(Math.hypot(...cross(a,b,c))*.5);kinds.push(kind);
    }
  }
  return {points,triangles:new Float32Array(triangles),areas,kinds};
}
