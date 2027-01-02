// Ортографическая проекция единичных кубиков. Масштаб не меняет модель.
function voxelPainter(cpuOnly=false){
  const surface=document.createElement('canvas');
  const gl=!cpuOnly&&surface.getContext('webgl2',{alpha:true,antialias:false,depth:true});
  const program=gl&&gl.createProgram();
  let previous,uniform;
  if(gl){
    const shader=(kind,code)=>{
      const s=gl.createShader(kind);
      gl.shaderSource(s,'#version 300 es\nprecision highp float;\nuniform mat3 basis;\nuniform vec2 size;\nuniform float unit;\n'+code);
      gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);
    };
    shader(gl.VERTEX_SHADER,`
      layout(location=0) in vec4 cell;
      layout(location=1) in float copies;
      uniform vec2 shift;
      uniform bool sharedView;
      out vec2 offset;
      flat out vec3 color;
      flat out float depth;
      void main(){
        vec3 q=basis*cell.xyz;
        depth=q.z;
        offset=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1)*0.87;
        gl_Position=vec4(((q.xy+offset)*unit+shift)*vec2(2.,-2.)/size,0.,1.);
        color=sharedView?(copies>2.?vec3(255,129,145):vec3(255,194,115)):
                         cell.w==3.?vec3(255,194,115):cell.w==2.?vec3(255,129,145):
                         cell.w==1.?vec3(113,230,217):vec3(108,160,200);
      }`);
    shader(gl.FRAGMENT_SHADER,`
      uniform float depthSpan;
      in vec2 offset;
      flat in vec3 color;
      flat in float depth;
      out vec4 frag;
      void main(){
        // Луч в локальной системе клетки. Находим ближайшую грань.
        vec3 p=transpose(basis)*vec3(offset,0.);
        vec3 ray=transpose(basis)*vec3(0.,0.,1.);
        vec3 inv=mix(vec3(1e12),1./ray,greaterThan(abs(ray),vec3(1e-12)));
        vec3 a=(-0.5-p)*inv, b=(0.5-p)*inv;
        vec3 lo=min(a,b),hi=max(a,b);
        float t=max(lo.x,max(lo.y,lo.z));
        if(t>min(hi.x,min(hi.y,hi.z)))discard;
        vec3 pos=abs(p+ray*t);
        float shade=t==lo.x?0.87:(t==lo.y?0.68:1.);
        float edge=t==lo.x?max(pos.y,pos.z):(t==lo.y?max(pos.x,pos.z):max(pos.x,pos.y));
        if(unit>=4.&&edge>0.5-min(0.05,0.45/unit))shade*=0.48;
        gl_FragDepth=0.5+(depth+t)/depthSpan;
        frag=vec4(color*shade/255.,1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    uniform=name=>gl.getUniformLocation(program,name);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i?1:4,gl.SHORT,false,10,i*8);
      gl.vertexAttribDivisor(i,1);
    }
    gl.enable(gl.DEPTH_TEST);
  }
  const pixels=document.createElement('canvas'),dots=pixels.getContext('2d');
  const palette=[[108,160,200],[113,230,217],[255,129,145],[255,194,115]];
  const cpu=gl?null:surface.getContext('2d');
  function paint(ctx,w,h,d,unit,axes,cells,shared,side,sponge,panX=0,panY=0){
    const ratio=gl?Math.max(d,Math.min(2,Math.sqrt(2600000/(w*h)))):1,W=Math.round(w*ratio),H=Math.round(h*ratio);
    // Когда целый кубик меньше пикселя, показываем ближайший центр в каждом пикселе.
    // Округление относится только к экрану. Буфер координат и битов не меняется.
    if(unit<1){
      const width=Math.ceil(w),height=Math.ceil(h);
      if(pixels.width!==width||pixels.height!==height){pixels.width=width;pixels.height=height}
      const img=dots.createImageData(width,height),depths=new Float64Array(width*height).fill(Infinity);
      const [a,b,c]=axes;
      for(let i=0;i<cells.length;i+=5){
        const x=cells[i],y=cells[i+1],z=cells[i+2];
        const u=Math.floor(w/2+panX+(a[0]*x+b[0]*y+c[0]*z)*unit);
        const v=Math.floor(h/2+panY+(a[1]*x+b[1]*y+c[1]*z)*unit);
        if(u<0||v<0||u>=width||v>=height)continue;
        const k=v*width+u,depth=a[2]*x+b[2]*y+c[2]*z;
        if(depth>=depths[k])continue;
        depths[k]=depth;
        const rgb=palette[sponge?.solid[i/5]?2:shared?(cells[i+4]>2?2:3):cells[i+3]];
        img.data[4*k]=rgb[0];img.data[4*k+1]=rgb[1];img.data[4*k+2]=rgb[2];img.data[4*k+3]=255;
      }
      if(sponge)Menger.overlay(img,depths,axes,unit,side,sponge.alpha,panX,panY);
      dots.putImageData(img,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(pixels,0,0);return;
    }
    if(surface.width!==W||surface.height!==H){surface.width=W;surface.height=H}
    if(gl){
      gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(previous!==cells){
        gl.bufferData(gl.ARRAY_BUFFER,cells,gl.DYNAMIC_DRAW);previous=cells;
      }
      gl.uniform2f(uniform('size'),W,H);
      gl.uniform2f(uniform('shift'),panX*ratio,panY*ratio);
      gl.uniform1f(uniform('unit'),unit*ratio);
      gl.uniform1f(uniform('depthSpan'),2*side);
      gl.uniform1i(uniform('sharedView'),Number(shared));
      gl.uniformMatrix3fv(uniform('basis'),false,axes.flat());
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,cells.length/5);
    }else{
      // При отключённом WebGL те же кубики выводятся через программный буфер глубины.
      const img=cpu.createImageData(W,H),zbuf=new Float64Array(W*H).fill(Infinity);
      const [a,b,c]=axes;
      for(let i=0;i<cells.length;i+=5){
        const x=cells[i],y=cells[i+1],z=cells[i+2];
        const cx=W/2+panX+(a[0]*x+b[0]*y+c[0]*z)*unit,cy=H/2+panY+(a[1]*x+b[1]*y+c[1]*z)*unit;
        const depth=a[2]*x+b[2]*y+c[2]*z;
        const rgb=palette[sponge?.solid[i/5]?2:shared?(cells[i+4]>2?2:3):cells[i+3]];
        const left=Math.max(0,Math.ceil(cx-unit*.87-.5)),right=Math.min(W-1,cx+unit*.87-.5);
        const top=Math.max(0,Math.ceil(cy-unit*.87-.5)),bottom=Math.min(H-1,cy+unit*.87-.5);
        for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++){
          const k=v*W+u;
          if(depth-0.87>=zbuf[k])continue;
          const f=faceAt(axes,(u+.5-cx)/unit,(v+.5-cy)/unit);
          if(f<0)continue;
          const axis=axes[f],p=(u+.5-cx)/unit*axis[0]+(v+.5-cy)/unit*axis[1];
          const front=depth+(-Math.sign(axis[2])*.5-p)/axis[2];
          if(front>=zbuf[k])continue;
          zbuf[k]=front;
          const shade=f===0 ? .87 : f===1 ? .68 : 1;
          for(let j=0;j<3;j++)img.data[4*k+j]=rgb[j]*shade;
          img.data[4*k+3]=255;
        }
      }
      if(sponge)Menger.overlay(img,zbuf,axes,unit,side,sponge.alpha,panX,panY);
      cpu.putImageData(img,0,0);
    }
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(surface,0,0,w,h);
  }
  return paint;
}
function faceAt(axes,u,v){
  let lo=-Infinity,hi=Infinity,face=-1;
  for(let j=0;j<3;j++){
    const a=axes[j],p=u*a[0]+v*a[1];
    const inv=Math.abs(a[2])>1e-12?1/a[2]:1e12;
    const x=(-.5-p)*inv,y=(.5-p)*inv;
    if(Math.min(x,y)>lo){lo=Math.min(x,y);face=j}
    hi=Math.min(hi,Math.max(x,y));
    if(hi<lo)return -1;
  }
  return face;
}
function pickVoxel(cells,axes,u,v,unit,w,h){
  const [a,b,c]=axes;
  let nearest=Infinity,hit=-1;
  for(let i=0;i<cells.length;i+=5){
    const x=cells[i],y=cells[i+1],z=cells[i+2];
    if(unit<1){
      if(Math.floor(w/2+(x*a[0]+y*b[0]+z*c[0])*unit)!==Math.floor(w/2+u*unit)||
         Math.floor(h/2+(x*a[1]+y*b[1]+z*c[1])*unit)!==Math.floor(h/2+v*unit))continue;
      const depth=x*a[2]+y*b[2]+z*c[2];
      if(depth<nearest){hit=i;nearest=depth}
      continue;
    }
    const dx=u-x*a[0]-y*b[0]-z*c[0];
    if(Math.abs(dx)>.87)continue;
    const dy=v-x*a[1]-y*b[1]-z*c[1];
    if(Math.abs(dy)>.87)continue;
    const depth=x*a[2]+y*b[2]+z*c[2];
    if(depth<nearest&&faceAt(axes,dx,dy)>=0){hit=i;nearest=depth}
  }
  return hit;
}
