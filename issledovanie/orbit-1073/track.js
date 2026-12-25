// Coordinates are cell centres 0..1022 on both axes. Guard columns belong
// only to the decoder. Nonzero words contain the occupied flag and level.
(function (root) {
  'use strict';
  const W=1025, N=1023, C=511, flag=1<<22, mask=flag-1, stride=72;
  const word=(x,y)=>y*W+x+1;
  class Track {
    constructor(records,first,continuation=null) {
      this.continuation=continuation;
      this.records=records;
      this.view=new DataView(records.buffer,records.byteOffset,records.byteLength);
      this.first=first;
      this.field=new Uint32Array(N*W);
      this.frame=0;
    }
    restore(frame,levels) {
      if(levels.length!==523265) throw Error('Неполный опорный кадр');
      const a=this.field;
      a.fill(0);
      let j=0;
      for(let y=0;y<N;y++){
        const span=C-Math.abs(y-C), mid=word(C,y);
        for(let i=mid-span;i<=mid+span;i++) a[i]=flag|levels[j++];
      }
      this.frame=frame;
    }
    covered(f,forward){
      // After the first 60 644 frames all parents, including boundary
      // parents, are already in the field. Reverse in bottom-up order.
      const v=this.continuation, k=(f-1-this.records.length/stride)*8;
      const x=v.getUint16(k,true), y=v.getUint16(k+2,true);
      if(Math.abs(x-C)+Math.abs(y-C)>256) throw Error('Центр вне орбиты');
      const tip=word(x,y-255),a=this.field,old=a[tip],end=tip+510*W;
      const expected=v.getUint32(k+4,true);
      if(!forward && (a[end]&mask)!==expected) throw Error('Неверная запись кадра '+f);
      a[tip]=flag+1;
      for(let r=forward?1:510;r>=1 && r<=510;r+=forward?1:-1){
        const span=r<=255?r:510-r,mid=tip+r*W;
        if(forward){
          for(let i=mid-span;i<=mid+span;i+=2) a[i]+=((a[i-W-1]^a[i-W+1])&1);
        }else{
          for(let i=mid-span;i<=mid+span;i+=2) a[i]-=((a[i-W-1]^a[i-W+1])&1);
        }
      }
      a[tip]=old;
      if(forward && (a[end]&mask)!==expected) throw Error('Неверная запись кадра '+f);
    }
    move(t) {
      if(!Number.isInteger(t)||t<0||t>this.records.length/stride+(this.continuation?.byteLength||0)/8) throw RangeError('Кадр вне записи');
      const a=this.field, first=this.first, bytes=this.records, view=this.view;
      const forward=t>this.frame;
      while(this.frame!==t){
        const f=forward?this.frame+1:this.frame, k=(f-1)*stride;
        if(k>=bytes.length){
          this.covered(f,forward);
          this.frame+=forward?1:-1;
          continue;
        }
        const x=view.getUint16(k,true), y=view.getUint16(k+2,true);
        if(Math.abs(x-C)+Math.abs(y-C)>256) throw Error('Неверный центр в записи');
        const tip=word(x,y-255), saved=a[tip];
        // A temporary 1 is also needed when unwinding the first daughter row.
        a[tip]=flag+1;
        for(let r=forward?1:510;r>=1 && r<=510;r+=forward?1:-1){
          const span=r<=255?r:510-r, mid=tip+r*W;
          let lo=mid-span, hi=mid+span;
          if(r<=255){
            const bit=2*r-1;
            const left=bytes[k+4+(bit>>3)]>>(bit&7);
            const right=bytes[k+4+((bit+1)>>3)]>>((bit+1)&7);
            const l=(left^a[lo-W+1])&1, h=(right^a[hi-W-1])&1;
            a[lo]=forward?(a[lo]|flag)+l:first[lo]===f?0:a[lo]-l;
            a[hi]=forward?(a[hi]|flag)+h:first[hi]===f?0:a[hi]-h;
            lo+=2;hi-=2;
          }
          if(forward) {
            for(let i=lo;i<=hi;i+=2) a[i]=(a[i]|flag)+((a[i-W-1]^a[i-W+1])&1);
          } else {
            for(let i=lo;i<=hi;i+=2) a[i]=first[i]===f?0:a[i]-((a[i-W-1]^a[i-W+1])&1);
          }
        }
        a[tip]=(bytes[k+4]&1)?(forward?flag+1:0):saved;
        this.frame+=forward?1:-1;
      }
      return a;
    }
    occupied(){return this.frame>1025?523265:this.frame?this.view.getUint32((this.frame-1)*stride+68,true):0;}
    // A square cell occupies another half-cell in each of x and y.
    // The exact outer L1 radius at frame 1 is 256, and at 1025 it is 512.
    radius(){return 256+Math.min(256,Math.ceil((this.frame-1)/4));}
  }
  const api={Track,W,N,C,flag,mask,stride,word};
  if(typeof module!=='undefined') module.exports=api;
  else root.OrbitRecord=api;
})(globalThis);
