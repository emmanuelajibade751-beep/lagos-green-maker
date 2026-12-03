const months=new Map();
const minuteMS=60000,dayMS=1440*minuteMS;
async function monthData(date){
  const y=date.getUTCFullYear(),leap=new Date(Date.UTC(y,1,29)).getUTCMonth()===1;
  const m=date.getUTCMonth()+1,year=leap?2016:2017,key=year+'-'+String(m).padStart(2,'0');
  if(!months.has(key))months.set(key,fetch('data/sunpath/'+key+'.bin').then(async r=>{
    if(!r.ok)throw Error('Ladybug sun vectors could not load.');
    const a=new Float64Array(await r.arrayBuffer());
    if(a.length!==new Date(Date.UTC(year,m,0)).getUTCDate()*1440*3)throw Error('Incomplete Ladybug sun vectors.');
    return a;
  }).catch(e=>{months.delete(key);throw e;}));
  return months.get(key);
}
function direction(data,day,minute,c,s){
  const i=((day-1)*1440+minute)*3,x=data[i],y=data[i+1];
  return [x*c-y*s,x*s+y*c,data[i+2]];
}
export async function sunVector(date,hour,north=0){
  const d=new Date(date+'T00:00:00Z'),r=north*Math.PI/180;
  return direction(await monthData(d),d.getUTCDate(),Math.round(hour*60),Math.cos(r),Math.sin(r));
}
export async function studyRays(s,withTimes=false){
  if(s.mode==='instant'){
    const ray=[await sunVector(s.date,s.hour,s.north||0),1];
    if(withTimes)ray.push(Date.parse(s.date+'T00:00:00Z')+Math.round(s.hour*60)*minuteMS);
    return [ray];
  }
  const rays=[],start=Date.parse(s.date+'T00:00:00Z'),end=Date.parse((s.endDate||s.date)+'T00:00:00Z');
  const step=60/s.timestep,r=(s.north||0)*Math.PI/180,c=Math.cos(r),sn=Math.sin(r);
  for(let t=start;t<=end;t+=dayMS){
    const date=new Date(t),m=await monthData(date);
    const until=Math.round(s.end*60);
    for(let minute=Math.round(s.start*60);minute<until;minute+=step){
      const v=direction(m,date.getUTCDate(),minute,c,sn);
      if(v[2]>=0){
        const ray=[v,Math.min(step,until-minute)/60];
        if(withTimes)ray.push(t+minute*minuteMS);
        rays.push(ray);
      }
    }
  }
  return rays;
}
