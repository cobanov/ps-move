import * as T from './three.module.js';

// Photo-derived proportions in the dashboard's existing pose coordinates.
export const SPHERE_Y = 2.1;
const PI = Math.PI;
const radius = .583;
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const vec = (x,y) => new T.Vector2(x,y);

// Three broad studio reflections. Keep the key fixed in view space as the
// controller turns. The fine grain is masked to the moulded parts.
// A repeatable micro-normal field in object space. Mipmaps keep the
// texture on the shell as it moves and filter it at dashboard scale.
function polymer(){
  let seed=937
  const bytes=new Uint8Array(256*256*4)
  for(let i=0;i<bytes.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    bytes[i]=seed>>>24
  }
  const field=new T.DataTexture(bytes,256,256)
  field.wrapS=field.wrapT=T.RepeatWrapping
  field.generateMipmaps=true
  field.minFilter=T.LinearMipmapLinearFilter
  field.magFilter=T.LinearFilter
  field.needsUpdate=true
  return field
}

const vertexShader = `
 varying vec3 N, V;
 varying vec2 st;
 varying float height;
 varying vec3 localPoint;
 void main(){
   vec4 p=modelViewMatrix*vec4(position,1.);
   N=normalMatrix*normal;
   V=-p.xyz;
   st=uv;
   height=position.y;localPoint=position;
   gl_Position=projectionMatrix*p;
 }`;

const finishShader = `
 varying vec3 N,V;
 varying vec2 st;
 varying float height;
 varying vec3 localPoint;
 uniform vec3 base,led;
 uniform sampler2D field;
 uniform float sheen,pressed,shell;
 #ifdef PRINT
 uniform sampler2D ink;
 #endif
 void main(){
   vec3 v=normalize(V);
   vec2 coord=localPoint.xy+localPoint.z*vec2(.67,.31);
   vec3 pits=texture2D(field,coord*.82).rgb-.5;
   vec3 mould=texture2D(field,coord*.169).rgb-.5;
   vec3 n=normalize(normalize(N)+(.018*mould+.071*pits)*shell);
   vec3 r=reflect(-v,n);
   float key=max(dot(n,normalize(vec3(.27,.88,.73))),0.);
   float edge=pow(1.-clamp(dot(v,n),0.,1.),3.);
   float rough=clamp(.46+.043*mould.g+.14*pits.b-.11*min(sheen,1.),.21,.56);
   vec3 halfV=normalize(v+normalize(vec3(.38,.74,.75)));
   float NoH=max(dot(n,halfV),0.);
   float a2=rough*rough*rough*rough;
   float den=NoH*NoH*(a2-1.)+1.;
   float lobe=.0045*a2/(den*den);
   float strip=exp(-(r.x-.39)*(r.x-.39)*18.-1.48*r.y*r.y)*smoothstep(-.32,.7,r.z);
   float left=pow(max(dot(r,normalize(vec3(-.82,.17,-.63))),0.),14.);
   float right=pow(max(dot(r,normalize(vec3(.76,.19,-.74))),0.),19.);
   vec3 c=base*(.31+.74*key+.08*n.y);
   c+=sheen*(vec3(.119,.126,.143)*strip+vec3(.079,.132,.226)*left
     +vec3(.115,.126,.151)*right+vec3(1.,.96,.93)*lobe);
   c+=(vec3(.087,.119,.17)+led*.22)*edge*sheen;
   if(shell>.5){
     float spill=smoothstep(.69,1.77,height);
     c+=led*spill*(.022+.51*max(0.,n.y)+.11*edge);
     c*=1.+.19*pits.x+.047*mould.z;
   }
   c+=pressed*vec3(.018,.32,.21);
   #ifdef PRINT
     vec4 paint=texture2D(ink,st);
     c=mix(c,paint.rgb*(.86+.14*key),paint.a);
   #endif
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }`;

const diffuserShader = `
 varying vec3 N,V;
 uniform vec3 led;
 void main(){
   vec3 n=normalize(N);
   float f=max(0.,dot(n,normalize(V)));
   float rim=pow(max(0.,1.-f),2.3);
   float on=step(.0001,dot(led,led));
   vec3 off=vec3(.4,.445,.495)*(.68+.35*n.y+.24*f);
   float scatter=pow(max(0.,dot(n,normalize(vec3(-.26,.38,1.)))),3.);
   vec3 lit=led*(.62+.33*f+.11*n.y-.39*rim)
            +vec3(.195,.213,.221)*scatter+vec3(.009,.028,.053);
   lit+=vec3(.11)*pow(max(0.,dot(n,normalize(vec3(.3,.74,.68)))),30.);
   vec3 c=mix(off,lit,on)+vec3(.036,.072,.155)*rim;
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
 }`;

function printMap(draw, w=192, h=192){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d');
  c.scale(w/100,h/100);
  c.fillStyle='#f1eee3';
  draw(c);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function type(c,text,size,color='#999da7',family='Arial'){
  c.fillStyle=color;
  c.font=`bold ${size}px ${family}`;
  c.textAlign='center';c.textBaseline='middle';
  c.fillText(text,50,53,94);
}

function icon(key){
  return printMap(c=>{
    const palette={square:'#ffa2ca',triangle:'#4af7c8',circle:'#ff795e',cross:'#adceff'};
    c.lineWidth=7.3;c.lineJoin='round';c.strokeStyle=palette[key]||'#eee';
    if(key==='square') c.strokeRect(28,28,44,44);
    if(key==='triangle') c.stroke(new Path2D('M50 24L76 70H24Z'));
    if(key==='circle'){c.beginPath();c.arc(50,50,23,0,2*PI);c.stroke()}
    if(key==='cross') c.stroke(new Path2D('M29 29L71 71M71 29L29 71'));
    if(key==='move') c.fill(new Path2D('M14 56 Q9 54 16 51 L70 38 Q79 36 77 41 L69 54 L85 52 Q91 52 86 54 L65 58 Q57 59 60 54 L66 44 L24 57 Q17 59 14 56Z'));
    if(key==='ps'){
      c.fill(new Path2D('M41 23 Q66 27 66 40 Q66 54 55 51 V37 Q54 33 52 34 V75 L41 71 Z M38 52 L24 57 Q12 62 26 66 Q32 68 38 67 V62 Q27 64 31 61 L38 58 Z M55 57 Q67 52 78 57 Q86 61 76 65 L55 73 V67 L70 61 Q73 58 65 60 L55 63 Z'));
    }
    if(key==='start'||key==='select'){
      c.translate(50,50);c.scale(1.87,.73);c.rotate(-PI/2);c.translate(-50,-50);
      type(c,key.toUpperCase(),key==='start'?44:40,'#c1c5d0');
    }
  },192,key==='move'?384:192);
}

// Smooth, continuous cross sections of the shell, from the bottom seam up.
const profile=[
  [-2.01,.613],[-1.85,.606],[-1.36,.565],[-.76,.516],
  [-.28,.484],[.12,.482],[.5,.511],[.92,.565],[1.27,.594],
  [1.44,.583],[1.57,.55],[1.67,.502],[1.706,.466]
];
function shellRadius(y){
  const i=profile.findIndex(p=>p[0]>=y);
  if(i<0)return profile.at(-1)[1];
  if(!i)return profile[0][1];
  const [a,r]=profile[i-1],[b,s]=profile[i];
  const [prev,p]=profile[Math.max(0,i-2)],[next,q]=profile[Math.min(profile.length-1,i+1)];
  const u=(y-a)/(b-a);
  return r+(s-r)*smooth(u)+(b-a)*u*(1-u)*((1-u)*(s-p)/(b-prev)-u*(q-r)/(next-a));
}

function housing(){
  const rings=[];
  for(let i=0;i<=104;i++){
    const y=i<18 ? -2.01+1.99*i/18 : -.02+1.726*(i-18)/86;
    rings.push(vec(shellRadius(y),y));
  }
  const geo=new T.LatheGeometry(rings,128,-PI);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    // Finger relief cut into the rear, plus the two shallow key wells.
    const cavity=(cy,length,r,fade)=>smooth((r-Math.hypot(x,Math.max(0,Math.abs(y-cy)-length)))/fade);
    const cut=z<0 ? .14*cavity(1.01,.125,.378,.151)
      : .038*cavity(1.013,.15,.249,.082)+.023*cavity(.206,0,.185,.06);
    pos.setZ(i,z-Math.sign(z)*cut);
  }
  geo.computeVertexNormals();
  // Weld normals at the rear meridian without changing the UV seam.
  const ns=geo.attributes.normal;
  for(let i=0;i<rings.length;i++){
    const j=i+ns.count-rings.length;
    ns.setX(i,0);ns.setX(j,0);
  }
  return geo;
}

// A rounded key is a series of capsule outlines. The outermost seat can
// follow the curvature of the grip, while the thumb surface is nearly flat.
function capsule(r,half,levels,bend=()=>0){
  const xyz=[],uv=[],idx=[],n=half?42:40;
  for(const [k,z,wrap=0] of levels){
    for(let j=0;j<n;j++){
      const top=j<n/2;
      const a=half ? (j%21)*PI/20+(top?0:PI) : j*2*PI/n;
      const x=r*k*Math.cos(a),y=r*k*Math.sin(a)+(top?half:-half);
      xyz.push(x,y,z+(wrap?wrap*bend(x,y):0));
      uv.push(.5+x/(2*r),.5+y/(2*(half+r)));
      if(xyz.length/3>n){
        const b=xyz.length/3-1,c=b+(j===n-1?1-n:1);
        idx.push(b-n,c-n,b,b,c-n,c);
      }
    }
  }
  const last=xyz.length/3-n;
  xyz.push(0,0,levels.at(-1)[1]);uv.push(.5,.5);
  for(let i=0;i<n;i++)idx.push(last+i,last+(i+1)%n,last+n);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();
  // The inner rim and the centre are coplanar, including the long straight
  // edges of the Move key. Avoid pinching at the ends of the semi-circles.
  for(let i=last;i<=last+n;i++)geo.attributes.normal.setXYZ(i,0,0,1);
  return geo;
}

export function createWand(scene){
  const wand=new T.Group();
  wand.name='Move ZCM1';
  scene.add(wand);
  const led=new T.Color(0),field=polymer();
  function finish(color,sheen=1,ink=null,shell=0){
    const mat=new T.ShaderMaterial({
      vertexShader,fragmentShader:finishShader,defines:ink?{PRINT:1}:{},
      uniforms:{field:{value:field},base:{value:new T.Color(color)},sheen:{value:sheen},shell:{value:shell},
        led:{value:led},pressed:{value:0},ink:{value:ink}}
    });
    mat.map=ink;
    return mat;
  }
  function part(parent,geo,mat,x=0,y=0,z=0){
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function ring(points,mat){
    return part(wand,new T.LatheGeometry(points.map(([r,y])=>vec(r,y)),80),mat);
  }
  function mount(angle,y,z=0,x=0,parent=wand){
    const group=new T.Group();
    group.rotation.y=angle;
    group.position.set(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),angle);
    parent.add(group);return group;
  }
  const body=finish(0x252832,.76,null,1),piano=finish(0x0e1019,1.12);
  const groove=finish(0x080a0e,.07),rubber=finish(0x181a21,.42);
  const metal=finish(0x797d86,1.85),gold=finish(0xc49448,.9);
  part(wand,housing(),body);
  ring([[.466,1.706],[.461,1.71],[.461,1.716],[.454,1.733],[.441,1.74],[.32,1.74]],piano);
  ring([[.603,-2.033],[.607,-2.009],[.613,-2.01]],groove);
  ring([[.307,-2.633],[.337,-2.619],[.39,-2.584],[.463,-2.519],[.523,-2.441],
    [.572,-2.342],[.599,-2.24],[.612,-2.128],[.614,-2.039],[.612,-2.025],[.604,-2.021]],rubber);
  const globe=new T.ShaderMaterial({vertexShader,fragmentShader:diffuserShader,uniforms:{led:{value:led}}});
  part(wand,new T.SphereGeometry(radius,64,44),globe,0,SPHERE_Y).name='Diffuser';

  const caps={};
  function key(name,angle,y,r,half,seat,travel,stand,depth=0){
    const R=shellRadius(y);
    const base=mount(angle,y,R);
    const bend=(x,h)=>Math.sqrt(shellRadius(y+h)**2-x*x)-R;
    const well=capsule(seat,half,[[1,-.016,1],[.99,.003,1],[.94,.009,1],
      [.84,-depth*.3+.008,.65],[.72,-depth,.2]],bend);
    part(base,well,depth?piano:groove);
    const cap=capsule(r,half,[[.96,-depth-.04],[1,stand-.018],[.99,stand-.009],
      [.935,stand-.002],[.85,stand],[.65,stand+.002]]);
    const btn=part(base,cap,finish(name==='ps'?0x20222b:0x373943,.72,icon(name)));
    btn.name=name;
    caps[name]={btn,travel};
  }
  for(const side of [-1,1]){
    const right=side>0;
    const seamPoints=profile.map(([y,r])=>new T.Vector3(side*r,y,0));
    part(wand,new T.TubeGeometry(new T.CatmullRomCurve3(seamPoints),68,.0055,6),groove);
    key(right?'triangle':'square',side*.545,1.205,.078,0,.098,.039,.057);
    key(right?'circle':'cross',side*.575,.825,.078,0,.098,.04,.058);
    key(right?'start':'select',side*PI/2,1.02,.056,.121,.074,.017,.024);
    for(const [y,angle] of [[1.483,.66],[-1.69,.63]]){
      const well=mount(PI+side*angle,y,shellRadius(y));
      well.rotation.order='YXZ';
      well.rotation.x=y>0?-.24:.08;
      part(well,capsule(.064,0,[[1,-.018],[.98,.003],[.86,.006],[.71,.002]]),groove);
      part(well,capsule(.055,0,[[1,.002],[.97,.009],[.84,.003]]),rubber);
    }
  }
  key('move',0,1.013,.146,.14,.226,.044,.044,.033);
  key('ps',0,.206,.118,0,.175,.018,.019,.019);

  // The trigger rotates into the finger relief about its upper hinge.
  const hinge=mount(0,1.263,-.424);
  const shape=new T.Shape();
  shape.moveTo(-.065,0);
  shape.lineTo(.055,0);
  shape.bezierCurveTo(.068,-.21,.14,-.302,.299,-.336);
  shape.quadraticCurveTo(.35,-.345,.335,-.406);
  shape.bezierCurveTo(.283,-.544,.16,-.592,-.045,-.571);
  shape.closePath();
  const paddle=new T.ExtrudeGeometry(shape,{depth:.263,bevelSegments:5,steps:1,
    bevelThickness:.025,bevelSize:.022,curveSegments:15});
  paddle.translate(0,0,-.1315);paddle.rotateY(PI/2);
  const trigger=part(hinge,paddle,finish(0x373944,.73));
  trigger.name='T paddle';
  const stamp=part(hinge,new T.PlaneGeometry(.086,.065),new T.MeshBasicMaterial({
    map:printMap(c=>type(c,'T',92,'#18191f')),transparent:true,depthWrite:false
  }),0,-.401,-.368);
  stamp.rotation.set(.25,PI,0,'YXZ');

  // Ink follows the same radius as the shell instead of hovering on a plane.
  function marking(angle,y,arc,h,map){
    const geom=new T.PlaneGeometry(1,1,36,8),p=geom.attributes.position;
    for(let i=0;i<p.count;i++){
      const a=angle+p.getX(i)*arc,H=y+h*p.getY(i),R=shellRadius(H)+.0017;
      p.setXYZ(i,Math.sin(a)*R,H,Math.cos(a)*R);
    }
    part(wand,geom,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  }
  marking(0,-1.614,.93,.143,printMap(c=>{
    c.translate(50,50);c.scale(1,3.2);c.translate(-50,-49);
    type(c,'SONY',27,'#b4b5ba','Georgia');
  },384,100));
  marking(PI,-.684,.55,1.21,printMap(c=>{
    c.fillStyle='#101218';c.beginPath();c.roundRect(0,0,100,100,5);c.fill();
    c.translate(50,50);c.rotate(PI/2);
    c.fillStyle='#9c9fa7';c.font='bold 6px Arial';
    c.fillText('MOTION CONTROLLER',-44,-13);
    c.font='4px Arial';c.fillText('ZCM1     5V     800mA',-44,-5);
    c.fillText('WIRELESS    /    USB',-44,3);
    c.font='bold 10px Arial';c.fillText('CE',28,-7);
    c.fillStyle='#888c94';c.fillRect(-44,9,88,1);
    c.fillRect(-44,14,55,1);c.fillRect(-44,17,42,1);
  },128,512));
  const indicator=new T.MeshBasicMaterial({color:0x321722});
  part(wand,new T.SphereGeometry(.031,18,10),indicator,0,-2.004,.607).scale.set(1,.69,.47);

  // Underside, seen with the front of the controller at the top.
  const dock=mount(0,-2.634);
  dock.rotation.x=PI/2;
  part(dock,new T.CircleGeometry(.311,64),rubber);
  part(dock,capsule(.253,0,[[1,0],[.96,.007],[.93,.005]]),groove);
  const box=(w,h,d,mat,x,y,z)=>part(dock,new T.BoxGeometry(w,h,d),mat,x,y,z);
  for(const s of [-1,1]){
    box(.141,.104,.028,groove,s*.264,0,-.002);
    box(.054,.083,.008,gold,s*.221,0,.017);
  }
  function port(y,points){
    const wire=points.map(([x,v])=>new T.Vector3(x,y+v,.018));
    for(let i=0;i<wire.length;i++){
      const a=wire[i],b=wire[(i+1)%wire.length];
      const rail=box(a.distanceTo(b)+.004,.009,.014,metal,(a.x+b.x)/2,(a.y+b.y)/2,.018);
      rail.rotation.z=Math.atan2(b.y-a.y,b.x-a.x);
    }
  }
  port(.113,[[-.115,.047],[.115,.047],[.115,.012],[.095,-.006],[.095,-.046],[-.095,-.046],[-.095,-.006],[-.115,.012]]);
  box(.151,.023,.016,metal,0,.11,.015);
  for(let i=-2;i<=2;i++)box(.011,.021,.013,gold,i*.027,.116,.026);
  port(-.124,[[-.08,.038],[.08,.038],[.08,-.038],[-.08,-.038]]);
  box(.124,.015,.016,rubber,0,-.124,.014);
  const loop=new T.TorusGeometry(.048,.014,8,20,PI);
  loop.rotateX(PI/2);
  part(dock,loop,groove,0,-.296,-.013);

  // Bake repeated fixed fittings into one indexed draw per finish.
  // Moving keys, the paddle and printed surfaces keep their own transforms.
  wand.updateMatrixWorld(true);
  for(const mat of [metal,gold,groove,rubber,piano]){
    const parts=[];
    wand.traverse(obj=>{ if(obj.material===mat)parts.push(obj) });
    if(parts.length<2)continue;
    const points=[],normals=[],indices=[];
    for(const obj of parts){
      const g=obj.geometry,base=points.length/3;
      g.applyMatrix4(obj.matrixWorld);
      for(const value of g.attributes.position.array)points.push(value);
      for(const value of g.attributes.normal.array)normals.push(value);
      for(const index of g.index.array)indices.push(base+index);
      obj.removeFromParent();g.dispose();
    }
    const combined=new T.BufferGeometry();
    combined.setAttribute('position',new T.Float32BufferAttribute(points,3));
    combined.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    combined.setIndex(indices);part(wand,combined,mat);
  }

  function setColor(rgb){
    led.set(rgb);
  }
  function setInput(data){
    for(const [name,{btn,travel}] of Object.entries(caps)){
      const down=!!data?.buttons?.[name];
      btn.position.z=down?-travel:0;
      btn.material.uniforms.pressed.value=Number(down);
    }
    hinge.rotation.x=-.41*clamp((data?.trigger??0)/255);
    trigger.material.uniforms.pressed.value=data?.buttons?.t ? .35:0;
    indicator.color.set(data?0xff1937:0x321722);
  }
  return {wand,setColor,setInput,dispose:()=>field.dispose()};
}
