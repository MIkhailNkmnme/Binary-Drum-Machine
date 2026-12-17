// One square contains two independently movable right triangles.
// Source IDs 2i and 2i+1 are the left and right halves of native phase i.
const TriangleAssembly = (() => {
  'use strict';

  function cutRange(width,dx,right,axis,step=4) {
    const mid=width>>1;
    let leftEnd=mid, rightStart=mid;
    if(dx===step-1) {
      // Odd width. Assign the zero axis once, or omit it.
      leftEnd=mid+Number(axis.single==='left');
      rightStart=mid+Number(axis.single!=='right');
    } else if(dx===step/2-1) {
      // Even width, with two identical columns straddling the centre.
      if(axis.double==='left') rightStart++;
      if(axis.double==='right') leftEnd--;
    }
    return right?[rightStart,width]:[0,leftEnd];
  }

  // Cut before turning. A double resolution lattice leaves room on either
  // side of the diagonal for every original sample, including the endpoints.
  function sampleMap(src,w,range,right,d) {
    const samples=[];
    let u0=Infinity,v0=Infinity,sum=-Infinity;
    for(let i=0;i<src.length;i++) {
      const x=i%w;
      if(!src[i] || x<range[0] || x>=range[1]) continue;
      const y=Math.floor(i/w), sign=right?-1:1;
      const u=sign*(x-y),v=sign*(x+y);
      u0=Math.min(u0,u);v0=Math.min(v0,v);sum=Math.max(sum,u+v);
      samples.push([u,v,i]);
    }
    const span=sum-u0-v0;
    const map=new Int32Array(d*d).fill(-1), queue=new Int32Array(d*d);
    let n=0;
    for(const [u,v,i] of samples) {
      const x=Math.floor((u-u0)*(d-2)/span),y=Math.floor((v-v0)*(d-2)/span);
      const j=y*d+x;
      if(x+y>d-2 || map[j]!==-1) throw Error('Наложение клеток при разрезе');
      map[j]=i;queue[n++]=j;
    }
    // Fill the display gaps with the nearest cell of this half only.
    const add=(j,p)=>{
      if(map[j]===-1) {map[j]=p;queue[n++]=j;}
    };
    for(let k=0;k<n;k++) {
      const j=queue[k], x=j%d, y=Math.floor(j/d), p=map[j];
      if(x) add(j-1,p);
      if(y) add(j-d,p);
      if(x+y<d-1) {add(j+1,p);add(j+d,p);}
    }
    return map;
  }

  // The last level is a parity split of each native 1/4-scale phase.
  // The mixed board has 4 large cells, 16 around them and 4 groups of 16.
  function scene(width,count,parents) {
    const positions=[];
    const mixed=count===168, columns=count===32?4:8;
    const unit=mixed?Math.ceil(width/8)+2:2*Math.ceil(width/columns);
    const span=mixed?24:columns;
    function add(x,y,scale,step) {
      positions.push({ox:x*unit,oy:y*unit,d:scale*unit,step,
        parity:(Math.floor(x/scale)+Math.floor(y/scale))&1});
    }
    if(mixed) {
      for(const y of [4,12]) for(const x of [4,12]) add(x,y,8,2);
      for(const y of [0,20]) for(let x=4;x<20;x+=4) add(x,y,4,4);
      for(const x of [0,20]) for(let y=4;y<20;y+=4) add(x,y,4,4);
      for(const y of [0,20]) for(const x of [0,20])
        for(let j=0;j<4;j++) for(let i=0;i<4;i++) add(x+i,y+j,1,8);
    } else {
      for(let y=0;y<columns;y++) for(let x=0;x<columns;x++) add(x,y,1,columns);
    }
    const levels=parents.slice(1);
    const children=parents.slice(-16).flatMap(t=>[0,1,2,3].map(i=>({
      dx:t.dx+4*(i%2),dy:t.dy+4*(i>>1),step:8,path:[...t.path,i+1]
    })));
    const phases=mixed?levels.concat(children):count===32?parents.slice(-16):children;
    const tiles=phases.map((phase,i)=>({...positions[i],...phase}));
    const owner=new Int16Array(span*span).fill(-1);
    tiles.forEach(({ox,oy,d},i)=>{
      for(let y=oy/unit;y<(oy+d)/unit;y++) for(let x=ox/unit;x<(ox+d)/unit;x++) {
        if(owner[y*span+x]!==-1) throw Error('Перекрытие фаз');
        owner[y*span+x]=i;
      }
    });
    if(owner.includes(-1)) throw Error('Неполное покрытие поля');
    const cellAt=(x,y)=>owner[Math.floor(y/unit)*span+Math.floor(x/unit)];
    return {tiles,side:span*unit,cellAt};
  }

  function split(canvases,count,readPixels) {
    const parents=canvases.slice(-16);
    if(count===32) return parents;
    const children=parents.flatMap(c=>{
      const data=readPixels(c);
      return [0,1,2,3].map(i=>{
        const dx=i%2,dy=i>>1,w=Math.ceil((c.width-dx)/2),h=Math.ceil((c.height-dy)/2);
        const values=new Uint32Array(w*h);
        let j=0;
        for(let y=dy;y<c.height;y+=2) for(let x=dx;x<c.width;x+=2) values[j++]=data[y*c.width+x];
        return {width:w,height:h,values};
      });
    });
    return count===168?canvases.slice(1).concat(children):children;
  }

  function create({tiles,side:stride,cellAt},readPixels) {
    const count=tiles.length*2;
    const maps=[], parts=[], links=[], records=[];
    const levels=new Map();
    const levelOf=tiles.map(({step},i)=>{
      if(!levels.has(step)) levels.set(step,{start:2*i,size:0});
      const level=levels.get(step);
      level.size+=2;
      return level;
    });
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=stride;
    const ctx=canvas.getContext('2d'), img=ctx.createImageData(stride,stride);
    const pixels=new Uint32Array(img.data.buffer);
    let rotations='', dirty=true;
    function load(canvases,axis) {
      canvases.forEach((c,i)=>{
        const {d,dx,step}=tiles[i];
        const src=c.values??readPixels(c);
        for(let r=0;r<2;r++) {
          const id=i*2+r, range=cutRange(c.width,dx,r,axis,step);
          const key=range.join('-');
          if(maps[id]?.key!==key) maps[id]={key,map:sampleMap(src,c.width,range,r,d)};
          const map=maps[id].map;
          const a=parts[2*id]??=new Uint32Array(d*d);
          const b=parts[2*id+1]??=new Uint32Array(d*d);
          for(let y=0;y<d;y++) for(let x=0;x<d-y;x++) {
            const j=y*d+x;
            b[x*d+y]=a[j]=src[map[j]];
          }
        }
      });
      dirty=true;
    }

    // Convert board coordinates to a slot and a canonical triangle pixel.
    function locate(x,y,state) {
      const cell=cellAt(x,y),r=state[2*cell].rot;
      const {ox,oy,d}=tiles[cell];
      let u=x-ox,v=y-oy;
      if(r===1) [u,v]=[v,d-1-u];
      if(r===2) [u,v]=[d-1-u,d-1-v];
      if(r===3) [u,v]=[d-1-v,u];
      const half=Number(u+v>=d);
      if(half) {u=d-1-u;v=d-1-v;}
      return [2*cell+half,v*d+u];
    }
    function at(x,y,state) {
      return locate(Math.floor(x),Math.floor(y),state)[0];
    }
    function geometry(state) {
      const key=state.filter((_,i)=>!(i%2)).map(item=>item.rot).join('');
      if(key===rotations) return;
      rotations=key;
      links.length=0;
      const groups=new Map();
      function connect(x,y,dx,dy,diagonal) {
        const [a,u]=locate(x,y,state),[b,v]=locate(x+dx,y+dy,state);
        if(a===b) return;
        const id=a*count+b;
        let group=groups.get(id);
        if(!group) {
          group={a,b,diagonal,u:[],v:[],coords:[]};
          links.push(group);groups.set(id,group);
        }
        group.u.push(u);group.v.push(v);
        group.coords.push([x+(1+dx)/2,y+(1+dy)/2]);
      }
      // Each internal edge belongs to the tile on its right or below it.
      for(const {ox,oy,d} of tiles) for(let t=0;t<d;t++) {
        if(ox) connect(ox-1,oy+t,1,0,false);
        if(oy) connect(ox+t,oy-1,0,1,false);
      }
      for(let cell=0;cell<tiles.length;cell++) {
        const {ox:x,oy:y,d}=tiles[cell],r=state[2*cell].rot;
        for(let t=0;t<d-1;t++) {
          // Transform the two contacts of every step of the diagonal.
          const a=t,b=d-1-t;
          if(r===0) {connect(x+a,y+b,1,0,true);connect(x+b,y+a,0,1,true);}
          if(r===1) {connect(x+a,y+a,0,1,true);connect(x+b,y+b,-1,0,true);}
          if(r===2) {connect(x+b,y+a,-1,0,true);connect(x+a,y+b,0,-1,true);}
          if(r===3) {connect(x+b,y+b,0,-1,true);connect(x+a,y+a,1,0,true);}
        }
      }
      dirty=true;
    }
    function raster(state) {
      geometry(state);
      const poses=state.map(t=>t.pose);
      if(dirty || poses.some((p,i)=>records[i]!==p)) {
        for(let cell=0;cell<tiles.length;cell++) {
          const {ox,oy,d}=tiles[cell],r=state[cell*2].rot;
          const a=parts[poses[cell*2]],b=parts[poses[cell*2+1]];
          for(let y=0;y<d;y++) for(let x=0;x<d;x++) {
            const u=r===0?x:r===1?d-1-y:r===2?d-1-x:y;
            const v=r===0?y:r===1?x:r===2?d-1-y:d-1-x;
            const j=y*d+x;
            pixels[(oy+v)*stride+ox+u]=x+y<d?a[j]:b[d*d-1-j];
          }
        }
        ctx.putImageData(img,0,0);
        records.splice(0,count,...poses);
        dirty=false;
      }
      return canvas;
    }
    function draw(target,state) {
      target.drawImage(raster(state),0,0);
    }
    function trace(target,state,i) {
      const cell=i>>1, r=(state[2*cell].rot+2*(i%2))%4;
      const {ox:x,oy:y,d}=tiles[cell];
      const u=r===1||r===2?d:0, v=r>=2?d:0;
      target.beginPath();
      target.moveTo(x+u,y+v);target.lineTo(x+d-u,y+v);target.lineTo(x+u,y+d-v);
      target.closePath();target.stroke();
    }
    const bit=p=>(p&0x808080)!==0;
    function inspect(state,target) {
      let bits=0, colors=0, diag=0, total=0;
      for(const {a,b,u,v,coords,diagonal} of links) {
        const p=parts[state[a].pose],q=parts[state[b].pose];
        total+=u.length;
        for(let i=0;i<u.length;i++) {
          const left=p[u[i]],right=q[v[i]];
          if(left===right) continue;
          if(diagonal) diag++;
          colors++;
          const diff=bit(left)!==bit(right);
          if(diff) bits++;
          if(target) {
            const [x,y]=coords[i];
            target.fillStyle=diff?'#ff345d':'#ffcd37';
            target.fillRect(x-1.5,y-1.5,3,3);
          }
        }
      }
      return {bits,colors,diag,total};
    }
    // Preserve the scale of every half. Include contacts between different levels. The cost
    // includes every horizontal and vertical pixel contact across a cut.
    function solve(state) {
      geometry(state);
      const weight=1+links.reduce((n,e)=>n+e.u.length,0);
      const cache=new Map();
      const costs=links.map(({a,b,u,v})=>{
        const left=levelOf[a>>1],right=levelOf[b>>1];
        const p0=left.start*2,q0=right.start*2,cols=2*right.size;
        const key=[p0,q0,u.join(','),v.join(',')].join('/');
        if(!cache.has(key)) {
          const matrix=new Int32Array(left.size*2*cols);
          for(let i=0;i<left.size*2;i++) for(let j=0;j<cols;j++) {
            const p=parts[p0+i],q=parts[q0+j];
            let diff=0;
            for(let k=0;k<u.length;k++) {
              const x=p[u[k]],y=q[v[k]];
              if(x!==y) diff+=bit(x)===bit(y)?1:weight+1;
            }
            matrix[i*cols+j]=diff;
          }
          cache.set(key,matrix);
        }
        return {a,b,cols,base:p0*cols+q0,matrix:cache.get(key)};
      });
      const contacts=Array.from({length:count},()=>[]);
      for(const link of costs) {
        contacts[link.a].push(link);
        contacts[link.b].push(link);
      }
      const affected=Array.from({length:count},(_,i)=>{
        const {start,size}=levelOf[i>>1],row=[];
        for(let j=start;j<start+size;j++)
          row[j]=contacts[i].concat(contacts[j].filter(g=>g.a!==i && g.b!==i && i!==j));
        return row;
      });
      const poses=state.map(t=>t.pose);
      function sum(groups) {
        let value=0;
        for(let i=0;i<groups.length;i++) {
          const g=groups[i];
          value+=g.matrix[poses[g.a]*g.cols+poses[g.b]-g.base];
        }
        return value;
      }
      let low=sum(costs),best=poses.slice(),seed=531;
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      let value=low;
      for(let pass=0;pass<10 && low;pass++) {
        if(pass%2===0) {poses.splice(0,count,...best);value=low;}
        const steps=count===32?13500:30000;
        const cooling=Math.pow(.99935,13500/steps);
        let temperature=weight*.27;
        for(let step=0;step<steps;step++) {
          const i=Math.floor(random()*count),level=levelOf[i>>1];
          const j=random()<.24?i:level.start+Math.floor(random()*level.size);
          const heat=temperature*tiles[i>>1].d;
          const groups=affected[i][j],before=sum(groups),x=poses[i],y=poses[j];
          poses[j]=x^Number(random()<.5);
          poses[i]=y^Number(i===j || random()<.5);
          const change=sum(groups)-before;
          if(change<=0 || random()<Math.exp(-change/heat)) {
            value+=change;
            if(value<low) {low=value;best=poses.slice();}
          } else {poses[i]=x;poses[j]=y;}
          temperature*=cooling;
        }
      }
      // Finish by testing every exchange and both reflections of its pieces.
      let previous;
      do {
        previous=low;
        poses.splice(0,count,...best);
        for(let i=0;i<count;i++) for(let j=i;j<count && levelOf[j>>1]===levelOf[i>>1];j++) {
          const groups=affected[i][j],before=sum(groups),x=poses[i],y=poses[j];
          for(let turn=0;turn<4;turn++) {
            poses[i]=y^(turn&1);
            poses[j]=x^(turn>>1);
            const next=previous+sum(groups)-before;
            if(next<low) {low=next;best=poses.slice();}
          }
          poses[i]=x;poses[j]=y;
        }
      } while(low<previous);
      return best;
    }
    return {load,draw,at,inspect,trace,solve,raster,part:pose=>parts[pose]};
  }
  return {create,cutRange,scene,split};
})();
