const PhaseViews=(()=>{
 const spiral=(kind,start='both',step=0,n=33,frame=0,pane='a')=>
  './?v=281&phaseMap=full&compact=1&phaseSearch=only&phaseKind='+kind+'&phaseStart='+start+
  '&phaseStep='+step+'&phaseCells=all&empty=0&field=1&direction=combined&'+(pane?'pane='+pane:'wide=four&sourceHidden=1')+
  '&grid=1&digits=1&overview=1#spiral/serp90/'+n+'/'+(n*n)+'/both/'+frame;
 const pyramid=params=>'./?v=281&rows=3'+params+'#abcdef';
 const views={
  tight:spiral('pack-abcd16','both',0,256,1296,'').replace('&phaseMap','&phaseTight=1&phaseMap'),
  frame:spiral('pack-abcd16','both',0,256,1296,''),
  root:spiral('pack-root','both',0,129),branches:spiral('pack-abcd','both',0,129),
  deep:spiral('pack-abcd16','both',0,256,1296),
  between:spiral('pack-between','center',1,9),corners:spiral('pack-between16','center',1,9),
  regular:spiral('4','both',0,33),
  pyramid:pyramid(''),four:pyramid('&boards=4'),many:pyramid('&boards=16'),
  union:pyramid('&boards=4&board=A1,A2,A3'),shared:pyramid('&boards=4&board=A1,A2,A3&common=any'),
  all:pyramid('&boards=4&board=A1,A2,A3&common=all')
 };
 return {views,spiral,pyramid};
})();
if(typeof module!=='undefined')module.exports=PhaseViews;
