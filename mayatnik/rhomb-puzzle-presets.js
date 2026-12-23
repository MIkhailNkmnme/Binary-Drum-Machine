// Playable research scenes. Build only the requested variation, always from
// the same saved settings as the corresponding experiment or film.
(() => {
  "use strict";
  const data=window.RhombPuzzleScenes;
  const root="../issledovanie/binary-puzzle/";
  const copy=value=>structuredClone(value);
  const picture=file=>root+file+".png";
  const svg=(box,body)=>"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+box+'">'+body+'</svg>');
  function plan(points) {
    // Axes of the five source grids, including the half-cell phase offsets.
    const shapes=points.slice(0,5).map(([x,y],i)=>({
      x:x+[511,255.5,255,255.5,255][i],y:y+[511,255.5,255.5,255,255][i],
      r:[511,255,255.5,255.5,255][i],color:["#98b5c6","#ffba77","#8deed0","#c9a3ff","#72bfff"][i]
    }));
    const min=axis=>Math.min(...shapes.map(s=>s[axis]-s.r))-12;
    const size=axis=>Math.max(...shapes.map(s=>s[axis]+s.r))-min(axis)+12;
    return svg([min("x"),min("y"),size("x"),size("y")].join(" "),
      shapes.map(({x,y,r,color})=>'<path fill="'+color+'" fill-opacity=".25" stroke="'+color+
        '" stroke-width="9" d="M'+x+' '+(y-r)+'l'+r+' '+r+' -'+r+' '+r+' -'+r+' -'+r+'Z"/>').join(""));
  }
  function guideIcon() {
    let path="";
    for(let y=0;y<64;y++)for(let x=0;x<=y;x++)if((x&y)===x)
      path+="M"+(63-y+2*x)+" "+y+"h1v1h-1Z";
    return svg("0 0 127 128",'<path fill="#74e6be" d="'+path+'"/><path fill="#75caff" transform="rotate(180 63.5 64)" d="'+path+'"/>');
  }
  function cards(read) {
    const result=[];
    function add(id,name,preview,createScene,theme="puzzles") {
      result.push({id:"draft-"+id,name,preview,createScene,theme,sharedSnapshot:true});
    }
    // The badge shows one period of the third bit, with its even half lit.
    const evenThird=svg("0 0 96 96",
      '<path d="M48 2 79 33V63L48 94 17 63V33Z" fill="#08131b" stroke="#99c5d9"/>'+
      '<path d="M48 10 72 34 48 58 24 34Z" fill="#29485b" stroke="#ffce79"/>'+
      '<path d="M41 26H55V42H41M46 34H55" stroke="#fff" stroke-width="3" fill="none"/>'+
      Array.from({length:8},(_,i)=>'<rect x="'+(20+7*i)+'" y="60" width="6" height="6" fill="'+
        (i<4 ? "#82efce" : "#314859")+'"/>').join(""));
    add("even-3-5","−5 · Разряд 3 · чётные",evenThird,()=>copy(data.evenThird));
    const shared=code=>()=>read("#preset="+code);
    const base=id=>copy(window.MayatnikRhombVideoPresets.find(p=>p.id===id).scene);
    const puzzle=(kind,n,at)=>()=>window.RhombPuzzle.scene(new URLSearchParams({kind,n,at}));
    for(const [n,label,file] of [[0,"Карта 85","field"],[15,"15 меток и центр","guide"],
        [85,"Четыре оси · 85","joined"],[1,"Оригинал","original"]]){
      add("lines-"+n,"−19780 · "+label,picture("lines-19780/"+file),()=>{
        const s=copy(data.lines);
        if(n)s.settings.phaseTips={view:"puzzle",kind:n===1?"original":"axes",n:n===1?0:n};
        return s;
      });
    }
    function stack(at,layout,dir="same",rows=2,fold="",upper="and"){
      const params=new URLSearchParams({at,layout,dir,rows,fold,upper});
      return ()=>{
        const s=read("#preset=stack-5488&"+params);
        s.frame=at;
        if(at>=7505 && at<=7537)s.settings.step=1;
        return s;
      };
    }
    for(const at of [7521,7520,7522,7505,7537])
      add("mark-"+at,"−"+at+" · Метка 1/2",picture("mark-7521/compare-7521"),stack(at,"axis","same",2,"xor"));
    for(const [file,label,at,side] of [["base","Разряд 6 · 0",10466,0],["other","Разряд 6 · 1",10466,1],
        ["unfold","Оба слоя",10466,null],["prev","Серп 2+4",10450,0],["one","Серп 2+4",10465,0]]){
      add("fold-"+file,"−"+at+" · "+label,picture("fold-10466/"+file),()=>{
        const s=copy(data.fold);
        s.frame=at;
        s.ink.parityOnly=side===null?null:{...s.ink.parityOnly,side};
        return s;
      });
    }
    // axis-5893 and around-2880 use different origins and lateral shifts.
    function placed(key,id,label,adjust,at=data[key].frame){
      const points=data[key].settings.freePhasePositions.slice(0,5).map(xy=>xy.slice());
      adjust(points);
      add(key+"-"+id,"−"+at+" · "+label,plan(points),()=>{
        const s=copy(data[key]);
        s.frame=at;
        s.settings.freePhasePositions.splice(0,5,...copy(points));
        return s;
      });
    }
    placed("axis","source","Склоны",()=>{});
    placed("axis","pair","Вершины 4 и 2",p=>{
      p[4]=[p[0][0]+256,p[0][1]];
      p[2]=[p[0][0]+256,p[0][1]+128];
    });
    for(const [a,b,name] of [[0,109,"Ручная сборка"],[0,129,"Фаза 4 ниже на 20"],
        [128,0,"Фаза 4 сверху"],[128,129,"Белая ось"]])
      placed("axis",a+"-"+b,name,p=>{
        p[0]=[209,153];p[1]=[1027,241];p[2]=[465,153+a];p[3]=[1029,206];p[4]=[465,153+b];
      });
    for(const at of [2880,2864,2879,2881,2896]){
      placed("around",at+"-source","Исходная",()=>{},at);
      const variants=[[4,109,"Малый сдвиг"],[0,129,"Встык"],[19,126,"До 16 клеток"]];
      if(at===2880)variants.push([3,110,"Только бока"],[128,0,"Фаза 4 сверху"],
        [5,110,"До 2 клеток"],[7,112,"До 4 клеток"],[11,116,"До 8 клеток"]);
      for(const [a,b,name] of variants)
        placed("around",at+"-"+a+"-"+b,name,p=>{
          p[1][0]++;p[3][0]-=2;
          p[2][1]=p[0][1]+a;p[4][1]=p[0][1]+b;
        },at);
    }
    const stackImage=layout=>plan(window.MayatnikRhombFreePhases.stackPoints(layout));
    for(const at of [2895,5488]){
      const prefix="−"+at+" · ";
      for(const [layout,label] of [["axis","По оси"],["manual","Вручную"],["join","Стык"]])
        add(at+"-"+layout,prefix+label,stackImage(layout),stack(at,layout));
      for(const upper of ["and","xor"])for(const fold of ["xor","and"])
        add(at+"-"+upper+"-"+fold,prefix+upper.toUpperCase()+" · ↑ "+fold.toUpperCase(),
          stackImage("axis"),stack(at,"axis","same",2,fold,upper));
    }
    for(const rows of [2,4,6,8])for(const dir of ["prev","next"])
      add("rows-"+dir+"-"+rows,"−5488 · "+(dir==="prev"?"Назад":"Вперёд")+" · "+rows,
        stackImage("join"),stack(5488,"join",dir,rows));
    for(const [id,label,file] of [["three","Три серпа","three-sides/frame-three-1049"],
        ["before","До сборки","three-sides/frame-1049"],["sides","Обмен боков","three-sides/frame-sides-1049"],
        ["outside","Снаружи","copies-1049/repeat-all-1049-join"],["inside","До центра","copies-1049/inwards-1049-join"]])
      add(id+"-1049","−1049 · "+label,picture(file),shared(id+"-1049"));
    // The positions below correspond to the five seam arrangements and
    // the three Serpinski masks of the 2153 study.
    function seam(index,blend,phaseSerp=0){
      const s=base("level-bit-6-512");
      const positions=[[0,0],...data.seams[index].map(([x,y])=>[x,y,0])];
      for(const f of [4,8])for(let i=0;i<f*f;i++)
        positions.push([i%f*(1024/f+2),1026*(f===4?1:2)+Math.floor(i/f)*(1024/f+2)]);
      Object.assign(s.settings,{freePhasePositions:positions,treeLevels:3,phaseSerp,
        phaseEditing:true,phaseDefault:false,phaseTree:true,phaseRecolor:false,freePhaseBlend:blend,
        allowReducedZoom:true,halfPhaseLayout:"free",seedAxis:false,passSource:"normal",step:16});
      if(!phaseSerp)s.ink.mode="off";
      return Object.assign(s,{frame:2153,apexSide:-1,phase:{factor:2,page:1}});
    }
    for(const blend of ["xor","and","xnor"]){
      const op=blend.toUpperCase();
      for(const mask of [1,2,3])
        add("serp-"+mask+"-"+blend,"−2153 · Серп "+["","2","4","2+4"][mask]+" · "+op,
          picture("serp"),()=>seam(0,blend,mask));
      if(blend!=="xnor")data.seams.forEach((xy,i)=>
        add("seam-"+i+"-"+blend,"−2153 · "+(i?"Авто "+i:"Вручную")+" · "+op,plan([[0,0],...xy]),()=>seam(i,blend)));
    }
    add("blue-4112","−4112 · Карта 85",picture("blue-4112"),shared("blue-4112"));
    add("map-4112","−4112 · Миникарта",picture("blue-map"),shared("blue-4112&layout=original"));
    for(const at of [4112,7840,9920]){
      for(const [view,label,file] of [["assembly","85 внутри",at===9920?"inside-9920":"inside"],
          ["corners","Без центра","only-tips"],["fold","Сгиб к центру","fold"],
          ["lower","Снизу",at===4112?"lower-4112":"lower"],["source","Оригинал","data/original-"+at]]){
        add(view+"-"+at,"−"+at+" · "+label,picture(file),()=>{
          const s=base("level-bit-6-512");
          const lower=view==="lower";
          const phaseTips={view:lower?"assembly":view,lower,order:"0123",lines:false,diagram:false};
          Object.assign(s.settings,{phaseTips,phaseEditing:true,phaseTree:true,phaseDefault:false,
            treeLevels:3,phaseRecolor:false,allowReducedZoom:true,plainReducedZoom:false,fixedExactZoom:false,
            halfPhaseLayout:"free",seedAxis:false,passSource:"normal",step:16});
          return Object.assign(s,{frame:at,lap:0,apexSide:-1,phase:{factor:2,page:1},scrollTop:0,cameras:[]});
        });
      }
    }
    for(const n of [3,16,...Array.from({length:16},(_,i)=>i).filter(i=>i!==3)])
      add("division-"+n,"−4112 · Деление "+n+"/16",picture("phase256"),puzzle("division",n,4112));
    for(const n of [1,4,16,64,256,1024,4096,16384,65536]){
      add("triangle-"+n,"−4112 · Верх · "+n,picture("phase-depth"),puzzle("triangle",n,4112));
      if(n>=64)add("lower-parts-"+n,"−4112 · Низ · "+n,picture("phase-depth"),puzzle("lower",n,4112));
    }
    add("original-1000","−1000 · Начало оси",picture("axis"),puzzle("original",0,1000));
    for(const at of [1024,4112]){
      add("join-"+at,"−"+at+" · Без оси",picture("axis"),puzzle("join",0,at));
      for(const n of [0,1,2,3])
        add("halves-"+at+"-"+n,"−"+at+" · 4-0"+(n&2?4:2)+" + 4-0"+(n&1?4:2),
          picture("axis"),puzzle("halves",n,at));
    }
    const icon=guideIcon();
    for(const at of [336,0,1024]){
      add("grid-"+at,"Сетка XOR · "+at,icon,()=>{
        const s=copy(data.hub.scene);
        const {guide,lens,background}=s.hubView;
        // The film advances the grid once per three consecutive frames.
        const delta=Math.floor(s.frame/3)-Math.floor(at/3);
        for(const i of [0,1])guide.motion.cuts[i]+=delta;
        guide.auto=false;
        Object.assign(guide.motion,{rate:2,linked:true,elapsed:at,stride:1});
        delete s.hubView;
        delete s.fitWindow;
        return Object.assign(s,{frame:at,scrollTop:null,optics:{guide,lens,background}});
      },"films");
    }
    for(const at of [0,6256,6272,47984]){
      add("mirror-"+at,"85 фаз · "+(at?"−"+at:"0"),"preset-previews/mirror-85.png?v=2",
        ()=>Object.assign(base("mirror-85"),{frame:at,mirrorFilm:true}),"films");
    }
    return result;
  }
  window.RhombPuzzlePresets={cards};
})();
