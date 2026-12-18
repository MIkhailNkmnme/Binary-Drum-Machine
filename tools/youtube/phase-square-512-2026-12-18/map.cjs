// Use the same source and folding rules as the page, fixed at a single revision.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../..'),out=process.argv[2];
const rev='80f6e9c977964925f4d536356eebac19e1dace8b';
const read=name=>execFileSync('git',['show',rev+':issledovanie/romb-down-256/'+name],{cwd:root,encoding:'utf8'});
const fold=read('fold.js'),rings=read('phase-rings.js');
const get=(start,end)=>fold.slice(fold.indexOf(start),fold.indexOf(end,fold.indexOf(start)));
const plan=get('function plan()', 'if(extension?.tiles)');
const map=new Function(`
    const n=256,m=n-1,side=511,total=n*n+m*m,swapped=true,flips=9,eight=true,half=false,mode="fold-square";
    const refs=new Int32Array(side*side);
    ${get('function source(q,u,v)', 'function axes(')}
    ${plan}}
    plan();
    ${rings}
    const ring=phaseRings(side,15,4);
    const lookup=new Uint32Array(total);
    for(let k=0;k<2;k++)for(let v=0;v<n-k;v++)for(let u=0;u<n-k;u++){
        lookup[k*n*n+v*(n-k)+u]=(n-1+v-u)*side+u+v+k;
    }
    const square=refs.map(i=>lookup[i]);
    return {...ring,square};
`)();
const {w,h,l,t,tiles,index,square}=map;
console.log({w,h,l,t,tiles:tiles.length});
fs.writeFileSync(path.join(out,'map.i32'),Buffer.from(square.buffer));
fs.writeFileSync(path.join(out,'phase.u32'),Buffer.from(index.buffer));
fs.writeFileSync(path.join(out,'tiles.json'),JSON.stringify({w,h,l,t,tiles}));
