// One set of integer sample coordinates shared by Romb-2 and the movie.
// The virtual field for a rotated tile is the source traversed in reverse.
(function () {
  'use strict';
  function layout(rows,exchanged=true) {
    const mid=rows-1, q=Math.ceil(rows/8)+1, tiles=[];
    function tile(f,dx,dy,cx,cy) {
      // Exchange the centres across the horizontal axis. Keep the original
      // phase and its orientation together, including the old lower group's turn.
      const flip=cy>0;
      function axis(d,c) {
        const anchor=Math.floor((mid-d+f/2)/f);
        if (!flip) return [d,c-anchor];
        const last=2*mid-d;
        return [last%f,c-(Math.floor(last/f)-anchor)];
      }
      const [u,x]=axis(dx,cx*q), [v,y]=axis(dy,(exchanged ? -cy : cy)*q);
      tiles.push({f,dx:u,dy:v,x,y,flip});
    }
    // A quarter uses 18 by 10 pitches. Keep the same residue at each
    // position throughout growth, including when the phase is still empty.
    const signs=[[-1,-1],[-1,1],[1,-1],[1,1]];
    tile(1,0,0,0,0);
    for (const [sx,sy] of signs) {
      const dx=+(sx>0),dy=+(sy>0);
      tile(2,dx,dy,sx*9,sy*5);
      [[4,8],[14,2],[14,8],[15,5]].forEach(([a,b],j)=>{
        const x=dx+2*(j>>1),y=dy+2*(j&1);
        tile(4,x,y,sx*a,sy*b);
        for (const [i,k] of signs)
          tile(8,x+4*(i>0),y+4*(k>0),sx*(a+i*2),sy*(b+k));
      });
    }
    return {rx:18*q,ry:10*q,tiles};
  }
  if (typeof module==='object' && module.exports) { module.exports=layout; return; }
  if (!document.documentElement.classList.contains("romb-draft-two")) return;
  window.RhombMirror85=layout;
  const presets=window.MayatnikRhombVideoPresets;
  const base=presets.find(entry=>entry.id==='level-bit-6-512');
  const scene=JSON.parse(JSON.stringify(base.scene));
  Object.assign(scene,{mirror85:true,apexSide:-1,frame:16,fitWindow:true,cameras:[]});
  Object.assign(scene.settings,{step:16,speed:40});
  presets.unshift({
    id:'mirror-85',theme:'phases',name:'85 фаз · Зеркало по горизонтали',shortName:'85 · Зеркало',
    description:'N = 512. Отрицательная ветвь маятника. Центральный ромб и 42 нижние фазы прямые, 42 верхние повёрнуты на 180°. Шаг 16, интервал 200 мс. Все центры неподвижны.',
    source:base.source,sharedSnapshot:true,scene,preview:'preset-previews/mirror-85.png?v=2',
    provenance:{kind:'adapted',base:base.id,overrides:{mirror85:true,apexSide:-1,frame:16,'settings.step':16,'settings.speed':40}}
  });
})();
