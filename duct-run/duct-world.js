'use strict';
function createDuctWorld(host){
  const T=window.THREE;
  if(!T)return null;
  const surface=document.createElement('canvas');
  surface.id='world';surface.setAttribute('aria-hidden','true');
  let gl;
  try{gl=new T.WebGLRenderer({canvas:surface,antialias:true,alpha:false,powerPreference:'high-performance'});}
  catch{return null;}
  host.before(surface);
  gl.setPixelRatio(Math.min(devicePixelRatio,1.75));
  gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;
  gl.outputColorSpace=T.SRGBColorSpace;gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=.90;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.035,240);
  const vec=(x,y,z)=>new T.Vector3(x,y,z);
  const world=([x,y,z])=>vec(x,z,-y);
  let seed=7;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const material=(color,roughness=.7,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
  function grain(base,kind,repeatX,repeatY){
    const c=document.createElement('canvas');c.width=c.height=256;
    const g=c.getContext('2d'),im=g.createImageData(256,256);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const i=(y*256+x)*4,band=kind==='wood'?8*Math.sin(x*.35+Math.sin(y*.025))+5*Math.sin(x*.7):3*Math.sin(x*.06)*Math.cos(y*.045);
      const n=(random()-.5)*18+band;
      for(let k=0;k<3;k++)im.data[i+k]=base[k]+n;im.data[i+3]=255;
    }
    g.putImageData(im,0,0);
    if(kind==='stone'){
      g.fillStyle='#292d2229';g.fillRect(0,0,256,2);g.fillRect(0,0,1,256);
      for(let i=0;i<4;i++){g.beginPath();g.arc(22+210*(i%2),22+210*Math.floor(i/2),1.3,0,Math.PI*2);g.fill();}
    }
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(repeatX,repeatY);
    const mat=material(0xffffff,kind==='wood'?.48:.78);
    mat.map=tex;mat.bumpMap=tex;mat.bumpScale=kind==='wood'?.009:.025;return mat;
  }
  const m={
    concrete:grain([163,161,151],'stone',9,4),floor:grain([141,143,133],'stone',12,9),plaster:material('#edeae0'),steel:material('#41575b',.36,.65),
    iron:material('#364246',.35,.72),pipe:material('#794d41',.48,.5),wood:grain([144,102,67],'wood',6,2),trim:material('#b3b9ad',.31,.72),
    white:material('#eff4ee'),clay:material('#a6583b'),soil:material('#413829'),green:material('#3e714c'),leaf:material('#608455'),
    closed:material('#8c9a89',.52,.14),mirror:material('#dce8e1',.09,.88),frame:material('#296052',.34,.53),
    lamp:new T.MeshBasicMaterial({color:0xfff0d4}),live:new T.MeshBasicMaterial({color:0xffbd3e}),
    glass:new T.MeshPhysicalMaterial({color:'#b9e0db',transparent:true,opacity:.14,roughness:.18,metalness:.1,depthWrite:false,side:T.DoubleSide})
  };
  function scannedFloor(asset,xTiles,yTiles){
    const loader=new T.TextureLoader(),result=material('#ffffff');
    for(const [name,property] of [['diffuse','map'],['rough','roughnessMap'],['nor_gl','normalMap']]){
      const tex=loader.load(ductMaterials[asset][name],redraw);
      if(name==='diffuse')tex.colorSpace=T.SRGBColorSpace;
      tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(xTiles,yTiles);
      tex.anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy());result[property]=tex;
    }
    result.roughness=.9;result.normalScale.set(.65,.65);return result;
  }
  const architecturalFloor=scannedFloor('concrete_floor_02',17,9);
  const galleryFloor=scannedFloor('wood_floor',19,10);
  const serviceConcrete=grain([107,112,109],'stone',1,2);
  const artMats=['#9c4638','#476456','#272f42','#495e79','#a46e56','#5d404d'].map(c=>material(c,.9));
  const cube=new T.BoxGeometry(),ball=new T.SphereGeometry(1,20,12),cylinder=new T.CylinderGeometry(1,1,1,12);
  const make=(parent,geometry,mat,x,y,z)=>{
    const o=new T.Mesh(geometry,mat);o.position.set(x,y,z);o.castShadow=!mat.transparent;o.receiveShadow=true;parent.add(o);return o;
  };
  function box(g,x,y,z,w,h,d,mat){
    const o=make(g,cube,mat,x,y,z);o.scale.set(w,h,d);return o;
  }
  function rod(g,a,b,r,mat){
    const v=subv(b,a),o=make(g,cylinder,mat,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
    o.scale.set(r,v.length(),r);o.quaternion.setFromUnitVectors(vec(0,1,0),v.normalize());return o;
  }
  function subv(b,a){return b.clone().sub(a);}
  const env=new T.Scene();env.background=new T.Color('#abc1cb');
  env.add(new T.HemisphereLight(0xe8f4ff,0x74695a,2));
  for(const [x,y,z,size,color] of [[-4,5,1,4,0xffffff],[5,2,-2,3,0xe3ebed],[0,-4,0,5,0x7e7974]]){
    const o=new T.Mesh(cube,new T.MeshBasicMaterial({color}));o.scale.set(size,.2,size);o.position.set(x,y,z);env.add(o);
  }
  const pm=new T.PMREMGenerator(gl);scene.environment=pm.fromScene(env,.05).texture;scene.environmentIntensity=.55;pm.dispose();
  const hemi=new T.HemisphereLight(0xeaf5ff,0x6a675b,1.15);scene.add(hemi);
  const sun=new T.DirectionalLight(0xfff0cb,3.1);
  sun.position.set(-8,16,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-23,right:23,top:20,bottom:-20,near:.1,far:85});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.025;sun.shadow.bias=-.00025;scene.add(sun,sun.target);
  let architecture=new T.Group(),ducts=new T.Group();scene.add(architecture,ducts);
    let skyReady=false;
  const sky=new T.TextureLoader().load(ductSky,texture=>{
    texture.mapping=T.EquirectangularReflectionMapping;texture.colorSpace=T.SRGBColorSpace;
    scene.background=texture;scene.environment=texture;scene.backgroundBlurriness=.08;
    scene.backgroundIntensity=.88;scene.environmentIntensity=.65;skyReady=true;redraw();
  });
  let envKey='',ductKey='',floorY=0,labels=[],targets=[],themeName='';
  function clear(group){
    const discarded=new Set();
    group.traverse(o=>{if(o.geometry?.userData.disposable)discarded.add(o.geometry);});
    for(const item of discarded)item.dispose();group.clear();
  }
  function balcony(g,x,y,z,w){
    box(g,x,y,z,w,.21,1.4,m.concrete);
    for(let i=-w/2;i<=w/2;i+=1.3)rod(g,vec(x+i,y,z+.65),vec(x+i,y+1,z+.65),.027,m.iron);
    rod(g,vec(x-w/2,y+1,z+.65),vec(x+w/2,y+1,z+.65),.036,m.iron);
  }
  function fern(g,x,y,z,height){
    const trunk=vec(x,y,z);rod(g,trunk,vec(x,y+height*.45,z),.045,m.wood);
    const positions=[];
    for(let i=0;i<10;i++){
      const a=i*2.4+random()*.3,l=height*(.48+random()*.28);
      for(let j=0;j<10;j++){
        const leaf=(t,wing)=>{
          const radius=t*l,breadth=Math.sin(t*Math.PI)*l*.135*wing;
          return [x+Math.cos(a)*radius-Math.sin(a)*breadth,y+height*(.42+.42*Math.sin(t*2.25))-.18*Math.abs(wing)*Math.sin(t*Math.PI),z+Math.sin(a)*radius+Math.cos(a)*breadth];
        };
        const u=j/10,v=(j+1)/10;
        for(const sign of [-1,1]){
          const a=leaf(u,0),b=leaf(v,0),c=leaf(u,sign),d=leaf(v,sign);
          positions.push(...a,...b,...c,...b,...d,...c);
        }
      }
    }
    const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));geom.computeVertexNormals();geom.userData.disposable=true;
    m.leaf.side=T.DoubleSide;make(g,geom,m.leaf,0,0,0);
  }
  function buildEnvironment(theme,mission){
    clear(architecture);const g=architecture;seed=980+mission;
    const depth=[3,6,9][mission],floor=floorY=-depth-1.78,top=4.8,left=-8,right=33,back=-5.5;
    const garden=theme==='garden',gallery=theme==='gallery';
    const atmosphere=new T.Color(garden?'#c2d6db':gallery?'#d9d7cd':'#b7c4c5');
    scene.background=skyReady?sky:atmosphere;
        scene.fog=new T.FogExp2(atmosphere,garden?.012:.015);
    hemi.intensity=garden?1.10:gallery?.94:.75;
    sun.intensity=garden?2.8:gallery?2.2:1.85;
    sun.color.set(garden?'#fff0ca':gallery?'#ffe4c1':'#d8e6ed');
    box(g,12,floor-.22,0,52,.44,22,gallery?galleryFloor:architecturalFloor);
    // The near side is open as a cutaway. Real openings in the back wall admit sky and sidelight.
    box(g,7,floor+.68,back,38,1.4,.42,garden?m.clay:gallery?m.plaster:m.concrete);
    for(let x=left;x<=right;x+=3.8){
      box(g,x,(top+floor)/2,back,garden?.11:.35,top-floor,.34,garden?m.steel:gallery?m.plaster:m.concrete);
      box(g,x,top-.23,-1.4,.16,.35,8.3,garden?m.trim:m.steel);
      if(!garden){
        box(g,x+.95,(floor+top)/2,back,1.5,top-floor,.3,gallery?m.plaster:m.concrete);
        box(g,x+1.9,top-.35,back,3.8,.7,.6,m.concrete);
      }
      for(let y=floor+1.7;y<top;y+=1.65)box(g,x+1.9,y,back,3.8,.064,.095,m.steel);
      box(g,x+1.9,(top+floor+1.4)/2,back-.05,3.65,top-floor-1.4,.04,m.glass);
      if(garden){
        rod(g,vec(x,top,back),vec(x,top+1.9,-1),.065,m.trim);
        rod(g,vec(x,top+1.9,-1),vec(x,top,3.5),.065,m.trim);
                const pane=box(g,x+1.9,top+.95,-3.25,3.62,.035,4.8,m.glass);pane.rotation.x=-.4;
        for(let j=0;j<3;j++)rod(g,vec(x+j*1.25,top,back),vec(x+j*1.25,top+1.9,-1),.027,m.steel);
      }
    }
    box(g,7.5,top,-5.4,38,.25,.3,m.steel);
    if(!garden&&!gallery){
      // A recessed, panel-jointed wall below a continuous daylight clerestory.
      const serviceWall=serviceConcrete;
      for(let x=-8;x<23;x+=2.7){
        const mid=floor+2.65;
        box(g,x,mid,back+.12,2.68,5.3,.35,serviceWall);
        for(const dx of [-.94,.94])for(const dy of [-1.85,1.85]){
          const recess=make(g,cylinder,m.iron,x+dx,mid+dy,back+.306);
          recess.rotation.x=Math.PI/2;recess.scale.set(.029,.006,.029);
        }
      }
      for(let k=0;k<3;k++){
        const y=floor+.48+k*.25,z=back+.48;
        rod(g,vec(4.4,y,z),vec(18,y,z),.105,m.pipe);
        for(let x=4.5;x<18;x+=2.4)rod(g,vec(x-.045,y,z),vec(x+.045,y,z),.14,m.iron);
        rod(g,vec(18,y,z),vec(18,y,1+k*.34),.105,m.pipe);
      }
      // Broad inspection door with framed leaves and stripes in the concrete service bay.
      box(g,3,floor+1.35,back+.46,2.25,2.7,.12,m.iron);
      for(let x of [2.47,3.53]){
        box(g,x,floor+1.29,back+.56,.92,2.42,.09,m.steel);
        box(g,x,floor+1.82,back+.62,.42,.5,.05,m.glass);
        box(g,x,floor+1.18,back+.64,.24,.035,.05,m.trim);
      }
      balcony(g,10,floor+2.4,back+1.4,7);
      for(let x=-6;x<21;x+=4){box(g,x,top-.64,-2,2.4,.11,.18,m.iron);box(g,x,top-.72,-2,2.1,.03,.12,m.lamp);}
    }else if(gallery){
      for(let x=-5;x<=18;x+=5.6){
        box(g,x,floor+2.35,back+.34,4.6,4.7,.23,m.plaster);
        box(g,x,floor+2.4,back+.49,2.05,2.35,.1,m.wood);
        box(g,x,floor+2.4,back+.55,1.95,2.25,.05,m.white);
        const index=Math.round((x+5)/5.6);
        const block=box(g,x-.19,floor+2.25,back+.59,1.02+(index%2)*.26,1.3,.02,artMats[index]);
        block.rotation.z=.18*(index-1);
        for(let k=0;k<3;k++)box(g,x-.68+k*.16,floor+2.93-index*.12,back+.63,.065,.57+k*.14,.018,artMats[(index+2)%6]);
        box(g,x+.34,floor+2.65,back+.61,.52,.92,.02,m.steel);
        box(g,x,floor+.52,back+2.55,2,.15,.5,m.wood);
        for(let off of [-.72,.72])box(g,x+off,floor+.24,back+2.55,.12,.48,.38,m.iron);
      }
    }else{
      for(let i=0;i<12;i++){
        const x=-6+i*2.3,z=-3.8+random()*.8;
        box(g,x,floor+.38,z,1.9,.76,1.25,m.clay);box(g,x,floor+.79,z,1.74,.06,1.1,m.soil);
        fern(g,x,floor+.8,z,2.4+random()*2.6);
      }
      for(let i=0;i<4;i++)fern(g,16+i*.8,floor,-1+random()*2,3+random()*2);
    }
    for(let i=0;i<48;i++){
      const x=-35+random()*84,z=-14-random()*32,ht=2+random()*8;
      box(g,x,floor-4+ht/2,z,1.6+random()*2.9,ht,2+random()*2.5,i%3?m.concrete:m.plaster);
    }
    themeName=theme;
  }
  const openEdge=new T.LineBasicMaterial({color:'#80c2b2',transparent:true,opacity:.82});
  const seamEdge=new T.LineBasicMaterial({color:'#405d52'});
  const tris=[[0,1,2],[3,4,5],[0,1,4],[0,4,3],[1,2,5],[1,5,4],[2,0,3],[2,3,5]];
  const shapes=[false,true].map(upper=>{
    const tri=upper?[[0,1],[1,1],[1,0]]:[[0,0],[0,1],[1,0]];
    const points=[-.5,.5].flatMap(d=>tri.map(([u,h])=>[u-.5,h-.5,d]));
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(tris.flatMap(t=>t.flatMap(i=>points[i])),3));
    geometry.computeVertexNormals();
    const face=upper?[2,0,3,5]:[1,2,5,4];
    const mirror=new T.BufferGeometry();
    const p=[face[0],face[1],face[2],face[0],face[2],face[3]].flatMap(i=>points[i]);mirror.setAttribute('position',new T.Float32BufferAttribute(p,3));mirror.computeVertexNormals();
    return {geometry,mirror,edge:new T.EdgesGeometry(geometry)};
  });
  m.closed.side=m.mirror.side=T.DoubleSide;m.mirror.polygonOffset=true;m.mirror.polygonOffsetFactor=-2;m.mirror.polygonOffsetUnits=-2;
  const personSkin=material('#895840'),hair=material('#29211e'),cloth=[material('#455a70'),material('#aa7151'),material('#648171')];
  const cushion=material('#ad8063'),curtain=material('#d3cabc'),tile=material('#719387'),page=material('#e7dfc7');
  const litPatch=new T.MeshBasicMaterial({color:'#fff1c5',transparent:true,opacity:.70,depthWrite:false});
  function oval(g,x,y,z,a,b,c,mat){
    const o=make(g,ball,mat,x,y,z);o.scale.set(a,b,c);return o;
  }
  function resident(g,x,y,z,i,seated){
    const hip=seated?.48:.88,shoulder=hip+.52,head=shoulder+.23;
    oval(g,x,y+hip+.27,z,.225,.34,.14,cloth[i]);
    oval(g,x,y+head,z,.128,.166,.12,personSkin);
    oval(g,x,y+head+.075,z-.018,.134,.11,.127,hair);
    for(const sign of [-1,1]){
      const dx=sign*.115;
      const a=vec(x+dx,y+hip,z),knee=vec(x+dx,y+(seated?.46:.46),z+(seated?.30:.035));
      const foot=vec(x+dx,y+.083,z+(seated?.29:.07));
      rod(g,a,knee,.078,m.iron);rod(g,knee,foot,.065,m.iron);
      oval(g,foot.x,foot.y-.035,foot.z+.07,.077,.05,.13,hair);
      const arm=vec(x+sign*.19,y+shoulder,z),elbow=vec(x+sign*.22,y+shoulder-.26,z+.07);
      const hand=vec(x+sign*.14,y+shoulder-.21,z+.34);
      rod(g,arm,elbow,.056,cloth[i]);rod(g,elbow,hand,.044,personSkin);
      oval(g,hand.x,hand.y,hand.z,.047,.05,.055,personSkin);
    }
    if(seated){const book=box(g,x,y+shoulder-.19,z+.35,.32,.027,.22,page);book.rotation.x=.24;}
  }
  function home(end,drop,index,on){
    // A full 4 m bay starts at the duct outlet. Front, roof and most of the near wall
    // are cut away for inspection; the glazed outlet occupies an actual wall opening.
    const g=ducts,left=end+.5,x=left+2,base=-drop-1.65,back=-2;
    box(g,x,base+.09,0,4,.18,4,galleryFloor);
    const rise=base-floorY;
    if(rise>.2){
      for(const dx of [-1.84,1.84])for(const depth of [-1.84,1.84])
        box(g,x+dx,floorY+rise/2,depth,.16,rise,.16,m.steel);
      box(g,x,base-.10,0,4,.22,3.95,m.concrete);
    }
    box(g,x,base+2,back,4,4,.1,index===2?tile:m.plaster);
    box(g,left,base+.575,0,.1,1.15,4,m.plaster);
    box(g,left,base+3.075,0,.1,1.85,4,m.plaster);
    for(const d of [-1.25,1.25])box(g,left,-drop,d,.1,1,1.5,m.plaster);
    for(const d of [-.54,.54])box(g,left,-drop,d,.16,1.14,.07,m.trim);
    for(const offset of [-.54,.54])box(g,left,-drop+offset,0,.16,.07,1.14,m.trim);
    box(g,left+.06,-drop,0,.035,1,1,on?m.lamp:m.glass);
    // Muted perimeter indicates the enclosing voxel without covering the resident.
    for(const d of [-2,2])rod(g,vec(left,base+4,d),vec(left+4,base+4,d),.018,m.trim);
    rod(g,vec(left+4,base,2),vec(left+4,base+4,2),.018,m.trim);
    if(index===0){
      box(g,x,base+.48,-.70,1.8,.24,.72,cushion);
      box(g,x,base+.85,-1.04,1.8,.77,.15,cushion);
      for(const a of [-.77,.77])box(g,x+a,base+.24,-.7,.08,.36,.58,m.wood);
      resident(g,x,base+.15,-.62,0,true);
      for(let j=0;j<3;j++){
        box(g,left+3.3,base+.62+j*.61,-1.65,1.02,.055,.46,m.wood);
        for(let k=0;k<4;k++)box(g,left+2.96+k*.15,base+.83+j*.61,-1.64,.12,.36+(k%2)*.06,.25,artMats[(k+j)%6]);
      }
    }else if(index===1){
      box(g,x,base+1.18,.05,1.68,.12,.69,m.wood);
      for(const d of [-.64,.64])box(g,x+d,base+.62,.05,.1,1.1,.55,m.iron);
      box(g,x,base+1.25,.05,.6,.018,.41,page);
      resident(g,x,base+.17,-.42,1,false);
      box(g,x+.5,base+2.2,-1.91,1.25,1.4,.055,artMats[0]);
      box(g,x+.65,base+2.2,-1.86,.7,.77,.04,artMats[3]);
    }else{
      box(g,x,base+1.08,.05,2.65,.22,.75,m.wood);
      for(let j=0;j<3;j++){
        box(g,x-1+j*.77,base+1.36,.09,.45,.38,.45,m.clay);
        fern(g,x-1+j*.77,base+1.55,.09,.69+j*.14);
      }
      resident(g,x+.92,base+.17,.95,2,false);
      box(g,x,base+2.55,-1.73,2.27,.065,.44,m.wood);
    }
    if(on){
      const light=new T.PointLight(0xffdfaa,43,6,2);light.position.set(left+.6,-drop,0);g.add(light);
      // A stylized visible wash links the receiver to a surface in the occupied room.
      const patch=box(g,x+.2,base+.193,.59,1.72,.005,.68,litPatch);patch.rotation.y=.16;patch.castShadow=false;
    }
  }  function buildDucts(s){
    clear(ducts);labels=[];targets=[];
    const rails=new Map();
    function rail(a,b){
      const key=[a.toArray().join(','),b.toArray().join(',')].sort().join(';');
      if(!rails.has(key))rails.set(key,[a,b]);
    }
    const cell=(x,z,type,i)=>{
      for(let half=0;half<2;half++){
        const solid=type==='wall'||type==='gate'||type==='junction'&&half===1||type==='elbow'&&half===0;
        let side=0;
        if(type==='junction'&&half===1&&!s.mirrors[i])side=-1.08;
        if(type==='gate'&&s.gates[i])side=half?-1.08:1.08;
        const shape=shapes[half];
        const tri=half?[[0,1],[1,1],[1,0]]:[[0,0],[0,1],[1,0]];
        const corners=[-.5,.5].flatMap(d=>tri.map(([u,h])=>vec(x+u-.5,z+h-.5,d+side)));
        for(const [a,b] of [[0,1],[1,2],[2,0],[3,4],[4,5],[5,3],[0,3],[1,4],[2,5]])rail(corners[a],corners[b]);
        if(solid)make(ducts,shape.geometry,m.closed,x,z,side);
        if(type==='junction'&&half===1||type==='elbow'&&half===0)make(ducts,shape.mirror,m.mirror,x,z,side);
        const edge=new T.LineSegments(shape.edge,solid?seamEdge:openEdge);edge.position.set(x,z,side);ducts.add(edge);
      }
    };
    for(let x=0;x<=s.stations[s.mission].x+1;x++){
      const i=s.stations.findIndex(a=>a.x===x);cell(x,0,i>=0?'junction':'open',i);
      if(x%3===1){
        for(const d of [-.52,.52])rod(ducts,vec(x,-.53,d),vec(x,4.5,d),.014,m.iron);
        box(ducts,x,-.57,0,.09,.09,1.16,m.steel);
      }
    }
    cell(s.stations[s.mission].x+2,0,'wall',-1);
    for(let i=0;i<=s.mission;i++){
      const {x,drop,name}=s.stations[i];cell(x,-1,'gate',i);
      for(let d=2;d<drop;d++)cell(x,-d,'open',i);
      cell(x,-drop,'elbow',i);
      for(let j=x+1;j<=x+3;j++)cell(j,-drop,'open',i);
      const end=x+3,on=s.lit.has(i);
      home(end,drop,i,on);
      targets.push({p:vec(end,-drop,0),i});
      labels.push({p:vec(x,.67,.02),text:'J'+(i+1)},{p:vec(end,-drop-.78,0),text:name});
    }
    const railMesh=new T.InstancedMesh(cylinder,m.frame,rails.size);
    const helper=new T.Object3D();let index=0;
    for(const [a,b] of rails.values()){
      const axis=subv(b,a);helper.position.copy(a).lerp(b,.5);helper.scale.set(.014,axis.length(),.014);
      helper.quaternion.setFromUnitVectors(vec(0,1,0),axis.normalize());helper.updateMatrix();railMesh.setMatrixAt(index++,helper.matrix);
    }
    railMesh.castShadow=true;railMesh.receiveShadow=true;ducts.add(railMesh);
  }
  const pulse=make(scene,ball,m.live,0,0,0);pulse.scale.setScalar(.083);pulse.castShadow=false;
  const pulseLamp=new T.PointLight(0xffb74e,5,3);scene.add(pulseLamp);
  const trailMat=new T.LineBasicMaterial({color:0xffb52e,depthTest:false});
  const trailGeo=new T.BufferGeometry(),trailLine=new T.Line(trailGeo,trailMat);
  trailLine.frustumCulled=false;trailLine.renderOrder=3;scene.add(trailLine);
  let lastSize='',lastTheme='';
  function render(s,ctx){
    const {w,h}=s,theme=s.theme==='auto'?['service','gallery','garden'][s.mission]:s.theme;
    if(envKey!==theme+s.mission){envKey=theme+s.mission;buildEnvironment(theme,s.mission);ductKey='';}
    const key=s.mission+'|'+s.mirrors.join()+'|'+s.gates.join()+'|'+[...s.lit].join();
    if(ductKey!==key){ductKey=key;buildDucts(s);}
    if(lastSize!==w+':'+h){gl.setSize(w,h,false);lastSize=w+':'+h;}
    camera.aspect=w/h;
    const avatar=world(s.position);pulse.visible=!s.riding;pulse.position.copy(avatar);pulseLamp.position.copy(avatar).add(vec(0,.12,0));
    const path=[...(s.motion?.reverse?s.trail.slice(0,-1):s.trail),s.position].map(world);
    const pathBuf=trailGeo.getAttribute('position');
    if(!pathBuf||pathBuf.count!==path.length)trailGeo.setAttribute('position',new T.Float32BufferAttribute(path.flatMap(p=>p.toArray()),3));
    else{for(let i=0;i<path.length;i++)pathBuf.setXYZ(i,path[i].x,path[i].y,path[i].z);pathBuf.needsUpdate=true;}
    const end=s.stations[s.mission],center=vec((end.x+6.2)*.5,-end.drop*.44,0);
    const visiting=s.at.kind==='end'&&s.at.i===s.mission&&!s.motion;
    if(visiting){
      const focus=vec(end.x+5.25,-end.drop-.38,-.05);
      camera.fov=40;camera.up.set(0,1,0);
      const distance=Math.max(6.7,6.3/camera.aspect)/s.zoom;
      const direction=vec(Math.sin(s.yaw)*Math.cos(s.pitch),Math.sin(s.pitch),Math.cos(s.yaw)*Math.cos(s.pitch));
      camera.position.copy(focus).addScaledVector(direction,distance);camera.lookAt(focus);
    }else if(s.riding){
      let next=s.motion?.finish||s.destination,from=s.motion?.start||s.position;
      let dir=next?world(next).sub(world(from)):s.at.kind==='gate'?vec(0,-1,0):vec(1,0,0);
      if(!dir.lengthSq())dir=vec(1,0,0);dir.normalize();
      camera.fov=74;camera.up.set(0,1,0);
      if(Math.abs(dir.y)>.95)camera.up.set(dir.y<0?1:-1,0,0);
      camera.position.copy(avatar).addScaledVector(dir,-.32);camera.lookAt(avatar.clone().addScaledVector(dir,4));
    }else{
      camera.fov=39;camera.up.set(0,1,0);
      
      const bearing=vec(Math.sin(s.yaw)*Math.cos(s.pitch),Math.sin(s.pitch),Math.cos(s.yaw)*Math.cos(s.pitch));
      const right=vec(0,1,0).cross(bearing).normalize(),up=bearing.clone().cross(right);
      const tangent=Math.tan(T.MathUtils.degToRad(camera.fov/2));
      let dist=6;
      for(const x of [-1,end.x+7.5])for(const y of [-end.drop-1.78,1.2])for(const z of [-2,2]){
        const offset=vec(x,y,z).sub(center);
        const fit=Math.max(Math.abs(offset.dot(right))/(tangent*camera.aspect*.90),Math.abs(offset.dot(up))/(tangent*.82));
        dist=Math.max(dist,offset.dot(bearing)+fit);
      }
      camera.position.copy(center).addScaledVector(bearing,dist/s.zoom);camera.lookAt(center);
    }
    camera.updateProjectionMatrix();gl.render(scene,camera);
    const pixel=p=>{const v=p.clone().project(camera);return {x:(v.x+1)*w/2,y:(1-v.y)*h/2,visible:v.z>=-1&&v.z<=1&&Math.abs(v.x)<1.02&&Math.abs(v.y)<1.02};};
    if(!s.riding && path.length>1){
      ctx.lineCap='round';ctx.lineJoin='round';
      for(const [stroke,width] of [['#503418',4.5],['#ffcd68',2.5]]){
        ctx.beginPath();let started=false;
        for(const v of path){
          const projected=pixel(v);
          if(!projected.visible){started=false;continue;}
          if(started)ctx.lineTo(projected.x,projected.y);else ctx.moveTo(projected.x,projected.y);
          started=true;
        }
        ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
      }
    }
    function caption(x,y,text){
      ctx.font='600 12px system-ui';const width=ctx.measureText(text).width;
      ctx.fillStyle='#182c26e8';ctx.fillRect(x-width/2-6,y-12,width+12,18);
      ctx.fillStyle='#f0f3e7';ctx.textAlign='center';ctx.fillText(text,x,y+1);
    }
    for(const label of labels){
      const p=pixel(label.p);if(p.visible&&!s.riding)caption(p.x,p.y,label.text);
    }
    for(const t of targets){
      if(t.i!==s.mission)continue;
      const p=pixel(t.p);if(!p.visible)continue;
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.PI/4);ctx.strokeStyle='#292a1d';ctx.lineWidth=4;ctx.strokeRect(-6,-6,12,12);
      ctx.strokeStyle='#ffe19b';ctx.lineWidth=2;ctx.strokeRect(-6,-6,12,12);ctx.restore();
    }
    const p=pixel(avatar);if(p.visible){ctx.beginPath();ctx.arc(p.x,p.y,s.riding?4:6,0,Math.PI*2);ctx.strokeStyle='#fff0b3';ctx.lineWidth=2;ctx.stroke();}
    if(s.riding&&!visiting){
      const action=s.motion?'In transit':s.at.kind==='gate'?(s.gates[s.at.i]?'Passage open':'Shutter closed'):s.at.kind==='junction'?(s.mirrors[s.at.i]?'Turn down':'Straight ahead'):'Light duct';
      caption(w/2,h-22,action);
    }
    if(lastTheme!==themeName){lastTheme=themeName;surface.dataset.environment=themeName;}
  }
  return {render};
}
