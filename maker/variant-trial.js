import {spec,fit,anchor,unpack,slotsFor,distribute} from './rules.js';

export function buildTrial(data,trial,plants,saved){
  const hosts=data.hosts.map(unpack),cfg=trial.config,s=spec(plants.get(cfg.plant),cfg);
  const fixed=saved.filter(it=>hosts[it.host]&&plants.has(it.config.plant)&&(it.pinned||it.config.plant!==cfg.plant));
  const poses=fixed.map(it=>{
    const size=spec(plants.get(it.config.plant),it.config);
    return {...anchor(hosts[it.host],size,trial.twist,it.u,it.v),s:size};
  });
  const first=hosts.find(h=>!fit(s,h));
  const slots=first?slotsFor(hosts,s,'tower',first):[];
  const added=distribute(trial.layoutSeed,trial.quantity,{hosts,twisted:trial.twist,s,slots,poses},cfg);
  return {hosts,added,items:fixed.concat(added)};
}
