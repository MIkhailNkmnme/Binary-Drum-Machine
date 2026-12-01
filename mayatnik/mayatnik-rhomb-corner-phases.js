/* Four parity phases of a native raster; nearest-neighbor fit, no averaging. v0.002 */
(() => {
  "use strict";
  function compose(output, width, height, source, sourceWidth, sourceHeight, originX=0, originY=0, grid=false) {
    if(sourceWidth<2 || sourceHeight<2 || width<24 || height<24) return [];
    if(output.buffer===source.buffer) source=source.slice();
    if(grid) output.fill(0xff16110e);
    const margin=4, border=grid ? 0 : 2, maxW=Math.max(1,Math.floor(width/4)-2*border), maxH=Math.max(1,Math.floor(height/4)-2*border);
    const rectangles=[];
    for(let phaseY=0;phaseY<2;phaseY++) for(let phaseX=0;phaseX<2;phaseX++) {
      const dx=((phaseX-originX)%2+2)%2,dy=((phaseY-originY)%2+2)%2;
      const sw=Math.ceil((sourceWidth-dx)/2),sh=Math.ceil((sourceHeight-dy)/2);
      // Grid tiles use half the frame each: at native 1/1 every sampled pixel
      // stays one output pixel. Corner thumbnails retain their compact fit.
      const cellWidth=Math.floor(width/2),cellHeight=Math.floor(height/2);
      const fit=grid ? Math.min(cellWidth/Math.ceil(sourceWidth/2),cellHeight/Math.ceil(sourceHeight/2)) : Math.min(1,maxW/sw,maxH/sh);
      const w=Math.max(1,Math.floor(sw*fit)),h=Math.max(1,Math.floor(sh*fit));
      const left=grid ? phaseX*cellWidth+Math.floor((cellWidth-w)/2) : phaseX ? width-margin-w-border : margin+border;
      const top=grid ? phaseY*cellHeight+Math.floor((cellHeight-h)/2) : phaseY ? height-margin-h-border : margin+border;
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
    return grid ? [{x:0,y:0,width,height}] : rectangles;
  }
  window.MayatnikRhombCornerPhases={compose};
})();
