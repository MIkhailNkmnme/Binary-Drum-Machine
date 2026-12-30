// Черновик кадра «Букварь Битполя». node frame.cjs [номер кадра]
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const Layout=require('../spiral-layout.js'),Axis=require('../spiral-axis.js'),{squarePath}=require('../spiral-sources.js');
const {drawLens,targets}=require('./lens.js');
process.chdir(__dirname);
const mobile=process.env.BUKVAR_MOBILE==='1';
const W=mobile?1080:3840,H=mobile?1920:2160,step=Number(process.argv[2]??3666);
const code=fs.readFileSync('../spiral.js','utf8');
const section=(a,b)=>code.slice(code.indexOf(a),code.indexOf(b,code.indexOf(a)));
const unfold=vm.runInNewContext('('+section(' function unfold(',' const {extend,sierpinski')+')');
const bits=unfold(512).join(''),count=bits.length;
assert.equal(count,131841);
assert.ok(Number.isInteger(step)&&step>=0&&step<count);
const layout=Layout.plan(count,true),{side}=layout;
assert.equal(side,363);
const levels=[16,512,1024];
const levelBox=vm.runInNewContext(section(' function offset(r,n)',' function mountTiles(')+';levelBox',{side,levels});
const positions=squarePath(side),reflect=Axis.map(side,'diag');
const slots=new Int32Array(side*side);
for(let i=0;i<positions.length;i++)slots[positions[i]]=layout.visit(i);
const colors=['#0b1721','#2b2a2a','#62d4ff','#212020','#ff8fb6','#1d1d1d','#cbb1ff'];
const movie=process.env.BUKVAR_MAP;
const cells=movie?new Int32Array(side*side*14):null;
const ids=new Uint8Array(W*H),seen=new Uint8Array(W*H);
function render(scale,mark){
 ids.fill(0);seen.fill(0);
 for(let i=1;i<=4;i++){
  const box=levelBox(i,1920,1080),left=i%2===1,top=i<=2;
  assert.deepEqual([box.cols,box.rows],[998,498]);
  for(const [layer,{nx,ny,positions:starts}] of box.blocks.entries()){
   const tiles=starts.map(([x,y],id)=>{
    const rx=id%nx,ry=Math.floor(id/nx);
    const w=Math.ceil((side-rx)/nx),h=Math.ceil((side-ry)/ny);
    // Keep the same 10 × 5 blocks, counted from the centre outwards.
    const col=Math.floor((left?box.cols-x-w:x)/100),row=Math.floor((top?box.rows-y-h:y)/100);
    return {rx,ry,x,y,w,h,col:mobile?row:col,row:mobile?col:row};
   });
   const groups=new Map();
   for(const tile of tiles){
    const key=tile.row*10+tile.col;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(tile);
   }
   assert.equal(groups.size,16);
   for(const group of groups.values()){
    // At 2:1 each tile has a 1px gutter. Only the outer margins vary.
    const pitch=mobile?96:192;
    for(const [axis,dim,block,centre,back] of [['x','w','col',W/2,left],['y','h','row',H/2,top]]){
     const sizes=new Map(group.map(t=>[t[axis],t[dim]]));
     const span=[...sizes.values()].reduce((n,v)=>n+v*scale,0);
     const gap=mobile&&span+sizes.size-1>pitch?0:1;
     const width=span+(sizes.size-1)*gap;
     if(scale===2||mobile)assert.ok(width<=pitch);
     let x=centre+(back?-group[0][block]-1:group[0][block])*pitch+Math.floor((pitch-width)/2);
     const origin=new Map();
     for(const coord of [...sizes.keys()].sort((a,b)=>a-b)){
      origin.set(coord,scale===1&&!mobile?centre-(back?(axis==='x'?box.cols:box.rows):0)+coord:x);
      x+=sizes.get(coord)*scale+gap;
     }
     for(const t of group)t[axis]=origin.get(t[axis]);
    }
   }
   let samples=0;
   for(const {x,y,w,h,rx,ry} of tiles)for(let r=0;r<h;r++)for(let c=0;c<w;c++){
    const k=(ry+r*ny)*side+rx+c*nx;
    const a=Number(bits[(slots[k]+step)%count]),b=Number(bits[(slots[reflect(k)]+count-step)%count]);
    const color=i===1?1+a:i===2?3+b:i===3?(a===b?0:a?2:4):5+(a^b);
    const at=(y+r*scale)*W+x+c*scale;
    if(movie){
     const m=k*14;
     cells[m]=slots[k];cells[m+1]=slots[reflect(k)];
     cells[m+2+(i-1)*3+layer]=at;
    }
    for(let v=0;v<scale;v++)for(let u=0;u<scale;u++){
     const p=at+v*W+u;
     assert.equal(seen[p],0);seen[p]=1;ids[p]=color;
    }
    samples++;
   }
   assert.equal(samples,side**2);
  }
 }
 if(movie){
  const fd=fs.openSync(movie,'w');
  const write=data=>fs.writeFileSync(fd,Buffer.from(data.buffer));
  write(Uint8Array.from(bits,Number));write(cells);
  write(Uint8Array.from(colors.flatMap(c=>[...Buffer.from(c.slice(1),'hex')])));
  const empty=createCanvas(W,H),guide=createCanvas(W,H),g=guide.getContext('2d');
  function marks(){
   const pixels=new Uint32Array(g.getImageData(0,0,W,H).data.buffer),lines=[];
   for(let j=0;j<pixels.length;j++)if(pixels[j])lines.push(j,pixels[j]);
   write(Uint32Array.from([lines.length/2,...lines]));
   g.clearRect(0,0,W,H);
  }
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  function label(text,y,size){
   g.font='bold '+size+'px "DejaVu Sans Mono"';
   if(mobile){const w=Math.ceil(g.measureText(text).width/2)+9;g.fillStyle="#0b1721e6";g.fillRect(W/2-w,y-18,w*2,36)}
   g.lineWidth=scale*4;g.strokeStyle='#0b1721e8';g.strokeText(text,W/2,y);
   g.fillStyle='#d5f2ffc9';g.fillText(text,W/2,y);
   marks();
  }
  const barW=480*scale,barH=54*scale;
  g.fillStyle='#07131de0';
  g.fillRect((W-barW)/2,H-(mobile?84:260),barW,barH);
  g.drawImage(mark,(W-barW)/2,H-(mobile?84:260),barW,barH);
  marks();
  for(const stage of ['Цельные спирали','16 фаз','512 фаз','1024 фазы'])label(stage,30*scale,20*scale);
  for(const point of targets(scale,mobile)){
   write(Int32Array.from(point));
   g.clearRect(0,0,W,H);drawLens(g,empty,point,scale);
   marks();
  }
  fs.closeSync(fd);return;
 }
 const base=createCanvas(W,H),ctx=base.getContext('2d'),image=ctx.createImageData(W,H);
 const palette=colors.map(hex=>[...Buffer.from(hex.slice(1),'hex'),255]);
 for(let i=0;i<ids.length;i++)image.data.set(palette[ids[i]],4*i);
 ctx.putImageData(image,0,0);
 const out=createCanvas(W,H),view=out.getContext('2d');
 view.drawImage(base,0,0);drawLens(view,base,targets(scale,mobile)[0],scale);
 const name='frame-'+step+'-'+scale+(mobile?'x-mobile.png':'x.png');
 fs.writeFileSync(name,out.toBuffer('image/png'));
 console.log(name,fs.statSync(name).size,seen.reduce((n,v)=>n+v,0),'pixels');
 return base.toBuffer('image/png');
}
if(movie){loadImage('mark.png').then(mark=>render(mobile?1:2,mark));return}
if(!mobile)render(1);
const normal=render(mobile?1:2);
const html=fs.readFileSync('preview.tpl','utf8').replaceAll('@WIDTH@',String(W)).replaceAll('@HEIGHT@',String(H)).replaceAll('@FRAME@',String(step)).replace('@SOURCE@',normal.toString('base64')).replace('@LENS@',fs.readFileSync('lens.js','utf8'));
fs.writeFileSync(mobile?'mobile.html':'index.html',html);
