// The public edition uses the same model-space rays and area-weighted sensor grid.
export function nativeSun(options,signal,progress){
  signal.throwIfAborted();
  const compact=({key,p,a,probe})=>({key,p,a,probe});
  const input={...options,items:options.items.map(compact),fixed:options.fixed?.map(compact)};
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./pages-sun-worker.js',import.meta.url),{type:'module'});
    function finish(action,value){
      signal.removeEventListener('abort',cancel);worker.terminate();action(value);
    }
    function cancel(){finish(reject,new DOMException('Cancelled','AbortError'));}
    signal.addEventListener('abort',cancel,{once:true});
    worker.onerror=e=>finish(reject,new Error(e.message||'Sun study failed.'));
    worker.onmessage=({data})=>{
      if(data.error)finish(reject,new Error(data.error));
      else if(data.values)finish(resolve,data.values);
      else progress(data.completed);
    };
    worker.postMessage(input);
  });
}
