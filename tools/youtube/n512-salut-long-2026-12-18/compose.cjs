'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../..'),out=process.argv[2];
const rev='80f6e9c977964925f4d536356eebac19e1dace8b';
const url='https://1001100.online/issledovanie/salut/?play=1&meetingsOn=1&meetingsLevel=100&bouncesOn=1&bouncesLevel=100&collision=cancel&interval=10&lattice=0&centered=1&previousLattice=1&zeroColor=121b26&one=6e9185&speed=32&axis=1';
const read=name=>execFileSync('git',['show',rev+':'+name],{cwd:root,encoding:'utf8'});
const salut=name=>read('issledovanie/salut/'+name+'.js');
const cfg=salut('salut');
const code=cfg.slice(cfg.indexOf('const defaults ='),cfg.indexOf('if (linked) readSettings();'));
// Use the published synthesize() itself. Only replace the Web Audio oscillator
// sink with a sample clock and the analytical integrals of its pitch ramps.
const snd=salut('sound');
const renderer=snd.slice(0,snd.indexOf('      const osc ='))+
    '      out(track,now,hz,volume,decay,endHz,pan);\n    }\n'+snd.slice(snd.indexOf('    if (track === "waves")'));
const scene=new Function('window','location','module',[
    read('mayatnik/mayatnik-core.js'),read('mayatnik/rhomb-transport.js'),salut('waves'),salut('field'),renderer,
    'const {SalutField,SalutWaves,SalutSound,RhombTransport}=window;',code,
    'readSettings();return {state,SalutField,SalutSound,delay:RhombTransport.delayAt(state.speed)};'
].join('\n'))({},new URL(url),{});
const {state,SalutField,SalutSound}=scene;
const film=process.argv.includes('--film');
const rate=48000,step=rate/5;
const shots=JSON.parse(fs.readFileSync(path.join(__dirname,film?'cycle.json':'events.json'),'utf8'));
const events=film?Array.from({length:10},()=>shots).flat():shots;
const total=events.length*step;
const pcm=new Float64Array(2*total);
let level=1;
function emit(track,now,hz,volume,decay,endHz,pan) {
    volume*=level;
    if(!volume)return;
    const offset=Math.round(now*rate),attack=track==='waves'?.006:.002;
    const ramp=decay*.7,k=Math.log(endHz/hz)/ramp;
    const slope=Math.log(.00001/volume)/(decay-attack);
    const left=pan?Math.cos((pan+1)*Math.PI/4):1,right=pan?Math.sin((pan+1)*Math.PI/4):1;
    for(let n=0;n<decay*rate&&n+offset<total;n++){
        const t=n/rate;
        const cycles=k?hz*Math.expm1(k*Math.min(ramp,t))/k+endHz*Math.max(0,t-ramp):hz*t;
        const env=t<attack?t/attack:Math.exp((t-attack)*slope);
        const s=volume*env*Math.sin(2*Math.PI*cycles),j=(n+offset)*2;
        pcm[j]+=left*s;pcm[j+1]+=right*s;
    }
}
function sound(n,track,f,gain) {
    level=gain;
    SalutSound.synthesize({currentTime:n/rate,sampleRate:rate},emit,track,f,state.centered,200);
}
function strike(n,data,W,H,scale) {
    if(!data)return;
    const [count,row,x]=data;
    // One representative collision in Salut's coordinate system per changing field.
    sound(n,'meetings',{W,H,at:1,meetings:[row*W+x]},scale*Math.sqrt(count/(W*H)));
}
const stream=events.map((e,i)=>film ? (i<1024 ? null : SalutField.frame(i-1023,state)) : SalutField.frame(e.shot,state));
for (const version of (film ? ['ABC'] : ['A','B','C'])) {
    pcm.fill(0);
    events.forEach((e,i)=>{
        const n=i*step,f=stream[i],mode=film ? 'AAAABBBCCC'[Math.floor(i/256)] : version;
        if(!e.all)return;
        strike(n,e.all,1659,1659,1);
        if(mode==='B'){
            sound(n,'waves',f,.65);
            sound(n,'meetings',f,.65);
        }
        if(mode==='C') {
            sound(n,'meetings',f,.55);
            e.phases.forEach((data,k)=>strike(n+k*step/4,data,830-k%2,830-(k>>1),.42));
        }
    });
    let peak=0;for (const v of pcm)peak=Math.max(peak,Math.abs(v));
    if(!peak)throw Error('Empty score');
    const samples=Buffer.alloc(pcm.length*3);
    for(let j=0;j<pcm.length;j++) {
        const fade=Math.min(1,(total-(j>>1))/(.015*rate));
        samples.writeIntLE(Math.round(pcm[j]*.8/peak*fade*8388607),3*j,3);
    }
    execFileSync('ffmpeg',['-nostdin','-loglevel','error','-y','-f','s24le','-ar','48000','-ac','2','-i','pipe:0',
        '-c:a','pcm_s24le',path.join(out,version+'.wav')],{input:samples});
    console.log(version,events.length+' shots',total+' samples/channel',total/rate+' sec');
}
