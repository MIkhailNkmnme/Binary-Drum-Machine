'use strict';
function squareGeometry(){
  const R=127,mid=318,small=637,large=892,width=255;
  const axes=[127,254,382,509];
  const near=col=>axes.reduce((a,b)=>Math.abs(col-b)<Math.abs(col-a)?b:a);
  function original(x,y){
    return Math.abs(x-R)+Math.abs(y-near(y))<=R ? y*width+x : -1;
  }
  // In diagonal coordinates the diamond is [-127,127]².
  // Folding at either boundary keeps the parity of both diagonals.
  function fold(t){
    const q=((t+R)%(4*R)+4*R)%(4*R);
    return R-Math.abs(q-2*R);
  }
  function reflect(x,y){
    const c=near(y),a=fold(x-R+y-c),b=fold(x-R-y+c);
    return (c+(a-b)/2)*width+R+(a+b)/2;
  }
  function sideAt(x,y){
    let u=x,v=y,side=0;
    while(u>v || u+v>=large-1){
      [u,v]=[v,large-1-u];side++;
    }
    return {side,x:u,y:v-R};
  }
  return {R,mid,small,large,axes,original,reflect,sideAt};
}
if(typeof module!=='undefined')module.exports=squareGeometry;
