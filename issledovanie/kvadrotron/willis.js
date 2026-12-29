(() => {
  'use strict';
  // West to east, north to south. x and z span [-112.5,112.5] feet.
  // Vertical origin at grade. Level f covers ((f-1)*pitch, f*pitch].
  const heights = [50,90,66, 108,108,90, 66,90,50];
  const colors = {50:'#f1ad68',66:'#6fdeb3',90:'#79befe',108:'#ceafff'};
  const side=75, half=side/2, pitch=1450/108;
  const tubes=heights.map((end,i)=>({i,end,x:(i%3-1)*side,z:(Math.floor(i/3)-1)*side}));
  const $=id=>document.getElementById(id);
  const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d');
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
  const topAngle=Math.PI/2;
  const params=new URLSearchParams(location.search);
  let floor=clamp(parseInt(params.get('floor'),10)||108,1,108), blocks=params.get('view')==='sections';
  let yaw=-.65, tilt=.34, zoom=1, dx=0, dy=0, spin=false, active=-1;
  let width,height,ratio;
  if(params.get('top')==='1'){yaw=0;tilt=topAngle}
  const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on));
  function control(parent,label,action){
    const b=document.createElement('button');
    b.type='button';
    const text=document.createElement('span');
    text.textContent=label;
    b.append(text);
    b.onclick=action;
    parent.append(b);
    return b;
  }
  // A section is occupied up to and including its last floor. Read NW first (MSB).
  const ends=[...new Set(heights)].sort((a,b)=>a-b);
  const cuts=ends.map((end,index)=>{
    const start=(ends[index-1]||0)+1;
    const bits=heights.map(h=>+(h>=end));
    const n=bits.reduce((sum,bit)=>sum+bit,0);
    const code=bits.join(''), decimal=parseInt(code,2), rows=end-start+1;
    const tr=$('bands').insertRow();
    tr.style.setProperty('--ink',colors[end]);
    for(const value of [start+'–'+end,code.match(/.../g).join(' '),decimal,rows*n,rows*(9-n)]){
      tr.insertCell().textContent=value;
    }
    const b=control($('cuts'),end+' эт. · '+n,()=>{active=-1;setFloor(end);fit()});
    b.className='gz-hx';
    b.style.setProperty('--ink',colors[end]);
    b.prepend(document.createElement('i'));
    b.title='До этажа '+end+' включительно';
    return {b,end,tr,bits,n,decimal};
  });
  const occupiedTo=f=>heights.reduce((sum,h)=>sum+Math.min(f,h),0);
  const occupied=occupiedTo(ends.at(-1));
  $('ones').textContent=occupied;
  $('zeros').textContent=heights.length*ends.at(-1)-occupied;
  const names=['Северо-запад','Север','Северо-восток','Запад','Центр','Восток','Юго-запад','Юг','Юго-восток'];
  const cells=tubes.map(({i,end})=>{
    const b=control($('grid'),end,()=>{
      active=active===i?-1:i;
      if(active!==-1&&floor>end)setFloor(end);
      update();
    });
    b.title=names[i]+' · до этажа '+end+' · выделить секцию';
    b.setAttribute('aria-label',b.title);
    b.style.setProperty('--ink',colors[end]);
    return b;
  });
  function update(){
    const band=cuts.find(c=>c.end>=floor);
    const {bits,n,decimal}=band;
    const filled=occupiedTo(floor);
    $('floor').textContent=floor+' / 108';
    $('height').value=floor;
    $('bits').textContent=bits.join('').match(/.../g).map(row=>row.split('').join(' ')).join('\n');
    $('count').textContent='Единиц '+n+' · Нулей '+(9-n);
    $('decimal').textContent=decimal;
    $('prefix').textContent=floor===1?'Этаж 1':'Этажи 1–'+floor;
    $('total').textContent='Единиц '+filled+' · Нулей '+(9*floor-filled);
    $('note').textContent=active===-1?'Число в клетке — последний этаж секции. Нажмите, чтобы выделить её.':
      names[active]+' · этажи 1–'+heights[active]+'. Повторное нажатие снимет выделение.';
    cells.forEach((b,i)=>{b.classList.toggle('absent',!bits[i]);pressed(b,i===active)});
    cuts.forEach(c=>{
      pressed(c.b,c===band);
      c.tr.classList.toggle('current',c===band);
    });
    pressed($('skin'),!blocks);pressed($('blocks'),blocks);
    pressed($('top'),tilt===topAngle);pressed($('orbit'),tilt!==topAngle);
    pressed($('spin'),spin);
    draw();
  }
  function setFloor(f){
    floor=f;
    if(heights[active]<floor)active=-1;
    update();
  }

  // Procedural curtain walls. Use the same window and vent pattern when cutting a tube.
  function facade(lit){
    const tile=document.createElement('canvas');
    const step=24;
    tile.width=150;tile.height=step*108;
    const c=tile.getContext('2d');
    c.fillStyle=lit?'#283849':'#0a111b';c.fillRect(0,0,tile.width,tile.height);
    for(let f=1;f<=108;f++){
      const y=(108-f)*step;
      const vent=(f>=29&&f<=32)||(f>=64&&f<=65)||(f>=88&&f<=89)||f>=104;
      if(vent){
        c.fillStyle='#060e16';c.fillRect(0,y,150,24);
        c.fillStyle=lit?'#344550':'#263341';
        for(let k=0;k<6;k++)c.fillRect(0,y+4*k,150,1);
        continue;
      }
      for(let j=0;j<5;j++){
        const t=(Math.sin(f*71.13+j*487.63)+1)/2;
        const glow=(f*47+j*19+Math.floor(f/7)*13+(lit?0:12))%83<6;
        const light=(lit?32:14)+f*.15+t*6+Math.sin(f*.23)*3;
        c.fillStyle=glow?'#f5c580':'hsl(207 31% '+light+'%)';
        c.fillRect(j*30+3,y+3,25,17);
        c.fillStyle=lit?'#aec2ce':'#536674';
        c.fillRect(j*30,y,1.5,24);
        c.fillStyle='#07111d';
        c.fillRect(j*30+15,y+3,1.2,17);
        c.fillRect(j*30,y+20,30,1);
      }
    }
    return tile;
  }
  const glass=[facade(false),facade(true)];
  function line(a,b,stroke,size=1){
    ctx.strokeStyle=stroke;ctx.lineWidth=size;
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
  }
  function polygon(points,fill,stroke){
    ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);ctx.closePath();
    ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.8;ctx.stroke()}
  }
  function draw(){
    if(!width||!height)return;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,width,height);
    const c=Math.cos(yaw),s=Math.sin(yaw),v=Math.sin(tilt),u=Math.cos(tilt);
    const depth=(x,z)=>s*x+c*z;
    const plan=tilt===topAngle;
    const antennas=floor===108&&!blocks&&!plan;
    const high=antennas?1729:floor*pitch;
    const topSpace=innerWidth<=860?76:30, bottomSpace=44;
    const span=3*side*(Math.abs(c)+Math.abs(s));
    const scale=zoom*Math.min((width-58)/span,(height-topSpace-bottomSpace)/(high*u+span*v));
    const cx=width/2+dx,cy=(height+topSpace-bottomSpace+high*u*scale)/2+dy;
    function project(x,z,h=0){return [cx+(x*c-z*s)*scale,cy+(depth(x,z)*v-h*u)*scale]}
    function square(x,z,h,d=half){
      return [[-d,-d],[d,-d],[d,d],[-d,d]].map(([a,b])=>project(x+a,z+b,h));
    }
    // A faint ground grid in the plane of the footprint.
    if(v>.02){
      for(let i=-8;i<=8;i++){
        const k=(i+.5)*side;
        line(project(k,-660),project(k,660),'#83bce41c');
        line(project(-660,k),project(660,k),'#83bce41c');
      }
      polygon(square(0,0,0,half*3),'#0b1928','#81c8e7');
    }
    function wall(t,a,b,h,lit){
      const p=project(...a,h),q=project(...b,h);
      const corners=[p,q,project(...b),project(...a)];
      if(blocks){
        polygon(corners,colors[t.end]);
        polygon(corners,lit?'#10213326':'#08132273','#dff4ff85');
        const interval=scale*pitch*u>3?1:10;
        for(let f=interval;f<Math.min(t.end,floor);f+=interval)
          line(project(...a,f*pitch),project(...b,f*pitch),'#09263d48',.65);
      }else{
        const img=glass[+lit],n=Math.min(t.end,floor)*24;
        ctx.save();
        ctx.transform((q[0]-p[0])/150,(q[1]-p[1])/150,0,h*u*scale/n,...p);
        ctx.drawImage(img,0,img.height-n,150,n,0,0,150,n);
        ctx.restore();
        line(p,corners[3],lit?'#a9c8de7a':'#0a1019',.8);
        line(q,corners[2],'#070e19',.7);
      }
    }
    function tube(t){
      const {x,z,end,i}=t,h=Math.min(end,floor)*pitch;
      const left=x-half,right=x+half,north=z-half,south=z+half;
      const xFace=s<0?left:right,zFace=c<0?north:south;
      if(u>1e-7){
        if(Math.abs(s)>1e-7)wall(t,[xFace,north],[xFace,south],h,true);
        if(Math.abs(c)>1e-7)wall(t,[left,zFace],[right,zFace],h,false);
      }
      if(v>.00001){
        const cut=floor<end, ink=colors[end];
        polygon(square(x,z,h),plan||blocks||cut?ink:'#8096a7','#142734');
        if(!plan&&!blocks&&!cut){
          polygon(square(x,z,h,half*.9),'#495f70','#b5c6ca');
          for(const off of [-15,15])polygon(square(x+off,z,h,8),'#233444','#879da8');
        }
        if((plan||blocks||cut)&&side*scale*v>20){
          ctx.fillStyle='#081724';ctx.font='bold '+Math.min(22,side*scale*v*.38)+'px monospace';
          ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(end,...project(x,z,h));
        }
      }
      if(active===i)polygon(square(x,z,h),'#fff4','#fff');
    }
    const ordered=tubes.slice().sort((a,b)=>depth(a.x,a.z)-depth(b.x,b.z));
    for(const t of ordered){
      ctx.globalAlpha=active<0||t.i===active?1:.13;
      if(!plan||t.end>=floor)tube(t);
    }
    ctx.globalAlpha=1;
    if(antennas){
      for(const [x,tip,i] of [[-75,1729,3],[0,1707,4]]){
        if(active!==-1&&active!==i)continue;
        const mast=(a,b,w,ink)=>line(project(x,0,a),project(x,0,b),ink,Math.max(.8,w*scale));
        mast(1450,tip,4,'#e4e9ed');
        mast(1450,1560,12,'#99abb9');
        mast(1450,1560,5,'#e5f2fb');
        mast(1560,tip-40,7,'#d2dee7');
        for(let y=1580;y<tip-10;y+=32)mast(y,y+10,6,'#ef765a');
        for(let y=1464;y<1560;y+=22)mast(y,y+5,17,'#617482');
        mast(tip-5,tip,5,'#ff6650');
      }
    }
    // Mark actual level transitions; heights follow the same model as the faces.
    if(tilt<1.22&&zoom<=1.3&&width>=360){
      ctx.font='600 12px monospace';ctx.textAlign='left';ctx.textBaseline='middle';
      const x=cx+span*scale/2+12;
      const levels=[...new Set([floor,...[90,66,50].filter(f=>f<floor)])];
      let prev=-Infinity;
      for(const f of levels){
        const y=project(0,0,f*pitch)[1];
        if(y-prev<19||x>width-60)continue;
        prev=y;
        line([x,y],[x+17,y],'#89aec4');
        ctx.fillStyle=colors[cuts.find(c=>c.end>=f).end];
        ctx.fillText(f,x+24,y);
      }
    }
  }

  function fit(){dx=dy=0;zoom=1;draw()}
  function preset(above){
    spin=false;yaw=above?0:-.65;tilt=above?topAngle:.34;
    fit();update();
  }
  $('orbit').onclick=()=>preset(false);
  $('top').onclick=()=>preset(true);
  function style(sections){
    blocks=sections;
    if(tilt===topAngle)preset(false);
    else update();
  }
  $('skin').onclick=()=>style(false);
  $('blocks').onclick=()=>style(true);
  $('fit').onclick=fit;
  $('reset').onclick=()=>{floor=108;active=-1;blocks=false;preset(false)};
  $('height').oninput=e=>setFloor(+e.target.value);
  let frame,last;
  function animate(now){
    if(!spin)return;
    yaw+=Math.min(.05,(now-last)/1000)*.38;
    last=now;draw();frame=requestAnimationFrame(animate);
  }
  $('spin').onclick=()=>{
    spin=!spin;cancelAnimationFrame(frame);update();
    if(spin){last=performance.now();frame=requestAnimationFrame(animate)}
  };
  let pointer=null;
  canvas.onpointerdown=e=>{
    if(pointer||e.button!==0)return;
    spin=false;update();
    canvas.setPointerCapture(e.pointerId);
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.shiftKey};
  };
  canvas.onlostpointercapture=()=>pointer=null;
  canvas.onpointermove=e=>{
    if(pointer?.id!==e.pointerId)return;
    const mx=e.clientX-pointer.x,my=e.clientY-pointer.y;
    if(pointer.pan){dx+=mx;dy+=my}
    else{yaw+=mx*.009;tilt=clamp(tilt+my*.007,0,topAngle)}
    pointer.x=e.clientX;pointer.y=e.clientY;update();
  };
  function magnify(factor,x=0,y=0){
    const next=clamp(zoom*factor,.35,16),r=next/zoom;
    dx=x+(dx-x)*r;
    dy=y+(dy-y)*r;
    zoom=next;draw();
  }
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    magnify(Math.exp(-e.deltaY*.0014),e.offsetX-width/2,e.offsetY-(height+(innerWidth<=860?76:30)-44)/2);
  },{passive:false});
  canvas.onkeydown=e=>{
    switch(e.key){
      case 'ArrowRight':yaw+=Math.PI/12;break;
      case 'ArrowLeft':yaw-=Math.PI/12;break;
      case 'ArrowDown':tilt=Math.max(0,tilt-Math.PI/12);break;
      case 'ArrowUp':tilt=Math.min(topAngle,tilt+Math.PI/12);break;
      case '+':case '=':magnify(1.2);break;
      case '-':magnify(1/1.2);break;
      case 'Escape':fit();break;
      default:return;
    }
    e.preventDefault();spin=false;update();
  };
  new ResizeObserver(()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;
    ratio=Math.min(3,Math.max(2,devicePixelRatio));
    canvas.width=width*ratio;canvas.height=height*ratio;
    draw();
  }).observe(canvas);
  update();
})();
