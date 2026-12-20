"use strict";
(() => {
const $=id=>document.getElementById(id);
let bottomTransport,adjacentPair=null;
const guide=$("guide"),guideToggle=$("guideToggle"),openCode=$("openCode");
const general=$("general"),modelGuide=$("modelGuide");
const guideLinks=new Set(["#guide","#motion","#turns","#cycle","#general","#signatures","#filesGuide",
  "#controlsGuide","#fieldGuide","#phasesGuide","#layoutGuide","#paletteGuide","#inks"]);
function guideSize(){
  if(!rawField||modelGuide.hidden||guide.hidden)return;
  const size=$("modelSize"),{width,height}=rawField;
  const text="N = "+rows.value+" · Поле "+width+" × "+height+(sidesMode()?" · Δ "+(height-width):"");
  if(size.textContent!==text)size.textContent=text;
  if(size.hidden)size.hidden=false;
}
function showGuide(open,common=false){
  if(!open||common)motion.pause();
  guide.hidden=!open;
  guideToggle.setAttribute("aria-expanded",String(open));
  guideToggle.textContent=open?"Скрыть описание ↑":"Описание и схемы ↓";
  if(!open)return;
  general.hidden=!common;
  modelGuide.hidden=common;
  $(common?"aboutPlayer":"aboutModel").setAttribute("aria-current","page");
  $(common?"aboutModel":"aboutPlayer").removeAttribute("aria-current");
  guideSize();
}
function openGuideLink(){
  if(!guideLinks.has(location.hash))return;
  const target=$(location.hash.slice(1));
  showGuide(true,general.contains(target));
  // The turn example and period table belong only to СтороныЧерёд.
  const top=target===general||target.closest("[data-guide-model][hidden]");
  (top?guide:target).scrollIntoView();
}
guideToggle.onclick=()=>{
  const open=guide.hidden;
  if(guideLinks.has(location.hash))history.replaceState(history.state,"",location.pathname+location.search);
  showGuide(open);
  if(open)guide.scrollIntoView();
};
window.addEventListener("hashchange",openGuideLink);
document.addEventListener("click",e=>{
  const link=e.target.closest("a[href^='#']");
  if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  if(link.hash==="#studio"&&guide.contains(link))showGuide(false);
  if(link.hash===location.hash&&guideLinks.has(link.hash)){
    e.preventDefault();openGuideLink();
  }
});
const {recipes:album,source,words,gradient}=window.XorColors;
const invertKey="xor.phone.invertColors";
let inverted=false;
try{inverted=localStorage.getItem(invertKey)==="1"}catch{}
$("invert").setAttribute("aria-pressed",String(inverted));
function invertPixels(pixels){
  if(inverted)for(let i=0;i<pixels.length;i++)if(pixels[i]>>>24)pixels[i]=(pixels[i]^0x00ffffff)>>>0;
}
const imageBright=r=>inverted?!r.bright:r.bright;
// Preserve the album's one-based public IDs. The extra inks belong to the player.
const recipes=[...album,
  {tag:"Ч/Б",name:"Чёрно-белая",bright:true,direction:"Белый фон",kind:0,variant:0,
    colors:"ffffff 000000 ffffff 000000 ffffff 000000 ffffff 000000 ffffff 000000 ffffff 000000 ffffff",
    tones:"ffffff ffffff ffffff"},
  {tag:"Серый",name:"Оттенки серого",bright:true,direction:"От центра",kind:0,variant:0,
    colors:"ffffff 505050 404040 000000 e0e0e0 202020 909090 606060 c0c0c0 707070 808080 a0a0a0 b0b0b0",
    tones:"ffffff d8d8d8 909090"},
  {tag:"RGB+ЧБ",name:"RGB + чёрный и белый",bright:false,direction:"Чёрный фон",kind:0,variant:0,
    colors:"ffffff 0000ff 00ff00 000000 ff0000 ff0000 0000ff ffffff 00ff00 ff0000 0000ff ffffff 00ff00",
    tones:"000000 000000 000000"},
  // Append after the three basic palettes to keep existing palette IDs stable.
  {name:"СтороныВсе",bright:false,direction:"Тёмный фон",kind:0,variant:0,
    colors:"fff3e0 000000 ff0095 ffc100 ffe900 dd3624 dc6cff 191d1e 58dc58 ff4040 7c7cff 37c9ff ff9400",
    tones:"151b22 10151a 0a1015"}
];
const allSidePreset=recipes.length-1;
function paletteMap(r){
  const colors=words(r.colors);
  const map=new Map(source.map((key,n)=>[key,colors[n]]));
  if(!r.tag)return map;
  // Also constrain custom colors made in the paint controls.
  return {get(pixel){
    if(map.has(pixel))return map.get(pixel);
    const red=pixel&255,green=pixel>>>8&255,blue=pixel>>>16&255;
    const luma=Math.round(.299*red+.587*green+.114*blue);
    let value;
    if(r.tag==="Серый")value=(0xff000000|luma*0x010101)>>>0;
    else if(r.tag==="Ч/Б"||Math.max(red,green,blue)-Math.min(red,green,blue)<32)
      value=luma>=128?0xffffffff:0xff000000;
    else value=green>red&&green>=blue?0xff00ff00:blue>red?0xffff0000:0xff0000ff;
    map.set(pixel,value);
    return value;
  }};
}
const pics=Array.from(document.querySelectorAll("[data-pic]"));
const params=new URLSearchParams(location.search);
const modePicker=$("playerMode"),modeButtons=[...modePicker.querySelectorAll("[data-model]")];
const modeNames=new Map(modeButtons.map(b=>[b.dataset.model,b.textContent]));
// Old links follow the square layout. Only a saved frame can reopen a retired calculation.
const requestedModel=params.get("model")==="square"?"center":params.get("model");
let model=modeNames.has(requestedModel)?requestedModel:"sides";
modeNames.set("square","РомбоКвадрат · архив");
modeNames.set("centerLegacy","Центр · архив");
const allSides=()=>model==="sidesAll";
const pairMode=()=>model==="sidesPair";
const unitStepMode=id=>id==="sidesAll"||id==="sidesPair";
const squareWindows=()=>allSides()||model==="center"||model==="square";
const centerMode=()=>model==="center"||model==="centerLegacy";
const sidesMode=()=>model==="sides";
function showModel(){
  for(const part of modelGuide.querySelectorAll("[data-guide-model]"))part.hidden=part.dataset.guideModel!==model;
  modelGuide.querySelector('[data-guide-model="'+model+'"] [data-motion-slot]').append($("motion"));
  $("pictures").classList.toggle("squareWindows",squareWindows());
  $("windowShape").classList.toggle("squareWindows",squareWindows());
  document.querySelector('#windowShape [data-shape="diamond"]').textContent=squareWindows()?"Квадрат":"Ромб";
  $("modelTitle").textContent=modeNames.get(model);
  $("modelSize").hidden=true;
  $("orbit").href=sidesMode()?"#cycle":"#guide";
  modePicker.querySelector("span").textContent=modeNames.get(model);
  modePicker.querySelector("summary").setAttribute("aria-label","Сборка · "+modeNames.get(model));
  for(const b of modeButtons)b.setAttribute("aria-pressed",String(b.dataset.model===model));
  $("passView").hidden=$("phaseView").hidden=!sidesMode();
  $("schemeToggle").setAttribute("aria-label",sidesMode()?"Схема движения треугольников и размеры фаз":"Схема поля и размеры фаз");
  modePicker.open=false;
}
showModel();
modePicker.addEventListener("toggle",()=>{
  if(modePicker.open)modePicker.scrollIntoView({block:"nearest"});
});
modePicker.addEventListener("keydown",e=>{
  if(e.key==="Escape"){modePicker.open=false;modePicker.querySelector("summary").focus()}
  if(modePicker.open||!e.key.startsWith("Arrow"))e.stopPropagation();
});
document.addEventListener("pointerdown",e=>{if(!modePicker.contains(e.target))modePicker.open=false});
for(const button of modeButtons)button.onclick=()=>{
  if(!field||busy||film||vertical?.active||layoutEditor?.active)return;
  const next=button.dataset.model;
  if(next===model){modePicker.open=false;return}
  const at=stepOrigin();
  const changeSides=allSides()||next==="sidesAll";
  if(!unitStepMode(model)&&unitStepMode(next))previousStep=step;
  if(next==="sidesAll")previousPalette=presetIndex;
  if(unitStepMode(next))step=1;
  else if(unitStepMode(model))step=previousStep;
  model=next;showModel();syncDisplayModes();
  if(changeSides){
    setPalette(allSides()?allSidePreset:previousPalette,false,false);
    $("paintBox").replaceChildren();mountPaint();
  }
  editingAssembly=false;changes=null;schemeStatsKey="";
  if(schemeDetail.open)schemeDetail.close();
  configure(at);
  modePicker.querySelector("summary").focus({preventScroll:true});
  if(pictures.getBoundingClientRect().bottom<=innerHeight/2)pictures.scrollIntoView({block:"start"});
};
const sidePaths=new Map();
const shapeKey="xor.phone.windowShape";
const shapeButtons=[...$("windowShape").querySelectorAll("button")];
let diamondWindows=true;
try{diamondWindows=localStorage.getItem(shapeKey)!=="rectangle"}catch{}
if(["rectangle","diamond"].includes(params.get("shape")))diamondWindows=params.get("shape")==="diamond";
function syncWindowShape(){
  $("pictures").classList.toggle("rectangles",!diamondWindows);
  for(const button of shapeButtons)
    button.setAttribute("aria-pressed",String((button.dataset.shape==="diamond")===diamondWindows));
}
syncWindowShape();
const schemeKey="xor.phone.showScheme",schemeButton=$("schemeToggle");
const bitsKey="xor.phone.bitsOnly",bitsButton=$("bitsOnly");
const edgesKey="xor.phone.diamondEdges",edgesButton=$("diamondEdgesToggle");
const cellGridKey="xor.phone.cellGrid",cellGridButton=$("cellGridToggle");
let showEdges=true,showCellGrid=true;
let scheme=false,bitsOnly=false,schemeStatsKey="";
const passPair=XorPlayerScheme.mount(()=>{if(!busy)play()});
let passWanted=params.get("diagram")!=="phases",changesOn=params.get("changes")==="1";
let ordinaryOn=!changesOn&&params.get("ordinary")==="1",sourceCache=null;
function currentPlane(){
  if(!current||!rawField.bits)return null;
  if(sourceCache?.at!==current||sourceCache.width!==rawField.width){
    const bits=engine.captureState(current)?.bits;
    if(!bits)return null;
    sourceCache={at:current,width:rawField.width,bits};
  }
  return sourceCache.bits;
}
let changes=null,editingAssembly=sidesMode()&&params.get("assembly")==="1";
const assembly=XorAssembly.mount(state=>{
  if(!sidesMode()||!field||busy)return;
  stop();
  assembly.install(engine,rawField.width,state);
  levelLab.clearHistory();
  const bounds={width:state.size,height:state.size+state.shift};
  while(chain.length&&!phaseGrid(bounds,chain).height)selection.unshift(chain.pop());
  changes=null;schemeStatsKey="";paintRevision++;clearFilm();
  launch(current);
},()=>{editingAssembly=false;paint();$("assemblyOpen").focus()});
$("assemblyField").onclick=()=>schemeButton.click();
$("assemblyPhases").onclick=()=>$("phaseView").click();
$("assemblyOpen").onclick=()=>{
  if(!field||busy)return;
  stop();editingAssembly=true;paint();
  $("assemblyClose").focus({preventScroll:true});
};
function syncPass(){
  const show=scheme&&sidesMode()&&passWanted&&!film;
  pictures.classList.toggle("passView",show);
  $("schemePair").hidden=!show;
  $("passView").setAttribute("aria-pressed",String(passWanted));
  $("phaseView").setAttribute("aria-pressed",String(!passWanted));
  if(!show)editingAssembly=false;
  if(!show||(!editingAssembly&&!ordinaryOn))sourceCache=null;
  $("assemblyEdit").hidden=!editingAssembly;
  $("schemePair").classList.toggle("editing",editingAssembly);
  if(!show||editingAssembly)passPair.clear();
  if(!editingAssembly)assembly.clear();
  return show;
}
try{
  scheme=localStorage.getItem(schemeKey)==="1";
  bitsOnly=!scheme&&localStorage.getItem(bitsKey)==="1";
  showEdges=localStorage.getItem(edgesKey)!=="0";
  showCellGrid=localStorage.getItem(cellGridKey)!=="0";
}catch{}
if(params.has("scheme")){scheme=params.get("scheme")==="1";bitsOnly=false}
if(editingAssembly){scheme=passWanted=true;bitsOnly=false}
if(params.has("bits")){bitsOnly=params.get("bits")==="1";scheme=false}
function syncDiamondEdges(){
  edgesButton.hidden=!bitsOnly||!diamondWindows;
  edgesButton.setAttribute("aria-pressed",String(showEdges));
  edgesButton.title=showEdges?"Скрыть границы ромбов":"Показать границы ромбов толщиной в один пиксель";
  edgesButton.textContent=showEdges?"◇ 1 px":"◇ 0 px";
  $("pictures").classList.toggle("hideDiamondEdges",!showEdges);
}
function syncCellGrid(){
  cellGridButton.hidden=scheme;
  cellGridButton.setAttribute("aria-pressed",String(showCellGrid));
  cellGridButton.textContent=showCellGrid?"Сетка вкл":"Сетка выкл";
  cellGridButton.title=(showCellGrid?"Скрыть":"Показать")+" границы ячеек при увеличении 4× и 8×";
}
function syncDisplayModes(){
  bottomTransport?.sync();
  syncDiamondEdges();
  syncCellGrid();
  $("studio").classList.toggle("bitsOnly",bitsOnly);
  $("studio").classList.toggle("measured",scheme);
  bitsButton.setAttribute("aria-pressed",String(bitsOnly));
  bitsButton.title=bitsOnly?"Вернуть фон и подписи":"Убрать фон и оставить только ячейки битов";
  schemeButton.setAttribute("aria-pressed",String(scheme));
  schemeButton.title=scheme?"Вернуть рисунок с битами":sidesMode()?"Показать движение треугольников, контуры ромбов и размеры фаз":"Показать форму поля, размеры фаз и изменения битов";
  $("schemeStats").hidden=!scheme;
  $("schemeTools").hidden=!scheme;
  $("ordinaryBits").setAttribute("aria-pressed",String(ordinaryOn));
  $("passBits").setAttribute("aria-pressed",String(ordinaryOn));
  $("ordinaryLegend").hidden=!ordinaryOn;
  $("bitChanges").setAttribute("aria-pressed",String(changesOn));
  $("changeLegend").hidden=!changesOn;
  if(!scheme||!changesOn)changes=null;
}
syncDisplayModes();
let film=null,filmDensity=0,paintRevision=0;
let preferredDepth=2,visibleDepth=0,lastAvailable=-1;
const depthKey="xor.phone.sideDepth";
try{
  const saved=localStorage.getItem(depthKey);
  if(saved!==null&&[0,1,2,3].includes(Number(saved)))preferredDepth=Number(saved);
}catch{}
const requestedDepth=[1,4,16,64].indexOf(Number(params.get("phases")));
if(requestedDepth>=0)preferredDepth=requestedDepth;
const phaseDepthButtons=[$("phaseCount"),$("filmPhases")].flatMap(group=>[0,1,2,3].map(depth=>{
  const button=document.createElement("button");
  button.dataset.depth=String(depth);button.textContent=String(4**depth);
  button.setAttribute("aria-label",depth?"Показать "+4**depth+" фаз на последнем уровне":"Только поле, без фаз");
  button.setAttribute("aria-pressed",String(depth===preferredDepth));
  button.onclick=()=>choosePhaseDepth(depth);group.append(button);
  return button;
}));
const phaseRomans=["","I","II","III","IV"];
function phaseTag(path,full=true){
  const tag=document.createElement("span"),name=document.createElement("span"),bits=document.createElement("span");
  tag.className="phaseTag";name.className="phaseRoman";bits.className="phaseBits";
  name.textContent=(full?path:[path.at(-1)]).map(n=>phaseRomans[n]).join(" → ");
  bits.setAttribute("aria-hidden","true");
  for(let cell=1;cell<=4;cell++){
    const bit=document.createElement("i");
    if(cell===path.at(-1))bit.dataset.picked="";
    bits.append(bit);
  }
  tag.append(name,bits);
  return tag;
}
function addCorners(parent,path){
  sidePaths.set(parent,path);
  if(path.length===3)return;
  for(let i=1;i<=4;i++){
    const next=[...path,i],tile=document.createElement("div");
    tile.dataset.sub=next.join("→");
    tile.tabIndex=0;
    tile.setAttribute("role","img");
    tile.setAttribute("aria-label","Подфаза "+next.map(n=>phaseRomans[n]).join(" → "));
    tile.append(document.createElement("canvas"),phaseTag(next,false));
    let container=parent.parentElement;
    if(next.length===2){
      container=document.createElement("div");
      container.className="branch";
      parent.parentElement.append(container);
    }
    container.append(tile);
    addCorners(tile,next);
  }
}
const phaseLinks=pics.slice(1).map((pic,i)=>{
  const n=i+1;
  pic.querySelector("span").replaceWith(phaseTag([n]));
  addCorners(pic,[n]);
  const tile=document.createElement("div"),go=document.createElement("button");
  tile.className="phaseTile";
  go.className="phaseGo";
  const caption=document.createElement("span");
  caption.textContent="Перейти\nв фазу";
  go.append(caption);
  go.setAttribute("aria-label","Перейти в фазу "+phaseRomans[n]);
  go.onclick=()=>level(n);
  go.disabled=true;
  pic.replaceWith(tile);
  tile.append(pic,go);
  return go;
});
function availableDepth(){
  return Math.min(3,Math.floor(Math.log2(Math.min(field.width,field.height))));
}
function choosePhaseDepth(depth){
  if(!field||busy||depth>availableDepth())return;
  if(film?.spirals){
    if(!depth||depth===film.spirals.depth)return;
    film.spirals.depth=depth;
    paint();
    return;
  }
  if(scheme&&sidesMode()&&passWanted&&!film){
    passWanted=false;
    if(depth===preferredDepth)paint();
  }
  if(depth===preferredDepth&&(!layoutEditor?.showing||layoutEditor.showingParts===(depth===0)))return;
  layoutEditor?.selectDepth(depth);
  preferredDepth=depth;
  try{localStorage.setItem(depthKey,String(preferredDepth))}catch{}
  if(!preferredDepth){sideFocus=null;selectPic(0)}
  if(layoutEditor?.showing&&engine.calculatedFrame!==current){
    reel.job=null;
    launch(current);
  }else paint();
}
const controls=Array.from(document.querySelectorAll("fieldset"));
const frame=$("frame"), from=$("from"), to=$("to"), preset=$("preset");
function choices(id,values,initial,label,title,onchange){
  const group=$(id);
  const buttons=values.map(value=>{
    const b=document.createElement("button");
    b.textContent=label(value);
    b.setAttribute("aria-label",title(value));
    b.onclick=()=>{if(value!==state.value){state.value=value;onchange(value)}};
    group.append(b);
    return b;
  });
  const state={
    get value(){return values[buttons.findIndex(b=>b.getAttribute("aria-pressed")==="true")]},
    set value(n){buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(values[i]===Number(n))))},
    limit(n){buttons.forEach((b,i)=>b.disabled=values[i]>n)}
  };
  state.value=initial;
  return state;
}
const heights=Object.keys(XorPeriod).map(Number);
const requestedHeight=Number(params.get("n"));
const requestedSpiralDepth=Number(params.get("spirals"));
let openSpirals=[1,2,3].includes(requestedSpiralDepth);
let openFilm=openSpirals||params.get("film")==="1";
let vertical,openVerticalOnLoad=!openFilm&&(params.get("vertical")==="1"||params.get("film")==="vertical");
const rows=choices("rows",heights,heights.includes(requestedHeight)?requestedHeight:pairMode()?512:allSides()?256:1024,
  String,n=>n+" строк",()=>configure(+frame.value));
const fps=choices("fps",[1,2,5,10,20],5,String,n=>"Кадров в секунду — "+n,updateTracks);
let previousStep=2,step=unitStepMode(model)?1:2;
const stride=choices("stride",[1,2,3,4,8],step,String,n=>"Шаг "+n,setStep);
// Only the original assembly has a verified period table. For other
// calculations use the same frame limits as a finite playback window.
function orbit(){
  const range=XorPeriod[rows.value];
  return sidesMode()?range:{start:0,last:range.last,period:range.last+1};
}
const fmt=n=>n.toLocaleString("ru");
function setStep(value,redraw=true){
  step=film?.spirals?1:Math.min(orbit().period,Math.max(1,Math.round(Number(value)||1)));
  stride.value=step;
  $("delta").value=step;
  const number=$("stepNumber");
  number.textContent=String(step);
  const digits=number.textContent.length;
  // Fit the run between the sloping left tip and the vertical Play edge at x=39.
  number.setAttribute("x",digits===1?24:digits===2?23:21);
  number.style.fontSize=Math.max(9,Math.min(24,39/digits))+"px";
  if(digits>4){
    number.setAttribute("lengthAdjust","spacingAndGlyphs");
    number.setAttribute("textLength","28");
  }else number.removeAttribute("textLength");
  number.setAttribute("aria-label","Шаг в кадрах — "+step);
  updateStepTargets();
  updateTracks();
  if(field&&redraw)showView(true);
}
// One round of the two source axes, independent of the much longer XOR period.
// One pass per frame. The two source columns reflect at opposite ends.
function triangleMotion(at,n){
  const half=n/2,t=(at-1)%(2*n);
  const x=t<=half?-t:t<=3*half?t-n:2*n-t;
  return {x,direction:t<half||t>=3*half?-1:1,upper:n+x,lower:n-x};
}
function mountMotion(){
  const section=$("motion"),range=$("motionRange"),toggle=$("motionPlay");
  const names=["Старт","Край","Центр","Край","Возврат"];
  let n,half,marks,animation=0;
  const stops=names.map((name,i)=>{
    const label=document.createElement("div"),button=document.createElement("button");
    label.append(button,document.createTextNode(name));
    $("motionStops").append(label);
    button.onclick=()=>select(marks[i]);
    return button;
  });
  const plural=new Intl.PluralRules("ru");
  const steps={one:"шаг",few:"шага",many:"шагов"};
  const hide=(id,hidden)=>$(id).toggleAttribute("hidden",hidden);
  const transform=(node,value)=>node.setAttribute("transform",value);
  const tracks=["oddTrack","evenTrack"].map(id=>{
    const group=$(id);
    return {group,lower:group.querySelector("g")};
  });
  function foldSquare(progress){
    const angle=180*progress*progress*(3-2*progress);
    for(let i=0;i<4;i++){
      const x=i%2?266:166,y=i<2?75:175;
      transform($("squareFolds").children[i],"rotate("+angle+" "+x+" "+y+")");
    }
  }
  function paintPendulum(at){
    // Each branch moves on its own turn. In sidesAll both halves travel together.
    const center=centerMode(),square=model==="square";
    const all=allSides(),compact=model==="center"||all,middle=compact?3*n/4:n;
    const active=(at-1)%2;
    const axes=[];
    tracks.forEach(({group,lower},i)=>{
      const pass=triangleMotion(1+Math.floor((at-1+i)/2),compact?half:n);
      const sign=i?1:-1,dx=sign*pass.x,dir=sign*pass.direction;
      const x=100*dx/half;
      transform(group,"translate("+(216+x)+" "+(center?74:25)+") scale("+dir+" 1)");
      transform(lower,all?"translate(0 200) scale(1 -1)":"translate("+(-2*x*dir)+" 200) rotate(180)");
      group.toggleAttribute("hidden",at===1&&(square||i===1));
      group.classList.toggle("current",i===active);
      axes.push(dx);
      if(center){
        // Invert the four local coordinate maps in paintCenterPlacement.
        const u=-dx/half,v=(1-Math.abs(u))/2;
        const points=compact
          ?[[-u,v],[u,2-v],[v-1,1-u],[1-v,1+u]]
          :[[u,v],[u,-v],[u,2-v],[v-1,1+u],[1-v,1-u]];
        const copies=$(i?"evenCopies":"oddCopies");
        copies.lastElementChild.toggleAttribute("hidden",compact);
        copies.classList.toggle("current",i===active);
        copies.toggleAttribute("hidden",at===1&&i===1);
        points.forEach(([a,b],k)=>transform(copies.children[k],"translate("+(120+a*72)+" "+(80+b*72)+")"));
      }
    });
    if(square){
      $("squareSeed").classList.toggle("initial",at===1);
      hide("squareFolds",at!==1);
      if(at===1)foldSquare(1);
    }
    const axis=axes[active];
    if(all){
      // Keep the diagram steady during fast playback. Resolve parity on pause.
      $("allCopies").classList.toggle("even",active===1);
    }
    if(section.classList.contains("running")&&at>1){
      $("motionPositions").textContent="Нечётный "+(middle+axes[0])+"　·　Чётный "+(middle+axes[1]);
      $("motionStatus").textContent=at===marks[1]||at===marks[3]?"Разворот обеих ветвей.":at===marks[2]?"Встреча в центре.":"Столбцы верхних вершин";
      return;
    }
    const label=square&&at===1?"Начальный квадрат":all?"Ось "+(middle+axis):center?"Вершина "+(middle+axis):
      "Верх "+(n+axis)+"　·　Низ "+(n-axis);
    $("motionPositions").textContent=label;
    $("motionDescription").textContent=label+". "+$("passLegend").textContent;
    $("motionStatus").textContent=square&&at===1?"Квадрат из четырёх повёрнутых четвертей.":
      (active?"Чётный":"Нечётный")+" проход · "+(Math.abs(axis)===(compact?half/2:half)?"разворот":axis===0?"центр":"смещение "+(axis>0?"+":"")+axis);
  }
  function paintFour(at){
    // Frame 1 seeds the four cones. Frame 2 is the first centred stamp.
    const radius=n/4,t=Math.max(0,at-2);
    const col=radius-Math.abs((t+radius)%n-2*radius);
    const dir=t<radius||t>=3*radius?1:-1;
    hide("fourSeed",at!==1);
    hide("fourPasses",at===1);
    hide("fourArrows",at===1);
    for(let i=0;i<4;i++){
      const turn="rotate("+90*i+") ",x=-52*col/radius;
      transform($("fourPasses").children[i],turn+"translate("+x+" -52)");
      transform($("fourArrows").children[i],turn+"translate("+x+" -52) scale("+(-dir*.8)+" .8)");
    }
    const label=at===1?"Четыре исходных треугольника":"Сдвиг "+(col>0?"+":"")+col+"　·　Радиус "+radius;
    $("motionPositions").textContent=label;
    $("motionDescription").textContent=label+". Четыре прохода с разворотом у границ поля.";
    $("motionStatus").textContent=at===1?"Старт из общего центра.":(Math.abs(col)===radius?"Разворот. ":"")+
      (dir>0?"Сверху ←  справа ↑  снизу →  слева ↓":"Сверху →  справа ↓  снизу ←  слева ↑");
  }
  function paintAt(at){
    range.value=at;
    $("motionFrame").value="Кадр "+at;
    range.setAttribute("aria-valuetext","Кадр "+at+" из "+range.max);
    $("motionBack").disabled=at===1;
    $("motionNext").disabled=at===+range.max;
    stops.forEach((button,i)=>button.setAttribute("aria-pressed",String(at===marks[i])));
    if(model==="four")return paintFour(at);
    if(!sidesMode()&&!pairMode())return paintPendulum(at);
    hide("motionPrior",!pairMode()||at<2);
    if(pairMode()){
      const shift=100*triangleMotion(Math.max(1,at-1),n).x/half;
      transform($("priorUpper"),"translate("+(216+shift)+" 25)");
      transform($("priorLower"),"translate("+(216-shift)+" 225) scale(1 -1)");
      $("pairMotionNote").textContent="Слева кадр "+(at-1)+", справа "+at+". Пунктир показывает предыдущее положение треугольников.";
    }
    const t=at-1;
    // The first pass draws at the centre. At each limit point to the next step.
    const {x,direction,upper,lower}=triangleMotion(at,n);
    for(const [id,sign,y] of [["motionTop",1,25],["motionBottom",-1,225]]){
      $(id).setAttribute("transform","translate("+(216+sign*100*x/half)+" "+y+")");
      $(id+"Arrow").setAttribute("transform","scale("+sign*direction+" 1)");
    }
    $("motionPositions").textContent=(pairMode()?(at-1)+" | "+at+" · ":"")+"Верх "+upper+"　·　Низ "+lower;
    $("motionDescription").textContent="Столбцы вершин. Верхняя "+upper+
      (direction<0?" идёт влево, нижняя "+lower+" вправо":" идёт вправо, нижняя "+lower+" влево");
    const remaining=half-direction*x;
    $("motionStatus").textContent=Math.abs(x)===half
      ?"Разворот. Верх "+(x<0?"слева, низ справа.":"справа, низ слева.")
      :(t===2*n?"Возврат в центр. ":x===0?"В центре. ":"")+
        "До разворота — "+remaining+" "+steps[plural.select(remaining)]+".";
  }
  function setPlaying(on){
    section.classList.toggle("running",on);
    toggle.textContent=on?"Ⅱ":"▶";
    toggle.setAttribute("aria-pressed",String(on));
    toggle.title=toggle.ariaLabel=on?"Пауза на схеме":"Показать движение до конца круга";
  }
  function pause(){
    if(!animation)return;
    cancelAnimationFrame(animation);
    animation=0;
    setPlaying(false);
    paintAt(+range.value);
  }
  function select(at){
    pause();
    paintAt(Math.max(1,Math.min(+range.max,at)));
  }
  toggle.onclick=()=>{
    if(animation){pause();return}
    if(range.value===range.max)paintAt(1);
    setPlaying(true);
    let origin=+range.value;
    const seed=origin===1&&(model==="square"||model==="four");
    const begin=performance.now(),fold=seed&&model==="square";
    let start=begin+(fold?1350:seed?650:0);
    if(fold)foldSquare(0);
    const speed=(marks[2]-marks[1])/2500;
    function tick(now){
      if(fold&&origin===1&&+range.value===1)foldSquare(clamp((now-begin)/1050,0,1));
      // Always land exactly on each landmark and hold it briefly.
      const end=model==="four"&&origin===1?2:marks.find(mark=>mark>origin);
      const at=Math.min(end,origin+Math.floor(Math.max(0,now-start)*speed));
      if(at!==+range.value)paintAt(at);
      if(at===+range.max){pause();return}
      if(at===end){origin=end;start=now+500}
      animation=requestAnimationFrame(tick);
    }
    animation=requestAnimationFrame(tick);
  };
  $("motionBack").onclick=()=>select(+range.value-1);
  $("motionNext").onclick=()=>select(+range.value+1);
  range.oninput=()=>select(+range.value);
  section.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1}[e.key];
    if(delta){e.preventDefault();select(+range.value+delta)}
    if(e.code==="Space"&&e.target===range){
      e.preventDefault();
      if(!e.repeat)toggle.click();
    }
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
  if(window.IntersectionObserver){
    new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)pause()}).observe(section);
  }
  function configure(rows){
    pause();
    n=Number(rows);
    half=n/2;
    const sides=sidesMode()||pairMode(),four=model==="four",center=centerMode(),square=model==="square";
    const all=allSides(),compact=model==="center"||all;
    const stride=four?n/4:sides||compact?half:n;
    marks=names.map((_,i)=>1+i*stride+(four&&i>0?1:0));
    range.max=marks[4];
    hide("sideTracks",!sides);
    hide("pendulumTracks",sides||four);
    hide("fourTracks",!four);
    hide("sideResult",!sides);
    hide("sideNote",!sides);
    hide("passResult",sides);
    hide("passNote",sides);
    hide("squareSeed",!square);
    hide("centerCopies",!center);
    hide("allCopies",!all);
    hide("centerCap",compact);
    $("centerCopies").setAttribute("viewBox",compact?"38 70 164 164":"0 0 240 240");
    $("centerCopies").setAttribute("aria-label",compact?"Квадрат из двух боковых копий и двух отражений":"Треугольник в центре и четыре его отражения");
    hide("oddLower",center);
    hide("evenLower",center);
    $("motionTitle").textContent=pairMode()?"Предыдущий и текущий кадры":sides?"Два ромба «СтороныЧерёд»":"Ход · "+modeNames.get(model);
    $("motionField").textContent=four?"Общее поле "+(n+1)+" × "+(n+1):
      "Исходное поле "+(compact?3*half-1:2*n-1)+" × "+(center?half:n-1);
    $("motionMin").textContent=half;
    $("motionMid").textContent=n;
    $("motionMax").textContent=3*half;
    $("motionPeriod").textContent=2*n;
    const base=pairMode()?512:1024,shift=Math.round(394*n/base);
    $("motionShift").textContent="При N = "+base+" сдвиг равен 394. Для других N берётся ближайшее целое к 394 × N/"+base+".";
    hide("pairMotionNote",!pairMode());
    $("sideResult").querySelector("svg").toggleAttribute("hidden",pairMode());
    $("geometry").textContent=(pairMode()?"Пара ":"Сборка ")+((pairMode()?2:1)*(n-1))+" × "+(n-1+shift)+" · Δ = "+shift;
    $("sweepOutline").setAttribute("d",all?"M66 125 166 25H266L366 125 266 225H166Z":compact?"M66 173 166 74H266L366 173Z":center?"M16 173 116 74H316L416 173Z":"M16 125 116 25H316L416 125 316 225H116Z");
    $("trackAxes").setAttribute("d",all?"M166 25V225M216 25V225M266 25V225M66 125H366":compact?"M166 74V173M216 74V173M266 74V173":center?"M116 74V173M216 74V173M316 74V173":"M116 25V225M216 25V225M316 25V225M16 125H416");
    $("passGeometry").textContent=all?"Сборка "+(2*n-2)+" × "+(3*half-2)+" · XNOR":four?"Четыре прохода · шаг 1":center?"Сборка "+n+" × "+(compact?n:3*half):
      square?"Стартовый квадрат "+(n-1)+" × "+(n-1):"Размах от "+half+" до "+(3*half);
    $("passLegend").textContent=four?"Четыре цветных ромба двигаются одновременно. Каждый следующий повёрнут на 90°. У внешнего контура видна только часть прохода внутри поля.":
      "Бирюзовая ветвь работает на нечётных кадрах, оранжевая — на чётных. Стрелка показывает следующий шаг своей ветви. На паузе текущий проход выделен ярче.";
    $("passHint").textContent=four?"Кадр 1 задаёт начальные биты. С кадра 2 положения повторяются через "+n+" шагов.":
      (all?"Л — левая сторона. П ↓ — правая с переворотом. На паузе цвет каждой пары показывает её ветвь. ":
       compact?"Точки одного цвета отмечают одну клетку во всех четырёх частях. Бирюзовые треугольники — отражения, оранжевые — копии. ":
       center?"Точки одного цвета показывают одну и ту же позицию в пяти частях сборки. Цвет соответствует ветви. ":
       square?"На старте четыре четверти поворачиваются на 180° и заполняют углы квадрата. Со второго кадра по нему идут проходы. ":
       "У каждой ветви верхняя и нижняя вершины расходятся в разные стороны и встречаются в середине. ")+
      "На полный ход обеих ветвей уходит "+(4*stride)+" шагов.";
    const places=["Старт","Первый разворот","Середина","Второй разворот","Возврат"];
    stops.forEach((button,i)=>{
      button.textContent=marks[i];
      button.title=button.ariaLabel=places[i]+" · кадр "+marks[i];
    });
    select(1);
  }
  return {configure,pause};
}
function setLimits(){
  motion.configure(rows.value);
  $("motionShow").hidden=busy;
  const {start,last,period}=orbit();
  for(const el of [frame,from,to,$("at"),$("begin"),$("end")]){
    el.max=last;
    if(+el.value>last)el.value=last;
  }
  $("delta").max=period;
  $("modelRange").hidden=sidesMode();
  $("modelRange").textContent="Для N = "+rows.value+" доступны кадры от 0 до "+fmt(last)+". Период этой сборки не определён.";
  $("orbit").textContent=sidesMode()?"Цикл "+fmt(start)+" – "+fmt(last)+"\nПериод "+fmt(period):"Кадры 0 – "+fmt(last);
  setStep(step);
}
function following(at,count=1){
  const {start,period,last}=orbit();
  const n=at+step*count;
  return n>last?start+(n-start)%period:n;
}
// Advance from the last requested step even while the engine is still seeking.
let queuedStep=null;
function stepOrigin(){
  return queuedStep?.id===version?queuedStep.at:current;
}
function updateStepTargets(){
  const origin=stepOrigin();
  for(const [id,title,at] of [["back","Назад",Math.max(0,origin-step)],["next","Вперёд",following(origin)]]){
    $(id+"Frame").textContent=String(at);
    const label=title+" · кадр "+at+" · шаг "+step;
    $(id).setAttribute("aria-label",label);
    $(id==="back"?"leftStep":"rightStep").setAttribute("aria-label",label);
  }
}
const targetName=n=>n?"Фаза "+phaseRomans[n]:"Поле";
const target=choices("target",[1,0,2,3,4],0,n=>phaseRomans[n]||"◇",targetName,selectPic);
const quality=choices("quality",[135,270,540,1080,2160],1080,String,n=>n+" × "+n*20/9,showResolution);
const watermark=window.ZerkaliusWatermark;
let openWatermarkDialog;
let checkpointUI=null,paintState={};
function registerHide(isHidden,hide){
  openWatermarkDialog=watermark.mountCodeDialog(document.body,isHidden,hide);
  openCode.onclick=openWatermarkDialog;
  return openWatermarkDialog;
}
// Remember only the display choice in this tab. The code stays in the dialog.
const hiddenKey="xor.phone.player.hideSigns";
let restoreHidden=false;
try{restoreHidden=sessionStorage.getItem(hiddenKey)==="1"}catch{}
const settings=XorMark.mount($("marks"),()=>{
  try{
    if(settings.font===4)sessionStorage.setItem(hiddenKey,"1");
    else sessionStorage.removeItem(hiddenKey);
  }catch{}
  showSample();
  if(field)paint();
},true,registerHide,restoreHidden);
// The signature picker is shared with pages that still use native tooltips.
for(const key of $("marks").querySelectorAll(".key[title]")){
  key.setAttribute("aria-label",key.title);
  key.removeAttribute("title");
}
let presetIndex=0;
let rawField,chain=[],autoSave=params.get("save")==="1";
function phaseGrid(source,path){
  let dx=0,dy=0,step=1;
  for(const n of path){
    dx+=((n-1)%2)*step;dy+=((n-1)>>1)*step;step*=2;
  }
  const width=Math.ceil((source.width-dx)/step),height=Math.ceil((source.height-dy)/step);
  return {dx,dy,step,width,height};
}
// Count sampled rows in half-open intervals of the original field. The lower
// diamond can start on a different residue even at the same phase depth.
function schemeMeasures(path){
  const {width,height,dy,dx,step}=phaseGrid(rawField,path);
  const size=rawField.width,shift=rawField.height-size;
  const before=end=>Math.max(0,Math.ceil((end-dy)/step));
  const upper=before(size),offset=before(shift),lower=height-offset;
  return {width,height,dx,dy,step,upper,lower,offset,overlap:Math.max(0,upper-offset)};
}
function schemeLabel(path){
  return path.length?path.map(n=>phaseRomans[n]).join("·"):"Поле";
}
// Count every sampled cell once. Shallower phases sum the corresponding
// residue classes of the deepest visible level, including odd final rows.
function schemeCounts(base,depth){
  const {width,height,dx,dy,step}=phaseGrid(rawField,base);
  const size=2**depth,mask=size-1,counts=new Uint32Array(size*size*2);
  const {bits,width:pitch}=rawField;
  if(bits)for(let y=0;y<height;y++){
    const bucket=(y&mask)*size;
    let p=(dy+y*step)*pitch+dx;
    for(let x=0;x<width;x++,p+=step){
      const bit=bits[p];
      if(bit===0||bit===1)counts[2*(bucket+(x&mask))+bit]++;
    }
  }
  return path=>{
    const grid=phaseGrid({width,height},path);
    let zeros=0,ones=0;
    for(let y=grid.dy;y<size;y+=grid.step)for(let x=grid.dx;x<size;x+=grid.step){
      const k=2*(y*size+x);
      zeros+=counts[k];ones+=counts[k+1];
    }
    return [zeros,ones];
  };
}
const schemeRows=[],schemeIndex=new Map();
const schemeMeasure=n=>n+(n%2?"Н":"Ч");
const overlapLabel=(upper,offset)=>offset>upper?"Зазор "+schemeMeasure(offset-upper):"XOR "+schemeMeasure(upper-offset);
const schemeDetail=$("schemeDetail");
let enlargedPhase=null;
function schemeDetails(path){
  const {width,height,upper,lower,offset,overlap,dx,dy,step}=schemeMeasures(path);
  const measure=schemeMeasure;
  const main=path.length===chain.length;
  const row=document.createElement(main?"div":"details"),heading=document.createElement(main?"strong":"summary");
  heading.textContent=schemeLabel(path)+"  "+measure(width)+" × "+measure(height);
  row.append(heading);
  if(main)row.append(document.createElement("br"));
  const top=document.createElement("span"),bottom=document.createElement("span");
  top.className="upper";bottom.className="lower";
  top.textContent="↑ "+measure(upper);bottom.textContent="↓ "+measure(lower);
  if(sidesMode())row.append(top,"  ",bottom,document.createElement("br"),"Δ "+measure(offset)+" · "+overlapLabel(upper,offset));
  const split=n=>"Ч "+Math.floor(n/2)+" · Н "+Math.ceil(n/2);
  const lines=["Строки "+split(height),"Столбцы "+split(width)];
  if(step>1)lines.push("Начало "+measure(dy+1)+" / "+measure(dx+1)+" · ×"+step);
  for(const line of lines)row.append(document.createElement("br"),line);
  const output=document.createElement("span");
  output.className="counts";
  row.append(output);
  const item={output,path:path.slice(chain.length),title:heading.textContent,lines,
    width,height,upper,lower,offset,overlap};
  schemeRows.push(item);
  schemeIndex.set(item.path.join(""),item);
  row.title=(sidesMode()?"Ширина × высота. Высоты верхнего и нижнего ромбов, сдвиг и перекрытие в строках.":"Ширина × высота.")+
    (step>1?" Первая строка "+(dy+1)+", первый столбец "+(dx+1)+", шаг "+step+".":"");
  return row;
}
function updateSchemeStats(){
  if(!scheme||!rawField)return;
  if(changesOn)$("changeFrames").textContent=!current?"До первого прохода":
    changes?.at===current?(current-1)+" → "+current:"Расчёт изменений…";
  const {upper,lower,direction}=triangleMotion(current,rawField.width+1);
  $("schemeMotion").textContent=!sidesMode()?modeNames.get(model)+" · "+current:current
    ?"Верх "+upper+(direction<0?" ←":" →")+" · Низ "+lower+(direction<0?" →":" ←")
    :"До первого прохода";
  const key=[model,rawField.width,rawField.height,chain.join(""),visibleDepth].join(":");
  if(key!==schemeStatsKey){
    schemeStatsKey=key;
    schemeRows.length=0;schemeIndex.clear();
    $("schemeField").replaceChildren(schemeDetails(chain));
    const list=$("schemePhases"),items=[];
    for(let depth=1;depth<=visibleDepth;depth++){
      for(const path of sidePaths.values())if(path.length===depth)items.push(schemeDetails([...chain,...path]));
    }
    list.replaceChildren(...items);
    list.scrollTop=0;
  }
  const counts=schemeCounts(chain,visibleDepth);
  for(const {output,path} of schemeRows){
    const [zeros,ones]=counts(path);
    output.textContent="0 × "+zeros+" · 1 × "+ones;
  }
  if(schemeDetail.open)enlargeScheme(enlargedPhase);
}
// The dimensions refer to the sampled rows, while the extension lines follow
// the exact projected tips (including half-cell offsets in even phases).
function schemeDrawing(item,w,h,box,diamond,detail=false){
  const {title,lines,output,width,height,upper,lower,offset,overlap}=item;
  const {l,r,t,b,second,firstEnd}=box,m=schemeMeasure;
  const cx=(l+r)/2,cy=(t+b)/2,ink="#f2f7fb",blue="#8ff9f9",orange="#ffce90";
  const fs=detail?13:clamp(Math.min(w/23,h/27),9,14);
  const parts=[];
  function text(label,x,y,color=ink,vertical=false,max=w-8){
    const length=label.length*fs*.75;
    const fit=length>max?' textLength="'+Math.max(1,max)+'" lengthAdjust="spacingAndGlyphs"':"";
    const counts=label===output.textContent?' class="schemeBitCount"':"";
    parts.push('<text'+counts+' transform="translate('+x+' '+y+')'+(vertical?' rotate(-90)':'')+
      '" fill="'+color+'" style="font-size:'+fs+'px"'+fit+'>'+label+'</text>');
  }
  function line(d,color,kind=""){
    parts.push('<path class="'+kind+'" d="'+d+'" stroke="'+color+'"/>');
  }
  // End ticks remain visible for spans too short for an internal arrow.
  function dim(x,y,end,vertical,label,color){
    const start=vertical?y:x,span=end-start;
    if(span<=0)return;
    const point=(a,c)=>vertical?(x+c)+" "+a:a+" "+(y+c);
    const tick=a=>"M"+point(a,-4)+" L"+point(a,4);
    const arrow=(a,s)=>"M"+point(a+s,-2.5)+" L"+point(a,0)+" L"+point(a+s,2.5);
    line("M"+point(start,0)+" L"+point(end,0)+tick(start)+tick(end)+
      (span>18?arrow(start,5)+arrow(end,-5):""),color);
    if(span>=fs*2)text(label,vertical?x:(x+end)/2,vertical?(y+end)/2:y,color,vertical,span-10);
  }
  if(!sidesMode()){
    if(detail){
      dim(l,t-18,r,false,m(width),ink);
      dim(l-18,t,b,true,m(height),ink);
      text(title,w/2,18,ink);
      [...lines,output.textContent].forEach((label,i)=>text(label,w/2,b+24+18*i,ink));
    }else if(w>65&&h>32)text(title,w/2,Math.max(fs+2,t-fs),ink,false,w-8);
    return parts.join("");
  }
  const compact=diamond||w<150||h<158||r-l<fs*7||b-t<fs*10||l<0||r>w||t<0||b>h;
  if(compact){
    // Keep text inside the inscribed square of a clipped diamond.
    const maxW=diamond?Math.min(w,(b-t)*.54):w;
    const maxH=diamond?Math.min(h,(b-t)*.44):h;
    const x=clamp(cx,maxW/2,w-maxW/2),y=clamp(cy,maxH/2,h-maxH/2);
    const content=[title,"↑ "+m(upper)+"   ↓ "+m(lower),"Δ "+m(offset)+" · "+overlapLabel(upper,offset),...lines,output.textContent];
    // Keep labels clear of the shared XOR region.
    const gap=fs*1.35,space=Math.max(0,firstEnd-second)/4+fs;
    const room=diamond?Math.min((b-t)*.31,y,h-y):Math.min(y,h-y);
    if(maxW>=fs*14&&room>=space+3.5*gap){
      content.forEach((label,i)=>{
        const dy=i<3?-space-(2-i)*gap:space+(i-3)*gap;
        const limit=diamond?Math.min(maxW,b-t-2*Math.abs(dy)-2*fs):maxW;
        text(label,x,y+dy,ink,false,limit-6);
      });
    }else if(maxW>=42&&maxH>fs*1.4&&room>fs){
      text(title,x,y-Math.min(space,room-fs),ink,false,maxW-4);
    }
    return parts.join("");
  }
  if(detail){
    for(const [a,z,color] of [[t,firstEnd,blue],[second,b,orange]]){
      const mid=(a+z)/2;
      line("M"+cx+" "+a+" L"+r+" "+mid+" L"+cx+" "+z+" L"+l+" "+mid+"Z",color,"shape");
    }
  }
  const gap=fs*1.55,outer=Math.min(l,w-r)>=gap*2.3;
  const ax=outer?l-gap:gap*.6,bx=outer?r+gap:w-gap*.6;
  const left=ax+(outer?-gap:gap),right=bx+(outer?gap:-gap);
  const head=t>=2.8*fs?t-1.5*fs:fs*1.3;
  const footer=Math.min(b+gap,h-gap*lines.length-fs);
  const outside=outer&&t>=2.8*fs&&footer>b;
  if(outside){
    const guide=(a,y,z)=>"M"+a+" "+y+" H"+z;
    line("M"+l+" "+head+" V"+(t+firstEnd)/2+" M"+r+" "+head+" V"+(second+b)/2+
      guide(left,t,right)+guide(left,b,right)+guide(cx,second,right)+guide(ax,firstEnd,right),ink,"guide");
  }
  dim(l,head,r,false,m(width),ink);
  dim(left,t,b,true,m(height),ink);
  dim(ax,t,firstEnd,true,"↑ "+m(upper),blue);
  dim(bx,second,b,true,"↓ "+m(lower),orange);
  dim(right,t,Math.min(firstEnd,second),true,(firstEnd<second?"↑ "+m(upper):"Δ "+m(offset)),ink);
  if(firstEnd<second)dim(right,firstEnd,second,true,overlapLabel(upper,offset),ink);
  else dim(right,second,firstEnd,true,"XOR "+m(overlap),ink);
  const space=Math.max(fs*8,Math.min(w-8,outer?w-8:w-5*gap));
  if(head>=2.4*fs)text(title,w/2,head-gap,ink,false,w-8);
  else text(title,w/2,head+gap,ink,false,space);
  [...lines,output.textContent].forEach((label,i)=>text(label,w/2,footer+i*gap,i===lines.length?ink:"#c2d7e7",false,space));
  return parts.join("");
}
// On a new frame only the two counts change. Keep the dimension lines in place.
function writeScheme(svg,item,w,h,box,diamond,detail=false){
  const stamp=[schemeStatsKey,item.title,w,h,...Object.values(box),diamond,detail,item.output.textContent.length].join(":");
  if(svg.dataset.geometry!==stamp){
    svg.dataset.geometry=stamp;
    svg.innerHTML=schemeDrawing(item,w,h,box,diamond,detail);
  }else{
    const counts=svg.querySelector(".schemeBitCount");
    if(counts&&counts.textContent!==item.output.textContent)counts.textContent=item.output.textContent;
  }
}
function enlargeScheme(key){
  const item=schemeIndex.get(key);
  if(!item)return;
  enlargedPhase=key;
  const svg=schemeDetail.querySelector("svg");
  if(!sidesMode()){
    const grid=phaseGrid(rawField,[...chain,...item.path]);
    const scale=Math.min(540/grid.width,596/grid.height);
    const x=364-grid.width*scale/2,y=418-grid.height*scale/2;
    svg.setAttribute("aria-label",item.title);
    writeScheme(svg,item,364,460,{l:x/2,r:364-x/2,t:y/2,b:418-y/2},false,true);
    const ctx=schemeDetail.querySelector("canvas").getContext("2d");
    ctx.clearRect(0,0,728,920);
    drawModelBits(ctx,x,y,scale,grid,current);
    if(!schemeDetail.open)schemeDetail.showModal();
    return;
  }
  const radius=149*rawField.width/rawField.height;
  const box={l:182-radius,r:182+radius,t:60,b:358,second:358-2*radius,firstEnd:60+2*radius};
  svg.setAttribute("aria-label",item.title);
  writeScheme(svg,item,364,460,box,false,true);
  const ctx=schemeDetail.querySelector("canvas").getContext("2d");
  ctx.clearRect(0,0,728,920);
  XorPlayerScheme.regions(ctx,364,120+2*radius,2*radius,596-4*radius);
  if(ordinaryOn||(changesOn&&changes?.at===current)){
    const grid=phaseGrid(rawField,[...chain,...item.path]);
    const scale=596*grid.step/rawField.height;
    XorPlayerScheme.marked(ctx,ordinaryOn?XorPlayerScheme.ordinary(rawField.bits,rawField.width):changes.result,364-grid.width*scale/2,418-grid.height*scale/2,scale,grid);
  }
  if(!schemeDetail.open)schemeDetail.showModal();
}
function annotateScheme(ctx,path,x,y,r,shift,line){
  const canvas=ctx.canvas,button=canvas.parentElement;
  if(canvas!==screen&&!sidePaths.has(button))return;
  const w=canvas.width,h=canvas.height,d=devicePixelRatio;
  const l=x-r,t=y-r,right=x+r,b=y+r+shift;
  if(!diamondWindows&&!film){
    // Keep the dark outer stroke at each tip. The canvas and hit area retain
    // their coordinates, so dragging and zooming still use the original grid.
    const pad=Math.ceil(1.5*line)+1;
    const a=clamp(Math.floor(l)-pad,0,w),z=clamp(Math.ceil(right)+pad,0,w);
    const u=clamp(Math.floor(t)-pad,0,h),v=clamp(Math.ceil(b)+pad,0,h);
    ctx.clearRect(0,0,w,u);ctx.clearRect(0,v,w,h-v);
    ctx.clearRect(0,u,a,v-u);ctx.clearRect(z,u,w-z,v-u);
  }
  const key=path.join(""),item=schemeIndex.get(key);
  if(!item)return;
  let svg=button.querySelector(".schemeDimensions");
  if(!svg){
    svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.classList.add("schemeDimensions");
    svg.setAttribute("aria-hidden","true");
    button.append(svg);
  }
  svg.dataset.phase=key;
  svg.setAttribute("viewBox","0 0 "+w/d+" "+h/d);
  if(board)svg.style.cssText=canvas.style.cssText;
  else svg.removeAttribute("style");
  const box={l:l/d,r:right/d,t:t/d,b:b/d,second:(t+shift)/d,firstEnd:(y+r)/d};
  writeScheme(svg,item,w/d,h/d,box,!!board);
}
function placeSchemePanel(){
  const panel=$("schemePanel");
  if(film)$("studio").append(panel);
  else $("windowShape").after(panel);
  $("schemeStats").open=!film;
}
function phaseField(source,path=chain){
  if(!path.length)return source;
  const {dx,dy,step,width,height}=phaseGrid(source,path);
  const pixels=new Uint32Array(width*height);
  for(let y=0,k=0;y<height;y++){
    let p=(dy+step*y)*source.width+dx;
    for(let x=0;x<width;x++,p+=step)pixels[k++]=source.pixels[p];
  }
  return {pixels,width,height};
}
function canSplit(){return !film&&field&&field.width>=2&&field.height>=2}
function level(n){
  if(!field||busy||(n>0&&!canSplit()))return;
  if(n===0){selection=[...chain,...selection];chain=[]}
  else if(n===-1){if(chain.length)selection.unshift(chain.pop())}
  else{
    chain.push(n);selection=selection.slice(1);
  }
  field=phaseField(rawField);
  if(board)cx=cy=.5;
  else{cx=sideFocus?.x??cx;cy=sideFocus?.y??cy}
  sideFocus=null;drag=null;setMode("1");
  selectPic(0);paint();
}
// Comparison is a display layer. Neither the calculation nor the export target is replaced.
const compareModes={overlay:$("overlayPhase"),xor:$("xorPhase")};
let compareMode="",compareDepth=1,comparePath=[],compareKey="";
function setComparison(next,depth=compareDepth){
  if(!field||busy||film)return;
  if(!compareMode&&target.value)comparePath[0]=target.value;
  compareMode=next;
  compareDepth=depth;
  syncComparison();
  showView();
}
for(const [name,button] of Object.entries(compareModes)){
  button.onclick=()=>setComparison(compareMode===name?"":name);
}
function syncComparison(){
  const limit=Math.floor(Math.log2(Math.min(field.width,field.height)));
  if(!limit)compareMode="";
  compareDepth=Math.min(compareDepth,Math.max(1,limit));
  while(comparePath.length<compareDepth)comparePath.push(1);
  const key=[limit,compareMode,compareDepth,comparePath.join(""),!!film,inverted].join(":");
  if(key===compareKey)return;
  compareKey=key;
  const factors=$("phaseFactors"),path=$("comparePath"),hint=$("compareHint");
  $("phaseCompare").hidden=!limit;
  pictures.classList.toggle("comparing",!!compareMode&&!film);
  for(const [name,button] of Object.entries(compareModes))button.setAttribute("aria-pressed",String(compareMode===name));
  if(factors.childElementCount!==limit){
    factors.replaceChildren();
    for(let d=1;d<=limit;d++){
      const b=document.createElement("button");
      b.textContent="×"+2**d;
      b.title="Фаза уровня "+d+" на поле, блок "+2**d+"×"+2**d;
      b.onclick=()=>setComparison(d===compareDepth&&compareMode?"":compareMode||"overlay",d);
      factors.append(b);
    }
  }
  [...factors.children].forEach((b,i)=>b.setAttribute("aria-pressed",String(!!compareMode&&i+1===compareDepth)));
  path.hidden=hint.hidden=!compareMode;
  if(!compareMode)return;
  while(path.childElementCount>compareDepth)path.lastElementChild.remove();
  while(path.childElementCount<compareDepth){
    const level=path.childElementCount,select=document.createElement("select");
    select.setAttribute("aria-label","Фаза наложения, уровень "+(level+1));
    for(let n=1;n<=4;n++)select.add(new Option(phaseRomans[n],String(n)));
    select.onchange=()=>{comparePath[level]=Number(select.value);setComparison(compareMode)};
    path.append(select);
  }
  [...path.children].forEach((s,i)=>s.value=String(comparePath[i]));
  hint.textContent=compareMode==="overlay"?"Поле 50% · Фаза 50%":inverted?"0 светлый · 1 тёмный":"0 тёмный · 1 светлый";
}
function phaseInfo(){
  syncComparison();
  const depth=chain.length;
  $("path").textContent=depth?"Фаза "+chain.map(n=>phaseRomans[n]).join(" → ")+" · 1/"+2**depth:"Поле";
  $("up").disabled=$("root").disabled=!depth;
  pictures.classList.toggle("terminal",!canSplit());
  const available=availableDepth(),shown=Math.min(film?.spirals?.depth??preferredDepth,available);
  target.limit(!film&&shown?4:0);
  if(shown!==visibleDepth||available!==lastAvailable){
    lastAvailable=available;
    visibleDepth=shown;
    pictures.dataset.layers=shown;
  }
  for(const button of phaseDepthButtons){
    const depth=Number(button.dataset.depth);
    button.disabled=depth>available||!!film?.spirals&&depth===0;
    button.setAttribute("aria-pressed",String(depth===shown));
  }
  $("filmAverage").setAttribute("aria-pressed",String(mode==="fit"&&average));
  updateSchemeStats();
  for(let i=1;i<=4;i++)pics[i].disabled=phaseLinks[i-1].disabled=busy||!shown||!canSplit();
}
const num=i=>String(i+1).padStart(3,"0");
const galleryFrame=i=>i===allSidePreset?665:i>=album.length?1489:i===26?1093:1+2*Math.round(i*2047/99);
const initial=Number(params.get("preset"))-1;
const start=recipes[initial]?initial:allSides()?allSidePreset:36;
let previousPalette=36;
let engine,field,current=0,busy=false,playing=false,version=0,timer,exporter;
let playDirection=1;
let palette,recipe;
const levelLab=window.RhombInkLab.create({storage:"xor.phone.levels.v1",levelsOnly:true});
const levelPalette=new Map();
const levelSettings=()=>levelLab.levels?levelLab.capture():null;
let pendingLevelPaint=null;
const backgrounds=new Map();
let reached=0,readyFrames=[0];
const ready=$("ready");
function syncPlayRadius(){
  // Native N=512 diamond: 511 rows plus a 197-row offset and the outline.
  const d=devicePixelRatio;
  const reference=2*diamondRadius(708,0,Math.ceil(2*d))/d;
  $("transportRail").style.setProperty("--transport-reference",reference+"px");
  const playRadius=$("play").offsetHeight/2;
  $("transport").style.setProperty("--play-radius",playRadius+"px");
}
function syncReady(keep=false,seeking=false){
  readyFrames=engine.readyFrames?.(keep)??(reached?[0,reached]:[0]);
  // During a seek the live state always occupies the last stop, even in reverse.
  if(seeking){
    readyFrames=readyFrames.filter(n=>n!==reached);
    readyFrames.push(reached);
  }
  const i=readyFrames.indexOf(reached);
  ready.max=Math.max(seeking?1:0,readyFrames.length-1);
  ready.disabled=readyFrames.length<2;
  ready.value=seeking?ready.max:i;
  ready.setAttribute("aria-valuetext","Готовый кадр "+reached);
  bottomTransport?.sync();
}
function status(text,canStop=false){
  $("progress").hidden=!text;
  $("notice").textContent=text;
  $("abortSeek").hidden=!canStop;
  $("seekBand").hidden=!canStop;
  if(canStop)showSeek();
  else{frame.removeAttribute("aria-valuetext");delete $("seekBand").dataset.target}
}
const wait=(ms=0)=>new Promise(resolve=>setTimeout(resolve,ms));
const message=e=>status(e.message||"Ошибка расчёта. Уменьшите высоту или качество.");
const sizeLabel=w=>w+" × "+w*20/9;
const count=()=>1+Math.floor((+to.value-from.value)/step);
const pinned=()=> $("loop").getAttribute("aria-pressed")==="true";
const valid=id=>id===version;
const paperWidth=()=>Math.max(1080*rows.value/1024/2**chain.length,(field?.height||0)*9/20,field?.width||0);
function showSeek(resize=false){
  const goal=+frame.value,band=$("seekBand");
  frame.setAttribute("aria-valuetext","Кадр "+reached+", цель "+goal);
  const key=goal+"/"+frame.max;
  if(!resize&&band.dataset.target===key)return;
  band.dataset.target=key;
  const fraction=goal/frame.max;
  $("timeline").style.setProperty("--goal",100*fraction+"%");
}
function positionNumber(out,percent){
  out.style.justifySelf="start";
  out.style.position="relative";
  out.style.left=percent*100+"%";
  out.style.transform="translateX(-"+percent*100+"%)";
}
function updateTracks(){
  bottomTransport?.sync();
  for(const [el,id,label] of [[frame,"at"],[from,"begin","От"],[to,"end","До"]]){
    const exact=$(id);
    if(document.activeElement!==exact)exact.value=el.value;
    if(label){
      const out=el.nextElementSibling;
      out.value=label+"　"+el.value;
      positionNumber(out,el.value/el.max);
    }
  }
  const last=+from.value+(count()-1)*step;
  $("length").textContent=fmt(count())+" кадр. · "+fmt(count()/fps.value)+" с · до "+fmt(last);
}
function selectPic(i){
  target.value=i;
  if(i&&compareMode&&field&&!film){
    comparePath[0]=i;
    syncComparison();
    showView();
  }
  pictures.classList.toggle("phase-focus",i!==0||chain.length>0);
  $("chosen").textContent=chain.length?"Фаза "+[...chain,...(i?[i]:[])].map(n=>phaseRomans[n]).join(" → "):targetName(i);
  pics.forEach((p,n)=>p.setAttribute("aria-pressed",String(i===n)));
  const last=Number(quality.value)||1080;
  const native=paperWidth()/(i?2:1);
  quality.limit(Math.max(135,native));
  quality.value=Math.max(135,Math.min(last,native));
  showResolution();
}
function showResolution(){
  const native=paperWidth()/(target.value?2:1);
  $("resolution").textContent=sizeLabel(quality.value)+(quality.value===native?" · 1:1":quality.value>native?" · ×"+quality.value/native:"");
}
function setPalette(i,scroll=true,redraw=true){
  cards[presetIndex].button.setAttribute("aria-pressed","false");
  presetIndex=(i+recipes.length)%recipes.length;
  const b=cards[presetIndex].button;
  b.setAttribute("aria-pressed","true");
  if(scroll)revealPalette(b);
  recipe=recipes[presetIndex];
  palette=levelLab.levels?levelPalette:cards[presetIndex].ink;
  backgrounds.clear();
  $("tones").style.background="linear-gradient(to right,"+recipe.colors.split(" ").slice(0,6)
    .map((c,n)=>"#"+c+" "+n*100/6+"% "+(n+1)*100/6+"%").join(",")+")";
  $("tones").style.filter=inverted?"invert(1)":"none";
  $("recipe").textContent=recipe.name+" · "+(recipe.bright?"светлый":"тёмный")+" · "+recipe.direction.toLowerCase();
  $("original").textContent="↺　№ "+num(presetIndex)+" · "+(pairMode()?37:allSides()?665:galleryFrame(presetIndex));
  showSample();
  if(field&&redraw)paint();
}

const signPositions=["bottom","top","split","center"],signKey="xor.phone.signPosition";
let signPosition="split",hotLine=-1;
try{
  const saved=localStorage.getItem(signKey);
  if(signPositions.includes(saved))signPosition=saved;
}catch{}
function highlightSign(line){
  if(line===hotLine)return;
  hotLine=line;
  $("stage").classList.toggle("sign-hover",line>=0);
}
function screenMarkStyle(diamond){
  return {...settings,position:signPosition,hotLine:-1,shade:true,diamond};
}
function stamp(ctx,preview=false){
  const main=ctx.canvas===mainSigns;
  const style=main?screenMarkStyle(pics[0].classList.contains("phaseDiamond")):settings;
  XorMark.draw(ctx,imageBright(recipe),style,preview);
}
function showSample(){
  openCode.disabled=busy||settings.font===4;
  const c=$("signature"), ctx=c.getContext("2d");
  const tone=parseInt(recipe.tones.split(" ")[1],16);
  ctx.fillStyle="#"+(inverted?tone^0xffffff:tone).toString(16).padStart(6,"0");
  ctx.fillRect(0,0,c.width,c.height);
  stamp(ctx,true);
}

function swatch(pixel){
  const chip=document.createElement("i");
  const hex="#"+[0,8,16].map(shift=>((pixel>>>shift)&255).toString(16).padStart(2,"0")).join("").toUpperCase();
  chip.className="inkChip";
  chip.style.backgroundColor=hex;
  chip.title=hex;
  chip.setAttribute("aria-label",hex);
  return chip;
}
// Native pigment slots for scene 1093. Its rainbow offsets are 2 and 6.
for(const [label,zero,one] of [
  ["Обычная клетка",1,0],["Узор",2,3],["У оси",7,5],
  ["1 отверстие",4,6],["2 отверстия",8,9],["3 отверстия",11,12],["4 отверстия",10,4]
]){
  const tr=$("inkRows").insertRow();
  tr.insertCell().textContent=label;
  for(const index of [zero,one]){
    const chip=swatch(source[index]);
    tr.insertCell().append(chip,chip.title);
  }
}
let countTimer;
function countCellColors(){
  clearTimeout(countTimer);
  const out=$("cellColors");
  if(!out||$("paintBox").hidden||film||!field)return;
  out.textContent=playing?"Число цветов на паузе":"Подсчёт цветов…";
  if(playing)return;
  countTimer=setTimeout(()=>{
    if(!field||busy||film||playing||$("paintBox").hidden)return;
    // Count mapped, non-transparent cell colors before blending with the background.
    const seen=new Set(),colors=new Set();
    const pixels=field.pixels;
    for(let i=0;i<pixels.length;i++){
      const pixel=pixels[i];
      if(!(pixel>>>24)||pixel===pixels[i-1]||seen.has(pixel))continue;
      seen.add(pixel);
      const mapped=palette.get(pixel)??pixel;
      colors.add(inverted?(mapped^0xffffff)>>>0:mapped);
    }
    out.textContent="Кадр "+fmt(current)+" · цветов клеток "+colors.size;
    const chips=document.createElement("span");
    for(const pixel of colors){
      const chip=swatch(pixel);
      chip.title="";
      chips.append(chip);
    }
    out.append(chips);
  },120);
}
// The panel is rebuilt on checkpoint restore. Keep one hint outside the
// scrolling dock and delegate events to the permanent panel.
const paintHints=(()=>{
  const panel=$("paintBox"),hint=$("paintHint");
  let active=null,timer,help=false;
  const control=node=>node?.closest?.("button,label,.inkChip");
  function hide(){
    clearTimeout(timer);hint.hidden=true;active=null;
  }
  function mode(on){
    hide();help=on;
    const button=$("paintHelp");
    if(!button)return;
    button.textContent=on?"×":"?";
    button.setAttribute("aria-pressed",String(on));
    button.setAttribute("aria-label",on?"Выйти из подсказок":"Подсказки без изменения раскраски");
  }
  function show(el,touch=false){
    if(!el||panel.hidden)return;
    hide();active=el;
    const target=el.querySelector("input")||el;
    const heading=document.createElement("strong");
    const state=target.getAttribute("aria-pressed");
    const suffix=target.type==="color"?" · "+target.value.toUpperCase():
      el.dataset.switch&&state!==null?(state==="true"?" · вкл.":" · вык."):"";
    heading.textContent=target.getAttribute("aria-label")+suffix;
    hint.replaceChildren(heading);
    if(el.id==="paintHelp")hint.append(help?"Теперь нажатия только показывают пояснения. Нажмите × для выхода.":"Включите, чтобы читать пояснения без смены настроек.");
    else if(target.dataset.detail)hint.append(target.dataset.detail);
    hint.hidden=false;
    const box=el.getBoundingClientRect(),dock=panel.getBoundingClientRect();
    const w=hint.offsetWidth,h=hint.offsetHeight,W=document.documentElement.clientWidth;
    let x=(box.left+box.right-w)/2,y=box.top-h-7;
    if(!touch&&dock.right+w+14<=W){x=dock.right+7;y=(box.top+box.bottom-h)/2}
    else if(!touch&&dock.left>=w+14){x=dock.left-w-7;y=(box.top+box.bottom-h)/2}
    else if(y<6)y=box.bottom+7;
    hint.style.left=clamp(x,6,W-w-6)+"px";
    hint.style.top=clamp(y,6,innerHeight-h-6)+"px";
    if(touch)timer=setTimeout(hide,help?5000:2800);
  }
  panel.addEventListener("pointerover",e=>{
    if(e.pointerType!=="touch"&&control(e.target)!==active)show(control(e.target));
  });
  panel.addEventListener("pointerout",e=>{
    if(e.pointerType!=="touch"&&control(e.relatedTarget)!==active)hide();
  });
  panel.addEventListener("focusin",e=>{if(e.target.matches(":focus-visible"))show(control(e.target))});
  panel.addEventListener("focusout",hide);
  const touched=e=>e.pointerType==="touch"||(!e.pointerType&&e.detail>0&&matchMedia("(pointer:coarse)").matches);
  panel.addEventListener("click",e=>{
    const el=control(e.target);
    if(!help||!el||el.id==="paintHelp")return;
    e.preventDefault();e.stopPropagation();
    show(el,touched(e));
  },true);
  // Show the updated on/off state after a normal button has run.
  panel.addEventListener("click",e=>{
    const el=control(e.target);
    if(el?.id==="paintHelp")mode(!help);
    show(el,touched(e));
  });
  document.addEventListener("pointerdown",e=>{
    if((active||help)&&!panel.contains(e.target))mode(false);
  },true);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&(help||active))mode(false)});
  document.addEventListener("scroll",hide,true);
  window.addEventListener("resize",hide);
  window.addEventListener("blur",hide);
  return {reset:()=>mode(false),refresh(){if(active?.matches("label"))show(active,true)}};
})();
function configureField(){
  levelLab.clearHistory();
  engine.configure(+rows.value,model,levelSettings());
  if(sidesMode())assembly.install(engine,+rows.value-1,assembly.snapshot());
  reached=0;
}
function changeLevels(paletteOnly=false){
  if(busy){pendingLevelPaint=(pendingLevelPaint??true)&&paletteOnly;return}
  const at=+frame.value;
  if(paletteOnly)engine.setLevelPalette(levelSettings());
  else{
    configureField();
    sourceCache=null;
    syncReady(false,at!==0);
  }
  palette=levelLab.levels?levelPalette:cards[presetIndex].ink;
  paintRevision++;
  clearFilm();
  launch(at);
}
function loadCalculator(node){
  if(window.ZKOffline)node.srcdoc=window.ZKOffline.engine;
  else node.src="/mayatnik/romb-2.html?wallpaper=1093&v=757";
  document.body.append(node);
}
// History and CSV need all passes even when playback skips frames. Keep the
// live cursor, its checkpoints and the user's viewport out of that replay.
async function replayLevels(kind,first,last,signal,accept){
  signal.throwIfAborted();
  const node=document.createElement("iframe");
  node.hidden=true;
  node.title="История уровней единиц";
  try{
    const calc=await new Promise((resolve,reject)=>{
      node.onload=()=>resolve(node.contentWindow.xorWallpaper);
      node.onerror=()=>reject(Error("Не удалось открыть историю уровней."));
      signal.addEventListener("abort",()=>reject(signal.reason),{once:true});
      loadCalculator(node);
    });
    signal.throwIfAborted();
    if(!calc)throw Error("Расчёт истории недоступен.");
    calc.configure(+rows.value,model,levelSettings());
    if(sidesMode())assembly.copyTo(calc);
    let deadline=performance.now()+18;
    for(let n=first;n<last;n++){
      while(calc.advance(n,first)!==n){
        await wait();
        signal.throwIfAborted();
      }
      const {levels}=calc.render(true);
      accept(n,levels?[levels]:[]);
      if(performance.now()>=deadline){
        await wait();
        signal.throwIfAborted();
        deadline=performance.now()+18;
      }
    }
  }finally{node.remove()}
}
function mountPaint(){
  const panel=$("paintBox"), toggle=$("paintToggle"), original=engine.originalPaint(model);
  let changes={...paintState}, active=-1;
  toggle.onclick=()=>{
    paintHints.reset();
    panel.hidden=!panel.hidden;
    $("levelPaint").hidden=panel.hidden;
    toggle.setAttribute("aria-expanded",String(!panel.hidden));
    countCellColors();
  };
  const state=key=>changes[key]??original[key];
  const refresh=[];
  function apply(patch){
    Object.assign(changes,patch);
    paintState={...changes};
    engine.recolor(changes);
    paintRevision++;
    refresh.forEach(update=>update());
    launch(+frame.value);
  }
  function group(title){
    const text=document.createElement("small"),group=document.createElement("div");
    text.textContent=title;panel.append(text,group);
    return group;
  }
  function button(host,icon,title,pressed,click,detail=""){
    const b=document.createElement("button");
    b.type="button";b.textContent=icon;b.setAttribute("aria-label",title);
    if(detail){b.dataset.detail=detail;b.setAttribute("aria-description",detail)}
    if(host.dataset.switch)b.dataset.switch="1";
    b.onclick=click;host.append(b);
    refresh.push(()=>b.setAttribute("aria-pressed",String(!!pressed())));
  }
  const counter=document.createElement("output");
  counter.id="cellColors";
  counter.title="Цвета клеток выбранного поля или фазы, без фона и подписей";
  panel.append(counter);
  const info=document.createElement("a");
  info.href="#inks";info.textContent="Состав палитры ↓";
  const links=document.createElement("div"),help=document.createElement("button");
  links.className="paintLinks";help.id="paintHelp";help.type="button";
  links.append(info,help);panel.append(links);
  paintHints.reset();
  const presets=group("Рецепты Ромба");
  engine.presets.forEach(({name,description,settings},i)=>{
    button(presets,i+1,(i+1)+" · "+name,()=>active===i,()=>{
      active=i;changes={colorHoleCounts:false};apply(settings);
    },description.replace(/[;:] /g," · "));
  });
  const caption=document.createElement("output");panel.append(caption);
  refresh.push(()=>caption.textContent=engine.presets[active]?.name||"Исходная раскраска");
  const modes=group("Цвета симметрии");
  button(modes,"↺","Восстановить раскраску обоев",()=>false,()=>{active=-1;changes={};apply({})});
  const count=()=>!state("patternColors")?0:state("patternFourthMode")?4:state("patternThirdMode")?3:2;
  for(const n of [2,3,4])button(modes,n,"Число цветов — "+n,()=>count()===n,()=>{
    const on=count()!==n;
    apply({patternColors:on,patternThirdMode:on&&n>=3,patternFourthMode:on&&n===4});
  },"Повторное нажатие выключает раскраску симметрии.");
  const areas=group("Область");
  const areaHelp={
    sides:"Соединять одинаковые биты по общей стороне.",
    corners:"Соединять одинаковые биты по сторонам и углам.",
    diagonal:"Соединять одинаковые биты только по диагонали.",
    chess0:"Связывать диагональные цепочки нулей и по бокам.",
    bit:"Красить только клетки, которых касается ось.",
    patterns:"Красить целые симметричные фигуры от четырёх клеток."
  };
  engine.areas.forEach(([key,title],i)=>button(areas,["✚","✳","×","▦","1","◇"][i],title,
    ()=>state("patternArea")===key,()=>apply({patternArea:key,patternColors:true}),areaHelp[key]));
  const area=document.createElement("output");panel.append(area);
  refresh.push(()=>area.textContent=engine.areas.find(([key])=>key===state("patternArea"))?.[1]||"");
  const fill=group("Ряды, заливки и переходы");
  fill.dataset.switch="1";
  for(const [key,icon,title,detail] of [
    ["alternateRowColors","≡","Цвет рядов","Меняет цвета местами в каждой второй строке."],
    ["patternOnly","◈","Только узор","Скрывает клетки вне раскрашенного узора."],
    ["patternSideColumns","↔","Боковые столбцы","Начинает с двух столбцов по бокам от центрального бита."],
    ["patternExcludeTop","△","Пропуск сверху","Исключает первые строки из раскраски."],
    ["patternTransitions","⇆","Переходы","Красит соседей одинаковых битов, зеркальных относительно оси."],
    ["largeAreaFill","▰","Заливка пар","Даёт один цвет двум зеркальным замкнутым областям."],
    ["fillHoles","●","Заполнить дырки","Заполняет пустую клетку, если все восемь соседей одинаковы."],
    ["colorHoleCounts","№","Цвет по числу дырок","Считает замкнутые участки противоположного бита внутри области."],
    ["fillBetween","↕","Между областями","Заполняет промежутки между одинаковыми битами по горизонтали и вертикали."],
    ["fillBetweenFour","✜","С четырёх сторон","Заполняет клетку, если ближайшие биты со всех четырёх сторон одинаковы."],
    ["adjacentFill","✣","Соседние клетки","Красит области, которые касаются уже окрашенных."],
    ["showDiagonalFill","╱","Диагонали","Заливает области вдоль диагональной границы нулей и единиц."]
  ])button(fill,icon,title,()=>state(key),()=>{
    const patch={[key]:!state(key)};
    if(key==="fillBetweenFour"||key==="fillBetween"){
      patch[key==="fillBetween"?"fillBetweenFour":"fillBetween"]=false;
      patch.fillBetweenHorizontal=patch.fillBetweenVertical=true;
    }
    if(key==="patternTransitions"&&!state("transitionLevels"))patch.transitionLevels=2;
    apply(patch);
  },detail);
  const swatches=group("Биты 0, 1 и узоры");
  for(const [key,index,title] of [["bitPalette",0,"Бит 0"],["bitPalette",1,"Бит 1"],
    ["patternPalette",0,"Узор 1"],["patternPalette",1,"Узор 2"],["patternAxisColor",null,"Ось"],
    ["patternFourthColor",null,"Четвёртый цвет"],["transitionPalette",0,"Переход 1"],["transitionPalette",1,"Переход 2"]]){
    const wrap=document.createElement("label"), input=document.createElement("input");
    input.type="color";input.setAttribute("aria-label",title);
    input.onchange=()=>{
      const value=index===null?input.value:[...state(key)];
      if(index!==null)value[index]=input.value;
      apply({[key]:value});
      paintHints.refresh();
    };
    refresh.push(()=>input.value=index===null?state(key):state(key)[index]);
    wrap.append(input);swatches.append(wrap);
  }
  refresh.forEach(update=>update());
}

function background(w,gif,h=w*20/9,levels=gif?192:2048){
  const key=w+":"+h+":"+levels;
  if(!backgrounds.has(key))
    backgrounds.set(key,gradient(recipe.tones,recipe.kind,recipe.variant,w,h,levels));
  return backgrounds.get(key);
}
// Sample parity on the unscaled composition. Downsampling must not turn the
// whole picture into a single phase. At native resolution every cell is copied.
function cellOnBackground(pixel,bg){
  const alpha=pixel>>>24;
  if(alpha===255)return pixel;
  if(!alpha)return bg;
  const mix=shift=>Math.round(((pixel>>>shift&255)*alpha+(bg>>>shift&255)*(255-alpha))/255);
  return (0xff000000|mix(0)|mix(8)<<8|mix(16)<<16)>>>0;
}
function pixelsFor(picture,w,bg,gif=false,sourceField=field,native=paperWidth(),offset=null,ink=palette){
  const {step:stride,dx,dy,width:sw,height:sh}=offset?.grid??phaseGrid(sourceField,picture?[picture]:[]);
  const ratio=native/stride/w;
  const epsilon=offset?.averageExact?1e-9:0;
  const width=Math.ceil(sw/ratio-epsilon),height=Math.ceil(sh/ratio-epsilon);
  const h=bg?bg.length/w:offset?.height??w*20/9;
  const left=offset?.left??Math.floor((w-width)/2),top=offset?.top??Math.floor((h-height)/2);
  const out=bg?bg.slice():new Uint32Array(w*h), pitch=sourceField.width*stride;
  const sample=Math.max(1,ratio);
  for(let y=Math.max(0,-top);y<Math.min(height,h-top);y++){
    const y0=Math.floor(y*ratio+epsilon);
    const line=(top+y)*w+left, base=(y0*stride+dy)*sourceField.width+dx;
    for(let x=Math.max(0,-left);x<Math.min(width,w-left);x++){
      const x0=Math.floor(x*ratio+epsilon),k=line+x,origin=base+x0*stride;
      if(sample===1||gif){
        const s=gif&&sample>1?Math.floor(sample/2)-(y&1):0;
        const t=gif&&sample>1?Math.floor(sample/2)-(x&1):0;
        const c=sourceField.pixels[origin+(x*ratio+s<sw?s*stride:0)+(y*ratio+t<sh?t*pitch:0)];
        if(c>>>24){
          const pixel=ink.get(c)??c;
          out[k]=bg?cellOnBackground(pixel,out[k]):pixel;
        }
        continue;
      }
      let r=0,g=0,b=0,n=0,alpha=0;
      const rows=offset?.averageExact?Math.min(sh,Math.floor((y+1)*ratio+epsilon))-y0:Math.min(sample,sh-y*ratio);
      const cols=offset?.averageExact?Math.min(sw,Math.floor((x+1)*ratio+epsilon))-x0:Math.min(sample,sw-x*ratio);
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const a=sourceField.pixels[origin+j*pitch+i*stride];
        if(!bg&&!(a>>>24))continue;
        const pixel=a>>>24?(ink.get(a)??a):out[k];
        const c=bg?cellOnBackground(pixel,out[k]):pixel;
        r+=c&255;g+=(c>>>8)&255;b+=(c>>>16)&255;alpha+=c>>>24;n++;
      }
      if(n)out[k]=Math.round(alpha/n)<<24|Math.round(r/n)|Math.round(g/n)<<8|Math.round(b/n)<<16;
    }
  }
  if(gif){
    // Extended colour recipes may exceed the GIF table. Leave smaller palettes exact.
    const seen=new Set();
    if(!bg)seen.add(0);
    for(const px of out){
      seen.add(px);
      if(seen.size>256){
        for(let j=0;j<out.length;j++){
          const c=out[j];
          if(!bg){
            if(c>>>24)out[j]=0xff000000|Math.round((c&255)/51)*51|
              (Math.round((c>>>8&255)*6/255)*42)<<8|(Math.round((c>>>16&255)/51)*51)<<16;
            continue;
          }
          out[j]=0xff000000|Math.round((c&255)*7/255)*36|
            (Math.round((c>>>8&255)*7/255)*36)<<8|(Math.round((c>>>16&255)/85)*85)<<16;
        }
        break;
      }
    }
  }
  invertPixels(out);
  return new Uint8ClampedArray(out.buffer);
}
// Keep the schematic layer separate from saved images and the simulation.
function viewPixels(w,h,src,native,offset,region){
  if(bitsOnly)return pixelsFor(0,w,null,false,src,native,{...offset,height:h});
  const bg=region?boardBackground(w,h,region):background(w,false,h);
  if(!scheme)return pixelsFor(0,w,bg,false,src,native,offset);
  const out=bg.slice();
  invertPixels(out);
  return new Uint8ClampedArray(out.buffer);
}
function paintScheme(ctx,picture,at,gif){
  const {width:w,height:h}=ctx.canvas;
  const path=picture?[...chain,picture]:chain;
  const {width,height,upper,lower,offset,overlap}=schemeMeasures(path);
  const [zeros,ones]=schemeCounts(path,0)([]);
  // Leave half of the GIF palette for lettering and outlines.
  const bg=background(w,gif,h,gif?127:2048).slice();
  invertPixels(bg);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(bg.buffer),w,h),0,0);
  const {step:stride,dx,dy}=phaseGrid(rawField,path);
  const scale=Math.min(w*.9*stride/rawField.width,h*.62*stride/rawField.height);
  const origin=(length,start,span)=>length/2-((span-1)/2-start+stride/2)*scale/stride;
  drawZero(ctx,origin(w,dx,rawField.width),origin(h,dy,rawField.height),1/scale,path,at,[],Math.max(1,w/500));
  ctx.save();
  ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font=Math.max(7,w/23)+"px 'Zerk Teletype',monospace";
  ctx.fillStyle=imageBright(recipe)?"#102636":"#edfff9";
  const label=(text,y)=>ctx.fillText(text,w/2,h*y,w*.94);
  const value=n=>n+(n%2?"Н":"Ч");
  label("N "+rows.value+" · "+schemeLabel(path)+" · № "+value(at),.147);
  label(value(width)+" × "+value(height),.18);
  if(!sidesMode())label(modeNames.get(model),.813);
  else label("↑ "+value(upper)+"  ↓ "+value(lower)+"  Δ "+value(offset)+"  "+overlapLabel(upper,offset),.813);
  label("0 × "+zeros+"   1 × "+ones,.85);
  ctx.restore();
  return bg;
}
function paintPng(canvas,picture,w){
  const h=w*20/9;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const ctx=canvas.getContext("2d");
  if(!ctx)throw Error("Браузеру не хватает памяти. Снизьте качество.");
  if(scheme)paintScheme(ctx,picture,current,false);
  else ctx.putImageData(new ImageData(pixelsFor(picture,w,bitsOnly?null:background(w,false)),w,h),0,0);
  if(!bitsOnly)stamp(ctx);
}
const screen=pics[0].firstElementChild;
const mainSigns=document.createElement("canvas");
mainSigns.className="phaseSigns";
mainSigns.setAttribute("aria-hidden","true");
pics[0].append(mainSigns);
const pictures=$("pictures");
// The current thumbnail supplies the image. Move one interactive overlay with it.
const map=document.createElement("i"),box=document.createElement("i");
map.id="map";
map.setAttribute("aria-hidden","true");
map.append(box);
const phaseMaps=new Map(),sideWindows=new Map();
let sideFocus=null;
for(const button of sidePaths.keys()){
  const mask=document.createElement("i");
  mask.className="phaseMap";
  mask.setAttribute("aria-hidden","true");
  const signs=document.createElement("canvas");
  signs.className="phaseSigns";
  signs.setAttribute("aria-hidden","true");
  button.append(mask,signs);
  phaseMaps.set(button,mask);
}
const views=[...document.querySelectorAll("[data-view]")];
let mode="1", cx=.5, cy=.5, area, drag;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
// Display reduction chooses a single residue class per axis before drawing.
let average=false, previewPath=[], selection=[], panelKey="";
function fitDepth(width,height,w,h){
  return Math.max(0,Math.ceil(Math.log2(Math.max(width/w,height/h))));
}
function sampleControls(depth,partial){
  if(average)depth=0;
  previewPath=Array.from({length:depth},(_,i)=>selection[i]||1);
  const key=[average,mode,depth,previewPath.join(""),canSplit(),partial].join(":");
  if(key===panelKey)return;
  panelKey=key;
  const holder=$("samplePath");
  holder.hidden=!depth;
  holder.replaceChildren();
  $("sampleLabel").hidden=partial&&!depth;
  $("sampleLabel").textContent=depth?"Фаза "+previewPath.map(n=>phaseRomans[n]).join(" → ")+" · 1/"+2**depth:
    average&&!Number(mode)?"Средний цвет":"Все клетки";
  for(let j=0;j<depth;j++){
    const select=document.createElement("select");
    select.setAttribute("aria-label","Фаза обзора на уровне "+(j+1));
    for(let n=1;n<=4;n++)select.add(new Option(phaseRomans[n],String(n)));
    select.value=String(previewPath[j]);
    select.onchange=()=>{
      selection[j]=Number(select.value);
      paint();
      holder.children[j].focus({preventScroll:true});
    };
    holder.append(select);
  }
}
function bindSampling(){
  $("average").onclick=()=>{
    average=!average;
    $("average").setAttribute("aria-pressed",String(average));
    if(field)paint();
  };
}
// Guides are drawn on the screen only, after the image and its signatures.
function drawGuides(ctx,w,h,nx,ny,snapX,snapY){
  const d=devicePixelRatio;
  ctx.save();
  ctx.scale(d,d);
  function line(vertical,pos,color,snap=false){
    if(pos<0||pos>1)return;
    const size=(vertical?w:h)/d;
    const p=clamp(Math.round(pos*size)+.5,1.5,size-1.5);
    ctx.beginPath();
    if(vertical){ctx.moveTo(p,0);ctx.lineTo(p,h/d)}
    else{ctx.moveTo(0,p);ctx.lineTo(w/d,p)}
    ctx.setLineDash(snap?[9,3]:[5,4]);
    ctx.strokeStyle="#000c";ctx.lineWidth=3;ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
  }
  line(true,.5,"#fff");
  line(false,.5,"#fff");
  if(nx<1)line(true,.5+(.5-cx)/nx,snapX?"#ffca52":"#76eaff",snapX);
  if(ny<1)line(false,.5+(.5-cy)/ny,snapY?"#ffca52":"#76eaff",snapY);
  ctx.restore();
}
// Size each bitmap to the physical pixels covered by its CSS box.
function deviceSize(canvas){
  const r=canvas.getBoundingClientRect(),d=devicePixelRatio;
  const w=Math.max(1,Math.round(r.right*d)-Math.round(r.left*d));
  const h=Math.max(1,Math.round(r.bottom*d)-Math.round(r.top*d));
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  return Math.min(r.width,r.height)/2;
}
// Find the phase cell in the same power-of-two block, including the last partial block.
// Map through the opened phase to read the original bits before any palette is applied.
function compareVisible(rgba,w,h,left,top,step,src,raw){
  if(scheme)return null;
  const {dx,dy,step:size}=phaseGrid(src,comparePath.slice(0,compareDepth));
  const base=phaseGrid(raw,chain),pitch=raw.width;
  const index=(x,y)=>(base.dy+y*base.step)*pitch+base.dx+x*base.step;
  const residue=(v,offset)=>Math.floor(v/size)*size+offset;
  function xorAt(x,y){
    const sx=residue(x,dx),sy=residue(y,dy);
    const a=raw.bits[index(x,y)];
    const b=sx<src.width&&sy<src.height?raw.bits[index(sx,sy)]:-1;
    return a<0?b:b<0?a:a^b;
  }
  const xor=compareMode==="xor",out=new Uint32Array(rgba.buffer);
  const scale=1/step,flip=inverted?0xffffff:0;
  const firstX=Math.max(0,Math.floor(-left*step)),lastX=Math.min(src.width,Math.ceil((w-left)*step));
  const firstY=Math.max(0,Math.floor(-top*step)),lastY=Math.min(src.height,Math.ceil((h-top)*step));
  for(let y=firstY;y<lastY;y++){
    const sy=residue(y,dy),py=top+y*scale;
    for(let x=firstX;x<lastX;x++){
      let color;
      if(xor){
        const bit=xorAt(x,y);
        if(bit<0)continue;
        color=(bit?0xfff4f4f4:0xff141414)^flip;
      }else{
        const sx=residue(x,dx);
        if(sx>=src.width||sy>=src.height)continue;
        const sample=src.pixels[sy*src.width+sx];
        if(!(sample>>>24))continue;
        color=(palette.get(sample)??sample)^flip;
      }
      const px=left+x*scale;
      for(let j=Math.max(0,py);j<Math.min(h,py+scale);j++){
        const end=j*w+Math.min(w,px+scale);
        for(let p=j*w+Math.max(0,px);p<end;p++){
          // Average channels separately, without carry across byte boundaries.
          const original=out[p];
          if(bitsOnly&&!xor&&!(original>>>24))continue;
          out[p]=xor?color:(original&color)+(((original^color)>>>1)&0x7f7f7f7f);
        }
      }
    }
  }
  return xor?xorAt:null;
}
// RGBA bytes packed as ABGR. I, II, III, IV follow phaseGrid's x/y parity.
const phaseRims=[0xffe0d540,0xff58adff,0xfff28ab4,0xff80da68];
function drawCellDetails(rgba,w,h,left,top,zoom,raw=rawField,xorAt=null,path=[]){
  if(scheme||zoom<4||(!showCellGrid&&zoom!==8))return;
  const {bits,width:pitch}=raw;
  if(!bits)return;
  const {dx,dy,step,width,height}=phaseGrid(raw,[...chain,...path]);
  const {digitRows,darkDigit,lightDigit}=engine;
  const pixels=new Uint32Array(rgba.buffer);
  const x0=Math.max(0,Math.floor(-left/zoom)),x1=Math.min(width,Math.ceil((w-left)/zoom));
  const y0=Math.max(0,Math.floor(-top/zoom)),y1=Math.min(height,Math.ceil((h-top)/zoom));
  for(let y=y0;y<y1;y++){
    const row=(dy+y*step)*pitch+dx,t=top+y*zoom,b=t+zoom-1;
    for(let x=x0;x<x1;x++){
      const bit=xorAt?xorAt(x,y):bits[row+x*step];
      if(bit<0)continue;
      const l=left+x*zoom,r=l+zoom-1;
      const start=Math.max(0,l),end=Math.min(w,r+1);
      const c=pixels[Math.max(0,t)*w+start];
      if(showCellGrid){
        // A sampled tile retains its parent phase colour even when panned.
        const phase=path.length?path[0]-1:(x&1)+2*(y&1);
        const rim=phaseRims[phase];
        // Only paint true cell edges, never the viewport cut through a cell.
        if(t>=0)pixels.fill(rim,t*w+start,t*w+end);
        if(b<h)pixels.fill(rim,b*w+start,b*w+end);
        for(let j=Math.max(0,t+1);j<Math.min(h,b);j++){
          if(l>=0)pixels[j*w+l]=rim;
          if(r<w)pixels[j*w+r]=rim;
        }
      }
      if(zoom!==8)continue;
      const gx=l+3,gy=t+2,glyph=digitRows[bit];
      const brightness=299*(c&255)+587*((c>>>8)&255)+114*((c>>>16)&255);
      const ink=brightness<128000?lightDigit:darkDigit;
      for(let j=0;j<5;j++){
        const py=gy+j;
        if(py<0||py>=h)continue;
        for(let i=0;i<3;i++){
          const px=gx+i;
          if(px<0||px>=w||!(glyph[j]&(4>>i)))continue;
          pixels[py*w+px]=ink;
        }
      }
    }
  }
}
function drawModelBits(ctx,left,top,scale,grid,at,raw=rawField){
  const mask=XorPlayerScheme.ordinary(raw.bits,raw.width);
  if(!mask)return;
  mask.silhouette=!ordinaryOn;
  XorPlayerScheme.marked(ctx,mask,left,top,scale,grid);
  if(changesOn&&changes?.at===at)XorPlayerScheme.marked(ctx,changes.result,left,top,scale,grid);
}
// Project the two source diamonds through the same phase and zoom as the cells.
function drawZero(ctx,left,top,step,path,at=current,base=chain,stroke=0,raw=rawField){
  if(bitsOnly||(!scheme&&at!==0))return;
  const grid=phaseGrid(rawField,[...base,...path]);
  const {dx,dy,step:stride}=grid;
  const scale=1/(step*stride),mid=(rawField.width-1)/2;
  const x=left+.5/step+(mid-dx)*scale,r=rawField.width*scale/2;
  const upperY=top+.5/step+(mid-dy)*scale,shift=(rawField.height-rawField.width)*scale;
  if(!sidesMode()){
    if(scheme){
      drawModelBits(ctx,left,top,1/step,grid,at,raw);
      annotateScheme(ctx,path,x,upperY,r,shift,1);
    }
    return;
  }
  const line=stroke||((ctx.canvas===screen||ctx.canvas===reel.scratch)?Math.max(1,devicePixelRatio):1);
  ctx.save();
  ctx.lineJoin="round";
  if(scheme){
    XorPlayerScheme.regions(ctx,x,upperY,r,shift);
    if(ctx.canvas===screen||sidePaths.has(ctx.canvas.parentElement)){
      if(ordinaryOn&&at===current)
        XorPlayerScheme.marked(ctx,XorPlayerScheme.ordinary(rawField.bits,rawField.width),left,top,1/step,grid);
      else if(changesOn&&changes?.at===at)
        XorPlayerScheme.marked(ctx,changes.result,left,top,1/step,grid);
    }
  }
  for(const lower of [false,true]){
    const y=upperY+(lower?shift:0);
    ctx.beginPath();
    ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);
    ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();
    ctx.lineWidth=3*line;ctx.strokeStyle="#07131fd9";ctx.stroke();
    ctx.lineWidth=line;ctx.strokeStyle=lower?"#ffce90":"#8ff9f9";ctx.stroke();
  }
  ctx.restore();
  if(scheme)annotateScheme(ctx,path,x,upperY,r,shift,line);
}
// One sample occupies one pixel. Explicit magnification repeats it an integer
// number of times. The returned bounds locate the visible part of the grid.
function drawGrid(canvas,src,step,path,pan=false,at=current,raw=rawField){
  const {width:w,height:h}=canvas;
  const width=Math.ceil(src.width/step-1e-9),height=Math.ceil(src.height/step-1e-9);
  const left=Math.round(w/2-width*(pan?cx:.5)),top=Math.round(h/2-height*(pan?cy:.5));
  const ctx=canvas.getContext("2d");
  const rgba=viewPixels(w,h,src,w*step,{left,top,averageExact:step>1});
  const xorAt=canvas===screen&&!film&&compareMode&&raw.bits
    ?compareVisible(rgba,w,h,left,top,step,src,raw):null;
  drawCellDetails(rgba,w,h,left,top,1/step,raw,xorAt,path);
  ctx.putImageData(new ImageData(rgba,w,h),0,0);
  drawZero(ctx,left,top,step,path,at,chain,0,raw);
  return {left,top,width,height};
}
// Keep the labels above both the sampled cells and the viewport mask.
function showScreenSigns(viewWidth,gridWidth,step=1){
  return !scheme&&!bitsOnly&&settings.font!==4&&step<=1&&Math.min(viewWidth,gridWidth)>=160*devicePixelRatio;
}
function drawPhaseSigns(layer,w,h,diamond,gridWidth,sample,viewWidth=w){
  layer.hidden=!showScreenSigns(viewWidth,gridWidth,sample);
  if(layer.hidden)return;
  const {font,weight,color}=settings;
  const key=[w,h,diamond,!!board,signPosition,font,weight,color,recipe.bright,inverted].join(":");
  if(layer.dataset.stamp===key)return;
  layer.dataset.stamp=key;
  layer.width=w;
  layer.height=h;
  // The compact text fallback is for rectangular previews, not the diamond board.
  const style=screenMarkStyle(diamond);
  if(!board)style.phase=true;
  XorMark.draw(layer.getContext("2d"),imageBright(recipe),style);
}
// Use the same reduction for placement and painting, including odd-sized siblings.
function diamondSpan(width,height){
  // The swept rhombus reaches the horizontal tips only at its middle row.
  // Even the square seed fits this diagonal. Center has two full bottom corners.
  return model==="centerLegacy"?width+height:Math.max(width,height);
}
function sideLayout(radius,stride){
  const pixels=Math.floor(2*radius*devicePixelRatio);
  const span=Math.max(1,pixels-9);
  const longest=Math.ceil(diamondSpan(field.width,field.height)/stride);
  // At 64 phases a power-of-two jump can leave half a slot empty.
  // Use the exact averaging bounds of pixelsFor, without enlarging native cells.
  const sample=!diamondWindows?1:visibleDepth===3
    ?Math.max(1,longest/span):2**fitDepth(longest,longest,span,span);
  // Bound setDiamond's rim even on frame zero: two pixels for the outline,
  // one for the margin and one for combined rounding of both axes per tip.
  const diameter=Math.ceil(longest/sample-1e-9)+8;
  return {sample,rim:diameter<=pixels?radius*diameter/pixels:null};
}
// In coordinates u=x+y and v=x-y a diamond is a square. A child sits
// along one of those axes. Reserve its entire inward branch, not just its rim.
let board=null,boardIdleAt=0;
function deferLargeThumbnails(){
  return !scheme&&board&&!playing&&Number(rows.value)>=2048;
}
function diamondRadius(longest,level,pad){
  return Math.ceil(longest/2**(level+1))+1+pad;
}
function diamondPositioner(w,h,depth,zoom,pad,source=field){
  // Keep the same arrangement when zooming in on a panned phase.
  const radii=[],offsets=[];
  const longest=diamondSpan(source.width,source.height);
  for(let i=0;i<=depth;i++){
    // Same bounds on frame zero, including its stroke and odd parity samples.
    radii.push(diamondRadius(longest,i,pad));
  }
  if(squareWindows()){
    // Put each generation in two strips outside the previous one. Keep
    // the top-left, top-right, bottom-left, bottom-right order on rotation.
    const portrait=h>w;
    const [root,first,second]=radii;
    const long=root+2*first,short=Math.max(root,2*first);
    // In a shallow viewport, use the long ends instead of clipping two rows.
    const ends=depth>=2&&Math.min(w,h)<2*(short+2*second)&&
      Math.max(w,h)/(long+4*second)>Math.min(w,h)/(short+2*second);
    const code=(path,vertical)=>path.reduce((v,k)=>2*v+(vertical?Number(k>2):(k-1)%2),0);
    return path=>{
      const level=path.length,r=radii[level];
      let x=0,y=0;
      if(level){
        const u=code(path,portrait),v=code(path,!portrait);
        const side=u<2**(level-1)?-1:1,edge=v<2**(level-1)?-1:1;
        if(level===1){
          x=side*(root+r);y=edge*r;
        }else if(level===2){
          if(ends){
            x=side*(long+(2*(u%2)+1)*r);
            y=(2*v-3)*r;
          }else{
            x=(4*u+2*(v%2)-7)*r;
            y=edge*(short+r);
          }
        }else{
          if(ends){
            x=(2*u-7)*r;
            y=edge*(Math.max(short,4*second)+(2*(v%4)+1)*r);
          }else{
            x=side*(Math.max(long,8*second)+(2*(u%4)+1)*r);
            y=(2*v-7)*r;
          }
        }
        if(portrait)[x,y]=[y,x];
      }
      return {x:x*zoom,y:y*zoom,r:r*zoom};
    };
  }
  let reach=radii[depth];
  let halfWidth=reach,halfHeight=reach;
  for(let i=depth;i>0;i--){
    const distance=radii[i-1]+reach;
    // Slide along the edge at constant clearance, using the longer screen axis.
    const ideal=Math.round((distance+halfHeight-halfWidth+(w-h)/2)/2);
    const dx=i===1?clamp(ideal,halfWidth,distance-halfHeight):Math.floor(distance/2);
    offsets[i]=[dx*zoom,(distance-dx)*zoom];
    halfWidth+=dx;
    halfHeight+=distance-dx;
    reach+=distance;
  }
  for(let i=0;i<radii.length;i++)radii[i]*=zoom;
  return path=>{
    let x=0,y=0;
    path.forEach((n,i)=>{
      const [dx,dy]=offsets[i+1];
      x+=n%2?-dx:dx;y+=n<=2?-dy:dy;
    });
    const r=radii[path.length];
    return {x,y,r};
  };
}
function diamondBoard(zoom){
  const d=devicePixelRatio,w=Math.round(pictures.clientWidth*d),h=Math.round(pictures.clientHeight*d);
  const position=diamondPositioner(w,h,visibleDepth,zoom,bitsOnly?0:Math.ceil(2*d));
  const radius=position([]).r;
  const extent=[radius,radius],tiles=[];
  for(const [button,path] of sidePaths){
    const node=path.length===1?button.parentElement:button;
    node.classList.toggle("outside",path.length>visibleDepth);
    if(path.length>visibleDepth)continue;
    const {x,y,r}=position(path);
    extent[0]=Math.max(extent[0],Math.abs(x)+r);
    extent[1]=Math.max(extent[1],Math.abs(y)+r);
    tiles.push({button,node,path,x,y,r});
  }
  const W=field.width*zoom,H=field.height*zoom;
  const limitX=Math.max(0,extent[0]-w/2),limitY=Math.max(0,extent[1]-h/2);
  pictures.classList.toggle("verticalPan",limitY>0);
  const shiftX=Math.round(clamp((cx-.5)*W,-limitX,limitX));
  const shiftY=Math.round(clamp((cy-.5)*H,-limitY,limitY));
  cx=.5+shiftX/W;cy=.5+shiftY/H;
  pictures.style.setProperty("--center",2*radius/d+"px");
  const centerX=Math.floor(w/2)-shiftX,centerY=Math.floor(h/2)-shiftY;
  const main={button:pics[0],node:pics[0],path:[],x:0,y:0,r:radius};
  const viewport=pictures.getBoundingClientRect(),stage=$("stage").getBoundingClientRect();
  const originX=Math.round(viewport.left*d)/d,originY=Math.round(viewport.top*d)/d;
  for(const tile of [main,...tiles]){
    const {button,node,path,r}=tile,size=2*r;
    const x=centerX+tile.x-r,y=centerY+tile.y-r;
    const parent=path.length?viewport:stage;
    node.style.setProperty("--x",(x/d+originX-parent.left)+"px");
    node.style.setProperty("--y",(y/d+originY-parent.top)+"px");
    node.style.setProperty("--size",size/d+"px");
    button.classList.add("phaseDiamond");
    button.style.removeProperty("--radius");
    button.classList.remove("pannable");
    if(path.length===1)node.style.setProperty("--go-half",Math.min(52,r/d*.48)+"px");
    // Keep the DOM diamond intact. Only allocate the intersection with the viewport.
    const left=clamp(-x,0,size),top=clamp(-y,0,size);
    const width=clamp(w-x,0,size)-left,height=clamp(h-y,0,size)-top;
    const canvas=button.firstElementChild;
    const empty=!width||!height;
    const sw=empty?1:width,sh=empty?1:height;
    if(canvas.width!==sw)canvas.width=sw;
    if(canvas.height!==sh)canvas.height=sh;
    canvas.style.setProperty("--slice-x",left/d+"px");
    canvas.style.setProperty("--slice-y",top/d+"px");
    canvas.style.setProperty("--slice-w",(empty?0:sw/d)+"px");
    canvas.style.setProperty("--slice-h",(empty?0:sh/d)+"px");
    tile.region={left,top,width:size,height:size};
    tile.empty=empty;
  }
  if(bitsOnly&&w&&h){
    // One stroke in device pixels keeps shared edges as thin as exposed edges.
    const edges=$("diamondEdges");
    edges.setAttribute("viewBox",`0 0 ${w} ${h}`);
    const path=[main,...tiles].filter(tile=>!tile.empty).map(({x,y,r})=>{
      const a=centerX+x,b=centerY+y;
      if(squareWindows())return `M${a-r+.5} ${b-r+.5}h${2*r-1}v${2*r-1}h${1-2*r}Z`;
      return `M${a} ${b-r}L${a+r} ${b} ${a} ${b+r} ${a-r} ${b}Z`;
    }).join("");
    edges.firstElementChild.setAttribute("d",path);
  }
  return {main,tiles,w,h,W,H,limitX,limitY,centerX,centerY,zoom};
}
function boardBackground(w,h,region){
  if(w===region.width&&h===region.height)return background(w,false,h);
  return gradient(recipe.tones,recipe.kind,recipe.variant,w,h,2048,region);
}
function shadeCorners(ctx,left,top,W,H,pad){
  if(bitsOnly)return;
  ctx.save();
  ctx.fillStyle="rgba(4,12,20,.66)";
  ctx.beginPath();
  ctx.rect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.rect(left-pad,top-pad,W+2*pad,H+2*pad);
  ctx.fill("evenodd");
  ctx.restore();
}
function drawBoardSides(){
  const {tiles,zoom}=board,step=1/zoom;
  for(const {button,path,r,region,empty} of tiles){
    const canvas=button.firstElementChild,{width:w,height:h}=canvas;
    const grid=phaseGrid(field,path),W=grid.width*zoom,H=grid.height*zoom;
    const left=r-Math.floor(W/2)-region.left,top=r-Math.floor(H/2)-region.top;
    sideWindows.set(button,{left,top,w,h,W,H});
    const signs=phaseMaps.get(button).nextElementSibling;
    if(empty){signs.hidden=true;continue}
    const data=viewPixels(w,h,field,w*grid.step*step,{left,top,grid},region);
    drawCellDetails(data,w,h,left,top,zoom,rawField,null,path);
    const ctx=canvas.getContext("2d");
    ctx.putImageData(new ImageData(data,w,h),0,0);
    drawZero(ctx,left,top,step,path);
    shadeCorners(ctx,left,top,W,H,scheme||current===0?2:0);
    // Draw at the actual pixel size of the inscribed square. Shrinking the
    // checker strokes with pixelated interpolation loses parts of the letters.
    const side=Math.max(1,r-3*zoom),bitmap=Math.min(1536,side);
    signs.style.setProperty("--sign-side",side/devicePixelRatio+"px");
    drawPhaseSigns(signs,bitmap,bitmap,true,W,step,2*r);
  }
}
// At 45 degrees each row loses one cell of room on each side per row
// away from centre. The greatest extent occurs at one of the two midlines.
function setDiamond(button,radius,w,h,W,H,left,top,scale=1,at=current){
  const main=!button||button===pics[0];
  const offset=film&&main?0:Math.abs(left+W/2-w/2)+Math.abs(top+H/2-h/2);
  const line=main?Math.max(1,devicePixelRatio):1;
  const pad=scheme||at===0?Math.ceil(2*line):0;
  const margin=Math.max(1,scale)+pad;
  const extent=offset+diamondSpan(W,H)/2+margin;
  const fits=diamondWindows&&(!main||mode!=="paper")&&extent<=Math.min(w,h)/2;
  button?.classList.toggle("phaseDiamond",fits);
  if(fits){
    // Only the film uses the full slot for its own clipping and spacing.
    const rim=film&&main?radius:radius*2*extent/Math.min(w,h);
    button?.style.setProperty("--radius",rim+"px");
    // Shade only the display bitmap, keeping the full cell rectangle and zero outlines.
    shadeCorners((button?.firstElementChild??reel.scratch).getContext("2d"),left,top,W,H,pad);
  }
  return fits;
}
function drawSide(button,path){
  const canvas=button.firstElementChild,mask=phaseMaps.get(button);
  const radius=deviceSize(canvas);
  const {width:w,height:h}=canvas,grid=phaseGrid(field,path);
  const {sample}=sideLayout(radius,grid.step);
  const W=Math.ceil(grid.width/sample-1e-9),H=Math.ceil(grid.height/sample-1e-9);
  const fx=sideFocus?.x??(area.x+area.nx/2),fy=sideFocus?.y??(area.y+area.ny/2);
  const origin=(view,size,f)=>size<=view?Math.floor((view-size)/2):clamp(Math.round(view/2-size*f),view-size,0);
  const left=origin(w,W,fx),top=origin(h,H,fy);
  const ctx=canvas.getContext("2d");
  const data=viewPixels(w,h,field,w*grid.step*sample,
    {left,top,grid,averageExact:sample>1});
  ctx.putImageData(new ImageData(data,w,h),0,0);
  drawZero(ctx,left,top,sample,path);
  const diamond=setDiamond(button,radius,w,h,W,H,left,top);
  if(path.length===1){
    const rim=diamond?parseFloat(button.style.getPropertyValue("--radius")):radius;
    button.parentElement.style.setProperty("--go-half",Math.min(52,radius*.5,rim*.55)+"px");
  }
  drawPhaseSigns(mask.nextElementSibling,w,h,diamond,W,sample);
  sideWindows.set(button,{left,top,w,h,W,H});
  button.classList.toggle("pannable",W>w||H>h);
  // The main viewport may itself be larger than this window.
  const x=clamp(left+area.x*W,0,w),y=clamp(top+area.y*H,0,h);
  const right=clamp(left+(area.x+area.nx)*W,0,w),bottom=clamp(top+(area.y+area.ny)*H,0,h);
  mask.style.setProperty("--view-x",100*x/w+"%");
  mask.style.setProperty("--view-y",100*y/h+"%");
  mask.style.setProperty("--view-w",100*(right-x)/w+"%");
  mask.style.setProperty("--view-h",100*(bottom-y)/h+"%");
}
function layoutSideGroups(){
  for(const pic of pics.slice(1))
    pic.closest(".family").classList.toggle("squareGroup",diamondWindows&&visibleDepth>0);
}
function drawSides(){
  for(const [button,path] of sidePaths){
    if(path.length<=visibleDepth)drawSide(button,path);
  }
}
// Stop while at least one whole square of source cells fits in both axes.
function filmMinScale(width,height){
  const exponent=Math.floor(Math.log2(Math.min(width,height)));
  return 1/(2**exponent);
}
// Fit against the full slot, never the previously compacted window. Keep
// the same padding for all frames, including the outlines on frame zero.
function filmLayout(W,H,zoom,paper,native){
  const d=devicePixelRatio;
  const availableW=film?pictures.clientWidth:innerWidth;
  const availableH=film?pictures.clientHeight:innerHeight-clamp(innerHeight*.12,98,122)-11;
  if(film?.spirals){
    // Leave room for the current pair of columns and both adjacent pairs.
    const width=Math.max(2,(availableW-6)/3),height=Math.max(2,availableH-4);
    const depth=zoom?0:fitDepth(W,H,Math.max(1,Math.floor(width*d)),Math.max(1,Math.floor(height*d)));
    const step=zoom?1/zoom:Math.min(2**depth,1/filmMinScale(W,H));
    const cells=2**visibleDepth;
    const side=cells*(Math.ceil(Math.ceil(diamondSpan(W,H)/cells)/step)+2*Math.max(1,zoom)+2)/d;
    const square=diamondWindows&&side<=Math.min(width,height);
    // Keep whole device pixels per cell even on the deepest level.
    const span=(limit,length)=>cells*Math.max(1,Math.min(Math.floor(limit*d/cells),Math.ceil(Math.ceil(length/cells)/step)))/d;
    return {width:square?side:span(width,W),height:square?side:span(height,H),depth,step,compact:false};
  }
  const ratio=paper ? .45 : W/H;
  const height=Math.max(1,Math.min(availableH/(1+visibleDepth),availableW*.92/ratio));
  const width=height*ratio;
  const depth=zoom?0:fitDepth(paper?Math.max(W,native):W,paper?Math.max(H,native*20/9):H,
    Math.max(1,Math.round(width*d)),Math.max(1,Math.round(height*d)));
  const step=zoom?1/zoom:Math.min(2**depth,1/filmMinScale(W,H));
  const margin=Math.max(1,zoom)+Math.ceil(2*Math.max(1,d));
  const diagonal=Math.ceil(diamondSpan(W,H)/step-1e-9)+2*margin+1;
  const compact=diamondWindows&&!paper&&diagonal<=Math.min(width,height)*d;
  const side=diagonal/d;
  return {width:compact?side:width,height:compact?side:height,depth,step,compact};
}
// Center the split labels over the actual cells, not the empty margins of the stage.
function drawMainSigns(w,h,grid,diamond,step){
  mainSigns.hidden=!!film?.spirals||!showScreenSigns(w,grid.width,step);
  if(mainSigns.hidden){
    highlightSign(-1);
    return;
  }
  let width=w,height=h;
  const inside=diamond&&!film&&(board||signPosition==="split");
  if(inside&&signPosition==="split"){
    const radius=Math.min(w,h,Math.max(grid.width,grid.height))/2;
    // At distance d from the centre the diamond is 2*(radius-d) wide.
    // Leave room for the longer address and its strokes on both sides.
    width=Math.floor(Math.min(radius,grid.width));
    const distance=Math.min(Math.max(grid.height*.35,width*.25),radius-width/2);
    const [top,bottom]=XorMark.centers(1,1,"split");
    height=Math.round(2*distance/(bottom-top));
  }else if(inside){
    width=height=Math.floor(Math.min(w,h)/2);
  }
  const ratio=board?Math.min(1,1536/Math.max(width,height)):1;
  const bitmapWidth=Math.round(width*ratio),bitmapHeight=Math.round(height*ratio);
  if(mainSigns.width!==bitmapWidth)mainSigns.width=bitmapWidth;
  if(mainSigns.height!==bitmapHeight)mainSigns.height=bitmapHeight;
  mainSigns.style.width=inside?100*width/w+"%":"";
  mainSigns.style.height=inside?100*height/h+"%":"";
  mainSigns.style.margin=inside?"auto":"";
  const signs=mainSigns.getContext("2d");
  signs.clearRect(0,0,width,height);
  stamp(signs);
}
function drawBoard(){
  const {main:{r,region},W,H,w,h,centerX,centerY,zoom}=board,step=1/zoom;
  const left=r-Math.floor(W/2)-region.left,top=r-Math.floor(H/2)-region.top;
  const ctx=screen.getContext("2d");
  const data=viewPixels(screen.width,screen.height,field,screen.width*step,{left,top},region);
  const xorAt=compareMode&&rawField.bits
    ?compareVisible(data,screen.width,screen.height,left,top,step,field,rawField):null;
  drawCellDetails(data,screen.width,screen.height,left,top,zoom,rawField,xorAt);
  ctx.putImageData(new ImageData(data,screen.width,screen.height),0,0);
  drawZero(ctx,left,top,step,[]);
  shadeCorners(ctx,left,top,W,H,scheme||current===0?Math.ceil(2*devicePixelRatio):0);
  drawMainSigns(2*r,2*r,{width:W,height:H},true,step);
  drawBoardSides();
  const x0=Math.floor(W/2)-centerX,y0=Math.floor(H/2)-centerY;
  const x=clamp(x0/W,0,1),y=clamp(y0/H,0,1);
  area={x,y,nx:clamp((x0+w)/W,0,1)-x,ny:clamp((y0+h)/H,0,1)-y};
  pictures.classList.remove("cropped","averaged");
  sampleControls(0,false);
  if(!drag&&!busy&&!autoSave&&current===+frame.value)showFilm(step,zoom);
  map.classList.remove("snap-x","snap-y");
  setMapWindow(x,y,area.nx,area.ny);
  updateScale(step,zoom,{width:W,height:H,left:-x0,top:-y0},h);
  if(deferLargeThumbnails())boardIdleAt=performance.now()+750;
}
function showView(refreshSides=false){
  if(!field||vertical?.active)return;
  if($("layoutOutput")&&showLayout())return;
  if(syncPass()){
    board=null;
    area={x:0,y:0,nx:1,ny:1};
    setMapWindow(0,0,1,1);
    pictures.classList.remove("board","averaged","cropped");
    $("less").disabled=$("more").disabled=false;
    $("less").removeAttribute("data-level");$("more").removeAttribute("data-level");
    const motion=triangleMotion(current,rawField.width+1);
    if(editingAssembly)assembly.render(rawField,currentPlane(),motion);
    else passPair.render({raw:rawField,at:current,order:assembly.order,motion,plane:ordinaryOn?currentPlane():null,
      changes:changesOn&&changes?.at===current?changes:null});
    if(!busy&&!autoSave&&current===+frame.value)showFilm(1,1);
    return;
  }
  const W=field.width,H=field.height;
  const paper=mode==="paper",zoom=film?Number(mode)||0:Math.max(1,Number(mode)||1);
  const whole=diamondWindows&&!film&&!paper;
  // A one-pixel inset normal to a 45° edge spans √2 pixels along either axis.
  if(bitsOnly&&!whole)pictures.style.setProperty("--bit-rim",Math.SQRT2/devicePixelRatio+"px");
  if(whole&&!board)for(const pic of pics.slice(1))pic.closest(".family").classList.remove("squareGroup");
  pictures.classList.toggle("board",whole);
  if(whole){
    board=diamondBoard(zoom);
    drawBoard();
    return;
  }
  board=null;
  const layout=film?filmLayout(W,H,zoom,paper,paperWidth()):null;
  if(layout){
    pictures.style.setProperty("--film-width",layout.width+"px");
    pictures.style.setProperty("--film-height",layout.height+"px");
    pictures.classList.toggle("compactFilm",layout.compact);
  }
  if(refreshSides&&!film)layoutSideGroups();
  const radius=deviceSize(screen);
  const {width:w,height:h}=screen;
  const depth=layout?.depth??0;
  const nx=zoom?Math.min(1,w/(W*zoom)):1,ny=zoom?Math.min(1,h/(H*zoom)):1;
  const reduced=zoom>0?zoom<1:depth>0;
  if(reduced)average=true;
  sampleControls(depth,nx<1||ny<1);
  if(zoom&&!film){
    cx=clamp(cx,nx/2,1-nx/2);
    cy=clamp(cy,ny/2,1-ny/2);
  }
  const src=phaseField(field,previewPath);
  const step=layout?.step??(1/zoom);
  if(film){
    cx=clampViewCenter(cx,w/Math.ceil(src.width/step-1e-9));
    cy=clampViewCenter(cy,h/Math.ceil(src.height/step-1e-9));
  }
  pictures.classList.toggle("averaged",step>1);
  $("average").setAttribute("aria-pressed",String(step>1));
  $("filmAverage").setAttribute("aria-pressed",String(step>1));
  if(film)film.currentScale=1/step;
  const grid=film?.spirals
    ?{width:Math.ceil(W/step),height:Math.ceil(H/step),left:Math.round(w/2-cx*W/step),top:Math.round(h/2-cy*H/step)}
    :drawGrid(screen,src,step,previewPath,!!zoom||!!film);
  if(film){film.gridWidth=grid.width;film.gridHeight=grid.height}
  const diamond=!film?.spirals&&setDiamond(pics[0],radius,w,h,grid.width,grid.height,grid.left,grid.top,zoom||1);
  drawMainSigns(w,h,grid,diamond,step);
  const x=Math.max(0,-grid.left/grid.width),y=Math.max(0,-grid.top/grid.height);
  const ctx=screen.getContext("2d");
  const changed=!area||x!==area.x||y!==area.y||nx!==area.nx||ny!==area.ny;
  area={x,y,nx,ny};
  pictures.classList.toggle("cropped",nx<1||ny<1);
  if(!film&&(refreshSides||changed))drawSides();
  if(!drag&&!busy&&!autoSave&&current===+frame.value)showFilm(step,zoom);
  const aligned=(c,n)=>!!zoom&&n<1&&[c-n/2,c,c+n/2].some(t=>Math.abs(.5-t)<1e-8);
  const snapX=!drag?.free&&aligned(cx,nx),snapY=!drag?.free&&aligned(cy,ny);
  map.classList.toggle("snap-x",snapX);
  map.classList.toggle("snap-y",snapY);
  if(drag&&!drag.waitForPan)drawGuides(ctx,w,h,nx,ny,snapX,snapY);
  if(film&&drag)updateFilmMaps();
  else setMapWindow(x,y,nx,ny);
  updateScale(step,zoom,grid,h);
}
function updateScale(step,zoom,grid,h){
  const W=field.width,H=field.height;
  const scale=1/step;
  const level=Math.log2(scale);
  const label=level===0?"1":level>0?"+"+level:"−"+Math.abs(level);
  const first=zoom?Math.floor(Math.max(0,-grid.top)/zoom)+1:1;
  const last=zoom?Math.min(H,Math.ceil((h-grid.top)/zoom)):H;
  const atMinimum=!!film&&scale<=filmMinScale(W,H);
  const hint="Масштаб "+label+" · строк "+grid.height+(atMinimum?" (минимум)":"");
  for(const [id,minus,plus] of [["scaleRatio","less","more"],["filmScale","filmLess","filmMore"]]){
    const output=$(id);
    if(output.title===hint)continue;
    if(output.textContent!==label)output.textContent=label;
    output.title=hint;
    for(const button of [$(minus),$(plus)]){
      const active=level!==0&&button.id===(level<0?minus:plus);
      if(active){
        button.dataset.level=String(Math.abs(level));
        button.title=hint;
      }else{
        button.removeAttribute("data-level");
        button.removeAttribute("title");
      }
    }
  }
  map.title="Масштаб "+label+" · строки "+first+"–"+last;
  $("less").disabled=film?atMinimum:zoom<=1;
  $("more").disabled=scale>=8;
  $("average").disabled=!!board;
  $("filmLess").disabled=!film||atMinimum;
  $("filmMore").disabled=!film||scale>=8;
}
function setMode(next){
  mode=String(next);
  if(!film&&mode!=="paper"&&!(Number(mode)>=1))mode="1";
  if(film&&field&&Number(mode)>0){
    mode=String(Math.max(filmMinScale(field.width,field.height),Number(mode)));
  }
  pictures.classList.toggle("paper",mode==="paper");
  pictures.classList.toggle("detail",!!Number(mode));
  views.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===mode)));
}
function view(next){
  sideFocus=null;
  if(!film&&((diamondWindows&&next==="1")||next==="fit"||next==="paper"))cx=cy=.5;
  setMode(next);
  if(field)paint();
}
function detail(){
  if(!Number(mode))view(1);
}
function snapAxis(value,fraction,tolerance){
  const half=fraction/2;
  let position=clamp(value,half,1-half),distance=tolerance;
  for(const candidate of [.5,.5-half,.5+half]){
    if(candidate<half||candidate>1-half)continue;
    const d=Math.abs(candidate-value);
    if(d<distance){position=candidate;distance=d}
  }
  return position;
}
function navigate(e){
  if(!drag||drag.id!==e.pointerId||!field)return;
  if(drag.waitForPan){
    // Leave vertical gestures to the browser without moving the field first.
    const dx=Math.abs(e.clientX-drag.x),dy=Math.abs(e.clientY-drag.y);
    if(dx<8||dx<=dy)return;
    drag.waitForPan=false;
  }
  // Always measure from the original pointer anchor so the drag can exit a snap.
  drag.free=e.altKey;
  const radius=e.altKey?0:drag.mini?3.5:7;
  const nx=drag.side?.nx??area.nx,ny=drag.side?.ny??area.ny;
  cx=snapAxis(drag.cx+(e.clientX-drag.x)*drag.sx,nx,radius*Math.abs(drag.sx));
  cy=snapAxis(drag.cy+(e.clientY-drag.y)*drag.sy,ny,radius*Math.abs(drag.sy));
  const hadFocus=!!sideFocus;
  sideFocus=drag.side?{x:cx,y:cy}:null;
  showView(!!drag.side||hadFocus);
}
function bindNavigation(){
  let pan=null,blockClick=false;
  function endPan(){
    if(!pan)return;
    if(pan.moved)blockClick=true;
    pan=null;
  }
  pictures.addEventListener("pointerdown",e=>{
    blockClick=false;
    if(!board||busy||!e.isPrimary||e.button!==0||e.target.closest("#transport"))return;
    if(!board.limitX&&!board.limitY)return;
    pan={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy,moved:false};
  },true);
  pictures.addEventListener("pointermove",e=>{
    if(!board||!pan||e.pointerId!==pan.id||!e.buttons)return;
    const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
    if(!pan.moved){
      if(Math.hypot(dx,dy)<4)return;
      pictures.setPointerCapture(e.pointerId);
      pan.moved=true;
    }
    cx=pan.cx-dx*devicePixelRatio/board.W;
    cy=pan.cy-dy*devicePixelRatio/board.H;
    showView();
  },true);
  // Touch moves implicit capture from the pressed tile to the whole board.
  // Its first lostpointercapture must not end the gesture on the new owner.
  pictures.addEventListener("lostpointercapture",e=>{
    if(e.target===pictures&&e.pointerId===pan?.id)endPan();
  });
  for(const event of ["pointerup","pointercancel"])
    window.addEventListener(event,e=>{if(e.pointerId===pan?.id)endPan()},true);
  window.addEventListener("blur",endPan);
  let wheelSum=0,lastZoomWheel=-Infinity,wheelDirection=0;
  pictures.addEventListener("wheel",e=>{
    if(!field||busy||film||vertical?.active||layoutEditor?.showing||!$("schemePair").hidden||
       drag||pan?.moved||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||
       !e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.target.closest("#transport"))return;
    if(!board&&!e.target.closest("#stage"))return;
    e.preventDefault();
    const first=e.timeStamp-lastZoomWheel>180||wheelDirection!==Math.sign(e.deltaY);
    wheelDirection=Math.sign(e.deltaY);
    lastZoomWheel=e.timeStamp;
    wheelSum=(first?0:wheelSum)+e.deltaY;
    if(!first&&!e.deltaMode&&Math.abs(wheelSum)<48)return;
    const zoom=board?.zoom||Number(mode)||1;
    const next=clamp(zoom*(wheelSum<0?2:.5),1,8);
    wheelSum=0;
    if(next===zoom)return;
    // The board is a single plane, including its phase tiles and the space
    // between them. Rectangular windows use the main canvas as their origin.
    const rect=(board?pictures:screen).getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const d=devicePixelRatio;
    const x=board?e.clientX*d-Math.round(rect.left*d)-Math.floor(board.w/2):
      ((e.clientX-rect.left)/rect.width-.5)*screen.width;
    const y=board?e.clientY*d-Math.round(rect.top*d)-Math.floor(board.h/2):
      ((e.clientY-rect.top)/rect.height-.5)*screen.height;
    const delta=1/zoom-1/next;
    cx+=x*delta/field.width;
    cy+=y*delta/field.height;
    sideFocus=null;
    setMode(next);
    showView(true);
  },{passive:false});
  pictures.addEventListener("click",e=>{
    if(blockClick&&e.detail){e.preventDefault();e.stopImmediatePropagation();blockClick=false}
  },true);
  pictures.addEventListener("keydown",e=>{
    if(!board)return;
    const delta=arrowDelta(e);
    if(!delta)return;
    e.stopPropagation();
    cx+=delta[0]*board.w/board.W/5;cy+=delta[1]*board.h/board.H/5;
    showView();
  },true);
  for(const button of shapeButtons)button.onclick=()=>{
    const next=button.dataset.shape==="diamond";
    if(scheme&&sidesMode()&&passWanted&&!film){
      passWanted=false;
      if(next===diamondWindows)paint();
    }
    if(next===diamondWindows)return;
    diamondWindows=next;
    syncWindowShape();
    syncDiamondEdges();
    try{localStorage.setItem(shapeKey,button.dataset.shape)}catch{}
    sideFocus=drag=null;
    cx=cy=.5;
    if(next&&!film)setMode("1");
    if(field)showView(true);
  };
  views.forEach(b=>b.onclick=()=>{
    if(layoutEditor?.showing)layoutEditor.resetView();
    view(b.dataset.view);
  });
  $("less").onclick=()=>{
    if(layoutEditor?.showing){layoutEditor.changeOutputZoom(-1);return}
    if(!$("schemePair").hidden)passPair.scaleBy(.5);
    else if(film)changeFilmScale(-1);
    else view(Math.max(1,(+mode||1)/2));
  };
  $("more").onclick=()=>{
    if(layoutEditor?.showing){layoutEditor.changeOutputZoom(1);return}
    if(!field)return;
    if(!$("schemePair").hidden){passPair.scaleBy(2);return}
    if(film){changeFilmScale(1);return}
    view(Math.min(8,(+mode||1)*2));
  };
  function captureDrag(el,e){
    drag.waitForPan=el!==map&&e.pointerType==="touch"&&!wide.matches;
    el.setPointerCapture(e.pointerId);
    if(!drag.waitForPan)showView();
  }
  function endDrag(e){
    if(!drag||(e.pointerId!==undefined&&e.pointerId!==drag.id))return;
    const pending=drag.waitForPan;
    drag=null;
    if(!pending)showView();
  }
  window.addEventListener("blur",endDrag);
  for(const el of [map,pics[0]]){
    el.onpointerdown=e=>{
      if(!field||busy||e.button!==0||!e.isPrimary||drag||!$("schemePair").hidden)return;
      const mini=el===map, r=el.getBoundingClientRect();
      if(!mini&&(board||film||!Number(mode)))return;
      if(mini&&sideFocus){sideFocus=null;showView(true)}
      if(mini){
        const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
        if(!Number(mode)||area.nx===1&&area.ny===1||e.target!==box){
          detail();cx=snapAxis(x,area.nx,e.altKey?0:3.5/r.width);
          cy=snapAxis(y,area.ny,e.altKey?0:3.5/r.height);showView();
        }
      }
      drag={id:e.pointerId,mini,free:e.altKey,x:e.clientX,y:e.clientY,cx,cy,
        sx:(mini?1:-area.nx)/r.width,sy:(mini?1:-area.ny)/r.height};
      captureDrag(el,e);
    };
    el.onpointermove=navigate;
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=endDrag;
  }
  function arrowDelta(e){
    if(!e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return;
    const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!delta||!field||busy)return;
    e.preventDefault();
    return delta;
  }
  filmTrack.addEventListener("keydown",e=>{
    if(e.target===map.parentElement)moveMap(e);
  });
  function moveMap(e){
    const delta=arrowDelta(e);
    if(!delta)return;
    sideFocus=null;detail();cx+=delta[0]*area.nx/5;cy+=delta[1]*area.ny/5;showView(true);
  }
  for(const button of phaseMaps.keys()){
    let moved=false;
    button.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      moved=false;
      if(board){moved=false;return}
      const win=sideWindows.get(button);
      if(!field||busy||drag||!win)return;
      const {left,top,w,h,W,H}=win,r=button.getBoundingClientRect();
      if(!r.width||!r.height)return;
      if(W>w||H>h){
        // Pan actual cells. Near an edge a smaller viewport can move farther
        // than the main window, whose center is independently constrained.
        drag={id:e.pointerId,mini:false,free:e.altKey,x:e.clientX,y:e.clientY,
          side:{nx:Math.min(1,w/W),ny:Math.min(1,h/H)},
          cx:W>w?(w/2-left)/W:cx,cy:H>h?(h/2-top)/H:cy,
          sx:-w/(r.width*W),sy:-h/(r.height*H)};
        if(W<=w){drag.side.nx=area.nx;drag.sx*=-1}
        if(H<=h){drag.side.ny=area.ny;drag.sy*=-1}
      }else{
        if(!pictures.classList.contains("cropped"))return;
        const x=((e.clientX-r.left)*w/r.width-left)/W,y=((e.clientY-r.top)*h/r.height-top)/H;
        if(x<0||x>1||y<0||y>1)return;
        const inside=Math.abs(x-cx)<=area.nx/2&&Math.abs(y-cy)<=area.ny/2;
        drag={id:e.pointerId,mini:true,free:e.altKey,x:e.clientX,y:e.clientY,
          cx:inside?cx:x,cy:inside?cy:y,sx:w/(r.width*W),sy:h/(r.height*H)};
      }
      captureDrag(button,e);
    };
    button.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      if(!moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
      moved=true;
      navigate(e);
    };
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=endDrag;
    button.addEventListener("click",e=>{
      if(moved&&e.detail){
        e.preventDefault();e.stopImmediatePropagation();
        moved=false;
      }
    },true);
    button.onkeydown=e=>{
      if(!button.classList.contains("pannable"))return moveMap(e);
      const delta=arrowDelta(e);
      if(!delta)return;
      const {left,top,w,h,W,H}=sideWindows.get(button);
      if(W>w)cx=snapAxis((w/2-left+delta[0]*w/5)/W,w/W,0);
      if(H>h)cy=snapAxis((h/2-top+delta[1]*h/5)/H,h/H,0);
      sideFocus={x:cx,y:cy};
      showView(true);
    };
  }
  function resize(){
    syncPlayRadius();
    if(layoutEditor?.showing)layoutEditor.resetView();
    if(field&&!busy){backgrounds.clear();paint()}
    if(!$("seekBand").hidden)showSeek(true);
  }
  syncPlayRadius();
  window.addEventListener("resize",resize);
  if(window.ResizeObserver){
    const observer=new ResizeObserver(resize);
    for(const node of [pictures,filmTrack,pics[0],pics[1],pictures.querySelector("[data-sub]"),$("transport")])observer.observe(node);
  }
}
// Use the original bit plane, including the complete path of the opened phase.
// The editor owns its camera and layout, leaving the ordinary board untouched.
let layoutEditor,openLayoutOnLoad=!openVerticalOnLoad&&params.get("layout")==="1";
// Use the same template and controls as romb-2, without loading another engine.
// Only the markup crosses the document boundary. Events belong to this player.
function mountBottomTransport(template){
  const ui=window.RhombTransport,host=$("playerRhomb");
  const root=document.createElement("div");
  root.id="rhomb-pendulum";
  for(const id of ["romb-frame-control","romb-strobe-group"]){
    root.append(document.importNode(template.getElementById(id),true));
  }
  host.append(root);
  const byId=id=>root.querySelector("#"+id);
  const playButton=byId("romb-play"),slider=byId("romb-frame-slider");
  const speed=byId("romb-speed"),rate=byId("romb-speed-value");
  const input=byId("romb-step-size"),minus=byId("romb-step-minus"),plus=byId("romb-step-plus");
  const back=byId("romb-step-back"),next=byId("romb-step");
  const reset=byId("romb-reset"),info=byId("romb-frame");
  let manualPair=null;
  function pair(at,delta){
    const low=at===orbit().last?Math.max(0,at-delta):at;
    return [low,Math.min(orbit().last,low+delta)];
  }
  function stepAdjacent(){
    const at=stepOrigin();
    if(!manualPair||manualPair.delta!==step||!manualPair.frames.includes(at)||manualPair.last!==orbit().last)
      manualPair={frames:pair(at,step),delta:step,last:orbit().last};
    const [a,b]=manualPair.frames;
    stop();
    launch(at===a?b:a,true);
  }
  function toggleAdjacent(){
    if(adjacentPair){play();return}
    stop();
    adjacentPair=pair(current,1);
    play(1);
  }
  ui.mountStepEditor(input,minus,plus,true,()=>step,()=>orbit().period);
  input.maxLength=10;
  input.oninput=()=>input.style.setProperty("--romb-step-digits",input.value.length||1);
  input.onchange=()=>{setStep(input.value);input.value=step;input.oninput()};
  input.onkeydown=e=>{if(e.key==="Enter")input.blur()};
  ui.bindSpeed(speed,rate,true);
  const controls=ui.mountControls({byId,draftTwo:true,modern:true,stepRow:(_,source)=>source.click(),
    toggleAdjacent,stepAdjacent});
  const strobe=mountPreviewStrobe(root,byId);
  const present=ui.mountBrand({host:root,byId,draftTwo:true,branded:true,controls,
    mountStrobeShortcuts:()=>strobe.controls,getFrames:()=>({actual:reached,target:+frame.value}),
    syncFrameSlider:sync});
  info.hidden=true;
  controls.playSteps.setAttribute("aria-label","Шаг по кадрам");
  const loop=byId("romb-adjacent-loop"),manual=byId("romb-adjacent-manual");
  for(const [dir,button] of controls.playStepButtons){
    button.title=dir<0?"Шаг назад":"Шаг вперёд";
    button.setAttribute("aria-label",button.title);
  }
  const labels=root.querySelectorAll(".romb-brand-label");
  const count=rate.appendChild(document.createElement("span"));
  const grip=byId("romb-brand-frame-grip"),track=byId("romb-frame-control");
  playButton.onclick=()=>play(playing?playDirection:1);
  back.onclick=()=>stepFrame(-1);
  next.onclick=()=>stepFrame(1);
  reset.onclick=()=>$("zero").click();
  slider.oninput=()=>{frame.value=slider.value;frame.oninput()};
  slider.setAttribute("aria-label","Перемотка по надписи");
  byId("romb-brand-target-frame").title="Потяните номер кадра вдоль надписи";
  let customDelay=null;
  function setRate(){
    const ms=customDelay??1000/fps.value;
    const unlimited=speed.valueAsNumber===117;
    const text=unlimited?"макс.":ms?(1000/ms).toLocaleString("ru",{maximumFractionDigits:1}):"экран";
    root.classList.toggle("romb-speed-unlimited",unlimited);
    count.textContent=text;
    rate.title=speed.title=ms?"Просмотр · "+text+" кадр/с":unlimited?"Максимальная скорость":"В темпе экрана";
    speed.setAttribute("aria-valuetext",speed.title);
    const progress=unlimited?100:92*speed.valueAsNumber/116;
    const width=speed.clientWidth;
    speed.style.setProperty("--speed-thumb-shift",((progress/100-speed.valueAsNumber/117)*Math.max(0,width-ui.hubSliderThumbWidth))+"px");
    rate.style.left=ui.syncSliderOutline(controls.speedDecoration,width,progress)+"px";
    controls.speedDecoration.track.style.setProperty("--speed-progress",progress+"%");
  }
  function usePreset(){
    customDelay=null;
    let best=0;
    for(let i=1;i<=115;i++){
      if(Math.abs(ui.delayAt(i)-1000/fps.value)<Math.abs(ui.delayAt(best)-1000/fps.value))best=i;
    }
    speed.value=best;
    setRate();
  }
  speed.oninput=()=>{customDelay=ui.delayAt(speed.valueAsNumber);setRate()};
  $("fps").addEventListener("click",e=>{if(e.target.closest("button"))usePreset()});
  new ResizeObserver(setRate).observe(speed);
  usePreset();
  function sync(){
    const unavailable=busy||!field;
    host.inert=busy;
    slider.max=frame.max;
    slider.value=frame.value;
    slider.disabled=grip.hidden=busy;
    slider.setAttribute("aria-valuetext","Кадр "+reached+", цель "+frame.value);
    const left=track.offsetLeft,width=slider.clientWidth;
    const position=at=>left+ui.sliderThumbX(width,100*at/Math.max(1,+frame.max));
    present(position(+frame.value),position(reached));
    if(document.activeElement!==input)input.value=step;
    input.oninput();
    input.setAttribute("aria-valuemax",orbit().period);
    input.setAttribute("aria-valuenow",step);
    input.disabled=!!film?.spirals;
    minus.disabled=input.disabled||step<=1;
    plus.disabled=input.disabled||step>=orbit().period;
    playButton.disabled=next.disabled=loop.disabled=manual.disabled=unavailable;
    back.disabled=unavailable||stepOrigin()===0;
    for(const label of labels)label.disabled=(label.dataset.direction==="back"?back:next).disabled;
    for(const [,button,source] of controls.playStepButtons)button.disabled=source.disabled;
    playButton.setAttribute("aria-pressed",String(playing));
    playButton.title=playing?"Пауза":"Пуск";
    playButton.setAttribute("aria-label",playButton.title);
    loop.setAttribute("aria-pressed",String(!!adjacentPair));
    loop.title=adjacentPair?"Остановить чередование":"Чередовать соседние кадры";
    loop.setAttribute("aria-label",loop.title);
    strobe.sync();
  }
  const toggle=$("playerRhombToggle"),key="xor.phone.bottomTransport.hidden";
  function show(visible){
    host.hidden=!visible;
    toggle.setAttribute("aria-expanded",String(visible));
    toggle.title=visible?"Скрыть нижний пульт":"Показать нижний пульт";
    toggle.setAttribute("aria-label",toggle.title);
    if(visible){setRate();sync()}
  }
  let visible=true;
  try{visible=localStorage.getItem(key)!=="1"}catch{}
  show(visible);
  toggle.hidden=false;
  toggle.onclick=()=>{
    show(host.hidden);
    try{localStorage.setItem(key,host.hidden?"1":"0")}catch{}
  };
  return {sync,usePreset,delay:()=>customDelay??1000/fps.value,screenRate:()=>speed.valueAsNumber===116};
}

// Keep preview inversion separate from the user's palette, checkpoints and GIF.
function mountPreviewStrobe(root,byId){
  const bits=byId("romb-strobe-bits"),paint=byId("romb-strobe-paint");
  const numerator=byId("romb-strobe-numerator"),denominator=byId("romb-strobe-denominator");
  const frequency=byId("romb-strobe-frequency");
  let auto=false,phase=0,last=current;
  const active=button=>button.getAttribute("aria-pressed")==="true";
  const press=(button,on)=>button.setAttribute("aria-pressed",String(on));
  function choose(){
    if(!active(bits)&&!active(paint))press(bitsOnly||scheme?bits:paint,true);
  }
  const {controls,strobeManualButton,strobeAutoButton}=RhombTransport.mountStrobe({
    root:document,byId,draftTwo:true,fieldId:"pictures",
    manual(){choose();auto=false;phase=phase>=1?0:1;sync()},
    auto(){choose();auto=!auto;phase=0;sync()}
  });
  for(const button of [bits,paint]){
    button.setAttribute("aria-controls","pictures");
    button.onclick=()=>{
      press(button,!active(button));
      if(!active(bits)&&!active(paint)){auto=false;phase=0}
      sync();
    };
  }
  bits.title="Инверсия в режимах битов и схемы";
  paint.title="Инверсия в цветном режиме";
  denominator.parentElement.title="Число показанных кадров";
  for(const el of [numerator,denominator]){
    el.onchange=()=>{el.value=Math.min(9999,Math.max(1,Math.round(+el.value)||1));phase=0;sync()};
    el.oninput=()=>frequency.style.setProperty("--romb-strobe-digits",Math.max(1,numerator.value.length,denominator.value.length));
  }
  function sync(){
    if(auto&&current!==last)phase=(phase+(+numerator.value||1)/(+denominator.value||1))%2;
    last=current;
    const enabled=active(bits)||active(paint),on=phase>=1&&active(bitsOnly||scheme?bits:paint);
    press(strobeManualButton,!auto&&enabled&&phase>=1);
    press(strobeAutoButton,auto);
    root.toggleAttribute("data-romb-strobe-active",enabled);
    root.toggleAttribute("data-romb-strobe-inverted",on);
    pictures.classList.toggle("previewInverted",on);
  }
  return {controls,sync};
}

function stepFrame(direction){
  if(!field||busy)return;
  const origin=stepOrigin();
  stop();
  launch(direction<0?Math.max(0,origin-step):following(origin),true);
}
function assemblyParts(raw,at,calculator=engine){
  const {width:w,height:h,bits}=raw;
  if(pairMode()||allSides())return calculator.sidePieces();
  if(sidesMode()){
    const {order,shift}=assembly.snapshot();
    const input=calculator===engine&&at===current?currentPlane():at?calculator.captureState(at)?.bits:null;
    const sourceLevels=raw.levels&&calculator.layoutLevels;
    return order.map((part,i)=>{
      const layer=new Int8Array(w*w).fill(-1);
      const height=(w-1)/2+Number(part<=2),top=i%2?w-height:0;
      const levels=sourceLevels?{ink:new Uint32Array(w*height),inkInput:new Uint8Array(w*height)}:null;
      if(input)XorAssembly.compose(input,layer,w,triangleMotion(at,w+1),order,0,null,i,levels&&((dest,src)=>{
        levels.ink[dest-top*w]=sourceLevels.ink[src];
        levels.inkInput[dest-top*w]=sourceLevels.inkInput[src];
      }));
      return {bits:layer.subarray(top*w,(top+height)*w),levels,width:w,height,left:0,
        top:top+(i<2?0:shift),triangle:i%2?0:2,name:"Часть "+part};
    });
  }
  // Split the shared lattice along the same seams as the source renderer.
  // A cell on a seam belongs to just one piece.
  const center=centerMode(),four=model==="four";
  const names=center?["Середина","Справа","Снизу","Слева"]:four?["Верх","Справа","Низ","Слева"]:["Верх","Низ"];
  const middle=Math.ceil(h/2),half=Math.ceil(w/2);
  const boxes=center||four?[[0,0,w,middle],[w-half,0,half,h],[0,h-middle,w,middle],[0,0,half,h]]:
    [[0,0,w,middle],[0,middle,w,h-middle]];
  const parts=boxes.map(([left,top,width,height],i)=>({name:names[i],triangle:center||four?i:null,left,top,width,height,bits:new Int8Array(width*height).fill(-1)}));
  if(bits)for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=2*x+1-w,v=2*y+1-h;
    const i=center||four?(Math.abs(u)>Math.abs(v)?(u>0?1:3):(v>0?2:0)):+(y>=middle);
    const t=parts[i];
    t.bits[(y-t.top)*t.width+x-t.left]=bits[y*w+x];
  }
  return parts;
}
// A separate cursor keeps the visible pass and its previous-side buffer intact.
let neighborCalculator,neighborConfig;
function neighborNumber(at,offset){
  const n=at+offset,{start,last,period}=orbit();
  return n<0?null:n<=last?n:start+(n-start)%period;
}
async function loadNeighbors(numbers,active,accept){
  if(!neighborCalculator){
    const node=document.createElement("iframe");
    node.hidden=true;node.title="Соседние кадры конструктора";
    neighborCalculator=new Promise((resolve,reject)=>{
      node.onload=()=>resolve(node.contentWindow.xorWallpaper);
      node.onerror=()=>reject(Error("Не удалось загрузить соседние кадры."));
      loadCalculator(node);
    }).catch(error=>{node.remove();neighborCalculator=null;throw error});
  }
  const calc=await neighborCalculator;
  if(!active())return;
  const config=[model,rows.value,paintRevision].join(":");
  if(config!==neighborConfig){
    calc.configure(+rows.value,model,levelSettings());
    calc.recolor(paintState);
    if(sidesMode())assembly.copyTo(calc);
    neighborConfig=config;
  }
  let deadline=performance.now()+24;
  for(const n of numbers){
    while(calc.advance(n,numbers[0])!==n){
      await wait();
      if(!active())return;
    }
    accept(n,{engine:calc,current:n,raw:calc.render(),model});
    if(performance.now()>deadline){
      await wait();
      if(!active())return;
      deadline=performance.now()+24;
    }
  }
}
function openLayout(){
  if(!field||busy||film)return;
  stop();
  reel.job=null;
  if(engine.calculatedFrame!==current){
    openLayoutOnLoad=true;launch(current);return;
  }
  const {initial,id,base}=layoutContext();
  layoutEditor.open(initial,id,Number(mode)||1,base);
}
function layoutContext(){
  layoutEditor??=window.XorPlayerLayout.mount({
    assemblyParts,phaseGrid,neighborNumber,loadNeighbors,paintVersion:()=>paintRevision,
    frame:()=>({raw:rawField,current,palette,inverted,playing,engine,model}),
    freeze:()=>{
      stop();
      if(current!==+frame.value)launch(current);
    },
    transport:action=>action==="play"?play():stepFrame(action==="back"?-1:1),
    onViewChange:()=>{
      if(!field||busy)return;
      if(engine.calculatedFrame!==current){reel.job=null;launch(current)}
      else showView(true);
    },
    onClose:()=>{
      editingAssembly=false;
      if(field)paint();
      if(scheme&&changesOn&&current&&changes?.at!==current)launch(current);
    }
  });
  const depth=Math.min(availableDepth(),Math.max(1,visibleDepth)),d=devicePixelRatio;
  function initial(source){
    const position=diamondPositioner(Math.round(pictures.clientWidth*d),Math.round(pictures.clientHeight*d),depth,1,0,phaseGrid(source,chain));
    return [[],...[...sidePaths.values()].filter(path=>path.length<=depth)].map(path=>({
      ...position(path),pathSteps:[...chain,...path],grid:phaseGrid(rawField,[...chain,...path]),name:schemeLabel(path)
    }));
  }
  const base=[model,rows.value,rawField.width,rawField.height].join(":");
  const phaseKey=[rows.value,chain.join(""),depth].join(":");
  return {initial,id:sidesMode()?phaseKey:model+":"+phaseKey,base};
}
function showLayout(){
  const {initial,id,base}=layoutContext();
  const visible=layoutEditor.show(id,base,initial,!!film||editingAssembly);
  pictures.classList.toggle("customLayout",visible);
  filmTrack.classList.toggle("customLayout",visible);
  const shown=visible?(layoutEditor.showingParts?0:Math.min(availableDepth(),Math.max(1,visibleDepth))):visibleDepth;
  for(const button of phaseDepthButtons)button.setAttribute("aria-pressed",String(+button.dataset.depth===shown));
  if(!visible)return false;
  board=null;
  pictures.classList.remove("board","cropped","averaged","passView");
  $("schemePair").hidden=true;
  // A filmstrip thumbnail can temporarily own the engine. Keep the last
  // displayed construction until its source frame has returned.
  if(engine.calculatedFrame===current){
    const pose=layoutEditor.drawOutput();
    if(pose){
      updateScale(1/pose.zoom,0,{height:pose.height},pose.height);
      $("less").disabled=pose.zoom<=1/256;
      $("more").disabled=pose.zoom>=8;
    }
    if(!busy&&!autoSave&&current===+frame.value)showFilm(1,1);
  }
  return true;
}
function paint(preview=false){
  if(!guide.hidden)guideSize();
  if(vertical?.active)return;
  $("openPhaseFilm").disabled=$("verticalOpen").disabled=$("layoutOpen").disabled=busy||!field;
  if(layoutEditor?.active){layoutEditor.refresh();return}
  checkpointUI?.queueAuto();
  updateStepTargets();
  phaseInfo();
  pictures.style.setProperty("--aspect",String(field.width/field.height));
  showView(true);
  if(film)return;
  if(openLayoutOnLoad&&!busy&&!preview&&!openFilm&&!autoSave&&current===+frame.value){
    openLayoutOnLoad=false;
    openLayout();
  }
  if(!preview)countCellColors();
  if(!preview||bar.matches(":hover,:focus-within"))updateThumbnails();
}
function lock(value){
  busy=value;
  if(!value&&pendingLevelPaint!==null){
    const paletteOnly=pendingLevelPaint;
    pendingLevelPaint=null;
    queueMicrotask(()=>changeLevels(paletteOnly));
  }
  bottomTransport?.sync();
  $("assemblyEdit").inert=value;
  modeButtons.forEach(b=>b.disabled=value);
  $("openPhaseFilm").disabled=$("verticalOpen").disabled=$("layoutOpen").disabled=busy||!field;
  if($("layoutToggle"))$("layoutToggle").disabled=busy;
  schemeButton.disabled=bitsButton.disabled=edgesButton.disabled=cellGridButton.disabled=value;
  $("paletteBar").inert=value;
  filmFrames.inert=$("filmConsole").inert=value;
  if(value)hidePalette();
  controls.forEach(el=>el.disabled=value);
  openCode.disabled=value||settings.font===4;
  $("motionShow").hidden=value;
  pics[0].disabled=value;
  for(const tile of sidePaths.keys())tile.inert=value;
  for(const go of phaseLinks)go.disabled=value||!canSplit();
  $("leftStep").disabled=$("rightStep").disabled=value;
  $("cancel").hidden=!value;
}
function stop(){
  clearTimeout(timer);
  playing=false;
  adjacentPair=null;
  bottomTransport?.sync();
  $("play").setAttribute("aria-pressed","false");
  $("play").ariaLabel="Пуск";
  $("playBack").setAttribute("aria-pressed","false");
  $("playBack").ariaLabel="Воспроизвести назад";
  checkpointUI?.queueAuto();
}
let nextPreviewAt=0;
function displayReached(preview=false,before=null){
  rawField=engine.render();
  if(changes?.at!==reached||changes?.result?.width!==rawField.width)changes=null;
  if(before&&scheme&&changesOn&&before.at===reached-1){
    const now=sidesMode()?engine.captureState(reached):null;
    if(editingAssembly&&now?.bits&&sourceCache?.at!==reached)
      sourceCache={at:reached,width:rawField.width,bits:now.bits};
    changes={at:reached,
      // Read both planes before difference() reuses the previous one.
      halves:sidesMode()&&passWanted&&reached>1?XorPlayerScheme.halfChanges(before.source,now?.bits,rawField.width,
        triangleMotion(reached-1,rawField.width+1),triangleMotion(reached,rawField.width+1),assembly.order):null,
      source:XorPlayerScheme.difference(before.source,now?.bits,2*rawField.width+1),
      result:before.result?XorPlayerScheme.difference(before.result,rawField.bits,rawField.width):
        {up:0,down:0,width:rawField.width,height:0}};
  }
  field=phaseField(rawField);
  current=reached;
  if(levelLab.levels)levelLab.updateTable(rawField.levels?[rawField.levels]:[],"Кадр",current);
  paint(preview);
  pictures.classList.remove("changingModel");
}
function previewSeek(){
  if(layoutEditor?.hasNeighbors||layoutEditor?.accumulating)return;
  const start=performance.now();
  if(start<nextPreviewAt||document.hidden||autoSave)return;
  displayReached(true);
  // Leave at least nine times the synchronous drawing cost for the next
  // calculation batches. Share the deadline across repeated slider inputs.
  const end=performance.now();
  nextPreviewAt=end+Math.max(200,9*(end-start));
}
async function seek(at,id,info=""){
  while(valid(id)){
    reached=engine.advance(at,+from.value);
    if(reached===at)return true;
    if(busy)status(info+"Расчёт　"+reached+" / "+at);
    else{
      syncReady(false,true);
      status("",true);
      if(playing)previewSeek();
    }
    await wait();
  }
  return false;
}
function launch(at,stepping=false){
  clearTimeout(timer);
  const id=++version;
  queuedStep=stepping?{id,at}:null;
  updateStepTargets();
  frame.value=at;
  updateTracks();
  $("playBack").disabled=$("play").disabled=$("back").disabled=$("next").disabled=!field;
  $("gif").disabled=$("png").disabled=true;
  timer=setTimeout(async()=>{
    const started=performance.now();
    try{
      // Compare consecutive engine states regardless of playback stride,
      // direction or the order in which the user selects frames.
      let before=null;
      if(scheme&&changesOn&&at>0&&!layoutEditor?.active){
        if(!await seek(at-1,id)||!valid(id))return;
        const reuse=rawField&&current===at-1;
        if(rawField&&!reuse)detachDisplayedFrame();
        before={at:at-1,source:sidesMode()?engine.captureState(at-1)?.bits:null,
          result:(reuse?rawField:engine.render()).bits?.slice()};
      }
      if(!await seek(at,id)||!valid(id))return;
      if(field&&layoutEditor?.hasNeighbors){
        await layoutEditor.prepareFrames(at,()=>valid(id));
        if(!valid(id))return;
      }
      queuedStep=null;
      displayReached(false,before);
      syncReady(true);
      checkpointUI?.queueAuto();
      status("");
      $("playBack").disabled=$("play").disabled=$("back").disabled=$("next").disabled=false;
      $("gif").disabled=$("png").disabled=false;
      if(autoSave){autoSave=false;save(false);return}
      if(openFilm){openFilm=false;toggleFilm();return}
      if(openVerticalOnLoad&&!layoutEditor?.active){openVertical();return}
      if(playing){
        const interval=bottomTransport?.delay()??1000/fps.value;
        if(interval===0&&bottomTransport?.screenRate()){
          requestAnimationFrame(()=>{if(playing&&valid(id))tick()});
        }else timer=setTimeout(tick,Math.max(0,interval-(performance.now()-started)));
      }
    }catch(e){stop();message(e)}
  },0);
}
function tick(){
  if(adjacentPair){
    const [a,b]=adjacentPair;
    launch(current===a?b:a);
    return;
  }
  const stride=layoutEditor?.accumulating?1:step;
  if(playDirection<0){
    if(pinned()){
      const min=+from.value,max=+to.value;
      launch(current>max||current-stride<min?max:current-stride);
    }else if(current>0)launch(Math.max(0,current-stride));
    else stop();
    return;
  }
  if(!pinned()){launch(neighborNumber(current,stride));return}
  const min=+from.value,max=+to.value;
  launch(current<min||current+stride>max?min:current+stride);
}
function configure(at){
  stop();
  ++version;
  drag=null;
  backgrounds.clear();
  sourceCache=null;field=rawField=null;chain=[];selection=[];
  board=null;
  pictures.classList.add("changingModel");
  $("openPhaseFilm").disabled=$("verticalOpen").disabled=$("layoutOpen").disabled=true;
  if(film)film.previous=null;
  clearFilm();
  cx=cy=.5;sideFocus=null;setMode("1");
  const resetRange=+from.value>orbit().last;
  setLimits();
  at=following(at,0);
  if(resetRange)rangeStart(at);
  configureField();
  nextPreviewAt=0;
  selectPic(target.value);
  syncReady(false,at!==0);
  launch(at);
  if(at)status("",true);
}
function rangeStart(at){
  from.value=at;
  to.value=Math.min(orbit().last,at+31*step);
}
function play(direction=playDirection){
  if(!field||busy)return;
  if(playing&&direction===playDirection){stop();launch(reached);return}
  clearTimeout(timer);
  if(playing)adjacentPair=null;
  playDirection=direction;
  playing=true;
  $("play").setAttribute("aria-pressed","true");
  $("play").ariaLabel=direction>0?"Пауза":"Воспроизвести вперёд";
  $("playBack").setAttribute("aria-pressed",String(direction<0));
  $("playBack").ariaLabel=direction<0?"Пауза обратного воспроизведения":"Воспроизвести назад";
  tick();
}

let previousFile;
async function release(file){
  if(!file)return;
  URL.revokeObjectURL(file.url);
  await file.sink?.dispose();
}
function offer(blob,name,sink){
  if(!blob?.size)throw Error("Не удалось создать файл. Выберите меньшее разрешение.");
  const a=$("download"), old=previousFile;
  previousFile={url:URL.createObjectURL(blob),sink};
  a.href=previousFile.url;a.download=name;
  a.textContent="Скачать "+name;
  a.hidden=false;
  a.click();
  if(old)setTimeout(()=>release(old),60000);
}
async function save(gif){
  if(!field||busy)return;
  stop();
  const id=++version, at=current, w=+quality.value,h=w*20/9, i=target.value;
  const first=+from.value,last=first+(count()-1)*step;
  const name=[scheme?"XOR-scheme":bitsOnly?"XOR-bits":"XOR",num(presetIndex),"N"+rows.value,chain.length||i?"P"+[...chain,...(i?[i]:[])].join("-"):"field",w].join("-");
  lock(true);
  let sink,notice="";
  try{
    status(gif?"Подготовка GIF…":"Подготовка PNG…");
    await wait();
    if(!valid(id))return;
    if(!gif){
      const c=document.createElement("canvas");
      paintPng(c,i,w);
      const blob=await new Promise(resolve=>c.toBlob(resolve,"image/png"));
      if(valid(id))offer(blob,name+"-"+at+".png");
      return;
    }
    exporter=await MayatnikGif.batch([{width:w,height:h}],{stream:true,transparent:bitsOnly});
    sink=await MayatnikGif.squareSink([w]);
    const bg=scheme||bitsOnly?null:background(w,true);
    const diagram=scheme?Object.assign(document.createElement("canvas"),{width:w,height:h})
      .getContext("2d",{alpha:false,willReadFrequently:true}):null;
    for(let n=first;n<=last;n+=step){
      const info="GIF　"+(1+(n-first)/step)+" / "+count()+"　";
      status(info);
      if(!await seek(n,id,info)||!valid(id))return;
      rawField=engine.render();field=phaseField(rawField);
      let rgba;
      if(diagram){
        const backing=paintScheme(diagram,i,n,true);
        rgba=diagram.getImageData(0,0,w,h).data;
        // Preserve all 128 gradient colours. Only quantize the antialiased ink.
        const pixels=new Uint32Array(rgba.buffer);
        for(let p=0;p<pixels.length;p++){
          if(pixels[p]===backing[p])continue;
          const k=4*p;
          rgba[k]=Math.round(rgba[k]*3/255)*85;
          rgba[k+1]=Math.round(rgba[k+1]*7/255)*255/7;
          rgba[k+2]=Math.round(rgba[k+2]*3/255)*85;
        }
      }else rgba=pixelsFor(i,w,bg,true);
      const {blobs}=await exporter.add([rgba],100/fps.value);
      await sink.append(blobs);
      if(!valid(id))return;
    }
    await sink.append(await exporter.finish());
    const [blob]=await sink.finish();
    if(valid(id)){
      offer(blob,name+"-"+first+"-"+last+"-step"+step+".gif",sink);
      sink=null;
    }
  }catch(e){if(valid(id))notice=e.message||"Уменьшите качество или длину отрезка."}
  finally{
    exporter?.cancel();exporter=null;
    await sink?.dispose();
    backgrounds.clear();
    lock(false);status("");
    if(gif)field=null;
    launch(at);
    if(notice)$("error").textContent=notice;
  }
}
// Only the center uses the live engine buffers. Neighbors are display copies.
const filmFrames=$("filmFrames"),filmToggle=$("filmToggle");
const pitchButtons=[...document.querySelectorAll("#filmPitch button")];
// The first three indices are part of saved checkpoints.
const filmTrack=$("filmTrack"),pitchFractions=[1,.5,.25,.75];
const filmCount=$("filmCount"),filmCountKey="xor.phone.filmNeighbors";
let filmNeighborCount=0;
try{
  const saved=Number(localStorage.getItem(filmCountKey));
  if(Number.isInteger(saved)&&saved>=2&&saved<=128&&saved%2===0)filmNeighborCount=saved;
}catch{}
function filmCountOptions(maximum){
  if(filmCount.dataset.maximum===String(maximum))return;
  filmCount.dataset.maximum=String(maximum);
  const options=[new Option("Максимум ("+maximum+")","0")];
  for(let n=2;n<=Math.max(maximum,filmNeighborCount);n+=2){
    const option=new Option(String(n),String(n));
    option.disabled=n>maximum;options.push(option);
  }
  filmCount.replaceChildren(...options);filmCount.value=String(filmNeighborCount);
}
const reel={tiles:new Map(),images:new Map(),phases:new Map(),scratch:document.createElement("canvas"),signs:document.createElement("canvas")};
function filmPitch(){
  pictures.classList.toggle("safeOverlap",pitchFractions[filmDensity]===.75);
  pitchButtons.forEach((button,index)=>button.setAttribute("aria-pressed",String(index===filmDensity)));
}
function clearFilm(){
  reel.job=null;reel.layout=null;reel.view=null;
  reel.tiles.clear();reel.images.clear();reel.phases.clear();
  $("stage").querySelector(".filmPhases")?.remove();
  filmFrames.replaceChildren();
  map.remove();
  filmTrack.replaceChildren();
}
function setSpirals(active,depth=1){
  const previous=film.spirals;
  film.spirals=active?{step,mode,cx,cy,average,depth}:null;
  pictures.classList.toggle("spirals",active);
  $("filmSpirals").setAttribute("aria-pressed",String(active));
  $("spiralOrder").hidden=!active;
  $("spiralPath").textContent="";
  film.shift=film.vertical=0;
  film.preview=null;
  delete film.panPriority;
  pics[0].classList.remove("phaseDiamond");
  $("stage").classList.remove("panPending");
  clearFilm();
  if(active){
    cx=cy=.5;average=true;setMode("fit");setStep(1,false);
  }else{
    cx=previous.cx;cy=previous.cy;average=previous.average;
    setMode(previous.mode);setStep(previous.step,false);
  }
}
function toggleFilm(){
  if(busy||!field)return;
  stop();
  if(!film){
    film={shift:0,vertical:0,previous:{chain,selection,target:target.value,cx,cy,mode}};
    chain=[];selection=[];
    if(film.previous.chain.length){cx=cy=.5;setMode("1")}
    field=rawField;
    if(openSpirals){openSpirals=false;setSpirals(true,requestedSpiralDepth)}
  }else{
    if(film.spirals)setSpirals(false);
    $("stage").querySelector(".filmPhases")?.remove();
    filmFrames.replaceChildren();
    const prev=film.previous;
    film=null;
    if(prev){
      chain=prev.chain;selection=prev.selection;
      if(chain.length){cx=prev.cx;cy=prev.cy;setMode(prev.mode)}
      field=phaseField(rawField);
      target.value=prev.target;
    }
    setMode(mode);
  }
  sideFocus=drag=null;
  pictures.classList.remove("moving");
  $("stage").classList.remove("panPending");
  pictures.style.removeProperty("--pan-preview-x");
  pictures.style.removeProperty("--pan-preview-y");
  pictures.classList.toggle("filmMode",!!film);
  filmToggle.setAttribute("aria-pressed",String(!!film));
  $("studio").classList.toggle("filmActive",!!film);
  placeSchemePanel();
  filmFrames.hidden=!film;
  if(film){
    motion.pause();hidePalette();
    filmPitch();
    $("studio").scrollIntoView({block:"start"});
  }else{
    filmToggle.focus({preventScroll:true});
  }
  selectPic(film?0:target.value);
  // Rejoin the last displayed frame even if an earlier seek was interrupted.
  launch(current);
}
function changeFilmScale(direction){
  if(!film||!field||busy)return;
  const scale=film.currentScale||1;
  const next=direction<0?scale/2:scale*2;
  if(next<filmMinScale(field.width,field.height)||next>8)return;
  if(next<1)average=true;
  view(next);
}
function clampViewCenter(value,fraction){
  const half=Math.min(1,fraction)/2;
  return clamp(value,half,1-half);
}
// Suspend thumbnail rendering while the vertical strip borrows the same engine.
// The selected frame stays the player's return point throughout the pass.
function openVertical(){
  if(!rawField||busy||film||vertical?.active||layoutEditor?.active)return;
  openVerticalOnLoad=false;
  stop();++version;reel.job=null;
  motion.pause();hidePalette();
  if(engine.calculatedFrame===current)engine.readyFrames(true);
  detachDisplayedFrame();
  vertical??=window.XorVerticalFilm.mount({
    async read(n,active){
      while(active()&&engine.advance(n,current)!==n)await wait();
      if(active())return {raw:engine.render(),palette,inverted};
    },
    leave:()=>launch(current)
  });
  try{vertical.open({raw:rawField,palette,inverted,current},orbit())}
  catch(error){
    if(vertical.active)$("verticalFilm").close();
    else launch(current);
    message(error);
  }
}
function bindFilm(){
  $("verticalOpen").onclick=openVertical;
  filmToggle.onclick=$("filmExit").onclick=toggleFilm;
  $("filmSpirals").onclick=()=>{
    if(!film||busy||!field)return;
    setSpirals(!film.spirals);
    launch(current);
  };
  pictures.addEventListener("pointerover",event=>{
    if(film?.spirals)$("spiralPath").textContent=event.target.closest(".filmPhase")?.dataset.path||"";
  });
  pictures.addEventListener("pointerleave",()=>{$("spiralPath").textContent=""});
  $("filmLess").onclick=()=>changeFilmScale(-1);
  $("filmMore").onclick=()=>changeFilmScale(1);
  filmCount.onchange=()=>{
    filmNeighborCount=Number(filmCount.value);
    try{localStorage.setItem(filmCountKey,String(filmNeighborCount))}catch{}
    reel.layout=null;
    if(field)showView();
  };
  $("filmAverage").onclick=()=>{
    average=true;$("average").setAttribute("aria-pressed","true");
    cx=cy=.5;view("fit");
  };
  pitchButtons.forEach((button,index)=>button.onclick=()=>{
    if(!film||busy||index===filmDensity)return;
    filmDensity=index;
    filmPitch();
    showView(true);
  });
  const move=sign=>$(sign<0?"back":"next").click();
  $("filmLeft").onclick=()=>move(-1);
  $("filmRight").onclick=()=>move(1);
  for(const row of [filmTrack,filmFrames]){
    row.onclick=e=>{
      const card=e.target.closest("[data-frame]");
      if(busy||!field||!card||map.contains(e.target))return;
      if(film)film.shift=film.vertical=0;
      reel.layout=null;
      stop();launch(+card.dataset.frame);
    };
    const other=row===filmTrack?filmFrames:filmTrack;
    const link=(e,on)=>{
      const card=e.target.closest("[data-frame]");
      if(!card)return;
      other.querySelector('[data-frame="'+card.dataset.frame+'"]')?.classList.toggle("linked",on);
    };
    row.onpointerover=e=>link(e,true);
    row.onpointerout=e=>link(e,false);
  }
  let lastWheel=-Infinity,swipe,suppressClick=false;
  for(const surface of [pictures,filmTrack])surface.addEventListener("wheel",e=>{
    if((!film&&surface===pictures)||!field||busy||e.ctrlKey||e.metaKey||e.defaultPrevented||e.target.closest("#transport"))return;
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(!delta)return;
    e.preventDefault();
    if(e.timeStamp-lastWheel<85)return;
    lastWheel=e.timeStamp;
    move(Math.sign(delta));
  },{passive:false});
  // Mouse scrubbing in the docked strip. Touch uses native horizontal scroll.
  let scrub;
  filmTrack.addEventListener("pointerdown",e=>{
    if(!film&&!busy&&!map.contains(e.target)&&e.pointerType==="mouse"&&e.button===0)
      scrub={x:e.clientX,scroll:filmTrack.scrollLeft};
  });
  filmTrack.addEventListener("pointermove",e=>{
    if(!scrub||film||!e.buttons)return;
    const dx=e.clientX-scrub.x;
    if(!suppressClick&&Math.abs(dx)<5)return;
    suppressClick=true;
    filmTrack.setPointerCapture(e.pointerId);
    filmTrack.scrollLeft=scrub.scroll-dx;
  });
  filmTrack.onpointerup=filmTrack.onpointercancel=()=>{scrub=null};
  // Large windows pan their shared camera. Only the contact strip changes frames.
  for(const row of [pictures,filmTrack]){
    row.addEventListener("pointerdown",e=>{
      suppressClick=false;
      swipe=null;
      if(!film?.pitch||busy||!e.isPrimary||e.button!==0||e.target.closest("#transport,#map"))return;
      const r=$("stage").getBoundingClientRect();
      swipe={id:e.pointerId,row,x:e.clientX,y:e.clientY,shift:film.shift,vertical:film.vertical,
        priority:Number(e.target.closest("[data-frame]")?.dataset.frame??current),
        cx,cy,sx:screen.width/r.width/film.gridWidth,sy:screen.height/r.height/film.gridHeight,
        scroll:filmTrack.scrollLeft,owner:film};
    },true);
    row.addEventListener("pointermove",e=>{
      if(!swipe||swipe.id!==e.pointerId||swipe.owner!==film||swipe.row!==row)return;
      if(!e.buttons){finish(e);return}
      const dx=e.clientX-swipe.x,dy=row===pictures?e.clientY-swipe.y:0;
      if(!suppressClick){
        if(Math.hypot(dx,dy)<5)return;
        suppressClick=true;
        row.setPointerCapture(e.pointerId);
        pictures.classList.add("moving");
        if(row===pictures){
          stop();++version;reel.job=null;frame.value=current;updateTracks();
          film.panPriority=swipe.priority;
          $("stage").classList.toggle("panPending",current!==swipe.priority);
          for(const card of filmFrames.children)card.classList.toggle("panPending",+card.dataset.frame!==swipe.priority);
        }
        else if(playing||current!==+frame.value){stop();launch(current)}
      }
      if(row===pictures){
        const x=clampViewCenter(swipe.cx-dx*swipe.sx,screen.width/film.gridWidth);
        const y=clampViewCenter(swipe.cy-dy*swipe.sy,screen.height/film.gridHeight);
        swipe.dx=(swipe.cx-x)/swipe.sx;swipe.dy=(swipe.cy-y)/swipe.sy;
        pictures.style.setProperty("--pan-preview-x",swipe.dx+"px");
        pictures.style.setProperty("--pan-preview-y",swipe.dy+"px");
        updateFilmMaps(x,y);
        return;
      }
      const delta=dx/film.tilePitch;
      film.shift=clamp(swipe.shift+delta,-film.right-.45,film.left+.45);
      positionFilm();
      filmTrack.scrollLeft=swipe.scroll-(film.shift-swipe.shift)*film.tilePitch;
    });
    function finish(e){
      if(e.type==="lostpointercapture"&&e.target!==row)return;
      if(!swipe||swipe.id!==e.pointerId||swipe.row!==row)return;
      const gesture=swipe,owner=swipe.owner;
      swipe=null;
      pictures.classList.remove("moving");
      if(!suppressClick||owner!==film)return;
      if(row===pictures){
        if(e.type!=="pointercancel"){
          cx=gesture.cx-(gesture.dx||0)*gesture.sx;
          cy=gesture.cy-(gesture.dy||0)*gesture.sy;
          film.preview={images:new Map(reel.images),phases:new Map(reel.phases),dx:gesture.dx||0,dy:gesture.dy||0};
        }else{
          delete film.panPriority;
          $("stage").classList.remove("panPending");
          for(const card of filmFrames.children)card.classList.remove("panPending");
        }
        pictures.style.removeProperty("--pan-preview-x");
        pictures.style.removeProperty("--pan-preview-y");
        showView();
        return;
      }
      const distance=Math.round(film.shift);
      if(distance){
        film.shift-=distance;
        launch(film.spirals&&distance<0?following(current,-distance):current-distance*step);
      }
    }
    for(const event of ["pointerup","pointercancel","lostpointercapture"])row.addEventListener(event,finish);
    row.addEventListener("click",e=>{
      if(suppressClick&&e.detail){e.preventDefault();e.stopImmediatePropagation();suppressClick=false}
    },true);
  }
}
function positionFilm(){
  pictures.style.setProperty("--shift-x",film.shift*film.pitch+"px");
  pictures.style.setProperty("--shift-y",film.vertical*film.height+"px");
}
// Flatten the clip and the signature at display resolution. Bound memory on
// high-density screens without retaining the underlying per-cell bit planes.
function filmImage(canvas,diamond,full=true){
  const {width:w,height:h}=canvas;
  const scale=Math.min(1,Math.sqrt((full?1048576:16384)/(w*h)));
  const image=document.createElement("canvas");
  image.dataset.full=full?"1":"0";
  image.dataset.diamond=String(diamond);
  image.width=Math.max(1,Math.round(w*scale));
  image.height=Math.max(1,Math.round(h*scale));
  const ctx=image.getContext("2d");
  ctx.scale(image.width/w,image.height/h);
  ctx.save();
  if(diamond){
    const r=Math.min(w,h)/2;
    ctx.beginPath();ctx.moveTo(w/2,h/2-r);ctx.lineTo(w/2+r,h/2);
    ctx.lineTo(w/2,h/2+r);ctx.lineTo(w/2-r,h/2);ctx.closePath();ctx.clip();
  }
  ctx.drawImage(canvas,0,0);
  ctx.restore();
  if(!mainSigns.hidden){
    const layer=reel.signs;
    if(layer.dataset.shape!==String(diamond)){
      layer.dataset.shape=String(diamond);
      layer.width=w;layer.height=h;
      XorMark.draw(layer.getContext("2d"),imageBright(recipe),{...settings,position:signPosition,shade:true,diamond});
    }
    ctx.drawImage(layer,0,0);
  }
  return image;
}
// Anchor the two rows to absolute frame parity, even when scrolling backwards.
// 22901: III II / I IV. 22902: I IV / III II.
function spiralFrame(raw,n,sample){
  const host=document.createElement("span");
  host.className="filmPhases";
  host.dataset.full="1";
  const order=n%2?[3,2,1,4]:[1,4,3,2];
  const cells=2**visibleDepth,size=1/cells;
  const w=Math.max(1,Math.round(screen.width*size)),h=Math.max(1,Math.round(screen.height*size));
  function add(path,col,row){
    if(path.length<visibleDepth){
      for(const [slot,phase] of order.entries()){
        add([...path,phase],col*2+slot%2,row*2+(slot>>1));
      }
      return;
    }
    const tile=document.createElement("span"),canvas=document.createElement("canvas");
    tile.className="filmPhase";
    tile.style.cssText="left:"+col*size*100+"%;top:"+row*size*100+"%;--phase-size:"+size;
    tile.dataset.path=path.map(p=>phaseRomans[p]).join(" › ");
    canvas.width=w;canvas.height=h;
    const grid=phaseGrid(raw,path);
    const width=Math.ceil(grid.width/sample),height=Math.ceil(grid.height/sample);
    const left=Math.round(w/2-width*cx),top=Math.round(h/2-height*cy);
    // Read the residue class directly without allocating intermediate fields.
    const rgba=viewPixels(w,h,raw,w*sample*grid.step,
      {left,top,grid,averageExact:sample>1});
      drawCellDetails(rgba,w,h,left,top,1/sample,raw,null,path);
    const ctx=canvas.getContext("2d");
    ctx.putImageData(new ImageData(rgba,w,h),0,0);
    drawZero(ctx,left,top,sample,path,n,[],0,raw);
    if(diamondWindows&&diamondSpan(width,height)+2*Math.max(1,1/sample)<=Math.min(w,h))tile.classList.add("spiralDiamond");
    tile.append(canvas,phaseTag(path,false));
    host.append(tile);
  }
  add([],0,0);
  return host;
}
function filmPhaseWindows(raw,n,sample){
  const host=document.createElement("div");
  host.className="filmPhases";host.setAttribute("aria-hidden","true");
  function add(path,col,row,bottom){
    const depth=path.length,size=1/2**depth;
    const tile=document.createElement("div"),canvas=document.createElement("canvas");
    tile.className="filmPhase";
    tile.style.cssText="left:"+col*size*100+"%;top:"+
      ((bottom?1+(depth-1)/2:-depth/2)+row*size)*100+"%;width:"+size*100+"%;height:"+size*100+"%;--phase-size:"+size;
    canvas.width=Math.max(1,Math.round(screen.width*size));
    canvas.height=Math.max(1,Math.round(screen.height*size));
    drawGrid(canvas,scheme?phaseGrid(raw,path):phaseField(raw,path),sample,path,true,n,raw);
    tile.append(canvas,phaseTag(path,false));host.append(tile);
    if(depth<visibleDepth)for(let next=1;next<=4;next++)
      add([...path,next],col*2+(next-1)%2,row*2+((next-1)>>1),bottom);
  }
  if(visibleDepth)for(let first=1;first<=4;first++)add([first],(first-1)%2,0,first>2);
  return host;
}
function mountFilmCard(card,image,phases){
  card.style.removeProperty("--pan-base-x");
  card.style.removeProperty("--pan-base-y");
  if(film?.spirals){card.replaceChildren(image);return}
  const viewport=document.createElement("span");
  viewport.className="filmViewport";viewport.append(image);
  if(image.dataset.diamond==="true"&&!squareWindows()){
    const x=50*Math.min(image.width,image.height)/image.width;
    const y=50*Math.min(image.width,image.height)/image.height;
    viewport.style.clipPath="polygon(50% "+(50-y)+"%,"+(50+x)+"% 50%,50% "+(50+y)+"%,"+(50-x)+"% 50%)";
  }
  card.replaceChildren(viewport);
  if(phases)card.append(phases);
}
// Partition the complete raster into contiguous blocks. Even at odd sizes,
// each cell contributes once, including the last row and column.
function paintFilmTile(tile,raw,n){
  const {width:W,height:H}=raw;
  const thumb=tile.firstElementChild;
  if(layoutEditor?.showing){
    layoutEditor.drawThumbnail(thumb,raw,n);
    tile.removeAttribute("aria-busy");
    return;
  }
  const w=thumb.width=128,h=thumb.height=Math.round(H*w/W);
  const ctx=thumb.getContext("2d"),image=ctx.createImageData(w,h);
  if(bitsOnly){
    const rgba=viewPixels(w,h,raw,W,{left:0,top:0,averageExact:true});
    image.data.set(rgba);
  }else{
    paintFilmBackground(image,raw);
  }
  ctx.putImageData(image,0,0);
  drawZero(ctx,0,0,W/w,[],n,[],0,raw);
  tile.removeAttribute("aria-busy");
  if(tile.isConnected)updateFilmMaps(cx,cy,tile);
}
function paintFilmBackground(image,{width:W,height:H,pixels}){
  const {width:w,height:h}=image;
  const out=new Uint32Array(image.data.buffer),bg=background(w,false,h);
  const edges=Array.from({length:w+1},(_,x)=>Math.round(x*W/w));
  if(scheme)out.set(bg);
  else for(let y=0;y<h;y++){
    const start=Math.round(y*H/h),end=Math.round((y+1)*H/h);
    for(let x=0;x<w;x++){
      const left=edges[x],right=edges[x+1],k=y*w+x;
      const count=(right-left)*(end-start);
      let red=0,green=0,blue=0;
      for(let row=start;row<end;row++){
        const limit=row*W+right;
        for(let i=row*W+left;i<limit;i++){
          const cell=pixels[i],c=cellOnBackground(palette.get(cell)??cell,bg[k]);
          red+=c&255;green+=c>>>8&255;blue+=c>>>16&255;
        }
      }
      out[k]=0xff000000|Math.round(red/count)|Math.round(green/count)<<8|Math.round(blue/count)<<16;
    }
  }
  invertPixels(out);
}
function setMapWindow(x,y,nx,ny){
  Object.assign(box.style,{left:x*100+"%",top:y*100+"%",width:nx*100+"%",height:ny*100+"%"});
}
function updateFilmMaps(centerX=cx,centerY=cy,only=null){
  const nx=film?Math.min(1,screen.width/film.gridWidth):1;
  const ny=film?Math.min(1,screen.height/film.gridHeight):1;
  const x0=clampViewCenter(centerX,nx)-nx/2,y0=clampViewCenter(centerY,ny)-ny/2;
  if(film&&!only)setMapWindow(x0,y0,nx,ny);
  for(const tile of only?[only]:filmTrack.children){
    const marker=tile.querySelector(".filmMiniMap");
    if(!marker)continue;
    const active=tile===map.parentElement;
    marker.hidden=active||!film||ny>=1-1e-9;
    if(!active&&marker.hidden)continue;
    const canvas=tile.firstElementChild,r=canvas.getBoundingClientRect();
    const scale=Math.min(r.width/canvas.width,r.height/canvas.height);
    const width=canvas.width*scale,height=canvas.height*scale;
    // Match object-fit:contain, excluding the empty margins on either side.
    const left=(r.width-width)/2,top=(r.height-height)/2;
    if(active)Object.assign(map.style,{left:left+"px",top:top+"px",width:width+"px",height:height+"px"});
    else Object.assign(marker.style,{left:(left+x0*width)+"px",top:(top+y0*height)+"px",width:nx*width+"px",height:ny*height+"px"});
  }
}
function filmTile(n){
  let tile=reel.tiles.get(n);
  if(!tile){
    tile=document.createElement("button");
    const label=document.createElement("span");
    label.textContent=String(n);
    tile.dataset.frame=n;
    tile.ariaLabel="Кадр "+fmt(n);
    tile.setAttribute("aria-busy","true");
    const marker=document.createElement("i");
    marker.className="filmMiniMap";marker.hidden=true;marker.setAttribute("aria-hidden","true");
    tile.append(document.createElement("canvas"),label,marker);
    reel.tiles.set(n,tile);
  }
  return tile;
}
function showFilm(sample,zoom){
  const {width:w,height:h}=screen;
  // Only the large copies depend on the viewport. Moving the camera must
  // neither replace the contact strip nor cancel a pending thumbnail.
  const colors=[model,rows.value,presetIndex,paintRevision,signPosition,settings.font,settings.color,settings.weight,layoutEditor?.filmKey].join(":");
  if(reel.colors!==colors){
    clearFilm();reel.colors=colors;
  }
  const view=film?[w,h,mode,cx,cy,previewPath.join(""),sample,visibleDepth,mainSigns.hidden,!!film.spirals,diamondWindows,showCellGrid].join(":"):"";
  if(reel.view!==view){
    reel.view=view;
    reel.images.clear();
    reel.phases.clear();
    reel.scratch.width=film?w:1;reel.scratch.height=film?h:1;
    delete reel.signs.dataset.shape;
  }
  const {width,height}=$("stage").getBoundingClientRect();
  const predicted=film?null:filmLayout(rawField.width,rawField.height,chain.length?1:zoom,
    !chain.length&&mode==="paper",paperWidth());
  const limitWidth=film?width:predicted.width;
  const fraction=film?.spirals?1:pitchFractions[filmDensity];
  let spacing=limitWidth*fraction;
  if(fraction===.75){
    // Keep the last partial column inside the spacing between centres.
    const columns=film?film.gridWidth:Math.ceil(rawField.width/predicted.step-1e-9);
    const compact=film?pictures.classList.contains("compactFilm"):predicted.compact;
    spacing=compact?Math.max(spacing,Math.ceil(columns/devicePixelRatio)):limitWidth;
  }
  const pitch=spacing+3;
  const stripWidth=film?pictures.clientWidth:innerWidth;
  const maximum=2*Math.max(1,Math.ceil((stripWidth-limitWidth)/2/pitch));
  filmCountOptions(maximum);
  const visible=film?Math.min(maximum/2,filmNeighborCount?filmNeighborCount/2:Infinity):0;
  const radius=Math.max(12,visible+1,Math.ceil(filmTrack.clientWidth/130));
  if(film){
    pictures.style.setProperty("--depth",radius+1);
    pictures.style.setProperty("--film-pitch",pitch+"px");
    film.pitch=pitch;film.height=Math.max(1,height);
    film.left=Math.min(radius,Math.floor(current/step));
    film.right=film.spirals?radius:Math.min(radius,Math.floor((orbit().last-current)/step));
  }
  const layout=[current,step,radius,filmTrack.clientWidth,filmTrack.clientHeight,visible,filmNeighborCount].join(":");
  const stamp=[version,layout,view,visible,filmDensity].join("|");
  if(reel.job?.stamp===stamp)return;
  if(film)positionFilm();
  const job=reel.job={stamp,id:version};
  const images=reel.images,missing=[],cards=[],tiles=[];
  const wrappedEnd=film?.spirals&&current+radius>orbit().last?following(current,radius):-1;
  for(const n of reel.tiles.keys()){
    if(n>=orbit().start&&n<=wrappedEnd)continue;
    if(Math.abs(n-current)>radius*step||(current-n)%step){
      reel.tiles.delete(n);images.delete(n);reel.phases.delete(n);
    }
  }
  const focus=filmTrack.contains(document.activeElement)||filmFrames.contains(document.activeElement);
  const selected=filmTile(current);
  if(selected.hasAttribute("aria-busy"))paintFilmTile(selected,rawField,current);
  if(film?.spirals){
    const phases=images.get(current)||spiralFrame(rawField,current,sample);
    images.set(current,phases);
    const previous=pics[0].querySelector(".filmPhases");
    if(previous!==phases){previous?.remove();pics[0].append(phases)}
    $("stage").classList.remove("panPending");
  }else if(film){
    const deferMain=film.panPriority!==undefined&&film.panPriority!==current&&!images.has(film.panPriority);
    images.set(current,filmImage(screen,pics[0].classList.contains("phaseDiamond")));
    if(deferMain)missing.push({n:current,tile:selected,main:true,full:true});
    else{
      if(!reel.phases.has(current))reel.phases.set(current,filmPhaseWindows(rawField,current,sample));
      $("stage").querySelector(".filmPhases")?.remove();
      $("stage").append(reel.phases.get(current));
    }
    $("stage").classList.toggle("panPending",deferMain);
  }
  for(let i=-radius;i<=radius;i++){
    const n=film?.spirals&&i>0?following(current,i):current+i*step;
    if(n<0||n>orbit().last)continue;
    const tile=filmTile(n);
    tiles.push(tile);
    let card=null;
    const full=!!film&&Math.abs(i)<=visible+1;
    if(i&&film&&Math.abs(i)<=visible){
      card=document.createElement("button");
      card.className="pastFrame";card.dataset.frame=n;
      card.style.setProperty("--slot",i);
      card.style.zIndex=radius-Math.abs(i);
      if(!full)card.tabIndex=-1;
      card.ariaLabel=tile.ariaLabel;
      cards.push(card);
      if(images.has(n))mountFilmCard(card,images.get(n),reel.phases.get(n));
      else if(film.preview?.images.has(n)){
        mountFilmCard(card,film.preview.images.get(n),film.preview.phases.get(n));
        if(n===film.panPriority){
          card.style.setProperty("--pan-base-x",film.preview.dx+"px");
          card.style.setProperty("--pan-base-y",film.preview.dy+"px");
        }
      }
      card.classList.toggle("panPending",film.panPriority!==undefined&&!images.has(n));
    }
    const needsCard=card&&(!images.has(n)||full&&!film.spirals&&(images.get(n).dataset.full!=="1"||!reel.phases.has(n)));
    if(needsCard||tile.hasAttribute("aria-busy"))missing.push({n,card,tile,full});
  }
  if(film){filmFrames.replaceChildren(...cards);film.preview=null}
  if(reel.layout!==layout){
    reel.layout=layout;
    for(const tile of tiles){
      tile.classList.remove("linked");
      if(tile===selected)tile.setAttribute("aria-current","true");
      else tile.removeAttribute("aria-current");
    }
    map.parentElement?.removeAttribute("aria-description");
    selected.append(map);
    selected.setAttribute("aria-description","Миникарта. Перетащите рамку или двигайте её сочетанием Shift и стрелок.");
    filmTrack.replaceChildren(...tiles);
    const tilePitch=selected.getBoundingClientRect().width+5;
    filmTrack.scrollLeft=selected.offsetLeft-(filmTrack.clientWidth-selected.offsetWidth)/2-(film?film.shift*tilePitch:0);
    if(focus)selected.focus({preventScroll:true});
  }
  updateFilmMaps();
  if(film)film.tilePitch=selected.getBoundingClientRect().width+5;
  $("filmLeft").disabled=current===0;
  if(missing.length){
    // Fill visible neighbors first. Ascending passes avoid repeated rewinds
    // before the start of the periodic part of the sequence.
    const reversible=sidesMode()&&missing[0].n>=orbit().start;
    missing.sort((a,b)=>Number(b.n===film?.panPriority)-Number(a.n===film?.panPriority)||Number(b.full)-Number(a.full)||
      (reversible?Math.abs(a.n-current)-Math.abs(b.n-current):0)||
      (playing?Number(a.n<current)-Number(b.n<current):0)||a.n-b.n);
    setTimeout(()=>fillFilm(job,missing,sample,zoom).catch(e=>{
      if(reel.job===job&&valid(job.id))status(e.message);
    }),playing||film?.panPriority!==undefined?0:50);
  }else if(film)delete film.panPriority;
}
// render() reuses both typed arrays. Preserve the live image while either
// strip borrows the engine so the player always returns to the selected frame.
function detachDisplayedFrame(){
  if(rawField.detached)return;
  rawField={...rawField,pixels:rawField.pixels.slice(),bits:rawField.bits?.slice(),detached:true};
  if(rawField.levels){
    const {ink,inkInput}=rawField.levels;
    rawField.levels={val:rawField.bits,ink:ink.slice(),inkInput:inkInput.slice()};
  }
  if(!chain.length)field=rawField;
}
async function fillFilm(job,missing,sample,zoom){
  const active=()=>reel.job===job&&valid(job.id)&&!busy;
  if(!active())return;
  const outlinesOnly=scheme&&sidesMode()&&!layoutEditor?.showing;
  if(!outlinesOnly)detachDisplayedFrame();
  const canvas=reel.scratch,{width:w,height:h}=canvas;
  for(const item of missing){
    const {n,full}=item;
    // A full render for a single thumbnail can take seconds. Wait for a pause
    // in zooming or panning before borrowing the engine for the next frame.
    while(active()&&deferLargeThumbnails()&&performance.now()<boardIdleAt){
      await wait(boardIdleAt-performance.now());
    }
    while(active()&&!outlinesOnly&&engine.advance(n,current)!==n)await wait();
    if(!active())return;
    // The outlines share dimensions. The triangle positions come from n.
    const raw=outlinesOnly?rawField:engine.render();
    if(item.tile.hasAttribute("aria-busy"))paintFilmTile(item.tile,raw,n);
    if(item.main){
      const phases=filmPhaseWindows(raw,n,sample);
      reel.phases.set(n,phases);
      $("stage").querySelector(".filmPhases")?.remove();
      $("stage").append(phases);
      $("stage").classList.remove("panPending");
    }
    if(item.card&&film.spirals){
      const image=spiralFrame(raw,n,sample);
      reel.images.set(n,image);
      mountFilmCard(item.card,image);
      item.card.classList.remove("panPending");
    }else if(item.card){
      const src=scheme?phaseGrid(raw,previewPath):phaseField(raw,previewPath);
      const grid=drawGrid(canvas,src,sample,previewPath,true,n,raw);
      const diamond=setDiamond(null,0,w,h,grid.width,grid.height,grid.left,grid.top,zoom||1,n);
      const image=filmImage(canvas,diamond,full);
      reel.images.set(n,image);
      if(full)reel.phases.set(n,filmPhaseWindows(raw,n,sample));
      mountFilmCard(item.card,image,reel.phases.get(n));
      item.card.classList.remove("panPending");
    }
    await wait(deferLargeThumbnails()?80:0);
  }
  while(active()&&engine.advance(current,current)!==current)await wait();
  if(active()){
    if(film)delete film.panPriority;
    if(!outlinesOnly||rawField.detached){
      rawField=engine.render();
      if(!chain.length)field=rawField;
    }
    syncReady(true);
    checkpointUI?.queueAuto();
  }
}
function bindTransportPosition(rail,transport){
  const key="xor.phone.transportY";
  let press=null,blockClick=false,revealing=false;
  function place(y){
    if(y===null)transport.style.removeProperty("--transport-y");
    else transport.style.setProperty("--transport-y",y+"%");
  }
  function save(y){
    place(y);
    try{
      if(y===null)localStorage.removeItem(key);
      else localStorage.setItem(key,String(y));
    }catch{}
  }
  try{
    const value=localStorage.getItem(key);
    if(value!==null&&+value>=0&&+value<=100)place(+value);
  }catch{}
  // Store the actual centre as a percentage of the browser viewport.
  function position(){
    const area=rail.getBoundingClientRect(),r=transport.getBoundingClientRect();
    return {center:r.top+r.height/2-area.top,height:area.height};
  }
  transport.addEventListener("pointerdown",e=>{
    if(!e.isPrimary||e.button!==0||press)return;
    blockClick=false;
    // WebKit may retarget the release to a newly visible button.
    // A contact that began on the bare strip only reveals the controls.
    revealing=e.pointerType!=="mouse"&&e.target===transport;
    if(transport.disabled||e.target.closest("#abortSeek"))return;
    const {center,height}=position();
    if(!height)return;
    press={id:e.pointerId,start:e.clientY,center,height,before:transport.style.getPropertyValue("--transport-y")};
  });
  document.addEventListener("pointermove",e=>{
    if(!press||press.id!==e.pointerId||!e.buttons)return;
    const dy=e.clientY-press.start;
    if(!blockClick){
      if(Math.abs(dy)<6)return;
      transport.setPointerCapture(e.pointerId);
      transport.classList.add("dragging");
      blockClick=true;
    }
    press.y=clamp((press.center+dy)*100/press.height,0,100);
    place(press.y);
  },true);
  function finish(e){
    if(!press||press.id!==e.pointerId)return;
    if(blockClick){
      if(e.type==="pointerup")save(press.y);
      else transport.style.setProperty("--transport-y",press.before);
      transport.classList.remove("dragging");
    }
    press=null;
  }
  document.addEventListener("pointerup",finish,true);
  document.addEventListener("pointercancel",finish,true);
  // Touch transfers implicit capture from the pressed button to the strip.
  transport.addEventListener("lostpointercapture",e=>{if(e.target===transport)finish(e)});
  transport.addEventListener("click",e=>{
    if((blockClick||revealing)&&e.detail){
      e.preventDefault();e.stopImmediatePropagation();blockClick=revealing=false;
    }
  },true);
  transport.addEventListener("keydown",e=>{
    if(!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||press)return;
    if(e.key==="Home")save(null);
    else if(e.key==="ArrowUp"||e.key==="ArrowDown"){
      const {center,height}=position();
      save(clamp(center*100/height+(e.key==="ArrowUp"?-5:5),0,100));
    }else return;
    e.preventDefault();
  });
}
function bindStage(){
  const stage=$("stage");
  let hideTimer,signPress;
  function signAt(e){
    if(!field||busy||mainSigns.hidden||e.target.closest("#transport"))return -1;
    const r=mainSigns.getBoundingClientRect(),y=e.clientY-r.top;
    const [top,bottom]=XorMark.centers(r.width,r.height,signPosition);
    const line=y<(top+bottom)/2?0:1;
    const width=settings.font<2?(line===0 ? .30 : .40):.43;
    if(Math.abs(e.clientX-r.left-r.width/2)>r.width*width)return -1;
    return Math.abs(y-(line===0?top:bottom))<=Math.max(9,r.width*.055)?line:-1;
  }
  function hover(line){
    if(hotLine===line)return;
    highlightSign(line);
    if(!busy)showView();
  }
  stage.addEventListener("pointerdown",e=>{
    if(!e.isPrimary||e.button!==0)return;
    const line=signAt(e);
    signPress=line<0?null:{x:e.clientX,y:e.clientY,line};
  },true);
  stage.addEventListener("pointermove",e=>{
    if(signPress&&Math.hypot(e.clientX-signPress.x,e.clientY-signPress.y)>5)signPress=null;
    if(e.pointerType==="mouse")hover(e.buttons&&!signPress?-1:signAt(e));
  });
  stage.addEventListener("pointercancel",()=>{signPress=null;hover(-1)});
  stage.addEventListener("click",e=>{
    const start=signPress;
    signPress=null;
    if(!start||!e.detail||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5||signAt(e)!==start.line)return;
    e.stopPropagation();
    signPosition=signPositions[(signPositions.indexOf(signPosition)+1)%signPositions.length];
    try{localStorage.setItem(signKey,signPosition)}catch{}
    highlightSign(-1);
    showView(true);
  },true);
  stage.addEventListener("pointerleave",()=>hover(-1));
  const transport=$("transport"),rail=$("transportRail");
  bindTransportPosition(rail,transport);
  let cursorX=null;
  function trackColumn(){
    if(cursorX===null)return;
    const bounds=rail.getBoundingClientRect();
    transport.classList.toggle("pointed",cursorX>=bounds.left&&cursorX<bounds.right);
  }
  function syncTransportRail(){
    const {top,bottom}=pictures.getBoundingClientRect();
    rail.classList.toggle("offscreen",bottom<=0||top>=innerHeight);
    trackColumn();
  }
  syncTransportRail();
  if(window.ResizeObserver){
    const observer=new ResizeObserver(syncTransportRail);
    observer.observe(rail);observer.observe(pictures);
  }
  window.addEventListener("resize",syncTransportRail);
  window.addEventListener("scroll",syncTransportRail,{passive:true});
  function pointAtControls(e){
    if(e.pointerType!=="mouse")return;
    clearTimeout(hideTimer);
    transport.classList.remove("touch");
    cursorX=e.clientX;
    trackColumn();
  }
  function leaveColumn(){
    cursorX=null;
    transport.classList.remove("pointed");
  }
  document.addEventListener("pointerover",pointAtControls,true);
  document.addEventListener("pointermove",pointAtControls,true);
  document.addEventListener("pointerdown",pointAtControls,true);
  document.documentElement.addEventListener("pointerleave",e=>{
    if(e.pointerType==="mouse")leaveColumn();
  });
  window.addEventListener("blur",leaveColumn);
  // The first touch on the hidden strip only reveals it. Keep it open during a drag.
  document.addEventListener("pointerdown",e=>{
    if(e.pointerType==="mouse")return;
    clearTimeout(hideTimer);
    leaveColumn();
    transport.classList.toggle("touch",transport.contains(e.target));
  },true);
  function dismissAfterTouch(e){
    if(e.pointerType==="mouse"||!transport.classList.contains("touch"))return;
    clearTimeout(hideTimer);
    hideTimer=setTimeout(()=>transport.classList.remove("touch"),2500);
  }
  document.addEventListener("pointerup",dismissAfterTouch,true);
  document.addEventListener("pointercancel",dismissAfterTouch,true);
  for(const [edge,action] of [["leftStep","back"],["rightStep","next"]]){
    const strip=$(edge);
    strip.onclick=()=>{
      if(!field||busy)return;
      strip.animate([{backgroundColor:"#0008"},{backgroundColor:"transparent"}],240);
      $(action).click();
    };
  }
  // Double taps may also generate a synthetic dblclick. Respond only once.
  const center=pics[0];
  let down,lastTap,lastToggle=-Infinity;
  center.ondblclick=e=>{
    e.preventDefault();
    if(e.timeStamp-lastToggle>600)play();
  };
  center.addEventListener("pointerdown",e=>{
    down=!signPress&&e.isPrimary&&e.pointerType!=="mouse"?e:null;
  });
  center.addEventListener("pointercancel",()=>{down=lastTap=null});
  center.addEventListener("pointerup",e=>{
    const close=(p,px)=>p&&Math.hypot(p.clientX-e.clientX,p.clientY-e.clientY)<px;
    if(!close(down,9)||down.pointerId!==e.pointerId||e.timeStamp-down.timeStamp>350){
      lastTap=null;return;
    }
    if(close(lastTap,30)&&e.timeStamp-lastTap.timeStamp<360){
      lastToggle=e.timeStamp;lastTap=null;play();
    }else lastTap=e;
  });
}
function bind(){
  schemeDetail.querySelector("button").onclick=()=>schemeDetail.close();
  schemeDetail.onclick=e=>{if(e.target===schemeDetail)schemeDetail.close()};
  pictures.addEventListener("click",e=>{
    if(!scheme||busy||film)return;
    const tile=e.target.closest("[data-pic],[data-sub]");
    const layer=tile?.querySelector(".schemeDimensions");
    if(!layer||tile===pics[0]&&!e.target.closest(".schemeDimensions"))return;
    enlargeScheme(layer.dataset.phase);
  });
  pictures.addEventListener("keydown",e=>{
    if(!scheme||film||busy||e.key!=="Enter"||!e.target.matches("[data-sub]"))return;
    const layer=e.target.querySelector(".schemeDimensions");
    if(layer){e.preventDefault();enlargeScheme(layer.dataset.phase)}
  });
  $("layoutOpen").onclick=openLayout;
  $("openPhaseFilm").onclick=()=>{
    if(!field||busy)return;
    try {
      stop();
      const link=engine.phaseFilmUrl(current,step,sidesMode()?assembly.snapshot():null);
      window.open(link,"_blank","noopener");
    } catch(e) {message(e)}
  };
  bindStage();
  bindFilm();
  bindSampling();
  bindNavigation();
  cellGridButton.onclick=()=>{
    showCellGrid=!showCellGrid;
    try{localStorage.setItem(cellGridKey,showCellGrid?"1":"0")}catch{}
    syncCellGrid();
    showView(true);
  };
  edgesButton.onclick=()=>{
    showEdges=!showEdges;
    try{localStorage.setItem(edgesKey,showEdges?"1":"0")}catch{}
    syncDiamondEdges();
  };
  for(const b of [$("passView"),$("phaseView")])b.onclick=()=>{
    if(busy||!field)return;
    editingAssembly=false;passWanted=b===$("passView");
    paint();
    if(passWanted&&changesOn&&current>1&&!changes?.halves)launch(current);
  };
  $("passBits").onclick=$("ordinaryBits").onclick=()=>{
    if(busy||!field)return;
    ordinaryOn=!ordinaryOn;
    if(ordinaryOn)changesOn=false;
    syncDisplayModes();
    paint();
    if(ordinaryOn&&engine.calculatedFrame!==current)launch(current);
  };
  $("bitChanges").onclick=()=>{
    if(busy||!field)return;
    changesOn=!changesOn;
    if(changesOn)ordinaryOn=false;
    syncDisplayModes();
    paint();
    if(changesOn)launch(current);
  };
  for(const button of [schemeButton,bitsButton])button.onclick=()=>{
    if(busy)return;
    scheme=button===schemeButton&&!scheme;
    bitsOnly=button===bitsButton&&!bitsOnly;
    try{
      localStorage.setItem(schemeKey,scheme?"1":"0");
      localStorage.setItem(bitsKey,bitsOnly?"1":"0");
    }catch{}
    syncDisplayModes();
    clearFilm();
    if(field)paint();
    if(field&&scheme&&(changesOn||engine.calculatedFrame!==current))launch(current);
  };
  $("invert").onclick=()=>{
    if(busy)return;
    inverted=!inverted;
    $("invert").setAttribute("aria-pressed",String(inverted));
    try{localStorage.setItem(invertKey,inverted?"1":"0")}catch{}
    paintRevision++;
    setPalette(presetIndex,false);
  };
  pics.forEach((p,i)=>p.onclick=()=>selectPic(i));
  $("up").onclick=()=>level(-1);
  $("root").onclick=()=>level(0);
  function interrupt(at){
    if(busy)return;
    stop();autoSave=false;
    $("loop").setAttribute("aria-pressed","false");
    status("");
    launch(at);
  }
  ready.oninput=()=>interrupt(readyFrames[+ready.value]);
  $("abortSeek").onclick=()=>interrupt(reached);
  $("zero").onclick=()=>interrupt(0);
  $("motionShow").onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    motion.pause();
    interrupt(+$("motionRange").value);
  };
  $("back").onclick=()=>stepFrame(-1);
  $("next").onclick=()=>stepFrame(1);
  for(const arrow of document.querySelectorAll("#playDiamond .stepAdjust")){
    arrow.onclick=()=>setStep(step+Number(arrow.dataset.change));
  }
  for(const control of [$("playDiamond"),$("back"),$("next")]){
    let scroll=0,lastWheel=-Infinity,lastDirection=0;
    control.addEventListener("wheel",e=>{
      if(busy||$("transport").disabled||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||
         !e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      e.preventDefault();
      // Group small touchpad movements, but keep one step per mouse notch.
      const direction=Math.sign(e.deltaY);
      const first=e.timeStamp-lastWheel>180||direction!==lastDirection;
      lastWheel=e.timeStamp;
      lastDirection=direction;
      scroll+=Math.abs(e.deltaY);
      if(!first&&e.deltaMode===0&&scroll<16)return;
      setStep(step-direction);
      scroll=0;
    },{passive:false});
  }
  $("delta").onchange=()=>setStep($("delta").value);
  for(const [id,slider] of [["at",frame],["begin",from],["end",to]]){
    const input=$(id);
    input.onchange=()=>{
      slider.value=Math.round(+input.value||0);
      input.value=slider.value;
      slider.oninput();
    };
    input.onkeydown=e=>{if(e.key==="Enter")input.blur()};
  }
  frame.oninput=()=>{stop();launch(+frame.value)};
  $("play").onclick=()=>play(1);
  $("playBack").onclick=()=>play(-1);
  $("loop").onclick=()=>{
    const active=!pinned();
    $("loop").setAttribute("aria-pressed",String(active));
    if(active)launch(+from.value);
  };
  for(const el of [from,to])el.oninput=()=>{
    if(+from.value>+to.value)(el===from?to:from).value=el.value;
    stop();launch(+el.value);
  };
  $("prevColor").onclick=()=>setPalette(presetIndex-1);
  $("nextColor").onclick=()=>setPalette(presetIndex+1);
  $("original").onclick=()=>{
    const n=pairMode()?37:allSides()?665:galleryFrame(presetIndex);
    rangeStart(n);rows.value=pairMode()?"512":allSides()?"256":"1024";configure(n);
  };
  $("png").onclick=()=>{$("error").textContent="";save(false)};
  $("gif").onclick=()=>{$("error").textContent="";save(true)};
  $("cancel").onclick=()=>{version++;exporter?.cancel();status("Отмена…")};
  document.addEventListener("keydown",e=>{
    if(busy||e.defaultPrevented||e.isComposing||document.querySelector("dialog[open]"))return;
    if(e.target.closest("#playerRhomb input"))return;
    if(e.key===" "&&e.target.closest("#playerRhomb button,#playerRhombToggle,#layoutToggle"))return;
    if(watermark.isCodeShortcut(e)){
      e.preventDefault();openWatermarkDialog();return;
    }
    if(!field||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.isContentEditable||e.target===openCode||e.target.closest(".phaseTile,#motion"))return;
    if(e.target.closest("textarea,select,input:not([type=range])"))return;
    if(bar.contains(e.target)){
      if(e.key==="Escape"&&!preset.hidden){
        e.preventDefault();
        showPalettes(false);
        paletteToggle.focus();
      }
      const button=e.target.closest("[data-index]");
      const delta={ArrowUp:-3,ArrowDown:3,ArrowLeft:-1,ArrowRight:1}[e.key];
      if(e.target===paletteToggle&&(delta===-3||delta===3)){
        e.preventDefault();
        if(delta<0)$("basicPalettes").firstElementChild.focus();
        else{
          if(preset.hidden)showPalettes(true);
          (preset.querySelector('[aria-pressed="true"]')||preset.firstElementChild).focus();
        }
      }else if(button&&delta){
        e.preventDefault();
        const group=button.parentElement;
        const index=Array.prototype.indexOf.call(group.children,button);
        if(delta===-3&&index<3&&group===preset)paletteToggle.focus();
        else if(delta===3&&group!==preset)paletteToggle.focus();
        else group.children[index+delta]?.focus();
      }
      return;
    }
    if(film&&e.key==="Escape"){e.preventDefault();toggleFilm();return}
    if(e.key===" "&&e.target.closest("#schemePair button,#filmToggle,#filmConsole button,#windowShape button,#displayModes button,.phaseDepths button,.pastFrame"))return;
    if(e.target.closest(".stepAdjust,.scaleAdjust,#playBack,#play")&&e.key===" ")return;
    if(e.code==="Space"||e.key===" "){
      e.preventDefault();
      if(!e.repeat)play();
      return;
    }
    if(e.target===from||e.target===to||e.target===ready)return;
    const action={ArrowLeft:"back",ArrowDown:"back",ArrowRight:"next",ArrowUp:"next"}[e.key];
    if(!action)return;
    e.preventDefault();
    if(!e.repeat||+frame.value===current)$(action).click();
  });
  for(const el of guide.querySelectorAll("button[title]"))el.setAttribute("aria-label",el.title);
  window.addEventListener("pagehide",e=>{if(!e.persisted)release(previousFile)});
}
// Cache a small palette-index grid once per frame. Only visible cards are coloured.
const tw=72,th=160,indices=new Uint32Array(tw*th*9);
const keys=new Map(source.map((pixel,i)=>[pixel,i+1]));
function drawCard(card){
  const r=card.recipe;
  card.bg??=gradient(r.tones,r.kind,r.variant,tw,th);
  const image=card.ctx.createImageData(tw,th), out=new Uint32Array(image.data.buffer);
  const colors=card.colors;
  for(let k=0;k<out.length;k++){
    let red=0,green=0,blue=0;
    for(let t=9*k;t<9*k+9;t++){
      const key=indices[t],pixel=levelLab.levels?cellOnBackground(key,card.bg[k]):
        key>255?(card.ink.get(key)??key):(colors[key]??card.bg[k]);
      red+=pixel&255;green+=pixel>>>8&255;blue+=pixel>>>16&255;
    }
    out[k]=0xff000000|Math.round(red/9)|Math.round(green/9)<<8|Math.round(blue/9)<<16;
  }
  invertPixels(out);
  card.ctx.putImageData(image,0,0);
  XorMark.draw(card.ctx,imageBright(r),settings);
}
function updateThumbnails(){
  const w=paperWidth(), x0=Math.floor((w-field.width)/2),y0=Math.floor((w*20/9-field.height)/2);
  // An even sampling stride would show only one of the four phases.
  const step=w/(tw*3), shift=step%2===0?1:0;
  indices.fill(0);
  for(let y=0;y<th*3;y++){
    const row=Math.floor((y+.5)*step)-y0-(y&1)*shift;
    if(row<0||row>=field.height)continue;
    for(let x=0;x<tw*3;x++){
      const col=Math.floor((x+.5)*step)-x0-(x&1)*shift;
      if(col<0||col>=field.width)continue;
      const k=(Math.floor(y/3)*tw+Math.floor(x/3))*9+(y%3)*3+x%3;
      const pixel=field.pixels[row*field.width+col];
      indices[k]=levelLab.levels?pixel:pixel>>>24?(keys.get(pixel)??pixel):0;
    }
  }
  for(const card of cards)if(card.visible)drawCard(card);
  if(peek)paintPalette();
}
const observer=window.IntersectionObserver&&new IntersectionObserver(entries=>{
  for(const entry of entries){
    const card=cards[entry.target.dataset.index];
    card.visible=entry.isIntersecting;
    if(card.visible)drawCard(card);
  }
},{rootMargin:"90px"});
const cards=recipes.map((recipe,i)=>{
  const button=document.createElement("button"), c=document.createElement("canvas");
  c.width=tw;c.height=th;
  button.dataset.index=i;
  button.setAttribute("aria-label",num(i)+" · "+recipe.name+" · "+(recipe.bright?"светлый":"тёмный")+" · "+recipe.direction);
  button.setAttribute("aria-pressed","false");
  button.append(c);
  button.onclick=()=>{if(!busy)setPalette(i,false)};
  if(recipe.tag){
    const label=document.createElement("span");
    label.textContent=recipe.tag;
    button.append(label);
    $("basicPalettes").append(button);
  }else{
    preset.append(button);
    observer?.observe(button);
  }
  return {button,ctx:c.getContext("2d"),recipe,ink:paletteMap(recipe),visible:!!recipe.tag||!observer,colors:[null,...words(recipe.colors)]};
});
const bar=$("paletteBar"),popup=$("palettePopup"),sample=popup.querySelector("canvas");
let peek=null;
function paintPalette(){
  if(!field||!peek)return;
  const {recipe:r,ink}=peek,w=sample.width,h=sample.height;
  const bg=gradient(r.tones,r.kind,r.variant,w,h);
  const ctx=sample.getContext("2d");
  ctx.putImageData(new ImageData(pixelsFor(0,w,bg,false,field,paperWidth(),null,levelLab.levels?levelPalette:ink),w,h),0,0);
  XorMark.draw(ctx,imageBright(r),settings);
}
function hidePalette(){
  peek=null;popup.hidden=true;
}
function showPalette(b){
  if(!b||!field||busy||film)return;
  const i=+b.dataset.index;
  peek=cards[i];
  popup.lastElementChild.textContent=num(i)+" · "+peek.recipe.name;
  paintPalette();
  popup.hidden=false;
  const r=b.getBoundingClientRect();
  const bounds=bar.getBoundingClientRect();
  const x=bounds.right+popup.offsetWidth+12<innerWidth?bounds.right+9:bounds.left-popup.offsetWidth-9;
  popup.style.left=Math.max(4,x)+"px";
  popup.style.top=clamp(r.top+(r.height-popup.offsetHeight)/2,4,innerHeight-popup.offsetHeight-4)+"px";
}
const wide=matchMedia("(min-width:1111px) and (min-height:501px)");
const paletteToggle=$("paletteToggle");
function revealPalette(button){
  if(!preset.hidden&&button.parentElement===preset&&preset.scrollHeight>preset.clientHeight)
    preset.scrollTop=button.offsetTop+(button.offsetHeight-preset.clientHeight)/2;
}
function showPalettes(open){
  hidePalette();
  preset.hidden=!open;
  paletteToggle.setAttribute("aria-expanded",String(open));
  paletteToggle.textContent=open?"Свернуть ↑":"Все палитры ↓";
  if(open)revealPalette(cards[presetIndex].button);
}
paletteToggle.onclick=e=>{
  const hoverClick=e.detail&&matchMedia("(hover:hover)").matches&&paletteToggle.matches(":hover");
  showPalettes(hoverClick||preset.hidden);
};
paletteToggle.addEventListener("pointermove",e=>{if(e.pointerType==="mouse"&&preset.hidden&&!busy)showPalettes(true)});
bar.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")showPalettes(false)});
bar.onpointerover=e=>{
  if(e.pointerType==="mouse")showPalette(e.target.closest("[data-index]"));
};
bar.onpointerout=hidePalette;
bar.addEventListener("focusin",e=>{if(e.target.matches("[data-index]:focus-visible"))showPalette(e.target)});
bar.addEventListener("focusout",e=>{hidePalette();if(!bar.contains(e.relatedTarget))showPalettes(false)});
preset.onscroll=hidePalette;
bar.closest(".dock").addEventListener("scroll",hidePalette);
window.addEventListener("resize",hidePalette);
window.addEventListener("scroll",hidePalette);
window.addEventListener("blur",()=>showPalettes(false));
for(const [n,item] of Object.entries(XorPeriod)){
  const tr=$("periods").insertRow();
  for(const v of [+n,item.start,item.last,item.returned,item.period])tr.insertCell().textContent=fmt(v);
}
const motion=mountMotion();
setLimits();
setPalette(start);
const requestedFrame=params.has("at")?Number(params.get("at")):NaN;
rangeStart(Number.isSafeInteger(requestedFrame)&&requestedFrame>=0&&requestedFrame<=orbit().last
  ?requestedFrame:following(pairMode()?37:allSides()?665:galleryFrame(start),0));
frame.value=from.value;
updateTracks();
selectPic(0);
openGuideLink();
function checkpointView(){
  const view=film?.spirals||{mode,cx,cy,step};
  return {playerMode:model,assembly:assembly.snapshot(),levels:levelSettings(),preset:presetIndex,mode:view.mode,cx:view.cx,cy:view.cy,chain:[...chain],selection:[...selection],phaseDepth:preferredDepth,
    step:view.step,fps:fps.value,from:+from.value,to:+to.value,inverted,signPosition,film:!!film,filmNeighborCount,filmDensity};
}
function canCaptureCheckpoint(){
  return !!field&&!busy&&!playing&&!vertical?.active&&current===+frame.value&&engine?.calculatedFrame===current;
}
async function checkpointPreview(){
  const canvas=document.createElement("canvas"),w=Math.min(384,rawField.width),h=Math.max(1,Math.round(rawField.height*w/rawField.width));
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d",{alpha:false});
  ctx.putImageData(new ImageData(pixelsFor(0,w,background(w,false,h),false,rawField,rawField.width),w,h),0,0);
  XorMark.draw(ctx,imageBright(recipe),{...settings,position:signPosition},true);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  if(!blob)throw Error("Не удалось подготовить превью кадра.");
  return blob;
}
async function captureCheckpoint(automatic){
  if(!engine?.captureState)throw Error("Обновите плеер для сохранения рассчитанных кадров.");
  if(automatic){
    if(!canCaptureCheckpoint())return null;
    const snapshot=engine.captureState(current);
    return snapshot?{snapshot,view:checkpointView()}:null;
  }
  if(!field||busy)throw Error("Дождитесь окончания расчёта.");
  stop();const at=current,id=++version;reel.job=null;lock(true);
  try{
    if(!await seek(at,id,"Подготовка состояния… "))throw Error("Сохранение отменено.");
    rawField=engine.render();field=phaseField(rawField);
    const snapshot=engine.captureState(at);
    if(!snapshot)throw Error("Расчёт кадра ещё не закончен.");
    const view=checkpointView(),preview=await checkpointPreview();
    return {snapshot,view,preview};
  }finally{
    lock(false);status("");reached=engine.calculatedFrame;frame.value=reached;
    updateTracks();displayReached();syncReady(true);
  }
}
async function restorePlayerCheckpoint(saved){
  stop();++version;reel.job=null;lock(true);
  try{
    engine.restoreState(saved);sourceCache=null;
    if(unitStepMode(saved.playerMode)&&!unitStepMode(model))previousStep=step;
    if(saved.playerMode==="sidesAll"&&!allSides())previousPalette=presetIndex;
    model=saved.playerMode==="center"&&saved.width===2*saved.rows-1?"centerLegacy":saved.playerMode??"sides";
    showModel();syncDisplayModes();editingAssembly=false;
    if(sidesMode())assembly.install(engine,saved.rows-1,saved.view?.assembly);
    changes=null;schemeStatsKey="";
    if(film?.spirals)setSpirals(false);
    film=null;filmFrames.hidden=true;filmToggle.setAttribute("aria-pressed","false");
    $("studio").classList.remove("filmActive");pictures.classList.remove("filmMode","moving");
    placeSchemePanel();
    $("stage").classList.remove("panPending");pictures.style.removeProperty("--pan-preview-x");pictures.style.removeProperty("--pan-preview-y");
    clearFilm();rows.value=saved.rows;
    const view=saved.view||{};
    levelLab.load(view.levels?.mode==="levels"?view.levels:{...levelLab.capture(),mode:"off"});
    if(levelLab.levels){
      // A saved bit plane has no record of the ones cancelled by XOR.
      configureField();
      if(!await seek(saved.frame,version,"Уровни единиц… "))return;
    }
    paintState=saved.colors||{};$("paintBox").replaceChildren();mountPaint();paintRevision++;
    reached=current=saved.frame;rawField=engine.render();chain=[];
    let source=rawField;
    if(Array.isArray(view.chain))for(const n of view.chain.slice(0,12)){
      if(![1,2,3,4].includes(n)||source.width<2||source.height<2)break;
      chain.push(n);source=phaseField(rawField,chain);
    }
    field=source;selection=Array.isArray(view.selection)?view.selection.filter(n=>[1,2,3,4].includes(n)).slice(0,12):[];
    preferredDepth=[0,1,2,3].includes(view.phaseDepth)?view.phaseDepth:2;
    cx=Number.isFinite(view.cx)&&Math.abs(view.cx)<1e6?view.cx:.5;cy=Number.isFinite(view.cy)&&Math.abs(view.cy)<1e6?view.cy:.5;
    const zoom=Number(view.mode);
    // Older checkpoints may contain a fractional divisor from the old zoom limit.
    const savedMode=["fit","paper"].includes(view.mode)?view.mode:
      zoom>0&&zoom<=8?2**Math.round(Math.log2(zoom)):1;
    setMode(savedMode);
    inverted=view.inverted===true;$("invert").setAttribute("aria-pressed",String(inverted));
    if(signPositions.includes(view.signPosition))signPosition=view.signPosition;
    filmNeighborCount=Number.isInteger(view.filmNeighborCount)&&view.filmNeighborCount>=0&&view.filmNeighborCount<=128&&view.filmNeighborCount%2===0?view.filmNeighborCount:0;
    delete filmCount.dataset.maximum;filmDensity=Number.isInteger(view.filmDensity)&&pitchFractions[view.filmDensity]?view.filmDensity:0;
    sideFocus=drag=null;phaseInfo();setLimits();setStep(Number.isInteger(view.step)?view.step:unitStepMode(model)?1:2);
    if([1,2,5,10,20].includes(Number(view.fps)))fps.value=view.fps;
    bottomTransport?.usePreset();
    from.value=Number.isSafeInteger(view.from)?view.from:current;
    to.value=Number.isSafeInteger(view.to)?Math.max(+from.value,view.to):Math.min(orbit().last,current+31*step);
    frame.value=current;selectPic(0);
    setPalette(Number.isInteger(view.preset)&&recipes[view.preset]?view.preset:start,false);
    lock(false);status("");updateTracks();displayReached();syncReady(true);
    if(openVerticalOnLoad&&!layoutEditor?.active)openVertical();
    else if(openFilm||view.film===true){
      openFilm=false;
      toggleFilm();
      if(!film.spirals)setMode(savedMode);
      showView(true);
    }else if(scheme&&changesOn&&current&&changes?.at!==current)launch(current);
    checkpointUI?.queueAuto();
  }finally{lock(false)}
}
checkpointUI=window.ZerkaliusPlayerCheckpoints.mount({root:$("checkpointControls"),capture:captureCheckpoint,
  restore:restorePlayerCheckpoint,preview:checkpointPreview,canCapture:canCaptureCheckpoint,loadError:message,
  current:()=>({frame:current,rows:rows.value}),stamp:()=>JSON.stringify({frame:current,rows:rows.value,view:checkpointView(),paint:paintState})});
const host=document.createElement("iframe");
host.hidden=true;
host.title="Расчёт XOR";
host.onload=async()=>{
  try{
    engine=await host.contentWindow.xorWallpaper;
    if(!engine)throw Error("Движок временно недоступен. Обновите страницу.");
    levelLab.mount($("paintBox"),changeLevels,$("levelToggle"),replayLevels,$("levelTable"),engine.bindWindowTab);
    mountPaint();bind();
    if($("playerRhomb")){
      try{bottomTransport=mountBottomTransport(host.contentDocument)}
      catch(error){console.error("Не удалось подключить нижний пульт",error)}
    }
    lock(false);
    if(params.get("paint")==="1"&&$("paintBox").hidden)$("paintToggle").click();
    if(!await checkpointUI.start())configure(window.ZKOffline?0:+frame.value);
  }catch(e){message(e)}
};
loadCalculator(host);
})();
