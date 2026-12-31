export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function aimed(q,ref){
 // Relative rotation in the studio's Y-up world. Treat the home direction as
 // halfway between upright and pointing into the screen.
 const [a,b,d,e]=q,[f,g,h,i]=ref;
 const w=a*f+b*g+d*h+e*i,x=b*f-a*g-d*i+e*h;
 const y=d*f-a*h-e*g+b*i,z=e*f-a*i-b*h+d*g;
 return [clamp(.5-1.18*w*(y+z),.035,.965),clamp(.5-1.72*w*x,.09,.91)]
}
export function project(uv,home){
 return [clamp(.5+(uv[0]-home[0])*1.72,.035,.965),clamp(.5+(uv[1]-home[1])*1.72,.09,.91)]
}
export function bowPoints(distance,radius){
 const zone=distance/radius;
 return zone>1?0:[100,80,60,40,20][Math.min(4,Math.floor(zone*5))]
}
export function edge(now,last,key){
 return !!last&&now.session===last.session&&(now.presses && last.presses ? now.presses[key]>last.presses[key] : !!now.buttons[key]&&!last.buttons[key])
}



