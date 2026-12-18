// Запуск через build.cjs. Все размеры заданы в клетках.
'use strict';
module.exports=function square({bits,pixels,width,height,tiles,png,write}){
  const {R,mid,small,large,axes,original,reflect,sideAt}=require('./geometry.js')();
  function plane(n){
    return {n,rgba:new Uint32Array(n*n),val:new Int8Array(n*n).fill(-1)};
  }
  function put(plane,i,k){
    if(k<0)return;
    plane.rgba[i]=pixels[k];plane.val[i]=bits[k];
  }
  const layout=plane(small),strip=plane(small),symmetric=plane(small),delta=plane(small);
  const record={axes,tiles,source:0,common:0,diff:0,changed:0,zeroOne:0,retained:0,
    sourceMirrorBits:0,sourceMirrorColors:0,sideCounts:[0,0,0,0]};
  for(let y=0;y<small;y++)for(let x=0;x<small;x++){
    const i=y*small+x, k=original(x-mid+R,y), cross=original(y-mid+R,small-1-x);
    const dx=Math.abs(x-mid),dy=Math.abs(y-mid);
    put(layout,i,k);
    put(strip,i,reflect(x-mid+R,y));
    // Give each group of eight images a single sample. Prefer the
    // original when only one arm is present. Break ties along a diagonal.
    const u=Math.min(dx,dy),v=Math.max(dx,dy);
    let key=original(R+u,mid-v);
    if(key<0)key=original(R+v,mid-u);
    if(key<0)key=reflect(R+u,mid-v);
    put(symmetric,i,key);
    if(k<0)continue;
    record.source++;
    const other=original(x-mid+R,small-1-y);
    record.sourceMirrorBits+=bits[k]!==bits[other];
    record.sourceMirrorColors+=pixels[k]!==pixels[other];
    record.retained+=strip.val[i]===bits[k] && strip.rgba[i]===pixels[k];
    record.changed+=symmetric.val[i]!==bits[k];
    if(cross>=0){
      record.common++;
      const differs=bits[k]!==bits[cross],pair=differs&&bits[k]>=0&&bits[cross]>=0;
      record.diff+=differs;record.zeroOne+=pair;
      delta.rgba[i]=pair?0xff78c6ff:differs?0xffdcea75:0xff533621;
    }else delta.rgba[i]=0xff322210;
  }
  const ring=plane(large),outline=plane(large);
  // Four disjoint sectors of an even square. Give one diagonal to
  // each sector. The left chain has 127 rows above and 128 below.
  for(let y=0;y<large;y++)for(let x=0;x<large;x++){
    const {x:u,y:v,side}=sideAt(x,y);
    const i=y*large+x,k=original(u,v);
    put(ring,i,reflect(u,v));
    if(k>=0){put(outline,i,k);record.sideCounts[side]++;}
  }
  for(const [name,p] of Object.entries({layout,strip,symmetric,delta,outline,ring})){
    png(name,p.n,p.n,p.rgba);
    if(name==='delta')continue;
    const counts={one:0,zero:0,empty:0,quarterBits:0,quarterColor:0};
    for(let i=0;i<p.val.length;i++){
      const j=(i%p.n)*p.n+p.n-1-Math.floor(i/p.n);
      counts[p.val[i]===1?'one':p.val[i]===0?'zero':'empty']++;
      counts.quarterBits+=p.val[i]!==p.val[j];
      counts.quarterColor+=p.rgba[i]!==p.rgba[j];
    }
    record[name]=counts;
  }
  write('result.json',JSON.stringify(record,null,2)+'\n');
  console.log(record);
};
