// Fixed lattice for Binary Puzzle, N=512. The placement table is the rigid
// decomposition in issledovanie/binary-puzzle/slots.cjs (see data/slots.json).
(() => {
  "use strict";
  const W=1023,mid=511;
  // stride, source x/y, width, height, placement x/y, clockwise degrees.
  const pieces=[
    [1,256,0,511,256,256,0,0],
    [2,258,2,254,127,768,638,270],
    [2,257,0,255,128,1022,384,90],
    [2,256,1,256,128,894,256,90],
    [2,257,1,255,128,894,512,90],
    [4,260,4,126,63,448,896,0],
    [4,261,4,126,63,448,768,0],
    [4,262,4,126,63,573,893,180],
    [4,259,0,127,64,574,1022,180],
    [4,260,1,127,64,384,831,0],
    [4,261,5,126,63,320,768,0],
    [4,258,1,127,64,511,831,0],
    [4,259,1,127,64,510,958,180],
    [4,260,2,127,64,446,894,180],
    [4,257,2,128,64,638,958,180],
    [4,258,2,127,64,382,830,180],
    [4,259,2,127,64,766,830,180],
    [4,256,3,128,64,702,894,180],
    [4,257,3,128,64,575,767,0],
    [4,258,3,128,64,510,830,180],
    [4,259,3,127,64,637,830,180],
    [8,264,8,62,31,62,480,90],
    [8,265,8,62,31,126,480,90],
    [8,266,8,62,31,65,541,270],
    [8,267,8,62,31,126,416,90],
    [8,268,8,62,31,254,672,90],
    [8,269,8,62,31,254,543,90],
    [8,270,8,62,31,254,480,90],
    [8,263,0,63,32,0,542,270],
    [8,264,1,63,32,160,702,270],
    [8,265,9,62,31,193,541,270],
    [8,266,9,62,31,129,478,270],
    [8,267,9,62,31,129,541,270],
    [8,268,9,62,31,190,480,90],
    [8,269,9,62,31,129,605,270],
    [8,262,1,63,32,160,637,270],
    [8,263,1,63,32,32,510,270],
    [8,264,2,63,32,192,734,270],
    [8,265,2,63,32,224,702,270],
    [8,266,10,62,31,190,352,90],
    [8,267,10,62,31,254,352,90],
    [8,268,10,62,31,193,413,270],
    [8,261,2,63,32,223,575,90],
    [8,262,2,63,32,223,640,90],
    [8,263,2,63,32,96,638,270],
    [8,264,3,63,32,192,605,270],
    [8,265,3,63,32,224,573,270],
    [8,266,3,63,32,223,448,90],
    [8,267,11,62,31,254,288,90],
    [8,260,3,63,32,223,511,90],
    [8,261,3,63,32,191,416,90],
    [8,262,3,63,32,159,448,90],
    [8,263,3,63,32,96,573,270],
    [8,264,4,63,32,160,573,270],
    [8,265,4,63,32,160,510,270],
    [8,266,4,63,32,191,543,90],
    [8,259,4,64,32,32,574,270],
    [8,260,4,63,32,159,575,90],
    [8,261,4,63,32,128,414,270],
    [8,262,4,63,32,160,382,270],
    [8,263,4,63,32,95,448,90],
    [8,264,5,63,32,224,510,270],
    [8,265,5,63,32,224,445,270],
    [8,258,5,64,32,64,606,270],
    [8,259,5,64,32,127,543,90],
    [8,260,5,64,32,96,510,270],
    [8,261,5,63,32,223,320,90],
    [8,262,5,63,32,223,383,90],
    [8,263,5,63,32,95,511,90],
    [8,264,6,63,32,192,350,270],
    [8,257,6,64,32,128,670,270],
    [8,258,6,64,32,191,607,90],
    [8,259,6,64,32,224,766,270],
    [8,260,6,64,32,255,607,90],
    [8,261,6,64,32,192,670,270],
    [8,262,6,63,32,224,318,270],
    [8,263,6,63,32,64,478,270],
    [8,256,7,64,32,224,637,270],
    [8,257,7,64,32,159,384,90],
    [8,258,7,64,32,159,511,90],
    [8,259,7,64,32,160,446,270],
    [8,260,7,64,32,192,478,270],
    [8,261,7,64,32,255,415,90],
    [8,262,7,64,32,224,382,270],
    [8,263,7,63,32,96,446,270]
  ];
  const fits=(i,j)=>pieces[i][3]===pieces[j][3] && pieces[i][4]===pieces[j][4];
  const initial=()=>({view:"blue",slots:pieces.map((_,i)=>i),square:false,diagram:false,lines:false});
  // Before sorting by stripe direction, each tier occupies one entire side.
  // Convert the source rectangle's corner into the first occupied cell.
  function original(){
    const places22=pieces.map(([,,,w,h,l,t,d])=>{
      const q=d/90;
      return [l+cos[q]*(h-1),t+sin[q]*(h-1),q];
    });
    return {...initial(),square:true,places22};
  }
  // The two square modes have different footprints. Each stores its own
  // rigid placements. A placement is the first live cell and quarter turn.
  function bluePlaces(state){
    return (state.square?state.places22:state.places24) ??
      window.RhombBlueLayout.map(([k,q,s,r])=>state.square&&s!==undefined?[s,r]:[k,q]);
  }
  // Older links use [linear cell, turn]. A detached tip may be anywhere
  // on the desk, so store its two signed coordinates separately.
  const cos=[1,0,-1,0],sin=[0,1,0,-1];
  function blueTriangle(p,i){
    const [x,y,q]=p.length===2?[p[0]%W,Math.floor(p[0]/W),p[1]]:p;
    const [,,,w,h]=pieces[i],e=w-2*h+1,a=cos[q],b=sin[q];
    const point=(u,v)=>[x+a*u-b*v,y+b*u+a*v];
    const corners=[[0,0],[e,0],[1-h,h-1],[h-1+e,h-1]].map(([u,v])=>point(u,v));
    const xs=corners.map(t=>t[0]),ys=corners.map(t=>t[1]);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    // Inclusive cell intervals, including the second apex bit of an even width.
    function span(row){
      if(a){
        const v=a*(row-y);
        return [x-v-(a<0?e:0),x+v+(a>0?e:0)];
      }
      const u=b*(row-y),v=Math.max(-u,u-e);
      return b>0?[x-h+1,x-v]:[x+v,x+h-1];
    }
    function intersects(t){
      if(left>t.right||right<t.left)return false;
      for(let r=Math.max(top,t.top);r<=Math.min(bottom,t.bottom);r++){
        const [l1,r1]=span(r),[l2,r2]=t.span(r);
        if(l1<=r2&&l2<=r1)return true;
      }
      return false;
    }
    function contains([cx,cy]){
      const u=a*(cx-x)+b*(cy-y),v=a*(cy-y)-b*(cx-x);
      return v>=0&&v<h&&u>=-v&&u<=v+e;
    }
    return {x,y,q,w,h,left,top,right,bottom,span,intersects,contains,corners,
      center:point(e/2,(h-1)*2/3),area:h*(h+e)};
  }
  const cores=new Map();
  function blueCore(square){
    if(cores.has(square))return cores.get(square);
    const base=new Int32Array(W*W).fill(-1);
    for(let y=256;y<=766;y++)for(let x=256;x<=766;x++)base[y*W+x]=y*W+x;
    if(!square)window.RhombBlueLayout.forEach(([home,r,side,s],i)=>{
      if(side===undefined)return;
      const [,,,w,h]=pieces[i];
      for(let v=0;v<h;v++)for(let u=-v;u<=v+w-2*h+1;u++){
        const j=home+(cos[r]+W*sin[r])*u+(W*cos[r]-sin[r])*v;
        const k=side+(cos[s]+W*sin[s])*u+(W*cos[s]-sin[s])*v;
        base[j]=-1;
        base[k]=j;
      }
    });
    const rows=[];
    for(let y=0;y<W;y++){
      const intervals=rows[y]=[];
      for(let x=0;x<W;x++)if(base[y*W+x]>=0){
        const l=x;
        while(x+1<W&&base[y*W+x+1]>=0)x++;
        intervals.push([l,x]);
      }
    }
    function blocked(t){
      for(let r=Math.max(0,t.top);r<=Math.min(W-1,t.bottom);r++){
        if(!rows[r].length)continue;
        const [l,h]=t.span(r);
        if(rows[r].some(([a,b])=>l<=b&&h>=a))return true;
      }
      return false;
    }
    const core={base,blocked};
    cores.set(square,core);
    return core;
  }
  function validPlaces(places,square){
    if(!Array.isArray(places)||places.length!==pieces.length)return false;
    const shapes=[],core=blueCore(square);
    for(let i=0;i<pieces.length;i++){
      const p=places[i];
      if(!Array.isArray(p)||![2,3].includes(p.length)||!p.every(Number.isInteger))return false;
      if(p.length===2&&(p[0]<0||p[0]>=W*W))return false;
      if(p[p.length-1]<0||p[p.length-1]>3)return false;
      const t=blueTriangle(p,i);
      if(Math.abs(t.x)>32768||Math.abs(t.y)>32768||core.blocked(t)||shapes.some(t.intersects))return false;
      shapes.push(t);
    }
    return true;
  }
  function validateBlue(o){
    const a=o.slots,n=pieces.length;
    if(!window.RhombBlueLayout || !Array.isArray(a) || a.length!==n ||
      !a.every((id,i)=>Number.isInteger(id)&&id>=0&&id<2*n&&fits(i,id%n)) ||
      new Set(a.map(id=>id%n)).size!==n)return null;
    const state={view:"blue",slots:a.slice(),square:o.square===true,diagram:o.diagram===true,lines:o.lines===true};
    if(o.weave===true){
      if(!state.square||!window.RhombThreeSides)return null;
      state.weave=true;
      if(o.sideSwap===true)state.sideSwap=true;
      if(state.sideSwap&&(o.copies===1||o.copies===2))state.copies=o.copies;
    }
    for(const key of ["places22","places24"])if(o[key]!=null){
      if(!validPlaces(o[key],key==="places22"))return null;
      state[key]=o[key].map(pair=>pair.slice());
    }
    return state;
  }
  const valid=o=>o?.view==="puzzle" ? window.RhombPuzzle?.valid(o) || null : o?.view==="blue" ? validateBlue(o) : o && ["assembly","corners","source","fold"].includes(o.view) &&
    typeof o.order==="string" && /^[0123]{4}$/.test(o.order) && new Set(o.order).size===4 ?
    {view:o.view,order:o.order,lines:o.lines===true,lower:o.lower===true,diagram:o.diagram===true} : null;
  const turn=(x,y,n)=>{
    for(let k=0;k<(n&3);k++)[x,y]=[-y,x];
    return [x,y];
  };
  // Top stays fixed. Exchange the inner three quarters of the left and
  // bottom groups, then the bottom tip with the lower right piece 4-04.
  // The two right triangles 4-02 and 4-04 differ in position by (-128,+128).
  function lowerSlot(id,side,x,y) {
    if(side===3 && x>=128) return [3,0,0];
    if(side===2) return y<895 ? [1,0,0] : [3,-128,128];
    if(id===4) return [1,128,128];
    return [0,0,0];
  }
  // The two pieces above the lower base exchange exact cell lists with the
  // square. The unmodified input buffer supplies both sides of the exchange.
  function blueGrid(state,source,owner,place,extras=[]){
    source.set(blueCore(state.square).base);
    const shapes=bluePlaces(state).map(blueTriangle);
    const weave=state.weave?window.RhombThreeSides():null;
    if(weave&&state.sideSwap)weave.exchangeCenter(source,state.copies);
    for(const [i,t] of shapes.entries()){
      const code=state.slots[i],id=code%pieces.length,reflect=code>=pieces.length;
      const [f,x,y,w,h]=pieces[id],a=cos[t.q],b=sin[t.q];
      const l=t.x-(h-1)*a,top=t.y-(h-1)*b;
      place[i]=[l,top,90*t.q];
      // Only allocate a small auxiliary tile when crossing the original frame.
      // Its transparent cells inside the frame avoid double composition.
      let tile;
      if(t.left<0||t.top<0||t.right>=W||t.bottom>=W){
        const width=t.right-t.left+1,height=t.bottom-t.top+1,n=width*height;
        tile={at:[t.left,t.top],width,height,source:new Int32Array(n).fill(-1),
          words:new Uint32Array(n),freeCells:new Uint8Array(n)};
        extras.push(tile);
      }
      for(let v=0;v<h;v++){
        const pad=h-1-v;
        for(let u=pad;u<w-pad;u++){
          const col=l+a*u-b*v,row=top+b*u+a*v;
          const colInPiece=reflect?w-1-u:u;
          const k=weave&&(id!==0||state.copies)?weave.source(id,colInPiece-h+1,v,state.sideSwap,state.copies):(y+f*v)*W+x+f*colInPiece;
          if(col<0||row<0||col>=W||row>=W){
            tile.source[(row-t.top)*tile.width+col-t.left]=k;
          }else{
            source[row*W+col]=k;
            owner[row*W+col]=i+1;
          }
        }
      }
    }
    return shapes;
  }
  function make(state) {
    const {order,view,lines,diagram}=state;
    const source=new Int32Array(W*W).fill(-1),owner=new Uint8Array(W*W),seams=[],overlaps=new Map();
    const place=[],folded=view==="fold",tiled=view==="assembly"||view==="corners"||view==="blue";
    const extras=[];
    let bounds,shapes;
    if(view==="puzzle"){
      if(state.kind==="division"||state.kind==="lower")blueGrid(initial(),source,owner,place);
      bounds=window.RhombPuzzle.make(state,source,place);
    }else if(folded){
      const fold=x=>x<256?511-x:x>766?1533-x:x;
      for(let y=0;y<W;y++)for(let x=Math.abs(y-mid);x<W-Math.abs(y-mid);x++){
        if(x>=256&&x<=766&&y>=256&&y<=766)continue;
        const j=fold(y)*W+fold(x);
        if(source[j]>=0){
          if(!overlaps.has(j))overlaps.set(j,[source[j]]);
          overlaps.get(j).push(y*W+x);
        }
        source[j]=y*W+x;
      }
    }else if(view==="source"){
      for(let k=0;k<source.length;k++)source[k]=k;
    }else if(view==="blue"){
      shapes=blueGrid(state,source,owner,place,extras);
    }else{
      if(view==="assembly")for(let y=256;y<=766;y++)
        for(let x=256;x<=766;x++)source[y*W+x]=y*W+x;
      for(const [id,[f,sx,sy,w,h,l,t,degrees]] of pieces.entries()){
        const side=Math.log2(f);
        const [delta,tx,ty]=state.lower ? lowerSlot(id,side,l,t) :
          [(order.indexOf(String(side))-side+4)%4,0,0];
        const angle=(degrees/90+delta)%4,[dx,dy]=turn(l-mid,t-mid,delta);
        const base=(dy+mid+ty)*W+dx+mid+tx;
        place.push([dx+mid+tx,dy+mid+ty,angle*90]);
        const stepX=[1,W,-1,-W][angle],stepY=[W,-1,-W,1][angle];
        for(let v=0;v<h;v++){
          const inset=h-1-v;
          for(let u=inset;u<w-inset;u++){
            const j=base+v*stepY+u*stepX;
            source[j]=(sy+v*f)*W+sx+u*f;owner[j]=id+1;
          }
        }
      }
    }
    if(tiled && (lines || diagram))for(let k=0;k<owner.length;k++){
        const i=owner[k];
        if(i && (owner[k-1]!==i||owner[k+1]!==i||owner[k-W]!==i||owner[k+W]!==i))seams.push(k);
    }
    const edge=[0xffbed888,0xff72aaff,0xfff6aff1,0xffffbc86];
    // A schematic is display ink. It does not change a bit or fill a hole in the field.
    const scheme=diagram && tiled ? new Uint32Array(W*W) : null;
    if(scheme){
      const colors=[0xffab9170,0xff5dc0ff,0xfff79ab7,0xffbfdb4c];
      const byId=pieces.map(p=>colors[Math.log2(p[0])]);
      for(let k=0;k<owner.length;k++)if(owner[k])scheme[k]=byId[owner[k]-1];
      for(const k of seams)scheme[k]=0xff201509;
    }
    const words=new Uint32Array(W*W),freeCells=new Uint8Array(W*W);
    function apply(colors,cells,conflicts){
      for(let i=0;i<source.length;i++){
        const k=source[i];
        words[i]=k<0?0:scheme?.[i]||colors[k];
        if(cells)freeCells[i]=k<0?0:cells[k];
      }
      if(!scheme)for(const i of seams)if(words[i]||freeCells[i])words[i]=edge[Math.log2(pieces[owner[i]-1][0])];
      for(const [i,ids] of overlaps){
        const bad=conflicts?conflicts.has((Math.floor(i/W)-256)*511+(i%W-256)):
          ids.some(k=>(cells[k]&3)!==(cells[ids[0]]&3));
        if(words[i]||freeCells[i])words[i]=bad?0xff5977fa:0xffb6ef60;
      }
      for(const tile of extras)for(let j=0;j<tile.source.length;j++){
        const k=tile.source[j];
        if(k<0)continue;
        tile.words[j]=colors[k];
        if(cells)tile.freeCells[j]=cells[k];
      }
      return {words,freeCells};
    }
    return {apply,owner,place,tiled,folded,bounds,shapes,extras,words,sideSwap:state.sideSwap};
  }
  const copies=mode=>({...initial(),square:true,weave:true,sideSwap:true,copies:mode});
  window.RhombTipLayout={copies,make,valid,initial,original,fits,pieces,bluePlaces,blueTriangle,blueCore};
})();
