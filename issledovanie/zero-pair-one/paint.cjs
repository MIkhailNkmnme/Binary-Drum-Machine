// Цвет на матрицах Маятника. Для снимка владельца сравниваем четыре комбинации двух правил пустоты.
'use strict';
const {W,H,area,move,run,read,write,png,scene,sha}=require('./calculate.cjs');
const window={MayatnikCellArea:require('../../mayatnik/mayatnik-cell-area.js')};
new Function('window',read('../../mayatnik/mayatnik-rhomb-pattern-colors.js'))(window);
const P=window.MayatnikRhombPatternColors;
const s=scene.settings;
function paint(bits,id,mode=s.patternArea) {
  const painter=P.create(W,H);
  const marks=painter.update(bits,mode,0,null,P.rowAxes(bits,W,0,H,s.patternAxisMask));
  const marked=i=>P.areaMarked(marks,i,i%W,W,W);
  const neighbours=painter.unpaintedNeighbours(bits,mode,0,(x,y)=>marked(y*W+x));
  const palette=['#0a2e3c',...s.bitPalette,...s.patternPalette,s.adjacentFillColor].map(h=>h.slice(1));
  const pixels=new Uint8Array(area),tones=[0,0,0,0,0,0];
  let one=0,zero=0;
  for(let i=0;i<area;i++){
    const v=bits[i];
    if(v===1)one++;
    if(v===0)zero++;
    pixels[i]=v<0?0:marked(i)?3+v:neighbours.has(i)?5:v+1;
    tones[pixels[i]]++;
  }
  png('frames/'+id+'.png',W,H,palette,(x,y)=>pixels[y*W+x]);
  return {id,one,zero,empty:area-one-zero,tones,sha:sha(bits)};
}
const variants=[['plain',false,false,false],['void',false,true,false],['erase',true,false,false],
  ['both',true,true,false],['new',false,true,true]];
const restored={...scene,frame:160,settings:{...s,patternArea:'sides',zeroPairEmpty:true,zeroPairOne:false}};
write('scene160.json',JSON.stringify(restored));
const result=[];
let ref;
for(const [id,zeroPairEmpty,zeroVoidEmpty,zeroPairOne] of variants) {
  const model=run({...s,zeroPairEmpty,zeroVoidEmpty,zeroPairOne});
  const branches=[1,-1].map(direction=>({column:(W-1)/2,direction}));
  for(let t=1;t<=scene.frame;t++){
    const branch=branches[(t-1)&1];
    move(branch,t-1);
    model.advance(branch.column,t);
    if(t===160){
      const record=paint(model.bits,id+160,'sides');
      if(id==='both') result.push(paint(model.bits,'corners160'));
      ref??=model.bits.slice();
      let changedOnes=0,changedEmpty=0;
      for(let i=0;i<area;i++) if(ref[i]!==model.bits[i]){
        if(ref[i]===1||model.bits[i]===1)changedOnes++;else changedEmpty++;
      }
      result.push({...record,changedOnes,changedEmpty});
      if(id!=='void' && id!=='new') break;
    }
  }
  if(id==='void'||id==='new') result.push(paint(model.bits,id+scene.frame));
}
write('paint.json',JSON.stringify(result,null,2)+'\n');
console.table(result.map(({sha,tones,...r})=>({...r,tones:String(tones)})));
