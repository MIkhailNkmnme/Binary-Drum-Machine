'use strict';
// Common compositor for the stills and the interactive page.
// 0 = left, 1 = top, 2 = right, 3 = bottom.
function createRings(data,colors,geometry){
  const {large,small,mid,R,original,sideAt}=geometry;
  const stride=255*637,blank=colors.findIndex(c=>c[1]<0);
  const zero=colors.findIndex(c=>c[1]===0);
  const bits=Int8Array.from(colors,c=>c[1]);
  const palette=Uint32Array.from(colors,c=>c[0]);
  const mappings=new Map();
  function mapping(n){
    if(mappings.has(n))return mappings.get(n);
    const src=[],dest=[[],[],[],[]];
    for(let y=0;y<637;y++)for(let x=0;x<255;x++){
      const k=original(x,y);
      if(k<0)continue;
      let u=n===large?x:x+mid-R,v=n===large?y+R:y;
      src.push(k);
      for(let s=0;s<4;s++){
        dest[s].push(v*n+u);
        [u,v]=[n-1-v,u];
      }
    }
    const map={from:Int32Array.from(src),to:dest.map(a=>Int32Array.from(a))};
    mappings.set(n,map);
    return map;
  }
  function sides(t,mode){
    if(mode==='one'||!t)return [t%4];
    const pair=Math.floor((t-1)/2);
    const side=((t%2?1:2)+(mode==='pair'?pair:0))%4;
    return [side,(side+2)%4];
  }
  function player(mode,n,blend){
    const {from,to}=mapping(n);
    const board=new Uint8Array(n*n).fill(blank),saved=new Map();
    let at=-1;
    function add(t){
      const offset=t*stride;
      for(const s of sides(t,mode)){
        const target=to[s];
        for(let i=0;i<from.length;i++){
          const value=data[offset+from[i]],bit=bits[value];
          if(bit<0)continue;
          const j=target[i];
          if(blend==='xor' && bits[board[j]]===1){
            if(bit===1)board[j]=zero;
          }else board[j]=value;
        }
      }
    }
    function seek(t){
      const cycle=mode==='one'?4:mode==='pair'?8:2;
      const start=blend==='turn' && t>0?1+cycle*Math.floor((t-1)/cycle):0;
      if(at>t||at<start){
        at=start-1;board.fill(blank);
        if(!start)for(let k=t-t%32;k>=0;k-=32){
          if(saved.has(k)){board.set(saved.get(k));at=k;break;}
        }
      }
      while(at<t){
        add(++at);
        if(blend!=='turn' && at%32===0 && !saved.has(at))saved.set(at,board.slice());
      }
      return board;
    }
    return {seek};
  }
  // Each diagonal seam contains 255 horizontal or vertical neighbour links.
  const seam=[];
  for(let y=R;y<=2*R;y++)for(let x=y;x<=y+1;x++){
    const p=sideAt(x,y);
    for(const [dx,dy] of [[1,0],[0,1]]){
      const q=sideAt(x+dx,y+dy);
      if(p.side===q.side)continue;
      const a=original(p.x,p.y),b=original(q.x,q.y);
      if(a>=0 && b>=0)seam.push(p.side===0?[a,b]:[b,a]);
    }
  }
  function contact(t){
    const m={total:seam.length,both:0,same:0,ones:0};
    if(!t)return m;
    for(const [a,b] of seam){
      const u=bits[data[(t-1)*stride+a]],v=bits[data[t*stride+b]];
      if(u<0||v<0)continue;
      m.both++;
      if(u===v){m.same++;if(u===1)m.ones++;}
    }
    return m;
  }
  // Four steps later the source has a copy on the same side in all modes.
  function across(t){
    let both=0,same=0;
    if(t>=4)for(const i of mapping(large).from){
      const u=bits[data[(t-4)*stride+i]],v=bits[data[t*stride+i]];
      if(u<0||v<0)continue;
      both++;same+=u===v;
    }
    return {both,same};
  }
  return {player,sides,contact,across,palette};
}
if(typeof module!=='undefined')module.exports=createRings;

