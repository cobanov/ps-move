import {landscape} from './landscape.js?v=24';
const fs=`#version 300 es
precision highp float;
uniform vec2 resolution;
uniform float time;
uniform int game;
uniform sampler2D plate;
out vec4 rgba;
const float TAU=6.283185307;
// Shader Skills · glsl/water.glsl, MIT © 2026 gokayfem. See SHADER-LICENSE.txt.
float waterDispersion(float k, float depth, float gravity) {
    k = max(k,0.0);
    float e = exp(-2.0*k*max(depth,0.0));
    return sqrt(max(gravity,0.0)*k*(1.0-e)/(1.0+e));
}
vec4 waterWaveD(vec2 xz, float time, vec2 direction, float wavelength, float amplitude, float depth, float footprint) {
    float dl = length(direction);
    vec2 dir = dl>0.000001 ? direction/dl : vec2(1.0,0.0);
    float lengthM = max(wavelength,0.0001);
    float k = TAU/lengthM;
    float keep = smoothstep(2.0,6.0,lengthM/max(footprint,0.000001));
    float phase = k*dot(dir,xz)-waterDispersion(k,depth,9.81)*time;
    float h = amplitude*keep*sin(phase);
    return vec4(h, amplitude*keep*k*cos(phase)*dir, -k*k*h);
}
float hash(vec2 v){
 vec3 p=fract(vec3(v.xyx)*vec3(.1031,.103,.0973));
 p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float noise(vec2 v){
 vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
vec3 tex(vec2 uv){return texture(plate,clamp(uv,.001,.999)).rgb;}
vec3 lake(vec2 uv,float aspect){
 float shore=aspect<.86?.432:.475;
 float d=uv.y-shore, t=time*.72;
 float z=.74/max(.039,d+.038);
 vec2 p=vec2((uv.x-.5)*aspect,1)*z;
 float fp=length(fwidth(p));
 vec3 col=tex(uv);
 if(d<0.)return col;
 vec4 a=waterWaveD(p,t,vec2(.41,.8),.82,.011,2.,fp)
       +waterWaveD(p,t,vec2(-.91,.4),.51,.009,2.,fp)
       +waterWaveD(p,t,vec2(.13,.93),.177,.0028,2.,fp)
       +waterWaveD(p,t,vec2(-.73,.63),.093,.0016,2.,fp);
 float fine=noise(p*vec2(12.,16.)+vec2(.2*t,-t))-.5;
 vec2 n=a.yz+fine*.19;
 vec2 mir=vec2(uv.x,2.*shore-uv.y);
 mir+=vec2(n.x*.038,n.y*.47+fine*.04)*smoothstep(.0,.13,d);
 vec3 reflected=tex(mir);
 float fresnel=.18+.78*pow(1.-d,5.);
 float sx=aspect<.86?.61:.708;
 float lit=exp(-abs((uv.x-sx)*aspect+n.x*.21)*13.);
 float fleck=smoothstep(.58,.86,noise(p*vec2(3.,14.)-t*.52)+.58*n.y);
 vec3 water=mix(col,reflected,fresnel)+vec3(.86,.86,.62)*lit*(fleck*.85+.13);
 water+=vec3(.054,.26,.25)*smoothstep(.19,.43,n.y)*.65;
 return mix(col,water,smoothstep(.0,.008,d));
}
vec3 autumn(vec2 uv,float aspect){
 vec3 col=tex(uv);
 vec2 D=vec2((uv.x-(aspect<.86?.61:.708))*aspect,uv.y-(aspect<.86?.227:.267));
 float angle=atan(D.y,D.x);
 float t=time*.21;
 float ray=noise(vec2(angle*29.,t))*.5+.5*noise(vec2(angle*13.,t));
 col+=vec3(.4,.29,.11)*ray*exp(-length(D)*2.1);
 float v=smoothstep(.52,.85,uv.y);
 col*=1.-.47*v*(.48+.52*sin(uv.x*21.+uv.y*42.+noise(uv*6.+t*.05)*6.));
 return col;
}
float beam(float x,float s){return s/(s+x*x);}
vec3 highway(vec2 uv,float aspect){
 vec2 p=vec2((uv.x-.5)*aspect,uv.y-.479);
 vec3 col=tex(uv);
 float t=time*1.62;
 float rad=length(p),a=atan(p.y,p.x);
 vec3 hue=mix(vec3(.0,.72,1.),vec3(1.,.025,.335),smoothstep(-.18,.18,p.x));
 float k=max(.001,p.y);
 float dist=1./k;
 float z=dist+t;
 float x=p.x*dist;
 float w=min(.5,length(fwidth(vec2(x,z))));
 float grid=abs(fract(z*.75)-.5);
 if(p.y>0.){
   float sl=sin(20.*p.y+time*.5)*.003*(noise(p*58.-t)-.5);
   vec3 skyline=tex(vec2(uv.x+sl,clamp(.97-uv.y+.03*sin(uv.y*13.),0.,.473)));
   col=mix(vec3(.028,.028,.107),skyline*.53,.85);
   float fade=smoothstep(.005,.18,p.y);
   float rail=abs(abs(x)-.85);
   col+=hue*fade*(beam(rail,.00019)+.34*beam(rail,.024));
   col+=hue*fade*.5*beam(abs(abs(x)-1.2),.000044);
   col+=hue*fade*.38*beam(grid,.0017)*(1.-smoothstep(.17,.63,w));
   col+=hue*fade*.23*beam(abs(fract(x*3.)-.5),.0006);
   col+=vec3(.3,.08,.33)*exp(-7.*abs(p.x))*(.4+noise(p*vec2(49,180)));
 }
 // A repeating, bevelled octagonal light tunnel. Distance advances once.
 float wall=max(max(abs(p.x)*.78,abs(p.y)),(abs(p.x)*.78+abs(p.y))*.709);
 float depth=.49/max(.025,wall)+t*.65;
 float repeatDist=abs(fract(depth*.53)-.5);
 float edge=beam(repeatDist,.00038)+.18*beam(repeatDist,.012);
 float sides=smoothstep(.15,.42,wall)*(1.-smoothstep(.49,.55,uv.y));
 float mask=smoothstep(.28,.31,abs(p.x))+.28;
 col+=hue*edge*sides*mask;
 float dots=pow(max(0.,sin(a*48.)),100.)*smoothstep(.3,.99,fract(.29/max(rad,.025)+t*.8+floor(a*18.)*.31));
 col+=hue*dots*smoothstep(.26,.72,rad);
 col+=vec3(.6,.27,.8)*beam(p.y,.00007)*exp(-abs(p.x)*6.);
 return col;
}
void main(){
 vec2 uv=gl_FragCoord.xy/resolution;uv.y=1.-uv.y;
 float aspect=resolution.x/resolution.y;
 vec3 col=game==0?lake(uv,aspect):game==1?autumn(uv,aspect):highway(uv,aspect);
 col*=1.-.49*pow(length(uv-.5),2.);
 col+=(hash(gl_FragCoord.xy)-.5)*.027;
 rgba=vec4(col,1.);
}`;
export function makeBackdrop(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});
 let render=null;
 if(gl)try{
   const prog=gl.createProgram();
   function add(type,src){
    const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog,sh);gl.deleteShader(sh)
   }
   add(gl.VERTEX_SHADER,`#version 300 es
   void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}`);
   add(gl.FRAGMENT_SHADER,fs);gl.linkProgram(prog);
   if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
   gl.useProgram(prog);
   const loc=n=>gl.getUniformLocation(prog,n),timer=loc('time'),res=loc('resolution'),mode=loc('game');
   const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   render=(t,art,id)=>{
    if(art){
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art);
     gl.viewport(0,0,canvas.width,canvas.height);
     gl.uniform2f(res,canvas.width,canvas.height);gl.uniform1i(mode,id)
    }
    gl.uniform1f(timer,t);gl.drawArrays(gl.TRIANGLES,0,3)
   }
 }catch(e){console.warn('Arcade shader',e)}
 let last=-1,lastMode;
 return {
   resize(id,width,height){
    const d=Math.min(1,1920/width,1350/height);
    canvas.width=Math.floor(width*d);canvas.height=Math.floor(height*d);
    const plate=landscape(id,canvas.width,canvas.height);
    if(render)render(0,plate,['fish','bow','slice'].indexOf(id));
    else{canvas.hidden=true;canvas.parentElement.style.background='center / cover url('+plate.toDataURL()+')'}
    last=-1;lastMode=id;
   },
   draw(t){if(render&&(t<last||t-last>=(lastMode==='slice'?1/61:1/33))){last=t;render(t)}}
 }
}

