'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createRequire} = require('node:module');

const [, , runtime, destination] = process.argv;
if (!runtime || !destination) throw Error('Usage: node diagnose.cjs RUNTIME OUTPUT_DIR');
const local = createRequire(path.resolve(runtime, 'package.json'));
const {JSDOM, VirtualConsole} = local('jsdom');
const {createCanvas, ImageData, Path2D} = local('@napi-rs/canvas');
const root = path.resolve(__dirname, '../../..');
const revision = 'cf8d307533794d992d7d602e960ed91fe7a37a03';

function source(file) {
  const result = spawnSync('git', ['show', revision + ':' + file], {
    cwd:root, encoding:'utf8', maxBuffer:16 * 1024 * 1024
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stderr || 'Missing pinned source ' + file);
  return result.stdout;
}

function moduleAt(file) {
  const module = {exports:{}};
  new Function('module', 'exports', 'require', source(file))(
    module, module.exports, createRequire(path.join(root, file)));
  return module.exports;
}

const html = source('mayatnik/romb.html');
const dom = new JSDOM(html, {
  url:'https://1001100.online/mayatnik/romb-2.html', virtualConsole:new VirtualConsole()
});
const {window} = dom, {document} = window;
document.documentElement.classList.add('romb-draft-two');
const backends = new WeakMap();
window.HTMLCanvasElement.prototype.getContext = function(kind) {
  if (kind !== '2d') return null;
  if (!backends.has(this)) backends.set(this, createCanvas(this.width, this.height));
  return backends.get(this).getContext('2d');
};

new Function('window', 'document', source('_js/zerkalius-watermark.js'))(window, document);
window.MayatnikCellArea = moduleAt('mayatnik/mayatnik-cell-area.js');
window.MayatnikFillPalette = moduleAt('mayatnik/mayatnik-fill-palette.js');
for (const name of ['rhomb-color-presets', 'rhomb-area-fill', 'rhomb-pattern-colors',
  'rhomb-corner-phases', 'rhomb-triangle-pair', 'rhomb-four-pendulums']) {
  new Function('window', source('mayatnik/mayatnik-' + name + '.js'))(window);
}

const cssColors = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
  ([, name, color]) => [name, color]));
const noop = () => {};
const scope = {
  window, document, ImageData, Path2D, URLSearchParams, URL,
  scene:JSON.parse(fs.readFileSync(path.join(__dirname, 'scene.json'), 'utf8')),
  MAYATNIK:moduleAt('mayatnik/mayatnik-core.js'), MayatnikEdgeFlow:moduleAt('mayatnik/mayatnik-edge-flow.js'),
  location:window.location, localStorage:window.localStorage, sessionStorage:window.sessionStorage,
  getComputedStyle:element => ({getPropertyValue:name => element.style.getPropertyValue(name) || cssColors[name] || ''}),
  devicePixelRatio:1, requestAnimationFrame:() => 0, cancelAnimationFrame:noop,
  addEventListener:noop, ResizeObserver:class { observe() {} disconnect() {} }, innerWidth:1600, innerHeight:900, scrollY:0
};
const engine = source('mayatnik/mayatnik-rhomb-pendulum.js');
const boundary = engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if (boundary < 0) throw Error('Pinned viewport boundary missing.');
const adapter = `
  {
    const noop = () => {};
    stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition =
      redraw = configureCycle = save = updateCheckpointBudget = noop;
    restore(scene.settings);
    reset({...scene, frame:0, routes:scene.routes.map(entries => new Map(entries))});
    checkpointLimit = 0;
    return {width:field.W, height:field.H, render(target) {
      while (frame < target) advanceFrame();
      if (frame !== target) throw Error('Unexpected frame ' + frame);
      return {width:field.W,height:field.H,values:field.val.slice(),frame,phaseOrigin:halfPhaseMode()?halfPhaseOrigin():null};
    }};
  }
`;

const searchSource=source('mayatnik/mayatnik-rhomb-sequence-search.js');
const searchBoundary=searchSource.indexOf('  if (typeof document === "undefined")');
const search=new Function('MayatnikVariants','MayatnikLargeSearch','ZZ_INITIAL_ROWS',
  'return (\n'+searchSource.slice(0,searchBoundary)+'return search;})());')(
    moduleAt('mayatnik/mayatnik-variants.js'),moduleAt('mayatnik/mayatnik-large-search.js'),[]);
const model=new Function(...Object.keys(scope),
  'return (\n'+engine.slice(0,boundary)+adapter+'\n})());')(...Object.values(scope));
const settings=scope.scene.settings.sequenceSearch;
const crypto=require('node:crypto');
const cumulative=new Map(), targetFrames=[], row8Frames=[], denseFrames=[], allReports=[], naiveFrames=[];
for(let frame=1;frame<=348;frame++) {
  const snapshot=model.render(frame);
  const payload={...snapshot,settings,skip:[],includeUnmasked:settings.unmasked,phaseOrigin:snapshot.phaseOrigin};
  const result=search(payload);
  const history=search({...payload,skip:[...cumulative.keys()]}).found;
  for(const hit of history)if(!cumulative.has(hit.i))cumulative.set(hit.i,{frame,...hit});
  const row8=search({...payload,onlyRow:7}).found;
  // Independent direct scan: both chessboard parities permit every starting
  // column, with stride 2 and no crossing row boundaries or absent cells.
  // Positional masks retain at most ceil(ceil(16/2)/2)=4 bits per line,
  // therefore neither mask can fit this seven-bit query in this geometry.
  const query=settings.rows[7].slice(1),naive=[];
  for(let r=0;r<snapshot.height;r++)for(let c=0;c+2*(query.length-1)<snapshot.width;c++) {
    const cells=Array.from({length:query.length},(_,i)=>r*snapshot.width+c+2*i);
    if(cells.every((cell,i)=>snapshot.values[cell]===Number(query[i])))naive.push({row:r+1,columns:cells.map(cell=>cell%snapshot.width+1),cells,text:query});
  }
  if(Boolean(naive.length)!==Boolean(row8.length))throw Error('Independent direct scan mismatch frame '+frame);
  for(const hit of row8) {
    const cells=hit.cells||Array.from({length:hit.n},(_,i)=>hit.start+i*hit.step);
    if(!naive.some(candidate=>candidate.cells.length===cells.length&&cells.every((cell,i)=>cell===candidate.cells[i])))throw Error('Independent coordinate mismatch frame '+frame);
  }
  if(naive.length)naiveFrames.push({frame,hits:naive});
  const dense=search({...payload,settings:{...settings,dense:true},onlyRow:7}).found;
  if(row8.length)row8Frames.push({frame,hits:row8});
  if(dense.length)denseFrames.push({frame,hits:dense});
  allReports.push({frame,found:result.found,bitsSha256:crypto.createHash('sha256').update(snapshot.values).digest('hex')});
  if([1,28,72,216,337,348].includes(frame)) {
    const rows=Array.from({length:snapshot.height},(_,r)=>Array.from(snapshot.values.slice(r*snapshot.width,(r+1)*snapshot.width),bit=>bit<0?'.':String(bit)).join(''));
    const lattices=rows.map((row,r)=>({row:r+1,raw:row,even:row.split('').filter((_,c)=>c%2===0).join(''),odd:row.split('').filter((_,c)=>c%2===1).join('')}));
    targetFrames.push({frame,width:snapshot.width,height:snapshot.height,phaseOrigin:snapshot.phaseOrigin,rows,lattices,found:result.found,row8,naive,dense});
  }
}
fs.mkdirSync(destination,{recursive:true});
const report={revision,engineSha256:crypto.createHash('sha256').update(engine).digest('hex'),sceneSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'scene.json'))).digest('hex'),
  settings,sourceRow8:settings.rows[7],effectiveQuery:settings.rows[7].slice(1),independentDirectScanMatchesAll348Frames:true,
  cumulative:[...cumulative].map(([i,hit])=>({sourceRow:i+1,...hit})),row8Frames,naiveFrames,denseFrames,targetFrames};
report.sourceFiles=['mayatnik/mayatnik-rhomb-pendulum.js','mayatnik/mayatnik-rhomb-sequence-search.js','mayatnik/mayatnik-large-search.js','mayatnik/mayatnik-variants.js'].map(file=>{
  const text=source(file);
  return {file,sha256:crypto.createHash('sha256').update(text).digest('hex'),importantLines:text.split('\n').flatMap((line,i)=>/function (advanceFrame|waitsForFrames|start|queue|descriptors|compactLine)\(|const query = settings.skipFirstBit|latticeStride: settings.dense/.test(line)?[{line:i+1,text:line.trim()}]:[])};
});
fs.writeFileSync(path.join(destination,'diagnosis.json'),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(path.join(destination,'all-frame-search.json'),JSON.stringify(allReports,null,2)+'\n');
fs.writeFileSync(path.join(destination,'fields.txt'),targetFrames.map(item=>'frame '+item.frame+' | columns 1234567890123456\n'+item.rows.map((row,i)=>String(i+1)+': '+row).join('\n')).join('\n\n')+'\n');
console.log(JSON.stringify({...report,settings:undefined,targetFrames:undefined,row8Frames:row8Frames.slice(0,5),denseFrames:denseFrames.slice(0,3)}));
dom.window.close();


