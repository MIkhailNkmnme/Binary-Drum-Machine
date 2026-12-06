/* Four parity phases of a native raster; nearest-neighbor fit, no averaging. v0.007 */
(() => {
  "use strict";
  let studyRaster;

  function cornerSize(sampleSize, outputSize, far, clip) {
    return clip ? Math.min(sampleSize, Math.floor((outputSize + Number(!far)) / 2)) : sampleSize;
  }

  function paintCorner(output, width, height, source, sourceWidth, startX, startY, w, h, right, bottom) {
    let minX=w, minY=h, maxX=-1, maxY=-1;
    for (let y=0; y<h; y++) {
      const row=(startY+2*y)*sourceWidth+startX;
      for (let x=0; x<w; x++) {
        if (source[row+2*x]>>>24) {
          minX=Math.min(minX,x); maxX=Math.max(maxX,x);
          minY=Math.min(minY,y); maxY=Math.max(maxY,y);
        }
      }
    }
    if (maxX<0) return {x:0,y:0,width:0,height:0};
    const croppedWidth=maxX-minX+1, croppedHeight=maxY-minY+1;
    const left=right ? width-croppedWidth : 0, top=bottom ? height-croppedHeight : 0;
    for (let y=minY; y<=maxY; y++) {
      const row=(startY+2*y)*sourceWidth+startX;
      const dest=(top+y-minY)*width+left;
      for (let x=minX; x<=maxX; x++) {
        const ink=source[row+2*x];
        if (ink>>>24) output[dest+x-minX]=ink;
      }
    }
    return {x:left,y:top,width:croppedWidth,height:croppedHeight};
  }

  function compose(output, width, height, source, sourceWidth, sourceHeight, originX=0, originY=0, grid=false, blend=null) {
    if (sourceWidth<2 || sourceHeight<2) return [];
    if (grid==="rhomb-study") {
      if (width<1 || height<2) return [];
      return composeRhombStudy(output,width,height,source,sourceWidth,sourceHeight,originX,originY);
    }
    if (width<24 || height<24) return [];
    if(output.buffer===source.buffer) source=source.slice();
    if(grid === "rhombs" || grid === "single-rhomb") {
      return composeRhombs(output,width,height,source,sourceWidth,sourceHeight,originX,originY,blend,grid==="single-rhomb");
    }
    if(grid) output.fill(0xff16110e);
    const cellWidth = Math.floor(width / 2), cellHeight = Math.floor(height / 2);
    const fit = grid ? Math.min(cellWidth / Math.ceil(sourceWidth / 2), cellHeight / Math.ceil(sourceHeight / 2)) : 1;
    const rectangles = [];
    for (let phaseY = 0; phaseY < 2; phaseY++) for (let phaseX = 0; phaseX < 2; phaseX++) {
      const dx = ((phaseX - originX) % 2 + 2) % 2, dy = ((phaseY - originY) % 2 + 2) % 2;
      const sw = Math.ceil((sourceWidth - dx) / 2), sh = Math.ceil((sourceHeight - dy) / 2);
      const w = grid ? Math.max(1, Math.floor(sw * fit)) : cornerSize(sw, width, phaseX, sourceWidth > width);
      const h = grid ? Math.max(1, Math.floor(sh * fit)) : cornerSize(sh, height, phaseY, sourceHeight > height);
      if (!grid) {
        const startX=dx+2*(phaseX ? sw-w : 0), startY=dy+2*(phaseY ? sh-h : 0);
        rectangles.push(paintCorner(output,width,height,source,sourceWidth,startX,startY,w,h,phaseX,phaseY));
        continue;
      }
      const left=phaseX*cellWidth+Math.floor((cellWidth-w)/2);
      const top=phaseY*cellHeight+Math.floor((cellHeight-h)/2);
      for (let y = 0; y < h; y++) {
        const sy = dy + 2 * Math.min(sh - 1, Math.floor((y + .5) * sh / h));
        for (let x = 0; x < w; x++) {
          const sx = dx + 2 * Math.min(sw - 1, Math.floor((x + .5) * sw / w));
          output[(top + y) * width + left + x] = source[sy * sourceWidth + sx] || 0xff16110e;
        }
      }
    }
    return grid ? [{x:0,y:0,width,height}] : rectangles;
  }
  function composeRhombs(output,width,height,source,sourceWidth,sourceHeight,originX,originY,blend,single) {
    const background=single ? 0 : 0xff16110e;
    output.fill(background);
    // The same virtual tile bounds keep all four phases on one sampling lattice.
    // Missing pixels in odd-sized phases remain empty instead of stretching an edge.
    const tileWidth=Math.ceil(sourceWidth/2),tileHeight=Math.ceil(sourceHeight/2),gap=2;
    const mixed=!single && !!blend?.bits && (blend.mode==="xor" || blend.mode==="xnor");
    const columns=single ? 1 : 2+Number(mixed);
    const fit=Math.min((width-(columns-1)*gap)/(columns*tileWidth),height/(2*tileHeight),single ? 1 : Infinity);
    const w=Math.max(1,Math.floor(tileWidth*fit)),h=Math.max(1,Math.floor(tileHeight*fit));
    const startX=Math.floor((width-columns*w-(columns-1)*gap)/2),top=Math.floor((height-2*h)/2);
    const masks=mixed ? [new Int8Array(w*2*h).fill(-1),new Int8Array(w*2*h).fill(-1)] : null;
    for(let pair=Number(single);pair<2;pair++) for(let half=0;half<2;half++) {
      // Diagonals of the old 2x2: 00+11, then 10+01.
      const phaseX=half ? 1-pair : pair,phaseY=half;
      const dx=((phaseX-originX)%2+2)%2,dy=((phaseY-originY)%2+2)%2;
      const left=single ? startX : startX+(pair && mixed ? 2 : pair)*(w+gap);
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

  function rhombStudyLayout(viewWidth, mainWidth, mainHeight) {
    const gap=2;
    const smallWidth=Math.ceil(mainWidth/2), smallHeight=Math.ceil(mainHeight/2);
    const sideWidth=mainWidth+2*(smallWidth+gap);
    const smallRows=2*smallHeight+gap, smallColumns=2*smallWidth+gap;
    const beside=viewWidth>=sideWidth;
    const width=beside ? sideWidth : Math.max(mainWidth,smallColumns);
    const height=beside ? Math.max(mainHeight,smallRows) : mainHeight+gap+smallRows;
    const main={x:Math.floor((width-mainWidth)/2),y:beside ? Math.floor((height-mainHeight)/2) : 0,
      width:mainWidth,height:mainHeight};
    const phases=[];
    const phaseLeft=beside ? 0 : Math.floor((width-smallColumns)/2);
    const phaseRight=beside ? width-smallWidth : phaseLeft+smallWidth+gap;
    const phaseTop=beside ? Math.floor((height-smallRows)/2) : mainHeight+gap;
    for (let phaseY=0; phaseY<2; phaseY++) for (let phaseX=0; phaseX<2; phaseX++) {
      phases.push({x:phaseX ? phaseRight : phaseLeft,y:phaseTop+phaseY*(smallHeight+gap),
        width:smallWidth,height:smallHeight,phaseX,phaseY});
    }
    return {width,height,main,phases};
  }

  function composeRhombStudy(output,width,height,source,sourceWidth,sourceHeight,originX,originY) {
    const mainWidth=Math.ceil(sourceWidth/2), mainHeight=2*Math.ceil(sourceHeight/2);
    if (studyRaster?.length!==mainWidth*mainHeight) studyRaster=new Uint32Array(mainWidth*mainHeight);
    composeRhombs(studyRaster,mainWidth,mainHeight,source,sourceWidth,sourceHeight,originX,originY,null,true);

    const layout=rhombStudyLayout(width,mainWidth,mainHeight);
    const fit=Math.min(width/layout.width,height/layout.height,1);
    const left=Math.floor((width-Math.floor(layout.width*fit))/2);
    const top=Math.floor((height-Math.floor(layout.height*fit))/2);
    output.fill(0);
    function paintSlot(slot, step=1, dx=0, dy=0) {
      const x0=left+Math.floor(slot.x*fit), x1=left+Math.floor((slot.x+slot.width)*fit);
      const y0=top+Math.floor(slot.y*fit), y1=top+Math.floor((slot.y+slot.height)*fit);
      if (x0===x1 || y0===y1) return;
      const stepX=slot.width/(x1-x0), stepY=slot.height/(y1-y0);
      for (let y=y0; y<y1; y++) {
        const sy=dy+step*Math.floor((y-y0+.5)*stepY);
        if (sy>=mainHeight) continue;
        for (let x=x0; x<x1; x++) {
          const sx=dx+step*Math.floor((x-x0+.5)*stepX);
          if (sx<mainWidth) output[y*width+x]=studyRaster[sy*mainWidth+sx];
        }
      }
    }
    paintSlot(layout.main);
    for (const slot of layout.phases) paintSlot(slot,2,slot.phaseX,slot.phaseY);
    return [{x:0,y:0,width,height}];
  }

  window.MayatnikRhombCornerPhases={compose,cornerSize,rhombStudyLayout};
})();
