export function hitsBox(o,d,b){
  let near=0,far=Infinity;
  for(let k=0;k<3;k++){
    if(Math.abs(d[k])<1e-10){if(o[k]<b[k]||o[k]>b[k+3])return false;continue;}
    const a=(b[k]-o[k])/d[k],z=(b[k+3]-o[k])/d[k];
    near=Math.max(near,Math.min(a,z));far=Math.min(far,Math.max(a,z));
    if(far<near)return false;
  }
  return far>=0;
}
export class RayTree{
  constructor(tris,indices=null){
    this.t=tris;
    this.indices=indices;
    const count=indices?indices.length/3:tris.length/9,centers=new Float32Array(count*3);
    for(let n=0;n<count;n++)for(let corner=0;corner<3;corner++){
      const i=indices?indices[3*n+corner]*3:9*n+3*corner;
      for(let k=0;k<3;k++)centers[3*n+k]+=tris[i+k]/3;
    }
    const split=ids=>{
      const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
      for(const n of ids)for(let corner=0;corner<3;corner++){
        const i=indices?indices[3*n+corner]*3:9*n+3*corner;
        for(let k=0;k<3;k++){const v=tris[i+k];b[k]=Math.min(b[k],v);b[k+3]=Math.max(b[k+3],v);}
      }
      if(ids.length<=12)return {b,ids};
      let k=0;for(let i=1;i<3;i++)if(b[i+3]-b[i]>b[k+3]-b[k])k=i;
      ids.sort((a,z)=>centers[3*a+k]-centers[3*z+k]);const mid=ids.length>>1;
      return {b,l:split(ids.subarray(0,mid)),r:split(ids.subarray(mid))};
    };
    this.root=count?split(Uint32Array.from({length:count},(_,i)=>i)):null;
  }
  hit(o,d){
    const t=this.t,stack=this.root?[this.root]:[];
    while(stack.length){
      const node=stack.pop();if(!hitsBox(o,d,node.b))continue;
      if(!node.ids){stack.push(node.l,node.r);continue;}
      for(const n of node.ids){
        const ids=this.indices,i=ids?ids[3*n]*3:n*9,j=ids?ids[3*n+1]*3:i+3,k=ids?ids[3*n+2]*3:i+6;
        const x=t[i],y=t[i+1],z=t[i+2],ax=t[j]-x,ay=t[j+1]-y,az=t[j+2]-z;
        const bx=t[k]-x,by=t[k+1]-y,bz=t[k+2]-z;
        const px=d[1]*bz-d[2]*by,py=d[2]*bx-d[0]*bz,pz=d[0]*by-d[1]*bx,det=ax*px+ay*py+az*pz;
        if(Math.abs(det)<1e-9)continue;
        const tx=o[0]-x,ty=o[1]-y,tz=o[2]-z,u=(tx*px+ty*py+tz*pz)/det;
        if(u<0||u>1)continue;
        const qx=ty*az-tz*ay,qy=tz*ax-tx*az,qz=tx*ay-ty*ax,v=(d[0]*qx+d[1]*qy+d[2]*qz)/det;
        if(v>=0&&u+v<=1&&(bx*qx+by*qy+bz*qz)/det>=0)return true;
      }
    }
    return false;
  }
}
function envelope(entries){
  const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(const entry of entries)for(let k=0;k<3;k++){
    b[k]=Math.min(b[k],entry.bounds[k]);b[k+3]=Math.max(b[k+3],entry.bounds[k+3]);
  }
  return b;
}
// A broad-phase tree over instances avoids walking every pot for every ray.
export function instanceOccluder(items,meshes){
  if(!items.length)return {hit:()=>false};
  const entries=items.map(({key,p,a})=>{
    const tree=meshes.get(key),b=tree.root.b,c=Math.cos(a),s=Math.sin(a);
    const corners=[];
    for(const x of [b[0],b[3]])for(const y of [b[1],b[4]]){
      corners.push([x*c-y*s+p[0],x*s+y*c+p[1]]);
    }
    return {tree,p,c,s,bounds:[Math.min(...corners.map(v=>v[0])),Math.min(...corners.map(v=>v[1])),b[2]+p[2],
      Math.max(...corners.map(v=>v[0])),Math.max(...corners.map(v=>v[1])),b[5]+p[2]]};
  });
  function branch(rows){
    const bounds=envelope(rows);
    if(rows.length<=4)return {bounds,rows};
    let axis=0;for(let i=1;i<3;i++)if(bounds[i+3]-bounds[i]>bounds[axis+3]-bounds[axis])axis=i;
    rows.sort((a,b)=>(a.bounds[axis]+a.bounds[axis+3])-(b.bounds[axis]+b.bounds[axis+3]));
    const middle=rows.length>>1;
    return {bounds,left:branch(rows.slice(0,middle)),right:branch(rows.slice(middle))};
  }
  const root=branch(entries);
  return {hit(o,d){
    const stack=[root];
    while(stack.length){
      const node=stack.pop();if(!hitsBox(o,d,node.bounds))continue;
      if(!node.rows){stack.push(node.left,node.right);continue;}
      for(const {tree,p,c,s,bounds} of node.rows){
        if(!hitsBox(o,d,bounds))continue;
        const x=o[0]-p[0],y=o[1]-p[1];
        if(tree.hit([x*c+y*s,-x*s+y*c,o[2]-p[2]],[d[0]*c+d[1]*s,-d[0]*s+d[1]*c,d[2]]))return true;
      }
    }
    return false;
  }};
}

export function solver(shell,meshes,settings){
  const architecture=new RayTree(shell),trees=new Map(Object.entries(meshes).map(([k,t])=>[k,new RayTree(t)]));
  const rays=settings.rays;
  let previous,placements;
  function value(probe,items){
    if(items!==previous){placements=instanceOccluder(items,trees);previous=items;}
    let result=0;
    for(const [dir,step] of rays){
      if(dir[2]<0)continue;
      if(probe.length>3 && probe[3]*dir[0]+probe[4]*dir[1]+probe[5]*dir[2]<-1e-12)continue;
      if(architecture.hit(probe,dir))continue;
      if(!placements.hit(probe,dir))result+=step;
    }
    return result;
  }
  return value;
}
