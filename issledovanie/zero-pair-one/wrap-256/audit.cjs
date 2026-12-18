// node audit.cjs <каталог с результатами cycle.cpp>
'use strict';
const fs=require('node:fs'), path=require('node:path');
const {read,write,png,sha}=require('../calculate.cjs');
const scene=require('./scene.json'),s=scene.settings;
const W=1023,H=255,d=128;
const src=read('../../mayatnik/mayatnik-rhomb-pendulum.js');
function source(name){
  const a=src.indexOf('  function '+name+'(');
  if(a<0)throw Error(name);
  return src.slice(a,src.indexOf('\n  }',a)+4);
}
const M=new Function(read('../../mayatnik/mayatnik-core.js')+'\nreturn MAYATNIK;')();
const flow=require('../../../mayatnik/mayatnik-edge-flow.js');
const {draw,move}=new Function('MAYATNIK','options','MayatnikEdgeFlow',
  'let frame;\n'+['moveBranch','addBit','neighboringXor','drawLowerPass','drawPass','finishMiddleAndLower'].map(source).join('\n')+
  '\nreturn {draw:drawPass,move(b,t){frame=t;moveBranch(b,769,127,options.wrap)}};')(M,s,flow);
const a=M.field(W,H,'empty'),bits=a.val;
const branches=[1,-1].map(direction=>({column:511,direction}));
const distinct=new Map(),repeats=[],checks={},out=process.argv[2];
const frames=new Set([19228,19229,19769,20766,20767,41301,42839,44377]);
for(let t=1;t<=44377;t++){
  const b=branches[(t-1)&1];
  move(b,t-1);
  draw(a,d,b.column,b.column,s.buildMode,0,0,s,0);
  if(t===1)for(let i=0;i<bits.length;i++)if(!bits[i])bits[i]=-1;
  if(t>=19229 && t<20767){
    const h=sha(bits),match=distinct.get(h);
    if(!match)distinct.set(h,{t,bits:Buffer.from(bits)});
    else if(match.bits.equals(Buffer.from(bits.buffer,bits.byteOffset,bits.length)))repeats.push([match.t,t]);
    else throw Error('Коллизия');
  }
  if(!frames.has(t))continue;
  const raw=Buffer.from(bits.buffer,bits.byteOffset,bits.byteLength);
  if(!raw.equals(fs.readFileSync(path.join(out,'f'+t+'.bin'))))throw Error('Матрица '+t);
  checks[t]={column:b.column,sha256:sha(bits)};
  if(t===19229)write('wrap-256/start.bin',raw);
  if(t===42839){
    const window={MayatnikCellArea:require('../../../mayatnik/mayatnik-cell-area.js')};
    new Function('window',read('../../mayatnik/mayatnik-rhomb-pattern-colors.js'))(window);
    const P=window.MayatnikRhombPatternColors, painter=P.create(W,H);
    const area=painter.update(bits,s.patternArea,0,null,P.rowAxes(bits,W,0,H,s.patternAxisMask));
    const axis=painter.axisContactsAfterGaps(bits,0,s.patternArea);
    const palette=['#0a2e3c',...s.bitPalette,...s.patternPalette,s.patternAxisColor,s.patternFourthColor].map(h=>h.slice(1));
    png('wrap-256/frame.png',W,H,palette,(x,y)=>{
      const i=y*W+x,v=bits[i];
      return v<0?0:v+(axis.has(i)?5:P.areaMarked(area,i,x,W,W)?3:1);
    });
  }
}
const result={distinct:distinct.size,checks};
write('wrap-256/matrices.json',JSON.stringify(result,null,2)+'\n');
write('wrap-256/trace.csv',fs.readFileSync(path.join(out,'trace.csv')));
write('wrap-256/repeats.csv','first,again\n'+repeats.map(p=>p.join(',')).join('\n')+'\n');
console.log(repeats.slice(0,6),repeats.slice(-6),repeats.filter(p=>p.includes(19769)));
