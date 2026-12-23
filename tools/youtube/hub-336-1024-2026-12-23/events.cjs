'use strict';
// Extract transitions under the 511 x 768 field, before colour and XOR.
global.window={};
require('../../../mayatnik/rhomb-four-triangles.js');
const {screenSampler,serpXY}=window.RhombFourTriangles;
const {scene}=require('./scene.json'), {tip,turns,motion}=scene.hubView.guide;
const {bit}=screenSampler({width:1920,height:1080,tip,turns,extend:true});
const prev=new Int8Array(511*768), events=[];
for(let k=-1;k*3<=1024;k++){
  const offset=motion.cuts[0]+Math.floor(scene.frame/3)-k;
  let i=0;
  const changes=[0,0,0,0];
  for(let y=-383;y<=384;y++) for(let x=-255;x<=255;x++){
    const next=serpXY(bit,960,539,x,y,offset);
    if(next>=0 && prev[i]>=0 && next!==prev[i]){
      changes[Math.floor(Math.abs(x)/64)]++;
    }
    prev[i++]=next;
  }
  if(k>=0)events.push({frame:k*3,offset,changes});
}
process.stdout.write(JSON.stringify(events));
