// Троичные цифры координат отсчитываются от угла куба. Ноль и пустота различны.
const Menger=(()=>{
  function size(span){
    let side=3;
    while(side<span)side*=3;
    return side;
  }
  // Возвращает сторону вырезанного блока или 0 для материала.
  function hole(x,y,z,side){
    for(let d=side/3;d>=1;d/=3){
      if(Number(Math.floor(x/d)%3===1)+Number(Math.floor(y/d)%3===1)+Number(Math.floor(z/d)%3===1)>=2)return d;
    }
    return 0;
  }
  function classify(cells,side,only=false){
    const h=(side-1)/2,solid=new Uint8Array(cells.length/5),counts=[0,0];
    for(let i=0;i<cells.length;i+=5){
      if(!hole(cells[i]+h,cells[i+1]+h,cells[i+2]+h,side)){
        solid[i/5]=1;
        counts[cells[i+3]]++;
      }
    }
    const total=counts[0]+counts[1];
    if(!only)return {cells,solid,counts,total};
    const out=new Int16Array(total*5);
    for(let i=0,j=0;i<cells.length;i+=5)if(solid[i/5]){
      for(let k=0;k<5;k++)out[j++]=cells[i+k];
    }
    return {cells:out,solid:new Uint8Array(total).fill(1),counts,total};
  }

  // Первая поверхность губки по лучу. В пустоте переходим сразу к дальней
  // границе вырезанного блока. Все уровни до единичной клетки участвуют в поиске.
  // Поправка на погрешность пересечения грани применяется только к лучу камеры.
  function ray(x,y,z,a,b,c,side,hit){
    const tx=a===0?-Infinity:((a>0?0:side)-x)/a;
    const ty=b===0?-Infinity:((b>0?0:side)-y)/b;
    const tz=c===0?-Infinity:((c>0?0:side)-z)/c;
    let t=Math.max(tx,ty,tz),face=t===tx?0:t===ty?1:2;
    for(;;){
      const u=x+(t+1e-7)*a,v=y+(t+1e-7)*b,w=z+(t+1e-7)*c;
      if(u<0||u>=side||v<0||v>=side||w<0||w>=side)return false;
      const d=hole(u,v,w,side);
      if(!d){
        hit[0]=t;hit[1]=face;
        const f=face===0?v:u,g=face===2?v:w;
        hit[2]=Math.min(Math.abs(f-Math.round(f)),Math.abs(g-Math.round(g)));
        return true;
      }
      const dx=a===0?Infinity:((Math.floor(u/d)+Number(a>0))*d-x)/a;
      const dy=b===0?Infinity:((Math.floor(v/d)+Number(b>0))*d-y)/b;
      const dz=c===0?Infinity:((Math.floor(w/d)+Number(c>0))*d-z)/c;
      const next=Math.min(dx,dy,dz);
      if(next<=t)return false;
      t=next;face=t===dx?0:t===dy?1:2;
    }
  }
  function overlay(img,depths,axes,unit,side,alpha,panX=0,panY=0){
    if(!alpha)return;
    const {width,height,data}=img,[a,b,c]=axes,h=side/2,hit=[0,0,0];
    const dx=Math.ceil(unit*h*(Math.abs(a[0])+Math.abs(b[0])+Math.abs(c[0])));
    const dy=Math.ceil(unit*h*(Math.abs(a[1])+Math.abs(b[1])+Math.abs(c[1])));
    const startX=Math.max(0,Math.floor(width/2+panX-dx)),endX=Math.min(width,width/2+panX+dx);
    const startY=Math.max(0,Math.floor(height/2+panY-dy)),endY=Math.min(height,height/2+panY+dy);
    for(let j=startY;j<endY;j++){
      const v=(j+.5-height/2-panY)/unit;
      for(let i=startX;i<endX;i++){
        const u=(i+.5-width/2-panX)/unit,k=j*width+i;
        if(!ray(h+u*a[0]+v*a[1],h+u*b[0]+v*b[1],h+u*c[0]+v*c[1],a[2],b[2],c[2],side,hit))continue;
        if(hit[0]>=depths[k]-1e-6)continue;
        const edge=unit>=6&&hit[2]*unit<.6;
        const shade=(edge ? .52:1)*(hit[1]===0 ? .83:hit[1]===1 ? .6:1);
        const off=4*k,behind=data[off+3]!==0?1-alpha:0;
        data[off]=behind*data[off]+(behind?alpha:1)*177*shade;
        data[off+1]=behind*data[off+1]+(behind?alpha:1)*162*shade;
        data[off+2]=behind*data[off+2]+(behind?alpha:1)*252*shade;
        data[off+3]=255*(alpha+behind);
      }
    }
  }
  return {size,hole,classify,ray,overlay};
})();
if(typeof module!=='undefined')module.exports=Menger;
