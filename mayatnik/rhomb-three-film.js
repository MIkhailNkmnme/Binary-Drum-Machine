// One source for the video renderer, gallery cards and share links.
(function(){
  "use strict";
  function sceneAt(mode,frame){
    const stride=mode==="fire"?16:mode;
    const scene=window.RhombBlueScene();
    scene.frame=frame;
    scene.apexSide=-1;
    Object.assign(scene.settings,{step:stride,speed:40,phaseTips:{
      ...window.RhombTipLayout.initial(),square:true,weave:true,sideSwap:false
    }});
    if(mode==="fire")Object.assign(scene.ink,{levelPalette:"fire",zeroPalette:"ice"});
    else if(stride===16)scene.ink.parityOnly={depth:3,side:1,fixed:true};
    return scene;
  }
  function cards(){
    const result=[];
    for(let frame=0;frame<=9216;frame+=1024)for(const stride of [8,16,"fire"]){
      const name=(frame?"−"+frame:"0")+(stride==="fire"?" · Огонь":" · шаг "+stride);
      result.push({id:"serps-"+stride+"-"+frame,sharedSnapshot:true,theme:"serps",
        name:"Три серпа · "+name,shortName:name,description:stride==="fire"?"Огонь и лёд, шаг 16":stride===8?"Разряд 6 = 0, шаг 8":"Разряд 3 = 1, шаг 16",
        preview:"../issledovanie/binary-puzzle/three-serps-9216/mini-"+stride+"-"+frame+".png",
        scene:sceneAt(stride,frame)});
    }
    return result;
  }
  window.RhombThreeFilm={sceneAt,cards};
})();
