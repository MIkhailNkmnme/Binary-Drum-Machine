/* Four parity phases of a native raster; nearest-neighbor fit, no averaging. v0.005 */
(() => {
  "use strict";
  function cornerSize(sampleSize, outputSize, far, clip) {
    return clip ? Math.min(sampleSize, Math.floor((outputSize + Number(!far)) / 2)) : sampleSize;
  }

  function compose(output, width, height, source, sourceWidth, sourceHeight, originX=0, originY=0, grid=false, blend=null) {
    if(sourceWidth<2 || sourceHeight<2 || width<24 || height<24) return [];
    if(output.buffer===source.buffer) source=source.slice();
    if(grid === "rhombs") return composeRhombs(output,width,height,source,sourceWidth,sourceHeight,originX,originY,blend);
    if(grid) output.fill(0xff16110e);
    const cellWidth = Math.floor(width / 2), cellHeight = Math.floor(height / 2);
    const fit = grid ? Math.min(cellWidth / Math.ceil(sourceWidth / 2), cellHeight / Math.ceil(sourceHeight / 2)) : 1;
    const rectangles = [];
    for (let phaseY = 0; phaseY < 2; phaseY++) for (let phaseX = 0; phaseX < 2; phaseX++) {
      const dx = ((phaseX - originX) % 2 + 2) % 2, dy = ((phaseY - originY) % 2 + 2) % 2;
      const sw = Math.ceil((sourceWidth - dx) / 2), sh = Math.ceil((sourceHeight - dy) / 2);
      const w = grid ? Math.max(1, Math.floor(sw * fit)) : cornerSize(sw, width, phaseX, sourceWidth > width);
      const h = grid ? Math.max(1, Math.floor(sh * fit)) : cornerSize(sh, height, phaseY, sourceHeight > height);
      const left = grid ? phaseX * cellWidth + Math.floor((cellWidth - w) / 2) : phaseX ? width - w : 0;
      const top = grid ? phaseY * cellHeight + Math.floor((cellHeight - h) / 2) : phaseY ? height - h : 0;
      const firstColumn = phaseX ? sw - w : 0, firstRow = phaseY ? sh - h : 0;
      rectangles.push({x:left, y:top, width:w, height:h});
      for (let y = 0; y < h; y++) {
        const sy = dy + 2 * (grid ? Math.min(sh - 1, Math.floor((y + .5) * sh / h)) : firstRow + y);
        for (let x = 0; x < w; x++) {
          const sx = dx + 2 * (grid ? Math.min(sw - 1, Math.floor((x + .5) * sw / w)) : firstColumn + x);
          output[(top + y) * width + left + x] = source[sy * sourceWidth + sx] || 0xff16110e;
        }
      }
    }
    return grid ? [{x:0,y:0,width,height}] : rectangles;
  }
  function composeRhombs(output,width,height,source,sourceWidth,sourceHeight,originX,originY,blend) {
    const background=0xff16110e;
    output.fill(background);
    // The same virtual tile bounds keep all four phases on one sampling lattice.
    // Missing pixels in odd-sized phases remain empty instead of stretching an edge.
    const tileWidth=Math.ceil(sourceWidth/2),tileHeight=Math.ceil(sourceHeight/2),gap=2;
    const mixed=!!blend?.bits && (blend.mode==="xor" || blend.mode==="xnor"),columns=mixed ? 3 : 2;
    const fit=Math.min((width-(columns-1)*gap)/(columns*tileWidth),height/(2*tileHeight));
    const w=Math.max(1,Math.floor(tileWidth*fit)),h=Math.max(1,Math.floor(tileHeight*fit));
    const startX=Math.floor((width-columns*w-(columns-1)*gap)/2),top=Math.floor((height-2*h)/2);
    const masks=mixed ? [new Int8Array(w*2*h).fill(-1),new Int8Array(w*2*h).fill(-1)] : null;
    for(let pair=0;pair<2;pair++) for(let half=0;half<2;half++) {
      // Diagonals of the old 2x2: 00+11, then 10+01.
      const phaseX=half ? 1-pair : pair,phaseY=half;
      const dx=((phaseX-originX)%2+2)%2,dy=((phaseY-originY)%2+2)%2;
      const left=startX+(pair && mixed ? 2 : pair)*(w+gap);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        const sx=dx+2*Math.floor((x+.5)*tileWidth/w),sy=dy+2*Math.floor((y+.5)*tileHeight/h);
        const ink=sx<sourceWidth && sy<sourceHeight ? source[sy*sourceWidth+sx] || background : background;
        // Bottom partners rotate 180 degrees and meet the upper base directly.
        const tx=half ? left+w-1-x : left+x,ty=half ? top+2*h-1-y : top+y;
        output[ty*width+tx]=ink;
        if(masks && sx<sourceWidth && sy<sourceHeight) {
          const bit=blend.bits[sy*sourceWidth+sx];
          masks[pair][(ty-top)*w+tx-left]=bit===0 || bit===1 ? bit : -1;
        }
      }
    }
    if(masks) {
      const left=startX+w+gap,inverse=Number(blend.mode==="xnor");
      for(let y=0;y<2*h;y++) for(let x=0;x<w;x++) {
        const index=y*w+x,a=masks[0][index],b=masks[1][index];
        if(a<0 && b<0) continue;
        const bit=Number(a===1)^Number(b===1)^inverse;
        output[(top+y)*width+left+x]=bit ? blend.one : blend.zero;
      }
    }
    return [{x:0,y:0,width,height}];
  }
  window.MayatnikRhombCornerPhases={compose,cornerSize};
})();
