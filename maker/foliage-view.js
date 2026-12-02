import * as T from '../tower_preview/vendor/three.module.js';

// Small plants are rendered from the same lit mesh as close-ups. Store colour
// and depth so leaves can pass in front of a rail while the pot stays behind it.
export class FoliageViews {
  constructor(renderer,plantMaterial,sky,sun){
    this.renderer=renderer;
    this.cache=new Map();
    this.plane=new T.PlaneGeometry(1,1);
    this.scene=new T.Scene();
    this.sky=sky.clone();this.sun=sun.clone();
    this.scene.add(this.sky,this.sun);
    this.model=new T.Mesh(undefined,plantMaterial);this.model.geometry.dispose();
    this.scene.add(this.model);
    this.lightPosition=sun.position.clone();
    this.skyPosition=sky.position.clone();
    this.zAxis=new T.Vector3(0,0,1);
    this.camera=new T.OrthographicCamera();this.camera.up.copy(this.zAxis);
    this.active=new Set();
  }
  begin(){this.active.clear();}
  get(model,angle,direction,camera,pixels=0){
    const size=pixels>=350?1024:pixels>=180?512:pixels>=72?384:192;
    const sectors=size>=512?360:size===384?90:36,step=2*Math.PI/sectors;
    const sector=a=>(Math.round(a/step)%sectors+sectors)%sectors;
    const yaw=sector(Math.atan2(direction.y,direction.x)-angle);
    const pitch=Math.round(Math.asin(T.MathUtils.clamp(direction.z,-1,1))/step);
    const lightAngle=sector(angle);
    const key=[model.key,size,yaw,pitch,lightAngle].join('|');
    let entry=this.cache.get(key);
    if(!entry){
      entry=this.bake(model,yaw*step,pitch*step,lightAngle*step,camera,size);
      this.cache.set(key,entry);
    }
    this.active.add(key);
    entry.material.uniforms.cameraSpan.value=camera.far-camera.near;
    return entry;
  }
  bake(model,yaw,pitch,angle,camera,size){
    const renderer=this.renderer,ball=model.g.boundingSphere,r=Math.max(.001,ball.radius)*1.025;
    const target=new T.WebGLRenderTarget(size,size,{minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true});
    target.depthTexture=new T.DepthTexture(size,size,T.UnsignedIntType);
    target.depthTexture.minFilter=target.depthTexture.magFilter=T.NearestFilter;
    const previousTarget=renderer.getRenderTarget(),colour=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
    const eye=new T.Vector3(Math.cos(yaw)*Math.cos(pitch),Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch));
    const ortho=this.camera;
    ortho.left=ortho.bottom=-r;ortho.right=ortho.top=r;ortho.near=.5*r;ortho.far=3.5*r;
    ortho.up.set(-Math.cos(yaw)*Math.sin(pitch),-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch));
    ortho.position.copy(ball.center).addScaledVector(eye,2*r);
    ortho.lookAt(ball.center);ortho.updateProjectionMatrix();
    this.model.geometry=model.g;
    this.sun.position.copy(this.lightPosition).applyAxisAngle(this.zAxis,-angle);
    this.sky.position.copy(this.skyPosition).applyAxisAngle(this.zAxis,-angle);
    try{
      renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.render(this.scene,ortho);
    }finally{
      renderer.setRenderTarget(previousTarget);renderer.setClearColor(colour,alpha);
    }
    const material=new T.ShaderMaterial({
      uniforms:{image:{value:target.texture},depthMap:{value:target.depthTexture},captureSpan:{value:3*r},cameraSpan:{value:camera.far-camera.near}},
      transparent:true,
      vertexShader:`varying vec2 vUv;
        void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);}`,
      fragmentShader:`uniform sampler2D image,depthMap;
        uniform float captureSpan,cameraSpan;
        varying vec2 vUv;
        void main(){
          vec4 pixel=texture2D(image,vUv);
          if(pixel.a<0.004)discard;
          float depth=texture2D(depthMap,vUv).r;
          gl_FragDepth=clamp(gl_FragCoord.z+(depth<1.0?depth-0.5:0.0)*captureSpan/cameraSpan,0.0,1.0);
          gl_FragColor=vec4(pixel.rgb/pixel.a,pixel.a);
          #include <colorspace_fragment>
        }`
    });
    return {target,material,diameter:2*r};
  }
  end(){
    let texels=0;for(const entry of this.cache.values())texels+=entry.target.width**2;
    for(const [key,entry] of this.cache){
      if(texels<=5*1024*1024&&this.cache.size<=64)break;
      if(this.active.has(key))continue;
      texels-=entry.target.width**2;
      entry.material.dispose();entry.target.dispose();this.cache.delete(key);
    }
  }
}
