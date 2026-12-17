// Из корня проекта — node tools/bitfield-checks/cycle.cjs [--large]
const vm=require("vm"),fs=require("fs"),assert=require("assert").strict;
const c=vm.createContext({performance,postMessage:()=>{},onmessage:null});
const run=s=>vm.runInContext(s,c);
c.importScripts=(...files)=>files.forEach(f=>run(fs.readFileSync('constructor/'+f.split('?')[0],'utf8')));
c.importScripts('cycle.js');
c.key=rows=>rows.map(f=>Buffer.from(f.val.buffer).toString('base64')).join('-');
run(`function brute(p){
setup(p);const seen=new Map(), pics=[];
for(let t=1;t<6000;t++){
advance(false);
const clk=p.layers.map(l=>[l.path==='still'?0:Math.floor((t-1)/l.hold)%W,l.path==='still'?0:(t-1)%l.hold,l.growth?Math.min(l.phase?l.extra:H,t*l.growth):0]);
const k=key(fields)+JSON.stringify(clk);
pics.push(picture());
if(seen.has(k))return {start:seen.get(k),repeat:t,pics};seen.set(k,t);}
}`);
const base={seed:'1',flip:false,turn:0,mirror:false,visible:true,shift:0,rule:90,mode:'xor',hold:1,path:'pend',growth:0,phase:null,blend:'xor',extra:0};
for(const layers of [[base],[{...base,mode:'or',path:'still'}],[{...base,path:'left',hold:2,growth:1}],[{...base,seed:'1.1',mode:'and',hold:4,flip:true}],[base,{...base,mode:'or',path:'right',hold:2,visible:false}],[base,{...base,phase:{source:0,path:[0]},extra:5,growth:1,hold:4,x:0,y:0}]]) {
c.p={n:8,layers};const res=run('brute(p)');assert(res);const found=run('setup(p);findCycle()');assert.equal(found.start,res.start);assert.equal(found.repeat,res.repeat);
const hits=[];c.postMessage=e=>{if(e.stage==='hit')hits.push(e)};
run('findViews('+found.repeat+')');
for(const kind of ['horizontal','vertical','inverse']){
const match=run('matches');let want=false;
outer:for(let i=0;i<res.pics.length;i++)for(let j=0;j<i;j++)if(match(res.pics[j],res.pics[i],kind)){want=true;break outer;}
assert.equal(want,hits.some(h=>h.kind===kind));
}
console.log('OK',res.start,res.repeat,found.period,hits.length);
}
if(process.argv.includes('--large')) for(const n of [128,256]){c.p={n,layers:[base]};console.log('N',n,run('setup(p);findCycle()'))}
