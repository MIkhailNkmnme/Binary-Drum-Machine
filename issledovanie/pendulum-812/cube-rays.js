// Integral sight lines in the local orthonormal basis of the unit cubes.
// The vectors point towards the eye, so larger dot products come first.
const CubeRays=(()=>{
 const angles=[ [0,60,90,120,180,240,270,300], [0,45,90,135,180,225,270,315] ];
 function views(flat){
   const side=flat?[[-1,-1,0],[-1,0,0],[-1,1,0],[0,1,0]]
                  :[[-1,-1,2],[-2,1,1],[-1,1,0],[-1,2,-1]];
   const reverse=v=>v.map(x=>-x);
   const top=flat?[0,0,-1]:[-1,-1,-1];
   const vectors=[...side,...side.map(reverse),top,reverse(top),
     flat?[1,1,-1]:[0,0,-1],[-1,0,0],[0,-1,0],reverse(top)];
   const labels=[...angles[+flat].map(deg=>deg+'°'),'Сверху','Снизу','I','II','III','IV'];
   return vectors.map((dir,i)=>({dir,label:labels[i]}));
 }
 function snapshot(growth,frame,flat){
   const points=[];
   for(let at=0;at<frame;at++)for(const cell of growth.rows[at]){
     const [,b,c,d]=cell.weights;
     points.push({cell,at:at+1,q:[b,c,flat?b+c+d:d]});
   }
   return {points,frame,flat,views:views(flat),stride:6*growth.n+1};
 }
 function lines(snapshot,index,summary=false){
   const {points,views,stride}=snapshot,dir=views[index].dir;
   // Every direction has a unit component. Intersect the line with the
   // corresponding coordinate plane. Both intercepts are exact integers.
   const i=dir.findIndex(v=>Math.abs(v)===1),j=(i+1)%3,k=(i+2)%3;
   const map=new Map();
   let odd=0;
   for(const point of points){
     const {q,cell}=point,t=q[i]*dir[i];
     const key=(q[j]-t*dir[j])*stride+q[k]-t*dir[k];
     if(summary){
       const parity=(map.get(key)||0)^cell.bit;
       map.set(key,parity);
       if(cell.bit)odd+=parity?1:-1;
     }else{
       let ray=map.get(key);
       if(!ray){
         ray={id:map.size,points:[],ones:0,parity:0};
         map.set(key,ray);
       }
       ray.points.push(point);
       ray.ones+=cell.bit;ray.parity^=cell.bit;
     }
   }
   if(summary)return {total:map.size,odd,even:map.size-odd};
   const depth=({q})=>q[i]*dir[i];
   const list=Array.from(map.values());
   for(const ray of list)if(ray.points.length>1)ray.points.sort((a,b)=>depth(b)-depth(a));
   return list;
 }
 function draw(ctx,{data,index,rays,screen,size,ox,oy,cw,ch,digits,paths,pick,only}){
   const {dir}=data.views[index],norm=Math.hypot(...dir);
   const project=(v,i)=>size*(screen[0][i]*v[0]+screen[1][i]*v[1]+screen[2][i]*v[2]);
   const dx=project(dir,0),dy=project(dir,1);
   const straight=Math.hypot(dx,dy)<size*1e-12;
   const half=.5/Math.max(...dir.map(Math.abs)),outside=half+.55/norm;
   const font=Math.min(30,size*.76/norm),mark=Math.min(4,size*.06);
   ctx.save();
   ctx.font='bold '+font+'px monospace';
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
   const labels=[];
   function segment(a,b,c,d){
     ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();
   }
   let hit=null,best=Infinity;
   for(const ray of only==null?rays:[rays[only]]){
     if(!ray)continue;
     const {points,parity}=ray,near=points[0].q,far=points[points.length-1].q;
     const x=ox+project(near,0),y=oy+project(near,1);
     const paint=parity?'#96ffeb':'#ffda80';
     if(paths&&!straight){
       const fx=ox+project(far,0),fy=oy+project(far,1);
       const margin=outside*norm*size+font;
       if(Math.max(x,fx)<-margin||Math.min(x,fx)>cw+margin||
          Math.max(y,fy)<-margin||Math.min(y,fy)>ch+margin)continue;
       ctx.strokeStyle=paint;ctx.lineWidth=Math.min(2,Math.max(.6,size*.018));
       ctx.setLineDash([Math.max(1,mark),Math.max(1,mark*.85)]);
       // The centres are collinear. The entry/exit parameters of a unit
       // cube are ±1/(2 max |dir|), even for oblique viewing directions.
       ctx.globalAlpha=.68;
       segment(fx-half*dx,fy-half*dy,x+half*dx,y+half*dy);
       ctx.globalAlpha=1;
       segment(fx-outside*dx,fy-outside*dy,fx-half*dx,fy-half*dy);
       segment(x+half*dx,y+half*dy,x+outside*dx,y+outside*dy);
       ctx.setLineDash([]);
       for(const {q,cell} of points){
         const cx=ox+project(q,0),cy=oy+project(q,1);
         if(only!=null){
           const scale=mark/Math.hypot(dx,dy);
           for(const sign of [-half,half]){
             const a=cx+sign*dx,b=cy+sign*dy;
             segment(a-dy*scale,b+dx*scale,a+dy*scale,b-dx*scale);
           }
         }
         ctx.beginPath();ctx.arc(cx,cy,mark,0,2*Math.PI);
         ctx.fillStyle=cell.bit?'#e4fffb':'#081622';ctx.fill();ctx.stroke();
       }
     }
     const u=x+(paths&&!straight?outside*dx:0),v=y+(paths&&!straight?outside*dy:0);
     if(u<-font||v<-font||u>cw+font||v>ch+font)continue;
     if(paths&&straight){
       ctx.beginPath();ctx.arc(u,v,font*.57,0,2*Math.PI);
       ctx.strokeStyle=paint;ctx.lineWidth=Math.min(1.5,font*.065);
       ctx.setLineDash([font*.21,font*.15]);ctx.stroke();ctx.setLineDash([]);
     }
     if(digits)labels.push({u,v,parity,paint});
     if(pick){
       const dist=Math.hypot(u-pick.left,v-pick.top);
       if(dist<best&&dist<Math.max(5,font*.65)){hit=ray.id;best=dist}
     }
   }
   ctx.lineWidth=font*.19;ctx.strokeStyle='#06111c';
   for(const {u,v,parity,paint} of labels){
     ctx.fillStyle=paint;ctx.strokeText(String(parity),u,v);ctx.fillText(String(parity),u,v);
   }
   ctx.restore();
   return hit;
 }
 function openTable(data,initial,focus,onView){
   const $=id=>document.getElementById(id),dialog=$('rays');
   if(dialog.open)return;
   const pageSize=32;
   let index,rows,page;
   const cell=(tr,value,cls='')=>{
     const td=tr.insertCell();td.className=cls;td.textContent=value;return td;
   };
   const action=(tr,label,title,click)=>{
     const b=document.createElement('button'),span=document.createElement('span');
     b.className='gz-hx';span.textContent=label;b.title=title;b.setAttribute('aria-label',title);
     b.append(span);b.onclick=click;tr.insertCell().append(b);return b;
   };
   function render(n){
     const count=Math.ceil(rows.length/pageSize);
     page=Math.min(count,Math.max(1,Math.round(n)||1));
     $('ray-page').max=count;$('ray-page').value=page;
     $('ray-pages').textContent='/ '+count;
     $('ray-prev').disabled=page===1;$('ray-next').disabled=page===count;
     const body=$('ray-rows');body.replaceChildren();
     for(const ray of rows.slice((page-1)*pageSize,page*pageSize)){
       const tr=body.insertRow();
       if(ray.id===focus)tr.className='chosen';
       action(tr,String(ray.id+1),'Показать только луч '+(ray.id+1)+' под углом',()=>{
         dialog.close();onView(index,ray.id);
       });
       cell(tr,ray.points.map(p=>p.cell.bit).join(''));
       cell(tr,ray.points.length);cell(tr,ray.ones);
       cell(tr,ray.parity,ray.parity?'odd':'even');
       cell(tr,ray.points.map(p=>p.at+' · '+p.cell.weights.join(' ')).join(' → '));
     }
     $('ray-scroll').scrollTop=0;
     body.querySelector('.chosen')?.scrollIntoView({block:'center'});
   }
   function choose(i,id=null){
     index=i;focus=id;rows=lines(data,i);
     $('ray-name').textContent=data.views[i].label+' · '+rows.length;
     for(const tr of $('ray-summary').rows){
       tr.classList.toggle('chosen',tr.sectionRowIndex===index);
       tr.querySelector('button').setAttribute('aria-pressed',String(tr.sectionRowIndex===index));
     }
     render(Math.floor((focus??0)/pageSize)+1);
   }
   $('ray-heading').textContent='Лучи · кадр '+data.frame+' · '+(data.flat?'грань вниз':'угол вниз');
   $('ray-summary').replaceChildren();
   data.views.forEach(({label},i)=>{
     const tr=$('ray-summary').insertRow(),{total,even,odd}=lines(data,i,true);
     action(tr,label,'Разобрать лучи · '+label,()=>choose(i));
     cell(tr,total);cell(tr,even,'even');cell(tr,odd,'odd');
   });
   $('ray-prev').onclick=()=>render(page-1);
   $('ray-next').onclick=()=>render(page+1);
   $('ray-page').onchange=e=>render(+e.target.value);
   $('ray-view').onclick=()=>{dialog.close();onView(index,null)};
   dialog.onclose=()=>{
     $('ray-summary').replaceChildren();$('ray-rows').replaceChildren();
     for(const id of ['ray-prev','ray-next','ray-view'])$(id).onclick=null;
     $('ray-page').onchange=null;dialog.onclose=null;
   };
   dialog.showModal();choose(initial,focus);
   $('ray-summary').rows[initial].scrollIntoView({block:'nearest'});
 }
 return {angles,views,snapshot,lines,draw,openTable};
})();
