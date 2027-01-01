const video=document.querySelector('#showreel');
const chapters=Array.from(document.querySelectorAll('[data-at]'));
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let visible=false,auto=!motion.matches&&!navigator.connection?.saveData;
let media,request=0;

// Some static hosts answer byte ranges with 200 rather than 206.
// Use one seekable local Blob, only once the reel is requested.
function prepare(){
  if(!media)media=fetch(video.querySelector('source').src)
    .then(r=>{if(!r.ok)throw Error('Demo unavailable');return r.blob()})
    .then(blob=>{
      const loaded=new Promise((resolve,reject)=>{
        video.addEventListener('loadedmetadata',resolve,{once:true});
        video.addEventListener('error',reject,{once:true});
      });
      video.src=URL.createObjectURL(blob);
      video.load();
      return loaded;
    });
  return media;
}
async function play(at,manual=false){
  const token=++request;
  video.setAttribute('aria-busy','true');
  try{
    await prepare();
    if(token!==request||document.hidden||(!manual&&(!visible||!auto)))return;
    if(at!==undefined)video.currentTime=at;
    await video.play();
  }catch{auto=false}
  finally{if(token===request)video.removeAttribute('aria-busy')}
}
for(const button of chapters){
  button.onclick=()=>{
    auto=false;
    if(video.getBoundingClientRect().top<0)video.scrollIntoView({block:'nearest',behavior:motion.matches?'instant':'smooth'});
    play(Number(button.dataset.at),true);
  };
}
video.ontimeupdate=()=>{
  chapters.forEach((button,i)=>{
    const active=video.currentTime>=Number(button.dataset.at)&&video.currentTime<Number(chapters[i+1]?.dataset.at??Infinity);
    if(active)button.setAttribute('aria-current','true');
    else button.removeAttribute('aria-current');
  });
};
video.onpause=()=>{if(visible&&!document.hidden)auto=false};
video.onended=()=>{auto=false};
function update(){
  if(!visible||document.hidden)video.pause();
  else if(auto)play();
}
new IntersectionObserver(([entry])=>{
  visible=entry.intersectionRatio>=.46;update();
},{threshold:[0,.46]}).observe(video);
document.addEventListener('visibilitychange',update);
motion.onchange=()=>{if(motion.matches&&auto){auto=false;video.pause()}};
