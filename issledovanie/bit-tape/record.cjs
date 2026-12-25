const fs=require("fs"), path=require("path");
const app=path.resolve(__dirname,"../../mayatnik"),src=fs.readFileSync(path.join(app,"mayatnik-rhomb-pendulum.js"),'utf8').replace(/\r/g,'');
const scene=require(path.resolve(__dirname,"../../tools/mayatnik-journal/base-up-512-69/scene.json"));
const d=scene.settings.rows/2,W=2*d-1,core=require(path.join(app,"mayatnik-core.js"));
const names=['copyBit','addBit','neighboringXor','drawBaseUpTriangle'];
const draw=new Function("MAYATNIK","options",names.map(name=>{const a=src.indexOf("  function "+name+"(");return src.slice(a,src.indexOf("\n  }",a)+4)}).join("\n")+"\nreturn drawBaseUpTriangle")(core,scene.settings);

const tape=require("../../mayatnik/rhomb-bit-tape.js");
const last=2853,H=last+d-1,field={W,H,val:new Int8Array(W*H).fill(-1)};
// Absolute coordinates in a fixed allocation. Each pass moves up a single row.
for(let f=1;f<=last;f++){
  const top=last-f;
  draw(field,d,d-1,d-1,'xor',top,top,scene.settings,0,null,null);
  if(f===1 && scene.settings.emptyStart)
    for(let i=top*W;i<field.val.length;i++)if(field.val[i]===0)field.val[i]=-1;
}
const bytes=tape.encode({field,frame:last,top:0,left:0,column:256,width:W,height:H,origin:last-1-383,depth:d});
fs.writeFileSync(path.join(__dirname,'frame-'+last+'.rbt'),bytes);
for(const mask of [false,true])
  fs.writeFileSync(path.join(__dirname,'rows-'+last+(mask?'.mask':'.bits')),tape.stream(tape.read(bytes),mask));
