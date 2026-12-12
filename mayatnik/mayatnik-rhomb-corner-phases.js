/* Four parity phases of a native raster; nearest sampling, no averaging. v0.014 */
(() => {
  "use strict";
  let studyRaster, cornersDownRaster;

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

  function compose(output, width, height, source, sourceWidth, sourceHeight, originX=0, originY=0, grid=false, blend=null, reflected=null) {
    if (sourceWidth<2 || sourceHeight<2) return [];
    if (grid === "grid-mirror-bottom" || grid === "grid-mirror-bottom-first") {
      if (output.buffer === source.buffer) source = source.slice();
      return composeMirroredGrid(output, width, height, source, sourceWidth, sourceHeight, originX, originY,
        grid === "grid-mirror-bottom-first");
    }
    if (grid==="rhomb-study") {
      if (width<1 || height<2) return [];
      return composeRhombStudy(output,width,height,source,sourceWidth,sourceHeight,originX,originY);
    }
    if (grid==="corners-down-study") {
      if (width<1 || height<1) return [];
      if (output.buffer===source.buffer) source=source.slice();
      return composeCornersDownStudy(output,width,height,source,sourceWidth,sourceHeight);
    }
    if (width<24 || height<24) return [];
    if(output.buffer===source.buffer) source=source.slice();
    if(grid === "rhombs" || grid === "single-rhomb") {
      return composeRhombs(output,width,height,source,sourceWidth,sourceHeight,originX,originY,blend,grid==="single-rhomb",reflected);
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

  function composeMirroredGrid(output, width, height, source, sourceWidth, sourceHeight, originX, originY, bottomFirst) {
    const tileWidth = Math.ceil(sourceWidth / 2), tileHeight = Math.ceil(sourceHeight / 2);
    const gridWidth = Math.min(width, Math.max(1, Math.round(height * tileWidth / tileHeight)));
    const gridHeight = Math.min(height, Math.max(1, Math.round(width * tileHeight / tileWidth)));
    const left = Math.floor((width - gridWidth) / 2), top = Math.floor((height - gridHeight) / 2);
    const middleX = Math.ceil(gridWidth / 2), middleY = Math.ceil(gridHeight / 2);
    if (gridWidth !== width || gridHeight !== height) output.fill(0);
    // Both rows share the exact same source column for every output column.
    // With an odd source extent, repeat only the last sample of the shorter parity.
    const columns = new Int32Array(gridWidth);
    for (let x = 0; x < gridWidth; x++) {
      const right = x >= middleX, dx = (Number(right) - originX) & 1;
      const local = right ? x - middleX : x, span = right ? gridWidth - middleX : middleX;
      const sample = Math.floor((local + .5) * tileWidth / span);
      columns[x] = dx + 2 * Math.min(sample, Math.floor((sourceWidth - 1 - dx) / 2));
    }
    for (let y = 0; y < gridHeight; y++) {
      const bottom = y >= middleY, dy = (Number(bottom) - originY) & 1;
      const local = bottom ? gridHeight - 1 - y : y, span = bottom ? gridHeight - middleY : middleY;
      const sample = Math.floor((local + .5) * tileHeight / span);
      const sy = dy + 2 * Math.min(sample, Math.floor((sourceHeight - 1 - dy) / 2));
      // Move complete sampled rows without changing their orientation, even when their heights differ.
      const outputY = bottomFirst ? (y + gridHeight - middleY) % gridHeight : y;
      const row = sy * sourceWidth, dest = (top + outputY) * width + left;
      for (let x = 0; x < gridWidth; x++) output[dest + x] = source[row + columns[x]];
    }
    return [{x:left, y:top, width:gridWidth, height:gridHeight}];
  }

  function composeRhombViewport(output, {width,height,x,y,scale}, bounds, read) {
    const {left,top,right,bottom}=bounds, sw=right-left, sh=bottom-top;
    // The camera moves over the finished pair. Its two-pixel seam and the
    // empty last column of odd-sized fields straddle the horizontal centre.
    const placement={left:Math.floor(x+left*scale-1-(sw%2)*scale/2),top:Math.round(y+top*scale),scale,read};
    return composeRhombs(output,width,height,null,sw,sh,left,top,null,false,null,placement);
  }

  function composeRhombs(output,width,height,source,sourceWidth,sourceHeight,originX,originY,blend,single,reflected,placement) {
    const background=single ? 0 : 0xff16110e;
    output.fill(background);
    // The same virtual tile bounds keep all four phases on one sampling lattice.
    // Missing pixels in odd-sized phases remain empty instead of stretching an edge.
    const tileWidth=Math.ceil(sourceWidth/2),tileHeight=Math.ceil(sourceHeight/2),gap=2;
    const mixed=!single && !!blend?.bits && (blend.mode==="xor" || blend.mode==="xnor");
    // Mixed views display only the result; both source masks stay computational.
    const columns=single || mixed ? 1 : 2;
    // A parity phase already selects every second source pixel. Never reduce
    // that raster again to fit the viewport; enlarge only by whole pixel blocks.
    const fit=placement?.scale ?? Math.max(1,Math.floor(Math.min((width-(columns-1)*gap)/(columns*tileWidth),height/(2*tileHeight),single ? 1 : Infinity)));
    const w=Math.max(1,Math.floor(tileWidth*fit)),h=Math.max(1,Math.floor(tileHeight*fit));
    const startX=placement?.left ?? Math.floor((width-columns*w-(columns-1)*gap)/2);
    const top=placement?.top ?? Math.floor((height-2*h)/2);
    if (mixed) {
      paintRhombBlend(output, width, height, source, sourceWidth, sourceHeight, originX, originY,
        blend, reflected, {left:startX, top, w, h, tileWidth, tileHeight});
      return [{x:0,y:0,width,height}];
    }
    for(let pair=Number(single);pair<2;pair++) for(let half=0;half<2;half++) {
      // Diagonals of the old 2x2: 00+11, then 10+01.
      const phaseX=half ? 1-pair : pair,phaseY=half;
      const dx=((phaseX-originX)%2+2)%2,dy=((phaseY-originY)%2+2)%2;
      const left=single ? startX : startX+pair*(w+gap);
      // Intersect in output space first. Undo the rotation about the complete
      // tile, never about the clipped rectangle. Only rasterize visible cells.
      const x0=Math.max(0,half ? left+w-width : -left), x1=Math.min(w,half ? left+w : width-left);
      const y0=Math.max(0,half ? top+2*h-height : -top), y1=Math.min(h,half ? top+2*h : height-top);
      if (x0>=x1 || y0>=y1) continue;
      let phaseSource=half && reflected ? reflected.words : source;
      let stride=sourceWidth, offset=0;
      if (placement) {
        const sx=2*Math.floor(x0/fit), sy=2*Math.floor(y0/fit);
        stride=Math.min(sourceWidth,2*Math.ceil(x1/fit))-sx;
        const rows=Math.min(sourceHeight,2*Math.ceil(y1/fit))-sy;
        phaseSource=placement.read(originX+sx,originY+sy,stride,rows);
        offset=sy*stride+sx;
      }
      for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) {
        const sx=dx+2*Math.floor(x/fit),sy=dy+2*Math.floor(y/fit);
        const ink=sx<sourceWidth && sy<sourceHeight ? phaseSource[sy*stride+sx-offset] || background : background;
        // Bottom partners rotate 180 degrees and meet the upper base directly.
        const tx=half ? left+w-1-x : left+x,ty=half ? top+2*h-1-y : top+y;
        output[ty*width+tx]=ink;
      }
    }
    return [{x:0,y:0,width,height}];
  }

  function paintedRank(ink, rank, bit, palette, baseRank) {
    if (!ink) return Infinity;
    if (rank > 0 && rank < baseRank) return rank;
    return ink === palette[bit] ? Infinity : baseRank;
  }

  function paintRhombBlend(output, width, height, source, sourceWidth, sourceHeight, originX, originY,
      blend, reflected, {left, top, w, h, tileWidth, tileHeight}) {
    const inverse = Number(blend.mode === "xnor");
    const palette = blend.palette ?? [blend.zero, blend.one];
    const minX = Math.max(0, left), maxX = Math.min(width, left + w);
    for (let y = Math.max(0, top); y < Math.min(height, top + 2 * h); y++) {
      const row = y - top, reversed = row >= h, phase = Number(reversed);
      const localY = reversed ? 2 * h - 1 - row : row;
      const dx = ((phase - originX) % 2 + 2) % 2, dy = ((phase - originY) % 2 + 2) % 2;
      const sy = dy + 2 * Math.floor((localY + .5) * tileHeight / h);
      if (sy >= sourceHeight) continue;
      const phaseSource = reversed && reflected ? reflected.words : source;
      const {bits, ranks} = reversed && reflected ? reflected : blend;
      const sourceRow = sy * sourceWidth;
      for (let x = minX; x < maxX; x++) {
        const column = x - left, localX = reversed ? w - 1 - column : column;
        const sx = 2 * Math.floor((localX + .5) * tileWidth / w);
        const ax = sx + dx, bx = sx + 1 - dx;
        const ai = ax < sourceWidth ? sourceRow + ax : -1;
        const bi = bx < sourceWidth ? sourceRow + bx : -1;
        const a = bits?.[ai] ?? -1, b = bits?.[bi] ?? -1;
        const bit = a < 0 && b < 0 ? -1 : Number(a === 1) ^ Number(b === 1) ^ inverse;
        let ink = blend.paintOnly ? 0 : palette[bit];
        if (ranks) {
          const inkA = phaseSource[ai], inkB = phaseSource[bi];
          const rankA = paintedRank(inkA, ranks[ai], a, palette, blend.baseRank);
          const rankB = paintedRank(inkB, ranks[bi], b, palette, blend.baseRank);
          if (Math.min(rankA, rankB) < Infinity) {
            // Keep the existing layer order. At equal rank, prefer the color of the resulting bit.
            const useA = rankA < rankB || (rankA === rankB && (a === bit || b !== bit));
            const sourceBit = useA ? a : b, sourceRank = useA ? ranks[ai] : ranks[bi];
            ink = useA ? inkA : inkB;
            if (blend.invertRows && sourceRank === blend.baseRank && sourceBit >= 0 &&
                ink === ((palette[sourceBit] ^ 0x00ffffff) >>> 0)) {
              ink = (palette[bit] ^ 0x00ffffff) >>> 0;
            }
          }
        }
        if (ink) output[y * width + x] = ink;
      }
    }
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
    // Each child is itself a phase raster: keep one pixel per selected bit.
    const fit=1;
    const left=Math.floor((width-Math.floor(layout.width*fit))/2);
    const top=Math.floor((height-Math.floor(layout.height*fit))/2);
    output.fill(0);
    function paintSlot(slot, step=1, dx=0, dy=0) {
      const x0=left+Math.floor(slot.x*fit), x1=left+Math.floor((slot.x+slot.width)*fit);
      const y0=top+Math.floor(slot.y*fit), y1=top+Math.floor((slot.y+slot.height)*fit);
      if (x0===x1 || y0===y1) return;
      const stepX=slot.width/(x1-x0), stepY=slot.height/(y1-y0);
      for (let y=Math.max(0,y0); y<Math.min(height,y1); y++) {
        const sy=dy+step*Math.floor((y-y0+.5)*stepY);
        if (sy>=mainHeight) continue;
        for (let x=Math.max(0,x0); x<Math.min(width,x1); x++) {
          const sx=dx+step*Math.floor((x-x0+.5)*stepX);
          if (sx<mainWidth) output[y*width+x]=studyRaster[sy*mainWidth+sx];
        }
      }
    }
    paintSlot(layout.main);
    for (const slot of layout.phases) paintSlot(slot,2,slot.phaseX,slot.phaseY);
    return [{x:0,y:0,width,height}];
  }

  function cornersDownStudyLayout(sourceWidth, sourceHeight) {
    const gap=1, apex=Math.floor((sourceWidth-1)/2);
    const parents=[[1,0],[0,1]].map(([phaseX,phaseY])=>({phaseX,phaseY,
      width:Math.ceil((sourceWidth-phaseX)/2),height:Math.ceil((sourceHeight-phaseY)/2)}));
    const children=parents.map(parent=>{
      // Include the downward tip, even when its coordinates have odd parity.
      const phaseX=Math.floor((parent.width-1)/2)%2, phaseY=(parent.height-1)%2;
      return {phaseX,phaseY,width:Math.ceil((parent.width-phaseX)/2),height:Math.ceil((parent.height-phaseY)/2)};
    });
    const left=apex-gap-parents[0].width, right=apex+gap+1;
    const start=Math.min(left,0), end=Math.max(sourceWidth,right+parents[1].width);
    const childRows=Math.max(...children.map(child=>child.height));
    const main={x:-start,y:childRows+gap,width:sourceWidth,height:sourceHeight};
    for (const [index, x] of [left,right].entries()) {
      const parent=parents[index], child=children[index];
      parent.x=x-start;
      parent.y=main.y;
      child.x=parent.x+Math.floor((parent.width-child.width)/2);
      child.y=childRows-child.height;
    }
    return {width:end-start,height:main.y+sourceHeight,main,parents,children};
  }

  function composeCornersDownStudy(output,width,height,source,sourceWidth,sourceHeight) {
    const layout=cornersDownStudyLayout(sourceWidth,sourceHeight);
    const {main,parents,children}=layout;
    const stride=layout.width;
    if (cornersDownRaster?.length!==stride*layout.height) cornersDownRaster=new Uint32Array(stride*layout.height);
    cornersDownRaster.fill(0);
    for (let y=0; y<main.height; y++) {
      const row=source.subarray(y*sourceWidth,(y+1)*sourceWidth);
      cornersDownRaster.set(row,(main.y+y)*stride+main.x);
    }
    function paintPhase(parent, slot, step, offsetX, offsetY) {
      for (let y=0; y<slot.height; y++) {
        const sy=2*(parent.height-1-offsetY-y*step)+parent.phaseY;
        const destination=(slot.y+y)*stride+slot.x;
        for (let x=0; x<slot.width; x++) {
          const sx=2*(parent.width-1-offsetX-x*step)+parent.phaseX;
          const ink=source[sy*sourceWidth+sx];
          if (ink>>>24) cornersDownRaster[destination+x]=ink;
        }
      }
    }
    for (const [index,parent] of parents.entries()) {
      paintPhase(parent,parent,1,0,0);
      const child=children[index];
      paintPhase(parent,child,2,child.phaseX,child.phaseY);
    }

    const fit=Math.min(width/stride,height/layout.height,1);
    const w=Math.max(1,Math.floor(stride*fit)), h=Math.max(1,Math.floor(layout.height*fit));
    const left=Math.floor((width-w)/2), top=Math.floor((height-h)/2);
    output.fill(0);
    if (fit===1) {
      for (let y=0; y<h; y++) {
        output.set(cornersDownRaster.subarray(y*stride,(y+1)*stride),(top+y)*width+left);
      }
    } else {
      paintReducedCornersDown(output,width,w,h,left,top,layout,source);
    }
    return [{x:0,y:0,width,height}];
  }

  function paintReducedCornersDown(output,width,w,h,left,top,{width:stride,height,main},source) {
    const stepX=stride/w, stepY=height/h;
    for (let y=0; y<h; y++) {
      const cy=(y+.5)*stepY, sy=Math.floor(cy);
      const firstY=Math.max(main.y,Math.ceil(y*stepY-.5));
      const endY=Math.min(main.y+main.height,Math.ceil((y+1)*stepY-.5));
      const destination=(top+y)*width+left;
      for (let x=0; x<w; x++) {
        const cx=(x+.5)*stepX, sx=Math.floor(cx);
        let ink=cornersDownRaster[sy*stride+sx];
        // A nearest sample can hit the blank half of the original checkerboard.
        if (!(ink>>>24) && firstY<endY) {
          const firstX=Math.max(main.x,Math.ceil(x*stepX-.5));
          const endX=Math.min(main.x+main.width,Math.ceil((x+1)*stepX-.5));
          let distance=Infinity;
          for (let yy=firstY; yy<endY; yy++) for (let xx=firstX; xx<endX; xx++) {
            const sample=source[(yy-main.y)*main.width+xx-main.x];
            const delta=(yy+.5-cy)**2+(xx+.5-cx)**2;
            if ((sample>>>24) && delta<distance) {ink=sample; distance=delta;}
          }
        }
        output[destination+x]=ink;
      }
    }
  }

  window.MayatnikRhombCornerPhases={compose,composeRhombViewport,cornerSize,rhombStudyLayout,cornersDownStudyLayout};
})();
