/* Four parity phases of a native raster; nearest-neighbor fit, no averaging. v0.001 */
(() => {
  "use strict";
  function compose(output, width, height, source, sourceWidth, sourceHeight, originX=0, originY=0) {
    if(sourceWidth<2 || sourceHeight<2 || width<24 || height<24) return [];
    if(output.buffer===source.buffer) source=source.slice();
    const margin=4, border=2, maxW=Math.max(1,Math.floor(width/4)-2*border), maxH=Math.max(1,Math.floor(height/4)-2*border);
    const rectangles=[];
    for(let phaseY=0;phaseY<2;phaseY++) for(let phaseX=0;phaseX<2;phaseX++) {
      const dx=((phaseX-originX)%2+2)%2,dy=((phaseY-originY)%2+2)%2;
      const sw=Math.ceil((sourceWidth-dx)/2),sh=Math.ceil((sourceHeight-dy)/2);
      const fit=Math.min(1,maxW/sw,maxH/sh),w=Math.max(1,Math.floor(sw*fit)),h=Math.max(1,Math.floor(sh*fit));
      const left=phaseX ? width-margin-w-border : margin+border;
      const top=phaseY ? height-margin-h-border : margin+border;
      rectangles.push({x:left-border,y:top-border,width:w+2*border,height:h+2*border});
      for(let y=-border;y<h+border;y++) for(let x=-border;x<w+border;x++) {
        let ink;
        if(x<0 || y<0 || x>=w || y>=h) ink=x===-border || y===-border || x===w+border-1 || y===h+border-1 ? 0xff000000 : 0xffffffff;
        else {
          const sx=dx+2*Math.min(sw-1,Math.floor((x+.5)*sw/w));
          const sy=dy+2*Math.min(sh-1,Math.floor((y+.5)*sh/h));
          ink=source[sy*sourceWidth+sx] || 0xff16110e;
        }
        output[(top+y)*width+left+x]=ink;
      }
    }
    return rectangles;
  }
  window.MayatnikRhombCornerPhases={compose};
})();
