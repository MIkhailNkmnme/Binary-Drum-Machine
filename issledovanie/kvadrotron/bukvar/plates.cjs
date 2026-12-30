// Рисуем с теми же координатами, что и в Спирали. Порядок обхода входа
// и обратное чтение фаз проверяются независимо.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {squarePath}=require('../spiral-sources.js');
process.chdir(__dirname);
const side=363,n=side*side,step=3666;
const src=fs.readFileSync('../spiral.js','utf8');
const fragment=src.slice(src.indexOf(' function offset(r,n)'),src.indexOf(' function mountTiles('));
const boxFor=levels=>vm.runInNewContext(fragment+';levelBox',{side,levels});
const stream=Uint8Array.from({length:n},(_,k)=>{
 const row=Math.floor((Math.sqrt(8*k+1)-1)/2);
 return (k-row*(row+1)/2)%2;
});
const a=new Uint8Array(n),b=new Uint8Array(n);
squarePath(side).forEach((p,i)=>{
 a[p]=stream[(i+step)%n];
 b[(p%side)*side+Math.floor(p/side)]=stream[(i+n-step)%n];
});
const fields=[a.map(v=>1+v),b.map(v=>3+v),a.map((v,k)=>v===b[k]?0:v?2:4),a.map((v,k)=>5+(v^b[k]))];
const colors=['0b1721','2b2a2a','62d4ff','212020','ff8fb6','1d1d1d','cbb1ff'].map(c=>Buffer.from(c+'ff','hex'));
function plate(name,w,h,pixels,scale){
 const canvas=createCanvas(w*scale,h*scale),g=canvas.getContext('2d');
 const data=g.createImageData(canvas.width,canvas.height);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const rgba=colors[pixels[y*w+x]];
  for(let r=0;r<scale;r++)for(let c=0;c<scale;c++)data.data.set(rgba,4*((y*scale+r)*canvas.width+x*scale+c));
 }
 g.putImageData(data,0,0);
 fs.writeFileSync(name+'.png',canvas.toBuffer('image/png'));
}
const names=['a','b','ab','xor'];
for(const [i,field] of fields.entries())plate('window-'+names[i],side,side,field,4);
function compare(levels,W,H,name){
 const layout=boxFor(levels),{cols,rows}=layout(1,W,H);
 const w=(cols+8)*2,h=(rows+8)*2,image=new Uint8Array(w*h);
 const owners=new Int32Array(w*h).fill(-1);
 for(let i=0;i<4;i++){
  const box=layout(i+1,W,H),ox=4+i%2*(cols+8),oy=4+(i>>1)*(rows+8);
  for(const [index,{nx,ny,positions}] of box.blocks.entries()){
   assert.equal(nx*ny,levels[index]);assert.equal(positions.length,nx*ny);
   for(let y=0,k=0;y<side;y++)for(let x=0;x<side;x++,k++){
    const [left,top]=positions[y%ny*nx+x%nx];
    const p=(oy+top+Math.floor(y/ny))*w+ox+left+Math.floor(x/nx);
    assert.equal(owners[p],-1);
    owners[p]=k;image[p]=fields[i][k];
   }
   const inverse=new Uint8Array(n).fill(255);
   positions.forEach(([x,y],id)=>{
    const rx=id%nx,ry=Math.floor(id/nx);
    for(let r=0;r*ny+ry<side;r++)for(let c=0;c*nx+rx<side;c++){
     assert.ok(x+c<cols&&y+r<rows&&x>=0&&y>=0);
     const p=(oy+y+r)*w+ox+x+c,k=(ry+r*ny)*side+rx+c*nx;
     assert.equal(owners[p],k);assert.equal(inverse[k],255);inverse[k]=image[p];
    }
   });
   assert.deepEqual(inverse,fields[i]);
  }
 }
 console.log(levels.join(','),w,h,'OK',4*n*levels.length);
 if(name)plate(name,w,h,image,2);
}
const levels=[16,512,1024,2048];
for(const count of levels)compare([count],1,1,'phase-'+count);
compare(levels,1920,1080,'phase-all');
compare(levels,390,844);
