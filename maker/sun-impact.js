import {impactScene,fixedCells} from './impact-input.js';
import {energyWeather} from './impact-weather.js';

const section=()=>document.getElementById('sunImpact');
const number=(n,d=2)=>n.toLocaleString('en-GB',{maximumFractionDigits:d});
const energy=r=>r.direct+r.diffuse;
const percentage=(value,total)=>total>1e-10?number(100*value/total,1)+'%':'—';
const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
function button(text,action){
  const b=node('button',text);b.type='button';b.onclick=action;return b;
}
let controller,worker;
function cancel(){
  controller?.abort();controller=null;
  worker?.terminate();worker=null;
}
function clear(){
  cancel();
  if(section()){section().replaceChildren();section().hidden=true;}
}
function checkOption(name){
  const label=node('label'),input=node('input');input.type='checkbox';
  label.append(input,document.createTextNode(' '+name));return {label,input};
}

function ready(state){
  clear();
  const box=section();if(!box)return;
  box.hidden=false;
  const explain=button('Explain this result',()=>run(false));
  const annual=button('Estimate a typical year',()=>run(true));
  const options=node('details'),summary=node('summary','Annual study options');
  const exact=checkOption('Use every sensor cell for the annual study');
  options.append(summary,node('p','The annual estimate uses all 8,760 Lagos weather hours. Large grids use an area-weighted sample of roughly 384 cells by default.'),exact.label,annual);
  const stop=button('Cancel report',()=>{cancel();busy(false);status.textContent='Report cancelled.';});
  const status=node('p'),output=node('div');
  stop.hidden=true;status.setAttribute('role','status');
  box.append(explain,options,stop,status,output);
  function busy(on){explain.disabled=annual.disabled=on;stop.hidden=!on;}
  async function run(year){
    cancel();output.replaceChildren();busy(true);
    const active=new AbortController();controller=active;
    const instant=!year&&state.settings.mode==='instant';
    const scope=state.settings.scope,scopeName={tower:'whole tower',face:'selected façade',near:'neighbouring bays',bay:'selected bay'}[scope]||scope;
    const period=year?'Lagos typical year':instant?state.settings.date+' at '+clock(state.settings.hour)+' WAT':
      state.settings.date+(state.settings.endDate!==state.settings.date?' to '+state.settings.endDate:'')+', '+clock(state.settings.start)+'–'+clock(state.settings.end)+' WAT';
    status.textContent='Loading the Lagos weather record…';
    try{
      const {rays,sky}=await energyWeather(state.settings,year,active.signal);
      active.signal.throwIfAborted();status.textContent='Preparing the tower and planting geometry…';
      await new Promise(resolve=>setTimeout(resolve,0));active.signal.throwIfAborted();
      const scene=impactScene(state),receivers=fixedCells(state.grid,year?null:state.values,year&&!exact.input.checked?384:Infinity);
      const labels=scene.groups.map(g=>g.label);
      const area=receivers.reduce((v,r)=>v+r.area,0),wallArea=receivers.reduce((v,r)=>v+(r.wall?r.area:0),0);
      const result=await trace({...scene,receivers,rays,sky},active.signal,(done,total)=>{
        status.textContent='Comparing shadows · '+number(done,0)+' of '+number(total,0)+' sensor cells';
      });
      active.signal.throwIfAborted();
      const context={area,wallArea,total:state.grid.points.length,used:receivers.length,labels,instant,period,year,scopeName,
        caseName:state.caseName,grid:state.settings.grid,north:state.settings.north,offset:state.settings.offset};
      status.textContent='Element comparison complete.';
      render(output,result,context);
    }catch(error){
      if(!active.signal.aborted)status.textContent=error.message||'The solar comparison could not finish.';
    }finally{
      if(controller===active){busy(false);controller=null;}
    }
  }
}
function trace(data,signal,progress){
  return new Promise((resolve,reject)=>{
    const task=new Worker(new URL('./impact-trace.js',import.meta.url),{type:'module'});worker=task;
    function finish(callback,value){
      signal.removeEventListener('abort',abort);task.terminate();if(worker===task)worker=null;callback(value);
    }
    const abort=()=>finish(reject,new DOMException('Cancelled','AbortError'));
    signal.addEventListener('abort',abort,{once:true});
    task.onerror=e=>finish(reject,new Error(e.message||'The solar comparison failed.'));
    task.onmessage=({data:r})=>{
      if(r.error)finish(reject,new Error(r.error));
      else if(r.result)finish(resolve,r.result);
      else progress(r.done,r.total);
    };
    try{task.postMessage(data);}catch(e){finish(reject,e);}
  });
}
function clock(hour){return new Date(Math.round(hour*60)*60000).toISOString().slice(11,16).replace(/^00:00$/,hour===24?'24:00':'00:00');}

function table(headings,rows){
  const table=node('table');table.style.width='100%';
  const header=table.createTHead().insertRow();
  for(const name of headings){const th=node('th',name);th.scope='col';th.style.textAlign='left';header.append(th);}
  const body=table.createTBody();
  for(const values of rows){
    const r=body.insertRow();
    values.forEach((value,i)=>{const cell=i?r.insertCell():node('th');cell.textContent=value;cell.style.cssText='text-align:left;padding:.38em .3em;border-bottom:1px solid #d5dfd1';
      if(!i){cell.scope='row';r.append(cell);}
    });
  }
  const wrap=node('div');wrap.style.overflowX='auto';wrap.append(table);return wrap;
}
function render(out,r,c){
  const {baseline,delivered,shadows}=r,unit=c.instant?'kW':'kWh',name=c.instant?'solar power':'solar energy';
  const before=energy(baseline),after=energy(delivered),blocked=before-after;
  out.append(node('h3','Solar impact by element'),node('p',c.caseName+' · '+c.scopeName+' · '+c.period),
    node('p',number(c.area)+' m² of receiving surfaces. '+number(before)+' '+unit+' reaches these locations with the tower mass alone. The finished design receives '+number(after)+' '+unit+'.'),
    node('p','Elements intercept '+number(blocked)+' '+unit+' of incident '+name+' ('+percentage(blocked,before)+' of the bare-mass baseline).'));
  const exp=c.instant?'Sunlit area lost':'Mean sun hours lost';
  const exposure=row=>c.instant?number(row.exposure/c.area*100,1)+' pp':number(row.exposure/c.area,3)+' h';
  if(shadows.length)out.append(table(['Element','Direct '+unit,'Sky '+unit,'% of baseline',exp],shadows.map((v,i)=>[
    c.labels[i],number(v.direct),number(v.diffuse),percentage(energy(v),before),exposure(v)
  ])));
  else out.append(node('p','This design contains only the tower mass. Add a balcony, frame or plant to compare its shadow.'));
  if(c.total!==c.used)out.append(node('p','Spatial estimate · '+number(c.used,0)+' representative cells from '+number(c.total,0)+'. Use every cell in Annual study options to resolve small shadows.'));
  if(c.instant)out.append(node('p','Power uses the nearest typical-year hourly weather sample at the selected time. A duration is required for energy and electricity estimates.'));
  const method=node('details');method.append(node('summary','Calculation and assumptions'),
    node('p','The same sensor positions are used throughout, including virtual measuring planes where a comparison omits a deck. Self-shading from the chosen tower mass is present in every case.'),
    node('p','Direct beam uses Lagos weather and Ladybug sun directions. Diffuse sky uses 145 isotropic sky patches. The model assumes opaque foliage and a uniform sky. Ground reflection, neighbouring buildings, seasonal leaf changes and multiple reflections are outside this model.'),
    node('p','Shadows are credited in table order. An overlapping shadow is credited once. Species rows include their holders. Zero can mean that an earlier element already shaded that location.'),
    node('p','PVGIS-SARAH3 / ERA5 typical meteorological year for Lagos–Ikeja, 6.577° N, 3.321° E. Annual directions use the source irradiance timestamp (+0.113 h UTC label, +1 h WAT). For a selected interval, hourly radiation is held around each source timestamp. On 29 February it is interpolated between adjacent dates.'),
    node('p','Sensor grid '+number(c.grid)+' m · offset '+number(c.offset)+' m · north '+number(c.north)+'°. The energy baseline is the sum of direct and sky irradiation across the studied surfaces.'));
  if(r.checkedCells)method.append(node('p','Direct-sun map cross-check · '+number(r.checkedCells,0)+' cells. Maximum difference '+number(r.maxMapDelta,c.instant?4:6)+(c.instant?' of the sunlit fraction':' hours')+'.'));
  const refs=node('p'),lb=node('a','Ladybug Direct Sun Hours method'),epw=node('a','Lagos source EPW');
  lb.href='https://docs.ladybug.tools/ladybug-primer/components/3_analyzegeometry/direct_sun_hours';
  epw.href='https://re.jrc.ec.europa.eu/api/v5_3/tmy?lat=6.577&lon=3.321&startyear=2005&endyear=2023&outputformat=epw&usehorizon=0';
  refs.append(lb,document.createTextNode(' · '),epw);method.append(refs);
  out.append(method);
  if(!c.instant&&c.wallArea>0){
    out.append(scenario(shadows,c));
  }else if(!c.instant){
    out.append(node('p','For an AC electricity comparison, include façade or court-wall sensors. This selection contains horizontal supports only.'));
  }
  if(!before)out.append(node('p','The baseline receives zero solar input. A percentage reduction is undefined for this period and region.'));
}

export function electricity(wallKwh,values){
  const heat=wallKwh*values.glazing/100*values.shgc;
  const load=heat*values.cooling/100,kwh=load/values.cop;
  return {heat,load,kwh,hours:kwh/(values.count*values.rated),cost:kwh*values.tariff};
}
function scenario(rows,c){
  const box=node('details'),summary=node('summary','Estimate AC electricity and cost');
  box.append(summary,node('p','Apply your building and AC assumptions to '+number(c.wallArea)+' m² of façade and court walls. The glazing share is assumed uniform over those walls. This is a cooling scenario; measured savings require building loads and operating records.'));
  const form=node('form'),fields=node('div');fields.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(185px,100%),1fr));gap:4px 14px';
  const definitions=[
    ['glazing','Glazed share of walls (%)',0,100],['shgc','Glazing solar heat gain coefficient',0,1],
    ['cooling','Transmitted gain removed by AC (%)',0,100],['cop','AC cooling COP',.01,null],
    ['name','AC make or model'],['rated','Rated electrical input per AC (kW)',.001,null],
    ['count','Number of AC units',1,null],['tariff','Electricity tariff (₦/kWh)',0,null]
  ];
  const inputs={};
  for(const [key,title,min,max] of definitions){
    const label=node('label',title),input=node('input');inputs[key]=input;
    input.type=key==='name'?'text':'number';input.required=true;
    if(input.type==='number'){
      input.step=key==='count'?'1':'any';input.min=min;if(max!==null)input.max=max;
    }
    label.append(input);fields.append(label);
  }
  const submit=node('button','Calculate scenario');submit.type='submit';submit.className='plain';
  const outcome=node('div');outcome.setAttribute('aria-live','polite');
  form.append(fields,submit);box.append(form,outcome);
  form.oninput=()=>outcome.replaceChildren();
  form.onsubmit=e=>{
    e.preventDefault();if(!form.reportValidity())return;
    const values=Object.fromEntries(definitions.map(([key])=>[key,key==='name'?inputs[key].value.trim():inputs[key].valueAsNumber]));
    const sum=rows.reduce((total,row)=>total+row.wall,0);
    const {heat,kwh,hours,cost}=electricity(sum,values),period=c.year?'per typical year':'over the selected period';
    outcome.replaceChildren(node('p',number(heat)+' kWh of transmitted solar gain avoided '+period+'. Under these assumptions that is '+number(kwh)+' kWh of AC electricity, or ₦'+number(cost)+'.'),
      node('p','Equivalent to '+number(values.count,0)+' × '+values.name+' running at '+number(values.rated,3)+' kW electrical input each for '+number(hours)+' full-load hours '+period+'.'));
    if(rows.length)outcome.append(table(['Element','Wall energy intercepted (kWh)','Gain avoided (kWh thermal)','AC electricity (kWh)','Fleet full-load hours','Cost (₦)'],rows.map((row,i)=>{
      const v=electricity(row.wall,values);return [c.labels[i],number(row.wall),number(v.heat),number(v.kwh),number(v.hours),number(v.cost)];
    })));
  };
  return box;
}
export const solarImpact={ready,clear};
