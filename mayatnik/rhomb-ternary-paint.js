/* Штатная раскраска по готовому полю из трёх состояний.
   Сопоставления, области и оси читают сами триты, без перевода в биты. */
window.RhombTernaryPaint=(()=>{
  "use strict";
  const ink=hex=>{
    const value=parseInt(hex.slice(1),16);
    return new Uint32Array(new Uint8Array([value>>16,value>>8,value,255]).buffer)[0];
  };
  function paint(m,s,pixels,shades){
    const {W,H,val,frame}=m;
    const api=window.MayatnikRhombPatternColors,areas=window.MayatnikRhombAreaFill;
    const mode=s.patternArea||"sides",top=s.patternExcludeTop?Math.min(H,s.patternSkipRows):0;
    const painter=api.create(W,H,0,W,{centerSideColumns:s.patternSideColumns});
    const axes=api.rowAxes(val,W,0,H,s.patternAxisMask??null);
    const marks=s.patternColors?painter.update(val,mode,top,s.searchAxes?{...s.axisSearch,enabled:true}:null,axes):null;
    const accent=marks&&s.patternThirdMode?painter.axisContactsAfterGaps(val,top,mode):null;
    const transition=marks&&s.patternTransitions?painter.symmetricTransitions(val,mode,top,null,s.transitionLevels):null;
    const edges=s.showCellContours||s.showBitContours;
    const region=s.showContourFill||edges?shades(m,false):null;
    const diagonal=s.showDiagonalFill?shades(m,true):null;
    const bounds={start:0,end:W,origin:0,top:0,bottom:H,axis:(W-1)/2};
    const large=areas.inks(s.areaFillPalette);
    const islands=s.largeAreaFill?areas.create().update(m,frame,bounds,s.areaFillThreshold,large.length):null;
    const holes=s.colorHoleCounts?areas.createHoleCounts().update(m,frame,bounds,s.holeCountLimit):null;
    const holePalette=holes?areas.holeCountInks(s.holeCountLimit,s.holeCountPalette,s.holeCountShift):null;
    // В палитре Черновика только два исходных цвета. Для состояния 2
    // оставляем отдельную янтарную пару, чтобы оно не стало ни нулём, ни единицей.
    const base=[...s.bitPalette,"#ffa44d"].map(ink),pattern=[...s.patternPalette,"#ff7147"].map(ink);
    const axis=[s.patternAxisColor,s.patternFourthMode?s.patternFourthColor:s.patternAxisColor,"#ffd586"].map(ink);
    const trans=s.transitionPalette.map(ink),contour=s.contourPalette.map(ink),diag=s.diagonalPalette.map(ink);
    const neighbor=ink(s.adjacentFillColor),out=new Uint32Array(pixels.buffer,pixels.byteOffset,val.length);
    out.fill(0);
    for(let i=0;i<val.length;i++){
      const v=val[i];if(v<0)continue;
      const x=i%W,y=(i-x)/W;
      let tone=holes&&holePalette[v]?.[holes(y,x)-1];
      if(!tone&&accent?.has(i))tone=axis[v];
      if(!tone&&marks&&api.areaMarked(marks,i,x,W,W))tone=pattern[v];
      if(!tone&&s.showContourFill&&(s.contourFillBits&(1<<v))){
        const shade=region(y,x,v)-1;
        if(s.contourFillColors&(1<<shade))tone=contour[shade];
      }
      if(!tone&&transition)tone=trans[api.transitionColor(transition,i)-1];
      if(!tone&&islands)tone=large[islands.at(y,x)-1];
      if(diagonal&&v<2)tone=diag[2-diagonal(y,x,v)];
      if(edges && (s.showBitContours||(s.cellContourBits&(1<<v))) &&
        (!x||x===W-1||val[i-1]!==v||val[i+1]!==v||val[i-W]!==v||val[i+W]!==v))
        tone=v===2?axis[2]:contour[region(y,x,v)-1];
      out[i]=tone||0;
    }
    const adjacent=s.adjacentFill?painter.unpaintedNeighbours(val,mode,top,(x,y)=>!!out[y*W+x]):null;
    const only=(s.patternColors&&s.patternOnly)||(s.showContourFill&&s.contourFillOnly);
    for(let i=0;i<val.length;i++){
      if(val[i]<0)continue;
      if(!out[i])out[i]=adjacent?.has(i)?neighbor:only?0:base[val[i]];
      if(out[i]&&s.alternateRowColors&&(Math.floor(i/W)&1))out[i]^=0x00ffffff;
    }
  }
  const palette=[[49,76,104],[88,246,206],[255,164,77]];
  function render(m,style,pixels,shades){
    if(style)return paint(m,style,pixels,shades);
    for(let i=0,k=0;i<m.val.length;i++,k+=4){
      const v=m.val[i];
      if(v<0){pixels[k]=pixels[k+1]=pixels[k+2]=pixels[k+3]=0;continue}
      const c=palette[v];
      pixels[k]=c[0];pixels[k+1]=c[1];pixels[k+2]=c[2];pixels[k+3]=255;
    }
  }
  return {paint,render,palette};
})();
