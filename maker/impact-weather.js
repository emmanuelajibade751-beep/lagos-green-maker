import {studyRays,sunVector} from './sunpath.js';

const hourMS=3600000,yearStart=Date.UTC(2017,0,1);
let weatherPromise;
async function weatherFile(){
  if(!weatherPromise)weatherPromise=fetch(new URL('data/impact-weather.json',import.meta.url)).then(async r=>{
    if(!r.ok)throw Error('The Lagos weather file could not load.');
    const w=await r.json();
    if(w.samples.length!==8760)throw Error('The typical-year weather stream is incomplete.');
    return w;
  }).catch(e=>{weatherPromise=null;throw e;});
  return weatherPromise;
}

// PVGIS samples are stamped in UTC, with an additional source irradiance
// time offset. Each hourly mean represents the interval centred on this stamp.
export function radiationAt(w,localTime){
  const date=new Date(localTime),month=date.getUTCMonth(),day=date.getUTCDate();
  if(month===1&&day===29){
    const before=radiationAt(w,localTime-24*hourMS),after=radiationAt(w,localTime+24*hourMS);
    return before.map((v,i)=>(v+after[i])/2);
  }
  const t=Date.UTC(2017,month,day,date.getUTCHours(),date.getUTCMinutes());
  const index=Math.round((t-yearStart)/hourMS-w.utcOffset-w.irradianceTimeOffset);
  return w.samples[(index+8760)%8760];
}

export async function energyWeather(s,annual,signal){
  const w=await weatherFile(),rays=[];
  let sky=0;
  if(!annual){
    for(const [dir,weight,time] of await studyRays(s,true)){
      if(dir[2]<0)continue;
      const [dni,dhi]=radiationAt(w,time);
      rays.push([dir,weight,dni*weight/1000]);sky+=dhi*weight/1000;
    }
  }else{
    const offset=Math.round((w.utcOffset+w.irradianceTimeOffset)*60);
    for(let i=0;i<8760;i++){
      if(i%24===0)signal.throwIfAborted();
      const time=new Date(yearStart+(i*60+offset)*60000);
      const dir=await sunVector(time.toISOString().slice(0,10),time.getUTCHours()+time.getUTCMinutes()/60,s.north||0);
      const [dni,dhi]=w.samples[i];
      if(dir[2]>=0)rays.push([dir,1,dni/1000]);
      sky+=dhi/1000;
    }
  }
  signal.throwIfAborted();
  return {rays,sky};
}
