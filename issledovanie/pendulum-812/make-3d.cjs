'use strict';
// Автономный экспорт. Страница не загружает модули, шрифты и данные из сети.
const fs=require('node:fs'),path=require('node:path');
const {extract,original}=require('./build.cjs');
const read=filename=>fs.readFileSync(path.resolve(__dirname,filename),'utf8');
const app=filename=>read('../../mayatnik/'+filename);
const ink=app('rhomb-ink-lab.js');
const palette=ink.slice(ink.indexOf('  const levelPalette='),ink.indexOf('  function create()'));
const functions=['copyBit','addBit','neighboringXor','drawLowerPass','finishMiddleAndLower','drawPass','moveBranch','buildBottomTriangle'].map(extract).join('\n');
const settings=Object.fromEntries(['zeroPairEmpty','zeroVoidEmpty','zeroPairOne','singleMiddleRow','lowerPairXor','buildMode','vertexRoute','middleRowMode','reflectedLowerInverse','zeroBottomTip','lowerLeftTurn','triangleOnly'].map(k=>[k,original.settings[k]]));
const model=()=>[app('mayatnik-core.js'),app('mayatnik-edge-flow.js'),app('rhomb-bottom-fold.js'),palette,
 read('model-3d.js').replace('/* engine */',()=>functions).replace('/* scene */{}',()=>JSON.stringify(settings))].join('\n;\n');
module.exports={model};
if(require.main===module){
 const js=[model(),read('view-3d.js'),read('../../_js/hub-button-text.js')].join('\n;\n');
 const html=read('3d.src.html').replace('/* grozd */',()=>read('../../_js/grozd.css')).replace('/* player */',()=>js);
 const page=html.replace(/[ \t]+$/gm,'');
 fs.writeFileSync(path.resolve(__dirname,'3d.html'),page);
 fs.writeFileSync(path.resolve(__dirname,'../../3d.html'),page.replace('<html lang="ru">','<html lang="ru" data-standalone>'));
}
