/* Один ряд имеет по N/2 клеток в самом широком месте. Координаты от нуля.
   Начальный центр (W-1)/2, диапазон X [0,W), Y [0,H). */
function pendulum128(mode) {
  const ordinary=mode==="pendulum",stamp=mode==="whole";
  const W=ordinary?255:131,H=ordinary?127:131,center=(W-1)/2;
  const bits=new Int8Array(W*H).fill(-1), ink=new Uint32Array(W*H);
  const path=[[0,0],[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1]];
  let at=0;
  function advance(){
    const t=Math.floor((at+1)/2)%256;
    const [dx,dy]=ordinary?[(at%2?-1:1)*(t<=64?t:t<=192?128-t:t-256),0]:path[at%8];
    const top=ordinary?0:2+dy, col=center+dx, a=top*W+col;
    if(stamp) { bits[a]=+(bits[a]!==1); ink[a]++; }
    else if(bits[a]<0) { bits[a]=1;ink[a]++; }
    // В первом ряду при обычном ходе вершина даёт единицу родителям.
    // В самом поле уже записанная вершина остаётся прежней.
    const apex=bits[a];
    bits[a]=1;
    for(let y=1;y<=126;y++){
      const radius=Math.min(y,126-y), row=(top+y)*W;
      for(let x=col-radius;x<=col+radius;x+=2) {
        const i=row+x,j=i-W;
        const k=(x-col+y)/2;
        const incoming=stamp ? +(y<64 && (k&y)===k) :
          ((x>0 && bits[j-1]===1)^(x+1<W && bits[j+1]===1));
        ink[i]+=incoming;
        bits[i]=(bits[i]===1)^incoming;
      }
      if(y===1)bits[a]=apex;
    }
    at++;
  }
  function levels(){
    const zero=[],one=[];
    let top=H,end=0,ones=0,known=0,max=0;
    for(let i=0;i<bits.length;i++)if(bits[i]>=0) {
      const b=bits[i], n=ink[i], row=(i-i%W)/W;
      const counts=b?one:zero;
      counts[n]=(counts[n]||0)+1;known++;max=Math.max(max,n);
      if(b){ones++;top=Math.min(top,row);end=Math.max(end,row+1);}
    }
    return {at,zero,one,ones,known,max,height:Math.max(0,end-top)};
  }
  return {advance,levels,W,H,bits,ink,get at(){return at}};
}

// Как в rhomb-ink-lab.js, стандартная палитра «Уровни 1», без ручных замен.
function levelColor(n) {
  if(n<9)return ['#000000','#ffffff','#f3b639','#3478ff','#ef5975','#3bd4bb','#ae80ff','#e8ec57','#ff8941'][n];
  return '#'+[0,8,4].map(offset=>{
    const k=(offset+(137*n)%360/30)%12;
    return Math.round(150-94*Math.max(-1,Math.min(k-3,9-k,1))).toString(16).padStart(2,'0');
  }).join('');
}
