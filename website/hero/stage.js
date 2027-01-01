import * as T from '../../ui/three.module.js'

// The contact reflection renders at half resolution. Nothing is sampled
// from the default framebuffer, so the stage works on mobile WebGL too.
export function studio(scene,renderer,hands){
  const floorY=-2.78
  const target=new T.WebGLRenderTarget(1,1)
  const floor=new T.Mesh(new T.PlaneGeometry(32,30),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{mirror:{value:target.texture},
      left:{value:new T.Vector3()},right:{value:new T.Vector3()}},
    vertexShader:`
      varying vec4 clip;
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        clip=projectionMatrix*viewMatrix*vec4(world,1.);
        gl_Position=clip;
      }`,
    fragmentShader:`
      uniform sampler2D mirror;
      uniform vec3 left,right;
      varying vec4 clip;
      varying vec3 world;
      float hash(vec2 u){
        vec3 p=fract(u.xyx*vec3(.109,.107,.103));
        p+=dot(p,p.yxz+33.3);
        return fract((p.x+p.y)*p.z);
      }
      float noise(vec2 p){
        vec2 a=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(a),hash(a+vec2(1,0)),u.x),
                   mix(hash(a+vec2(0,1)),hash(a+vec2(1)),u.x),u.y);
      }
      float footprint(vec3 centre){
        vec2 offset=(world.xz-centre.xz)*vec2(.81,.53);
        return exp(-dot(offset,offset));
      }
      void main(){
        vec2 uv=.5+.5*clip.xy/clip.w;
        vec2 p=world.xz;
        float grain=.42*noise(p*9.)+.28*noise(p*28.)+.30*hash(floor(p*123.));
        vec2 d=vec2(grain,noise(p*18.))-.5;
        float softness=.003+.026*smoothstep(-.7,3.,p.y);
        vec4 m=vec4(0.);
        for(int i=-2;i<=2;i++){
          m+=.2*texture2D(mirror,uv+softness*(d*1.7+float(i)*vec2(.26,.69)));
        }
        float a=footprint(left),b=footprint(right);
        vec3 light=vec3(.005,.092,.097)*a+vec3(.12,.012,.046)*b;
        float fade=(1.-smoothstep(1.6,4.5,abs(p.x)))*(1.-smoothstep(1.5,5.,abs(p.y)));
        fade*=smoothstep(0.,.14,uv.y)*smoothstep(0.,.13,min(uv.x,1.-uv.x));
        vec3 c=vec3(.0053,.0057,.0061)+light*(.25+grain*grain*2.)+m.rgb*.56;
        gl_FragColor=vec4(c,fade);
        #include <colorspace_fragment>
      }`
  }))
  floor.rotation.x=-Math.PI/2
  floor.position.y=floorY
  scene.add(floor)
  const feet=hands.map(()=>new T.Vector3())
  const halos=hands.map((hand,i)=>{
    const sprite=new T.Mesh(new T.PlaneGeometry(3.5,3.5),new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{color:{value:new T.Color(i?0xff3279:0x00ffe1)}},
      vertexShader:`varying vec2 xy;
        void main(){xy=uv-.5;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
          p.xy+=position.xy;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying vec2 xy;uniform vec3 color;
        void main(){
          float dist=max(0.,length(xy)-.158);
          float a=.13*exp(-dist*31.)+.064*exp(-dist*11.);
          gl_FragColor=vec4(color,a*(1.-smoothstep(.39,.5,length(xy))));
          #include <colorspace_fragment>
        }`
    }))
    sprite.renderOrder=1
    scene.add(sprite)
    return sprite
  })
  const lamps=hands.map(h=>h.getObjectByName('Diffuser'))
  return {
    resize(w,h){target.setSize(Math.ceil(w/2),Math.ceil(h/2))},
    draw(camera){
      hands.forEach((hand,i)=>{
        lamps[i].getWorldPosition(halos[i].position)
        feet[i].set(0,-2.56,0).applyMatrix4(hand.matrixWorld)
      })
      floor.material.uniforms.left.value.copy(feet[0])
      floor.material.uniforms.right.value.copy(feet[1])
      floor.visible=false
      scene.scale.y=-1;scene.position.y=2*floorY
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      scene.scale.y=1;scene.position.y=0
      floor.visible=true
      renderer.render(scene,camera)
    },
    dispose(){target.dispose()}
  }
}
