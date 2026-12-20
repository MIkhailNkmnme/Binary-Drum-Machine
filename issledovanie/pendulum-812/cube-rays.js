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
 // Anchor the common checker at the seed. This is the bit of the
 // first small cell in the block, before adding its local x+y+z.
 function wholeCell(cell,flat,parts){
   const [,b,c,d]=cell.weights,k=flat?b+c+d:d;
   const bit=1^(((b+c+k)*parts)&1);
   return bit===cell.bit?cell:{weights:cell.weights,bit};
 }
 function snapshot(growth,frame,flat,parts=1,whole=false){
   const points=[];
   for(let at=0;at<frame;at++)for(const cell of growth.rows[at]){
     const [,b,c,d]=cell.weights;
     points.push({cell:whole?wholeCell(cell,flat,parts):cell,at:at+1,q:[b,c,flat?b+c+d:d]});
   }
   return {points,frame,flat,parts,whole,views:views(flat),stride:6*growth.n+9};
 }
 // A small centre has integer coordinates P=N*q+s, up to a common
 // translation. Project P exactly as N*H(q)+H(s). Split H(s) into a
 // residue and a coarse shift. Only equal residues can share a line.
 function divided(data,index,summary){
   const {parts:N,points,views,stride}=data,dir=views[index].dir;
   const i=dir.findIndex(v=>Math.abs(v)===1),j=(i+1)%3,k=(i+2)%3;
   const h=(q,a)=>q[a]-dir[a]*dir[i]*q[i];
   const parent=new Map();
   for(const p of points){
     const key=h(p.q,j)*stride+h(p.q,k);
     let line=parent.get(key);
     if(!line){
       line={points:[],parity:0};
       parent.set(key,line);
     }
     line.points.push(p);line.parity^=p.cell.bit;
   }
   const residues=new Map(),groups=new Map();
   for(let x=0;x<N;x++)for(let y=0;y<N;y++)for(let z=0;z<N;z++){
     const s=[x,y,z],a=h(s,j),b=h(s,k),u=Math.floor(a/N),v=Math.floor(b/N);
     const rem=(a-u*N)*N+b-v*N,shift=u*stride+v;
     if(!residues.has(rem))residues.set(rem,new Map());
     const shifts=residues.get(rem);
     if(!shifts.has(shift))shifts.set(shift,{cells:[],parity:0});
     const entry=shifts.get(shift),flip=(x+y+z)&1;
     entry.cells.push({s,flip});entry.parity^=flip;
   }
   // Residues with the same shifts share the same set of occupied lines.
   const lookup=new Map();
   for(const [rem,shifts] of residues){
     const keys=Array.from(shifts.keys()).sort((a,b)=>a-b),name=keys.join(',');
     if(!groups.has(name))groups.set(name,{keys,patterns:[]});
     const group=groups.get(name);
     lookup.set(rem,{group,offset:group.patterns.length});
     group.patterns.push(keys.map(key=>shifts.get(key)));
   }
   let total=0,odd=0;
   for(const group of groups.values()){
     const {keys,patterns}=group,occupied=new Set();
     for(const key of parent.keys())for(const shift of keys)occupied.add(key+shift);
     group.start=total;
     total+=occupied.size*patterns.length;
     group.end=total;
     if(!summary){group.bases=Int32Array.from(occupied);continue}
     // A Cartesian product contributes the parent XOR for an odd number
     // of children, and the child XOR for an odd number of parents.
     const counts=new Map();
     for(const base of occupied){
       let code=0;
       for(const shift of keys){
         const p=parent.get(base-shift);
         code=code*4+(p?2*p.parity+(p.points.length&1):0);
       }
       if(!counts.has(code)){
         let num=0;
         for(const pattern of patterns){
           let bits=code,value=0;
           for(let m=keys.length-1;m>=0;m--){
             value^=((bits>>1)&pattern[m].cells.length&1)^(bits&pattern[m].parity);
             bits>>=2;
           }
           num+=value;
         }
         counts.set(code,num);
       }
       odd+=counts.get(code);
     }
   }
   if(summary)return {total,odd,even:total-odd};
   function at(id){
     if(id<0||id>=total)return;
     for(const group of groups.values())if(id<group.end){
       const pos=id-group.start,count=group.patterns.length;
       const base=group.bases[Math.floor(pos/count)],pattern=group.patterns[pos%count];
       const ray={id,points:[],ones:0,parity:0};
       for(const [m,shift] of group.keys.entries()){
         const line=parent.get(base-shift);
         if(!line)continue;
         for(const p of line.points)for(const {s,flip} of pattern[m].cells){
           const bit=p.cell.bit^flip;
           const q=p.q.map((v,a)=>v*N+s[a]);
           ray.points.push({q,at:p.at,cell:{bit,weights:p.cell.weights},s});
           ray.ones+=bit;ray.parity^=bit;
         }
       }
       ray.points.sort((a,b)=>dir[i]*(b.q[i]-a.q[i]));
       return ray;
     }
   }
   function slice(start,end){
     const result=[];
     for(let id=start;id<Math.min(end,total);id++)result.push(at(id));
     return result;
   }
   function locate(q){
     const a=h(q,j),b=h(q,k),u=Math.floor(a/N),v=Math.floor(b/N);
     const {group,offset}=lookup.get((a-u*N)*N+b-v*N);
     const base=group.bases.indexOf(u*stride+v);
     return base<0?null:group.start+base*group.patterns.length+offset;
   }
   // Skip whole blocks of parallel lines outside the zoomed viewport.
   function* visible(outside){
     for(const {keys,bases,patterns,start} of groups.values()){
       let id=start;
       for(const base of bases){
         let mask=15;
         for(const shift of keys){
           const line=parent.get(base-shift);
           if(line)for(const p of line.points){mask&=outside(p.q);if(!mask)break}
           if(!mask)break;
         }
         if(!mask)for(let m=0;m<patterns.length;m++)yield at(id+m);
         id+=patterns.length;
       }
     }
   }
   return {length:total,at,slice,visible,locate};
 }
 function lines(snapshot,index,summary=false){
   if(snapshot.parts>1)return divided(snapshot,index,summary);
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
   const N=data.parts,block=size;
   size/=N;
   const project=(v,i)=>size*(screen[0][i]*v[0]+screen[1][i]*v[1]+screen[2][i]*v[2]);
   const outsideMask=q=>{
     const x=ox+N*project(q,0),y=oy+N*project(q,1),m=3*block;
     return (x< -m?1:x>cw+m?2:0)|(y< -m?4:y>ch+m?8:0);
   };
   const shift=(N-1)/2,origin=[shift,shift,shift];
   ox-=project(origin,0);oy-=project(origin,1);
   const dx=project(dir,0),dy=project(dir,1);
   const straight=Math.hypot(dx,dy)<size*1e-12;
   const half=.5/Math.max(...dir.map(Math.abs)),outside=half+.55/norm;
   const font=Math.min(30,size*.76/norm),mark=Math.min(4,size*.06);
   ctx.save();
   ctx.font='bold '+font+'px monospace';
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
   const labels=[],slots=new Map();
   // If the camera is turned away from the ray axis, distinct rays can
   // project to the same place. Keep them distinct and offset the labels.
   const pitch=font*1.02,width=font*.8,cols=Math.ceil(cw/width)+8;
   function place(x,y){
     const i=Math.floor(x/width),j=Math.floor(y/pitch);
     for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
       const other=slots.get(a+b*cols);
       if(other&&Math.abs(x-other.x)<width&&Math.abs(y-other.y)<pitch)return false;
     }
     slots.set(i+j*cols,{x,y});
     return true;
   }
   function segment(a,b,c,d){
     ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();
   }
   let hit=null,best=Infinity;
   const visible=only!=null?[rays.at(only)]:N>1?rays.visible(outsideMask):rays;
   for(const ray of visible){
     if(!ray)continue;
     const {points,parity}=ray,near=points[0].q,far=points[points.length-1].q;
     const x=ox+project(near,0),y=oy+project(near,1);
     const paint=!ray.ones?'#96adbf':!parity?'#ffda80':
       ray.ones===points.length?'#96ffeb':'#ff9be5';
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
     let lx=u,ly=v;
     const label=digits&&ray.ones>0;
     if(label&&!straight&&!place(u,v)){
       const step=font*.9;
       let placed=false;
       for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
         const px=u+a*step,py=v+b*pitch;
         if(px<font/2||py<font/2||px>cw-font/2||py>ch-font/2||!place(px,py))continue;
         lx=px;ly=py;placed=true;break;
       }
       if(!placed)continue;
       ctx.strokeStyle=paint;ctx.lineWidth=1;segment(u,v,lx,ly);
     }
     if(label)labels.push({u:lx,v:ly,parity,paint});
     if(pick&&(label||paths)){
       const dist=Math.hypot(lx-pick.left,ly-pick.top);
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
       cell(tr,ray.points.map(p=>{
         const xyz=data.whole?p.q:p.s;
         return p.at+' · '+p.cell.weights.join(' ')+(xyz?' ['+xyz.map(x=>x+1).join(' ')+']':'');
       }).join(' → '));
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
   $('ray-heading').textContent='Лучи · кадр '+data.frame+' · '+(data.flat?'грань вниз':'угол вниз')+
     (data.parts>1?' · '+data.parts+'³':'')+
     (data.whole?' · Вся фигура [x y z]':data.parts>1?' · [x y z]':'');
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
 return {angles,views,wholeCell,snapshot,lines,draw,openTable};
})();
