/* Maximal straight bit runs in logical cells; independent of display colors. v0.001 */
(() => {
  "use strict";
  function find(width, height, bitAt, {minimum = 16, kinds = 7, directions = 7} = {}) {
    const result = [];
    if(!kinds || !directions) return result;
    const min = Math.max(2, Math.floor(minimum));
    function scan(x, y, dx, dy) {
      let previous = -1, same = 0, alternate = 0, offset = 0;
      const emit = (length, kind, end) => {
        if (length < min || !(kinds & (1 << kind))) return;
        const begin = end - length;
        result.push({x:x + begin*dx, y:y + begin*dy, dx, dy, length, kind});
      };
      for (let c=x,r=y; c>=0 && c<width && r>=0 && r<height; c+=dx,r+=dy,offset++) {
        const bit = bitAt(c,r);
        if (bit !== 0 && bit !== 1) {
          if (previous >= 0) emit(same, previous, offset);
          emit(alternate, 2, offset); previous=-1; same=alternate=0; continue;
        }
        if (bit === previous) { same++; emit(alternate,2,offset); alternate=1; }
        else {
          if (previous >= 0) emit(same,previous,offset);
          same=1; alternate=previous >= 0 ? alternate+1 : 1;
        }
        previous=bit;
      }
      if (previous >= 0) emit(same,previous,offset);
      emit(alternate,2,offset);
    }
    if (directions & 1) for(let x=0;x<width;x++) scan(x,0,0,1);
    if (directions & 2) for(let y=0;y<height;y++) scan(0,y,1,0);
    if (directions & 4) {
      for(let x=0;x<width;x++) { scan(x,0,1,1); scan(x,0,-1,1); }
      for(let y=1;y<height;y++) { scan(0,y,1,1); scan(width-1,y,-1,1); }
    }
    return result;
  }
  window.MayatnikRhombAxisSearch = {find};
})();
