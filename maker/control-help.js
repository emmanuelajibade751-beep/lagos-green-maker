const tips={
  solve:'Explore seeded combinations of tower forms, plants, holders and layouts.',
  startSolve:'Run the requested trials and rank the layouts that fit.',
  watchSolve:'Watch sampled trial layouts take shape while the search continues.',
  stopSolve:'Stop generating trials and keep the completed results.',
  seeSolve:'Orbit this trial layout without changing the saved tower.',
  useSolve:'Apply this result to its tower. Other species and pinned plants stay in place.',
  closeSolve:'Close the trial view and return to the ranked results.',
  choose:'Browse the catalogue and find surfaces that fit a plant.',
  arrange:'Change the planting quantity, containers and layout.',
  evaluate:'Measure direct sunlight on the tower and plants.',
  plantStudy:'Orbit the plant at any of its three modelled growth stages.',
  openMatch:'Load the selected tower design that fits this plant.',
  inspect:'Select a compatible bay and zoom in.',
  custom:'Try a different holder for this species in the current region.',
  openEntry:'Load the tower linked to this atlas entry.',
  play:'Play or pause the three modelled growth stages on the tower.',
  stagePhoto:'Open the catalogue image for this growth stage.',
  apply:'Place the requested quantity in the edit region. Pinned plants stay in place.',
  place:'Click a surface to pin one plant there. Click again to exit hand placement.',
  cancelDraft:'Restore the arrangement and controls from before your last planting edit.',
  pin:'Lock or unlock this placement when the arrangement is redistributed.',
  remove:'Remove the selected placement from this tower.',
  run:'Calculate direct sunlight for the current geometry and study settings.',
  stopSolar:'Stop this study and pause automatic sunlight updates.',
  exportSolar:'Download the coordinates and sunlight result for every sensor cell.',
  opt:'Test layout seeds and compare sunlight at the plant crowns.',
  before:'Show the arrangement used as the starting point for the comparison.',
  after:'Preview the arrangement proposed by the sunlight comparison.',
  accept:'Save the proposed planting positions on this tower.',
  straight:'View the straight version of this tower.',
  twist:'View the version that twists 45 degrees from base to roof.',
  whiteTower:'Restore white to the tower, balconies and frames.',
  home:'Zoom out and frame the whole tower.',
  focus:'Move the camera to the selected bay.',
  editBay:'Open planting controls for the selected bay.',
  closePlant:'Return to the tower from the 3D plant viewer.',
  closePhoto:'Close the source image and return to the arrangement.',
  quantity:'Drag to request up to 1,000 placements in the edit region.',
  quantityExact:'Type a quantity from 1 to 1,000. Capacity depends on the space available.',
  liveSolar:'Recalculate in Evaluate when the geometry or sunlight settings change.'
};
export function bindControlHelp(){
  const tip=document.createElement('div');tip.id='controlTip';tip.setAttribute('role','tooltip');tip.hidden=true;
  let current;
  function hide(){tip.hidden=true;current=null;}
  for(const control of document.querySelectorAll('button,#quantity,#quantityExact,#liveSolar')){
    const hint=tips[control.id||control.dataset.tab];if(!hint)continue;
    control.setAttribute('aria-description',hint);
    function show(){
      current=control;(control.closest('dialog')||document.body).append(tip);
      tip.textContent=hint;tip.hidden=false;
      const r=control.getBoundingClientRect(),t=tip.getBoundingClientRect();
      tip.style.left=Math.max(6,Math.min(innerWidth-t.width-6,r.left+(r.width-t.width)/2))+'px';
      tip.style.top=(r.bottom+t.height+9<innerHeight?r.bottom+6:r.top-t.height-6)+'px';
    }
    control.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')show();});
    control.addEventListener('focus',()=>{if(control.matches(':focus-visible'))show();});
    for(const event of ['blur','pointerleave','click'])control.addEventListener(event,()=>{if(current===control)hide();});
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
  document.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);
}
