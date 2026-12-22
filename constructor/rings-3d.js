'use strict';
const RingVolume=(()=>{
  function create(pick) {
    const canvas=$('volumeDisk'), ctx=canvas.getContext('2d'), size=canvas.width;
    const pointers=new Map();
    let scene, yaw, tilt, zoom, panX, panY, hits=[], dragged=false, origin, frame;
    function reset() {
      yaw=scene?.spiral ? .45 : -.55; tilt=scene?.spiral ? .50 : .36; zoom=1; panX=panY=0;
      request();
    }
    function request() {
      if (!frame && scene && !canvas.hidden) frame=requestAnimationFrame(draw);
    }
    function draw() {
      frame=0;
      if (canvas.hidden) return;
      const {rings,h,pos,edges,route,common,colors,gold}=scene;
      const square=scene.growth || $('volumeShape').value==='square', n=rings[h][pos];
      const cy=Math.cos(yaw),sy=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
      // t — доля периметра, начало у дальнего левого угла или на задней дуге.
      function world(k,t) {
        const height=(4-k)*1.75;
        if (!square) return [k*Math.sin(t*2*Math.PI),height,-k*Math.cos(t*2*Math.PI)];
        const u=4*(t-Math.floor(t)), side=Math.floor(u), q=2*(u-side)-1;
        return [k*[q,1,-q,-1][side],height,k*[-1,q,1,-q][side]];
      }
      function project([x,y,z]) {
        const a=x*cy-z*sy, b=x*sy+z*cy, depth=b*ct+y*st;
        const scale=38/(38-depth);
        return {x:a*scale,y:(b*st-y*ct)*scale,depth,scale};
      }
      const envelope=scene.spiral?scene.spiral.bounds().map(project):[project(world(0,0)),...Array.from({length:128},(_,i)=>project(world(8,i/128)))];
      const xs=envelope.map(p=>p.x),ys=envelope.map(p=>p.y);
      const loX=Math.min(...xs),hiX=Math.max(...xs),loY=Math.min(...ys),hiY=Math.max(...ys);
      const fit=size*.88/Math.max(hiX-loX,hiY-loY);
      function pixel(point) {
        const p=project(point);
        p.x=size/2+panX+(p.x-(hiX+loX)/2)*fit*zoom;
        p.y=size/2+panY+(p.y-(hiY+loY)/2)*fit*zoom;
        return p;
      }
      function line(points,color,width,opacity=1) {
        ctx.globalAlpha=opacity;
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
        for (const p of points) ctx.lineTo(p.x,p.y);
        ctx.stroke();
      }
      ctx.clearRect(0,0,size,size);
      ctx.lineJoin=ctx.lineCap='round';
      if (scene.spiral) {
        hits=scene.spiral.draw(ctx,pixel);
        return;
      }
      if (scene.growth) {
        hits=[];
        scene.growth.draw(ctx,pixel,world);
        return;
      }
      const points=[[]], nodes=[], active=[], labels=[];
      const marked=new Set(route.map(a=>a.k+'/'+a.v));
      for (let k=1;k<=8;k++) {
        const r=rings[k];
        points.push(r.map((v,i)=>{
          const p=pixel(world(k,(i+.5)/r.length));
          const chosen=k===h&&i===pos;
          const family=(k===h-1&&v===(n>>1))||(k===h+1&&(v>>1)===n);
          const side=k===h && ((i+1)%r.length===pos || (pos+1)%r.length===i);
          const phase=side?common(k,n,v):2;
          const tag=marked.has(k+'/'+v);
          const radius=Math.max(4,Math.min(18,fit*k*1.9/r.length))*p.scale*Math.sqrt(zoom);
          const entry={...p,k,i,v,chosen,family,side,phase,tag,radius};
          (chosen||family||side||tag?active:nodes).push(entry);
          return entry;
        }));
      }
      // Тонкие образующие связывают пустую вершину с контуром основания.
      for (let j=0;j<(square?4:8);j++)
        line([pixel(world(0,0)),pixel(world(8,j/(square?4:8)))],'#89bed9',2,.28);
      for (const edge of edges) {
        if (!edge.active) line([points[edge.k-1][edge.j],points[edge.k][edge.i]],'#79a7bc',1.6,.22);
      }
      for (let k=1;k<=8;k++) {
        const r=rings[k], count=r.length;
        for (let i=0;i<count;i++) {
          const next=(i+1)%count, phase=common(k,r[i],r[next]);
          const path=[points[k][i]];
          const pieces=Math.max(2,128/count);
          for (let j=1;j<pieces;j++) path.push(pixel(world(k,(i+.5+j/pieces)/count)));
          path.push(points[k][next]);
          const opacity=k===h?1:Math.max(.2,Math.min(.85,.5+path[0].depth/32));
          line(path,k===1?'#678598':colors[phase],k===h?6:2.8,opacity);
        }
      }
      hits=[];
      function drawNode(p) {
        const {x,y,k,i,v,chosen,family,side,tag,phase}=p;
        const important=chosen||family||side||tag;
        const r=important?Math.max(12,p.radius*1.25):p.radius;
        const fill=chosen||family?gold:side?colors[phase]:tag?'#edfaff':k===h?'#c0e6ff':'#71adcb';
        ctx.globalAlpha=important?1:Math.max(.35,Math.min(1,.76+p.depth/34));
        ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y+r*.72);ctx.lineTo(x-r,y+r*.72);ctx.closePath();
        ctx.fillStyle=fill;ctx.fill();ctx.lineWidth=chosen?4:1.5;ctx.strokeStyle=chosen?'white':'#03111a';ctx.stroke();
        ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y+r*.72);ctx.lineTo(x-r*.18,y+r*.72);
        ctx.fillStyle='#00112260';ctx.fill();
        if (tag) {
          ctx.strokeStyle='white';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r+6,0,Math.PI*2);ctx.stroke();
        }
        hits.push({x,y,k,i,r});
        if (chosen||family||tag) labels.push({x,y,r,fill,chosen,text:v.toString(2).padStart(k,'0')});
      }
      nodes.sort((a,b)=>a.depth-b.depth).forEach(drawNode);
      for (const e of edges) if (e.active)
        line([points[e.k-1][e.j],points[e.k][e.i]],gold,6);
      active.sort((a,b)=>Number(a.chosen)-Number(b.chosen)||a.depth-b.depth).forEach(drawNode);
      ctx.globalAlpha=1;ctx.textAlign='center';ctx.textBaseline='middle';
      const boxes=[];
      for (const l of labels.reverse()) {
        const {x,y,r,text,fill,chosen}=l;
        if (x<0||x>size||y<0||y>size) continue;
        ctx.font=chosen?'bold 32px monospace':'bold 26px monospace';
        const w=ctx.measureText(text).width+20;
        for (const dy of [-r-32,r+32,-r-79,r+79]) {
          const a=Math.min(size-w-2,Math.max(2,x-w/2)), b=y+dy-21;
          if (b<0||b+42>size||boxes.some(q=>q.x<a+w+3&&a<q.x+q.w+3&&Math.abs(q.y-b)<45)) continue;
          boxes.push({x:a,y:b,w});
          ctx.fillStyle='#03101dea';ctx.fillRect(a,b,w,42);
          ctx.fillStyle=fill;ctx.fillText(text,a+w/2,b+21);
          break;
        }
      }
    }
    function local(e) {
      const rect=canvas.getBoundingClientRect();
      return {x:(e.clientX-rect.left)*size/rect.width,y:(e.clientY-rect.top)*size/rect.height};
    }
    function magnify(factor,at) {
      const next=Math.max(.5,Math.min(6,zoom*factor));
      panX+=(at.x-size/2-panX)*(1-next/zoom);
      panY+=(at.y-size/2-panY)*(1-next/zoom);
      zoom=next;
      request();
    }
    canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015),local(e));};
    canvas.onpointerdown=e=>{
      if (e.button!==0 || pointers.size>=2) return;
      canvas.setPointerCapture(e.pointerId);
      const point=local(e);
      if (!pointers.size) {origin=point;dragged=false;} else dragged=true;
      pointers.set(e.pointerId,point);
    };
    canvas.onpointermove=e=>{
      const prev=pointers.get(e.pointerId);
      if (!prev) return;
      const p=local(e),dx=p.x-prev.x,dy=p.y-prev.y;
      const other=Array.from(pointers).find(([id])=>id!==e.pointerId)?.[1];
      if (!dragged && Math.hypot(p.x-origin.x,p.y-origin.y)<9) return;
      dragged=true;
      pointers.set(e.pointerId,p);
      if (other) {
        const before=Math.hypot(prev.x-other.x,prev.y-other.y);
        if (before>1) magnify(Math.hypot(p.x-other.x,p.y-other.y)/before,{x:(prev.x+other.x)/2,y:(prev.y+other.y)/2});
        panX+=dx/2;panY+=dy/2;
      } else if (e.shiftKey) {panX+=dx;panY+=dy;}
      else {
        yaw+=dx*.005;
        tilt=Math.max(-1.55,Math.min(1.55,tilt+dy*.003));
      }
      request();
    };
    canvas.onpointerup=e=>{
      if (!pointers.delete(e.pointerId)||dragged) return;
      const p=local(e);
      let nearest=null,best=Infinity;
      for (const node of hits) {
        const d=Math.hypot(node.x-p.x,node.y-p.y);
        if (d<=Math.max(19,node.r+5)&&d<=best) {best=d;nearest=node;}
      }
      if (nearest && scene.spiral) scene.spiral.choose(nearest.i);
      else if (nearest) pick(nearest.k,nearest.i);
    };
    canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
    $('volumeIn').onclick=()=>magnify(1.25,{x:720,y:720});
    $('volumeOut').onclick=()=>magnify(.8,{x:720,y:720});
    $('volumeFit').onclick=reset;
    $('volumeShape').onchange=reset;
    reset();
    return {update(data){
      const switchSpiral=!!scene?.spiral!==!!data.spiral;
      scene=data;
      if (switchSpiral) reset();
      else request();
    }};
  }
  return {create};
})();
