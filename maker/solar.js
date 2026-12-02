function hitsBox(o,d,b){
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
  constructor(tris){
    this.t=tris;
    const count=tris.length/9,centers=new Float32Array(count*3);
    for(let n=0;n<count;n++)for(let k=0;k<3;k++)centers[3*n+k]=(tris[9*n+k]+tris[9*n+k+3]+tris[9*n+k+6])/3;
    const split=ids=>{
      const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
      for(const n of ids)for(let j=0;j<9;j++){const k=j%3,v=tris[9*n+j];b[k]=Math.min(b[k],v);b[k+3]=Math.max(b[k+3],v);}
      if(ids.length<=12)return {b,ids};
      let k=0;for(let i=1;i<3;i++)if(b[i+3]-b[i]>b[k+3]-b[k])k=i;
      ids.sort((a,z)=>centers[3*a+k]-centers[3*z+k]);const mid=ids.length>>1;
      return {b,l:split(ids.slice(0,mid)),r:split(ids.slice(mid))};
    };
    this.root=count?split(Array.from({length:count},(_,i)=>i)):null;
  }
  hit(o,d){
    const t=this.t,stack=this.root?[this.root]:[];
    while(stack.length){
      const node=stack.pop();if(!hitsBox(o,d,node.b))continue;
      if(!node.ids){stack.push(node.l,node.r);continue;}
      for(const n of node.ids){
        const i=n*9,x=t[i],y=t[i+1],z=t[i+2],ax=t[i+3]-x,ay=t[i+4]-y,az=t[i+5]-z;
        const bx=t[i+6]-x,by=t[i+7]-y,bz=t[i+8]-z;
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
export function solver(shell,meshes,settings){
  const architecture=new RayTree(shell),trees=new Map(Object.entries(meshes).map(([k,t])=>[k,new RayTree(t)]));
  const rays=settings.rays;
  function value(probe,items){
    let result=0;
    for(const [dir,step] of rays){
      if(dir[2]<0)continue;
      if(probe.length>3 && probe[3]*dir[0]+probe[4]*dir[1]+probe[5]*dir[2]<-1e-12)continue;
      if(architecture.hit(probe,dir))continue;
      let blocked=false;
      for(const it of items){
        const x=probe[0]-it.p[0],y=probe[1]-it.p[1],z=probe[2]-it.p[2],c=Math.cos(it.a),s=Math.sin(it.a);
        if(trees.get(it.key).hit([x*c+y*s,-x*s+y*c,z],[dir[0]*c+dir[1]*s,-dir[0]*s+dir[1]*c,dir[2]])){blocked=true;break;}
      }
      if(!blocked)result+=step;
    }
    return result;
  }
  return value;
}
