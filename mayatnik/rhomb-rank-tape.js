// The selection lives in projected cell coordinates. Each segment is sampled
// once from the original rank, before the palette or any motion is applied.
(() => {
  "use strict";
  function create({rail,button,pressed,read,stop,say,redraw,prepare,resetMotion}){
    const parts=[];
    const canvas=document.createElement("canvas"), buffer=canvas.getContext("2d");
    let view,area,picker,selected=0,offset=0,vertical=false,bitmap,output,words;
    const row=document.createElement("div");
    row.className="rank-commands rank-tape";
    rail.append(row);
    const draw=button("Область","Начертить прямоугольник на поле и взять первый слой",select);
    const append=button("+ В ленту","Присоединить выбранный слой к концу ленты",()=>add(false));
    const base=button("+ Фон","Наложить неподвижную копию выбранного слоя",()=>add(true));
    const next=button("Часть","Выбрать следующую часть или фон",()=>{
      selected=(selected+1)%parts.length;
      update();
    });
    const flip=button("Перевернуть","Повернуть выбранную часть на 180 градусов",()=>{
      const p=parts[selected];
      p.flip=!p.flip;update();
    });
    const hold=button("Неподвижно","Оставить часть на месте или вернуть в ленту",()=>{
      const p=parts[selected];
      p.still=!p.still;offset=0;update();
    });
    const remove=button("Убрать часть","Убрать выбранную часть",()=>{
      parts.splice(selected,1);
      if (!parts.length) return clear();
      selected=Math.min(selected,parts.length-1);offset=0;update();
    });
    const erase=button("Снять рамку","Убрать область и все её части",clear);
    const edit=document.createElement("div");
    edit.className="rank-commands";
    edit.append(next,flip,hold,remove,erase);
    row.append(draw,append,base);
    row.append(edit);
    function update(){
      const p=parts[selected];
      pressed(draw,!!picker || !!area);
      append.hidden=base.hidden=edit.hidden=!area;
      if (p) {
        next.textContent="Часть "+(selected+1)+"/"+parts.length;
        next.title=parts.map((item,i)=>(i+1)+". "+item.name+(item.still?" · фон":"")+(item.flip?" · 180°":"")).join("\n");
        pressed(hold,p.still);pressed(flip,p.flip);
        say((selected+1)+"/"+parts.length+" · "+p.name+" · "+(p.still?"фон":"лента")+(p.flip?" · 180°":"")+" · "+area.w+" × "+area.h);
      }
      redraw();
    }
    function cancel(){
      picker?.remove();picker=null;
      document.removeEventListener("keydown",esc,true);
      pressed(draw,!!area);
      say("");
    }
    function esc(e){
      if (e.key==="Escape") {e.preventDefault();e.stopImmediatePropagation();cancel();}
    }
    function clear(){
      cancel();area=null;selected=offset=0;parts.length=0;
      output=bitmap=words=null;
      canvas.width=canvas.height=1;
      resetMotion();update();
    }
    function select(){
      if (picker) return cancel();
      if (!view || !prepare()) return;
      const {box,point}=view;
      const left=Math.max(0,box.left),top=Math.max(0,box.top);
      const right=Math.min(innerWidth,box.right),bottom=Math.min(innerHeight,box.bottom);
      if (right<=left || bottom<=top) return say("Верните поле в центр");
      const surface=picker=document.createElement("div"), outline=document.createElement("div");
      surface.className="rank-region-picker";surface.append(outline);
      Object.assign(surface.style,{left:left+"px",top:top+"px",width:right-left+"px",height:bottom-top+"px"});
      document.body.append(surface);
      document.addEventListener("keydown",esc,true);
      pressed(draw,true);
      say("Выделите область мышью · Esc — отмена");
      let start;
      const pos=e=>({x:Math.max(left,Math.min(right,e.clientX)),y:Math.max(top,Math.min(bottom,e.clientY))});
      surface.onpointerdown=e=>{
        if (!e.isPrimary || e.button!==0) return;
        e.preventDefault();e.stopPropagation();
        surface.setPointerCapture(e.pointerId);start=pos(e);
      };
      surface.onpointermove=e=>{
        if (!start || !e.isPrimary) return;
        const end=pos(e);
        Object.assign(outline.style,{left:Math.min(start.x,end.x)-left+"px",top:Math.min(start.y,end.y)-top+"px",
          width:Math.abs(end.x-start.x)+"px",height:Math.abs(end.y-start.y)+"px"});
      };
      surface.onpointercancel=cancel;
      surface.onpointerup=e=>{
        if (!start || !e.isPrimary) return;
        e.preventDefault();e.stopPropagation();
        const a=point(start),b=point(pos(e));
        const x=Math.floor(Math.min(a.x,b.x)),y=Math.floor(Math.min(a.y,b.y));
        const w=Math.ceil(Math.max(a.x,b.x))-x,h=Math.ceil(Math.max(a.y,b.y))-y;
        cancel();
        if (w<2 || h<2 || w*h>8000000 || Math.max(w,h)>16384) return say("Измените размер области");
        add(false,{x,y,w,h});
      };
    }
    function add(still,box){
      if (!view || !prepare()) return;
      stop();
      const {source,part}=read();
      if (!part) return say("Сначала выберите слой");
      const {x,y,w,h}=box || area;
      if (!box && (parts.length+1)*w*h>24000000) return say("Уберите одну из частей");
      const {field:f,ox,oy,frame}=source;
      const held=part.frame!=null;
      const val=new Int8Array(w*h).fill(-1),ink=new Uint32Array(w*h),flags=new Uint8Array(w*h);
      let count=0;
      for(let v=0,k=0;v<h;v++) for(let u=0;u<w;u++,k++){
        const j=view.index(x+u,y+v);
        if (j<0) continue;
        if (held) {
          const col=j%f.W-ox-part.x,line=Math.floor(j/f.W)-oy-part.y;
          if (col<0 || line<0 || col>=part.w || line>=part.h) continue;
          const at=line*part.w+col;
          if (part.val[at]<0) continue;
          val[k]=part.val[at];ink[k]=part.ink[at];flags[k]=part.flags[at];
        } else {
          if (f.val[j]<0 || ((f.ink[j]>>>(part.depth-1))&1)!==part.side) continue;
          val[k]=f.val[j];ink[k]=f.ink[j];flags[k]=f.inkInput?.[j] || 0;
        }
        count++;
      }
      if (!count) return say("В области нет клеток этого слоя");
      if (box) {
        clear();area=box;
        canvas.width=w;canvas.height=h;
        bitmap=buffer.createImageData(w,h);
        words=new Uint32Array(bitmap.data.buffer);
        output={W:w,H:h,rankComposite:true,val:new Int8Array(w*h),ink:new Uint32Array(w*h),inkInput:new Uint32Array(w*h)};
      }
      const name=(part.side?"н":"ч")+part.depth+" · "+(part.frame ?? frame);
      parts.push({val,ink,flags,still,name,flip:false});
      selected=parts.length-1;
      update();
    }
    function advance(x,y){
      if (vertical!==!!y) {vertical=!!y;offset=0;}
      const count=parts.filter(p=>!p.still).length;
      if (!count) return 0;
      offset=(offset+x+y)%((vertical?area.h:area.w)*count);
      return offset;
    }
    function paint(camera,ctx,colour,xor){
      view=camera;
      if (!area || !view) return;
      const {x,y,w,h}=area;
      const belt=parts.filter(p=>!p.still),fixed=parts.filter(p=>p.still);
      const span=vertical?h:w,period=span*belt.length;
      const {val,ink,inkInput}=output;
      for(let v=0,k=0;v<h;v++) for(let u=0;u<w;u++,k++){
        let bit=-1,level=0,flag=0;
        if (period) {
          const at=((vertical?v:u)-offset+period)%period;
          const part=belt[Math.floor(at/span)],i=vertical?(at%span)*w+u:v*w+at%span;
          const j=part.flip?w*h-1-i:i;
          bit=part.val[j];level=part.ink[j];flag=part.flags[j];
        }
        for (const p of fixed) {
          const j=p.flip?w*h-1-k:k,b=p.val[j];
          if (b<0) continue;
          if (bit<0 || b>bit) {bit=b;level=p.ink[j];flag=p.flags[j];}
          else if (b && xor) {bit=0;level=flag=0;}
        }
        val[k]=bit;ink[k]=level;inkInput[k]=flag;
        words[k]=bit<0?0:colour(output,k);
      }
      buffer.putImageData(bitmap,0,0);
      const left=Math.round(camera.x+x*camera.scale),top=Math.round(camera.y+y*camera.scale);
      const width=Math.max(1,Math.round(camera.x+(x+w)*camera.scale)-left);
      const height=Math.max(1,Math.round(camera.y+(y+h)*camera.scale)-top);
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
      ctx.clearRect(left,top,width,height);
      ctx.drawImage(canvas,left,top,width,height);
      ctx.strokeStyle="#ffd073";ctx.lineWidth=1;
      ctx.strokeRect(left+.5,top+.5,width-1,height-1);
      ctx.restore();
    }
    append.hidden=base.hidden=edit.hidden=true;
    pressed(draw,false);
    function bitAt(u,v){
      if (!area || !output) return;
      const i=u-area.x,j=v-area.y;
      if (i>=0 && j>=0 && i<area.w && j<area.h) return output.val[j*area.w+i];
    }
    return {paint,bitAt,advance,clear,cancel,center(){offset=0;},get active(){return !!area;},
      get canMove(){return parts.some(p=>!p.still);}};
  }
  window.RhombRankTape={create};
})();
