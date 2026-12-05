'use strict';
const get=id=>document.getElementById(id);
const svg=get('diagram');
let axon=true;
const ink={open:'#7dd8c6',closed:'#859986',mirror:'#e9ffff',light:'#ffcf66'};
function node(type,attributes,text){
  const element=document.createElementNS('http://www.w3.org/2000/svg',type);
  for(const [name,value] of Object.entries(attributes))element.setAttribute(name,value);
  if(text!==undefined)element.textContent=text;
  svg.append(element);
  return element;
}
function project([x,y,z]){
  return [168+104*x+(axon?47*y:0),373-104*z-(axon?28*y:0)];
}
const coords=points=>points.map(p=>project(p).join(',')).join(' ');
function line(points,color,width,dash=''){
  node('polyline',{points:coords(points),fill:'none',stroke:color,'stroke-width':width,'stroke-dasharray':dash,'stroke-linejoin':'round','stroke-linecap':'round'});
}
function polygon(points,color,opacity,stroke){
  node('polygon',{points:coords(points),fill:color,'fill-opacity':opacity,stroke,'stroke-width':1.25});
}
function prism(x,z,upper,open){
  const triangle=upper?[[0,1],[1,1],[1,0]]:[[0,0],[0,1],[1,0]];
  const face=y=>triangle.map(([u,v])=>[x+u,y,z+v]);
  const front=face(0),back=face(1);
  const fill=open?ink.open:ink.closed,stroke=open?'#81bcb3':'#c0cfba';
  if(axon){
    polygon(back,fill,open?.07:.82,stroke);
    for(let i=0;i<3;i++){
      const j=(i+1)%3;
      polygon([front[i],front[j],back[j],back[i]],fill,open?.07:.83,stroke);
    }
  }
  polygon(front,fill,open?.11:.98,stroke);
}
function mirror(z){
  const a=[0,0,z+1],b=[1,0,z];
  if(axon)polygon([a,b,[1,1,z],[0,1,z+1]],'#dafffa',.49,'#dffffa');
  line([a,b],ink.mirror,3);
}
// Both mirror planes have slope -1 in section. At x = 1-h the lower mirror returns the ray to height h.
function trace(h,upper,shaft,lower){
  const x=1-h, points=[[-1.15,.5,2+h],[x,.5,2+h]];
  if(!upper)return {points,message:'The beam stops at the upper diagonal. The shaft and inner voxel remain open.'};
  if(!shaft){points.push([x,.5,2]);return {points,message:'The upper mirror turns the beam down. Closed shaft prisms block it.'};}
  points.push([x,.5,h]);
  if(!lower)return {points,message:'The beam reaches the lower diagonal. The inner voxel remains outside the reflected path.'};
  points.push([2,.5,h]);return {points,message:'Two reflections bring the beam to the far wall of the inner voxel.'};
}
function draw(){
  svg.replaceChildren();
  const upper=get('upper').checked,lower=get('lower').checked,shaft=get('shaft').checked,h=Number(get('entry').value)/100;
  // Two elbow voxels, one shaft voxel, one receiver. Every triangle is extruded through one metre.
  prism(1,0,true,true);prism(1,0,false,true);
  prism(0,0,false,false);prism(0,0,true,true);
  prism(0,1,true,shaft);prism(0,1,false,shaft);
  prism(0,2,true,false);prism(0,2,false,true);
  if(upper)mirror(2);if(lower)mirror(0);
  const {points,message}=trace(h,upper,shaft,lower);
  line(points,'#f4c96242',8);line(points,ink.light,3);
  for(const [i,p] of points.entries()){
    const [cx,cy]=project(p);
    node('circle',{cx,cy,r:i===points.length-1?5:3,fill:ink.light});
    if(i===0)continue;
    const [px,py]=project(points[i-1]),angle=Math.atan2(cy-py,cx-px)*180/Math.PI;
    node('path',{d:'M -5 -4 L 2 0 L -5 4',transform:'translate('+((px+cx)/2)+' '+((py+cy)/2)+') rotate('+angle+')',fill:'none',stroke:ink.light,'stroke-width':2});
  }
  for(const [x,y,label] of [[37,36,'Façade entry'],[360,71,'Upper diagonal'],[360,198,'Shaft'],[390,331,'Inner voxel']])
    node('text',{x,y,fill:'#e2efe7','font-family':'system-ui','font-size':15},label);
  line([[1,.5,2.5],[1.48,.5,2.73]],'#91aaa0',1,'3 4');
  get('height').textContent=h.toFixed(2)+' m';
  get('vol').textContent=(shaft?'3 m³ open · 1 m³ closed':'2 m³ open · 2 m³ closed')+' · 4 m³ total';
  get('result').textContent=message;
  get('axon').setAttribute('aria-pressed',axon);get('section').setAttribute('aria-pressed',!axon);
}
for(const id of ['upper','lower','shaft','entry'])get(id).oninput=draw;
get('axon').onclick=()=>{axon=true;draw();};get('section').onclick=()=>{axon=false;draw();};draw();
