'use strict';
// v0.002: separate frame numbers follow the target and actual markers.
// Focused investigation requested by the owner. Speed changes were cancelled:
// this checks source preservation and the new noninteractive actual marker.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const file = 'mayatnik/mayatnik-rhomb-pendulum.js';
const oldCommit = '136cde12';
const oldSource = execFileSync('git', ['show', oldCommit + ':' + file], {cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
const current = fs.readFileSync(path.join(root,file),'utf8');
const normalize = source => source.replace(/\r\n/g,'\n');
function sourceFunction(source,name) {
  source=normalize(source);
  const start=source.indexOf('  function '+name+'('),end=source.indexOf('\n  function ',start+10);
  if(start<0||end<0)throw Error('Missing function '+name);
  return source.slice(start,end);
}
const preserved=Object.fromEntries(['tick','seek','updateSpeed','stepCount'].map(name=>[name,sourceFunction(oldSource,name)===sourceFunction(current,name)]));
if(Object.values(preserved).some(value=>!value))throw Error('The owner asked to retain the original speed behavior.');
const source=normalize(current);
const createStart=source.indexOf('      const actualMarker = document.createElement("span");');
const createEnd=source.indexOf('      const ns =',createStart);
const drawStart=source.indexOf('      updateBrandFramePresentation = (x, actualX = x) => {');
const drawEnd=source.indexOf('      const positionBrandScrubber =',drawStart);
if([createStart,createEnd,drawStart,drawEnd].some(index=>index<0))throw Error('Missing marker implementation.');
const probe = new Function('sample', `
  const element=()=>({style:{},attributes:{},setAttribute(name,value){this.attributes[name]=value;}});
  const document={createElement:element},brandAnchor={append(){}},formatter={format:String};
  const frame=sample.frame,seekTarget=sample.target,marker=element();
  const frameControl={style:{setProperty(){}}},textMasks=[];
  const playBounds={left:90,right:126,bottom:60,height:36,trackTop:0,trackCenter:30};
  let updateBrandFramePresentation;
  ${source.slice(createStart,createEnd)}
  ${source.slice(drawStart,drawEnd)}
  updateBrandFramePresentation(sample.targetX,sample.actualX);
  return {id:actualMarker.id,hidden:actualMarker.hidden,pointerEvents:actualMarker.style.pointerEvents,
    ariaHidden:actualMarker.attributes['aria-hidden'],actualLeft:actualMarker.style.left,targetLeft:marker.style.left,
    actualTop:actualMarker.style.top,targetTop:marker.style.top,actualHeight:actualMarker.style.height,
    targetHeight:marker.style.height,targetFrame:{id:targetFrame.id,text:targetFrame.textContent,left:targetFrame.style.left,top:targetFrame.style.top},
    actualFrame:{id:actualFrame.id,text:actualFrame.textContent,left:actualFrame.style.left,top:actualFrame.style.top,hidden:actualFrame.hidden}};
`);
const samples=[
  {name:'lagging before target',frame:20,target:80,targetX:180,actualX:40,hidden:false},
  {name:'actual passes over play button',frame:50,target:80,targetX:180,actualX:108,hidden:false},
  {name:'target passes over play button',frame:20,target:50,targetX:108,actualX:40,hidden:false},
  {name:'close labels separated above their markers',frame:79,target:80,targetX:180,actualX:175,hidden:false,actualTop:'3px',targetTop:'21px'},
  {name:'caught up',frame:80,target:80,targetX:180,actualX:180,hidden:true},
  {name:'no seek',frame:80,target:null,targetX:180,actualX:180,hidden:true}
];
const cases=samples.map(sample=>{
  const actual=probe(sample);
  if(actual.hidden!==sample.hidden||actual.pointerEvents!=='none'||actual.ariaHidden!=='true'||
    actual.actualLeft!==(sample.actualX-1)+'px'||actual.targetLeft!==(sample.targetX-1)+'px'||
    actual.targetFrame.text!==String(sample.target??sample.frame)||actual.actualFrame.text!==String(sample.frame)||
    actual.targetFrame.left!==sample.targetX+'px'||actual.actualFrame.left!==sample.actualX+'px'||
    actual.actualFrame.hidden!==sample.hidden||
    (sample.actualTop&&actual.actualFrame.top!==sample.actualTop)||
    (sample.targetTop&&actual.targetFrame.top!==sample.targetTop))throw Error('Marker or label mismatch: '+sample.name);
  return {name:sample.name,...actual};
});
if(source.includes('romb-brand-current-frame'))throw Error('The central frame output must be removed.');
const results={version:'0.002',scope:'Focused source, marker and attached frame-number logic verification, no browser or general test suite',
  speedDecision:'Original maximum-speed scheduling retained at the owner\'s explicit request',oldCommit,preserved,
  sourceSha256:createHash('sha256').update(current).digest('hex'),cases,
  limitation:'Mock layout checks positions, visibility and pointer-events; CSS appearance and real browser FPS are not measured.'};
fs.writeFileSync(path.join(__dirname,'romb-max-playback-probe-results.json'),JSON.stringify(results,null,2)+'\n');
process.stdout.write(JSON.stringify({preserved,markerCases:cases.length,pointerEvents:'none'})+'\n');
