'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../..'),out=process.argv[2];
const rev='80f6e9c977964925f4d536356eebac19e1dace8b';
const n=path.basename(out);
if(!['4','16'].includes(n))throw Error('Expected a 4 or 16 phase render folder');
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
const {state,SalutField,SalutSound,delay}=scene;
const rate=48000,duration=256/5,total=Math.round(rate*duration);
const pcm=new Float64Array(2*total),counts={waves:0,meetings:0,bounces:0};
const journal=[];
function emit(track,now,hz,volume,decay,endHz,pan) {
    counts[track]++;
    volume*=state[track+'Level']/100;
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
for(let i=1;i*delay<duration*1000;i++){
    const f=SalutField.frame(i,state);
    const time=i*delay/1000;
    for(const track of Object.keys(counts)) if(state[track+'On']&&state[track+'Level'])
        SalutSound.synthesize({currentTime:time,sampleRate:rate},emit,track,f,state.centered,delay);
    journal.push({at:i,ms:i*delay,rows:f.rows,hits:f.hits,meetings:f.meetings.length,bounces:f.bounces.length});
}
let peak=0;for(const v of pcm)peak=Math.max(peak,Math.abs(v));
if(!(peak>0))throw Error('No audio');
const gain=.84/peak;
const samples=Buffer.alloc(pcm.length*3);
for(let j=0;j<pcm.length;j++){
    const fade=Math.min(1,(total-(j>>1))/(.015*rate));
    samples.writeIntLE(Math.round(pcm[j]*gain*fade*8388607),3*j,3);
}
fs.writeFileSync(path.join(out,'salut.s24le'),samples);
const pcmSha256=require('node:crypto').createHash('sha256').update(samples).digest('hex');
const info={pcmSha256,url,rev,rate,duration,delay,gain,counts,steps:journal.length,meetings:journal.reduce((s,f)=>s+f.meetings,0)};
console.log(info);
fs.writeFileSync(path.join(__dirname,'score-'+n+'.json'),JSON.stringify({...info,journal},null,1)+'\n');
const audio=['-f','s24le','-ar','48000','-ac','2','-i',path.join(out,'salut.s24le')];
const inputs=['-nostdin','-v','error','-y','-framerate','5','-start_number','1','-i',path.join(out,'%03d.png'),...audio];
execFileSync('ffmpeg',[...inputs,'-c:v','copy','-aspect','16:9','-c:a','pcm_s24le','-movflags','+faststart',
    path.join(out,'Zerkalius-N512-'+n+'-Salut-4K.mov')],{stdio:'inherit'});
console.log('PNG master ready');
execFileSync('ffmpeg',[...inputs,'-vf','format=rgb24,setsar=1','-c:v','rawvideo','-pix_fmt','rgb24','-c:a','pcm_s24le',
    path.join(out,'Zerkalius-N512-'+n+'-Salut-4K-RGB.mov')],{stdio:'inherit'});
console.log('RGB master ready');
