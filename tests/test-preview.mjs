import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PreviewPose,RECOVER_MS} from '../ui/preview-pose.js';

// Measured PS Eye observations, including the original nulls. No image data.
const rows=JSON.parse(readFileSync(new URL('./preview-observations.json',import.meta.url)));
const preview=new PreviewPose();
let short=0,dim=0,held=0,last;
for(const [t,session,obs] of rows){
 const point=preview.update(t,0,session,true,obs);
 if(t>=23500 && t<=24031){
   assert.equal(point?.weight,1);
   assert.equal(point.opacity,1);
   assert.deepEqual(point,last);
   short++;
 }
 if(t===24062){
   assert.deepEqual(point,last); // first real observation after 562 ms
   assert.equal(preview.recovery.start,t);
 }
 if(t>24062 && t<24062+RECOVER_MS){
   assert.ok(point.u>last.u && point.u<preview.anchor.u);
 }
 if(t===24234){
   assert.equal(preview.recovery,null);
   assert.equal(point.u,preview.anchor.u);
 }
 if(t>=72968 && t<=77406){
   for(const key of ['weight','u','v','z'])assert.equal(point[key],last[key]);
   const drop=last.opacity-point.opacity;
   assert.ok(drop>=0 && drop<.31);
   if(drop>0)dim++;
   if(t>=73800){assert.equal(point.opacity,.4);held++}
 }
 last=point;
}
assert.ok(short>10 && dim>2 && held>2);

// A new real observation arrives at the end of the 4.47 s gap.
assert.equal(preview.recovery.start,77437);
assert.equal(last.opacity,.4);
const [stamp,session,frame]=rows.at(-1);
// Advance only the UI clock against that same optical timestamp.
for(const elapsed of [50,100,RECOVER_MS]){
 const point=preview.update(stamp+elapsed,0,session,true,frame);
 assert.equal(preview.at,stamp);
 assert.ok(point.opacity>last.opacity);
 last=point;
}
assert.equal(last.opacity,1);
assert.equal(preview.recovery,null);

// Explicitly disabling the camera must still return to centred IMU-only view.
const off=stamp+RECOVER_MS;
for(let t=off+25;t<=off+500;t+=25){
 const p=preview.update(t,0,rows.at(-1)[1],false,null);
 assert.ok(!p||p.opacity>=last.opacity);
 if(p)last=p;
}
assert.equal(preview.anchor,null);
const first=rows.find(r=>r[2]);
const isolated=new PreviewPose();
assert.equal(isolated.update(first[0],0,first[1],true,first[2]),null);
assert.equal(isolated.update(first[0],0,first[1],true,first[2]),null);
for(const [t,session,obs] of rows.slice(0,20))isolated.update(t,0,session,true,obs);
assert.ok(isolated.anchor);
assert.equal(isolated.update(rows[20][0],1,null,false,null),null);
assert.equal(isolated.anchor,null);
console.log('Preview · brief hold, dimmed anchor, reacquisition, explicit camera stop, duplicate frame and disconnect passed.');
