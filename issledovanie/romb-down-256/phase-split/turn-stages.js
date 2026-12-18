// The middle column is a geometric illustration only. The final column
// samples the original bits with the same integer transform as the player.
(async function turnStages(){
  const $=id=>document.getElementById(id),side=511;
  const load=async src=>{
    const img=new Image();
    img.src=src;await img.decode();
    const c=document.createElement('canvas');c.width=c.height=side;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    return new Uint32Array(ctx.getImageData(0,0,side,side).data.buffer);
  };
  // center42 is exported from shot 42 with flips=9 and swap=1.
  const [shot,center]=await Promise.all([load('../n512/shots/romb-00042-f22229.png'),load('center42.png')]);
  const grid=phaseRings(side,15,4),{w,h,l,t,tiles}=grid;
  const before=$('gridBefore'),middle=$('gridTurn'),after=$('gridAfter'),pick=$('turnPick');
  const fmt=n=>n.toLocaleString('ru-RU');
  let angle=-45,selected=tiles[0];
  const examples=new Map();
  for(const tile of tiles)if(!examples.has(tile.path))examples.set(tile.path,tile);
  for(const tile of examples.values())pick.add(new Option(tile.path+' · '+tile.w+' × '+tile.h,tile.path));
  function paint(canvas){
    canvas.width=w;canvas.height=h;
    const pixels=grid.data;
    for(let i=0;i<pixels.length;i++)pixels[i]=shot[grid.index[i]];
    for(let j=0;j<side;j++)pixels.set(center.subarray(j*side,(j+1)*side),w*(j+t)+l);
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0);
  }
  function rotate(ctx,tile,x,y){
    const {w:a,h:b}=tile;
    ctx.save();
    ctx.beginPath();ctx.rect(x,y,a,b);ctx.clip();
    ctx.translate(x+a/2,y+b/2);ctx.rotate(angle*Math.PI/180);
    ctx.drawImage(before,tile.x,tile.y,a,b,-a/2,-b/2,a,b);
    ctx.restore();
  }
  function show(tile){
    selected=tile;pick.value=tile.path;
    const {x,y,w:a,h:b}=tile;
    for(const mark of document.querySelectorAll('#turnBoards i')){
      Object.assign(mark.style,{left:100*x/w+'%',top:100*y/h+'%',width:100*a/w+'%',height:100*b/h+'%'});
    }
    for(const [id,src] of [['partBefore',before],['partTurn',null],['partAfter',after]]){
      const c=$(id);c.width=c.height=768;
      const ctx=c.getContext('2d');
      ctx.imageSmoothingEnabled=false;
      const scale=768/Math.max(a,b);
      ctx.translate((768-a*scale)/2,(768-b*scale)/2);ctx.scale(scale,scale);
      if(src)ctx.drawImage(src,x,y,a,b,0,0,a,b);
      else rotate(ctx,tile,0,0);
    }
    let originals=0;
    for(let v=0;v<b;v++)for(let u=0;u<a;u++){
      if(shot[(tile.b+v*tile.step)*side+tile.a+u*tile.step])originals++;
    }
    $('turnCells').textContent='Фаза '+tile.path+' · Исходных клеток '+fmt(originals)+' · Копий '+fmt(a*b-originals)+' · Всего '+fmt(a*b)+' ('+a+' × '+b+')';
  }
  function turn(value){
    angle=value;
    $('turnLeft').setAttribute('aria-pressed',String(angle<0));
    $('turnRight').setAttribute('aria-pressed',String(angle>0));
    $('turnHeading').textContent='2 · Поворот '+(angle<0?'↺':'↻')+' 45°';
    middle.width=w;middle.height=h;
    const ctx=middle.getContext('2d');ctx.imageSmoothingEnabled=false;
    ctx.drawImage(before,l,t,side,side,l,t,side,side);
    for(const tile of tiles)rotate(ctx,tile,tile.x,tile.y);
    turnPhaseGrid(grid,side,angle);paint(after);
    show(selected);
  }
  $('turnLeft').onclick=()=>turn(-45);
  $('turnRight').onclick=()=>turn(45);
  pick.onchange=()=>show(examples.get(pick.value));
  for(const board of [before,middle,after])board.onclick=event=>{
    const rect=board.getBoundingClientRect(),x=(event.clientX-rect.left)*w/rect.width,y=(event.clientY-rect.top)*h/rect.height;
    const tile=tiles.find(p=>x>=p.x && x<p.x+p.w && y>=p.y && y<p.y+p.h);
    if(tile)show(tile);
  };
  paint(before);turn(-45);
  $('turnFallback').hidden=true;$('turnDemo').hidden=false;
})().catch(error=>console.error('Не удалось загрузить этапы поворота',error));
