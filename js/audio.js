/* synthesized audio: no external assets */
export const Sfx = {
  ctx:null, master:null, musicGain:null, started:false,
  init(){
    if(this.ctx)return;
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC)return;
    this.ctx=new AC();
    this.master=this.ctx.createGain();this.master.gain.value=0.5;this.master.connect(this.ctx.destination);
    this.musicGain=this.ctx.createGain();this.musicGain.gain.value=0.16;this.musicGain.connect(this.master);
  },
  resume(){ if(this.ctx&&this.ctx.state==='suspended')this.ctx.resume(); },
  tone(f,dur=0.15,type='sine',vol=0.2,slide=0){
    if(!this.ctx)return;const t=this.ctx.currentTime;
    const o=this.ctx.createOscillator(),g=this.ctx.createGain();
    o.type=type;o.frequency.setValueAtTime(f,t);
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,f+slide),t+dur);
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g);g.connect(this.master);o.start(t);o.stop(t+dur+0.02);
  },
  noise(dur=0.2,vol=0.25,hp=400){
    if(!this.ctx)return;const t=this.ctx.currentTime;
    const n=this.ctx.createBufferSource();const buf=this.ctx.createBuffer(1,this.ctx.sampleRate*dur,this.ctx.sampleRate);
    const d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);
    n.buffer=buf;
    const f=this.ctx.createBiquadFilter();f.type='highpass';f.frequency.value=hp;
    const g=this.ctx.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    n.connect(f);f.connect(g);g.connect(this.master);n.start(t);
  },
  shot(){this.tone(220,0.12,'square',0.22,-160);this.noise(0.08,0.18,900);},
  hit(){this.tone(90,0.12,'sawtooth',0.25,-30);},
  kill(){this.noise(0.4,0.3,120);this.tone(160,0.5,'sawtooth',0.2,-120);},
  pickup(){this.tone(660,0.1,'sine',0.2);setTimeout(()=>this.tone(990,0.15,'sine',0.2),90);},
  step(){this.noise(0.05,0.05,200);},
  jump(){this.tone(300,0.15,'sine',0.12,150);},
  hurt(){this.tone(110,0.25,'sawtooth',0.3,-60);},
  radio(){this.tone(880,0.05,'square',0.06);setTimeout(()=>this.tone(660,0.05,'square',0.06),70);},
  ui(){this.tone(520,0.06,'sine',0.12);},
  quest(){this.tone(523,0.12,'sine',0.18);setTimeout(()=>this.tone(659,0.12,'sine',0.18),110);setTimeout(()=>this.tone(784,0.2,'sine',0.18),220);},
  growl(){this.tone(70,0.6,'sawtooth',0.2,-25);this.noise(0.5,0.12,60);},
  startMusic(){
    if(!this.ctx||this.started)return;this.started=true;
    const ctx=this.ctx;const notes=[110,130.8,164.8,110,98,146.8,164.8,196];
    const loop=()=>{
      if(!this.musicOn)return;
      const t=ctx.currentTime;
      notes.forEach((n,i)=>{
        const o=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();
        o.type='sawtooth';o.frequency.value=n;
        f.type='lowpass';f.frequency.setValueAtTime(300,t+i*1.4);f.frequency.linearRampToValueAtTime(900,t+i*1.4+0.8);
        g.gain.setValueAtTime(0,t+i*1.4);g.gain.linearRampToValueAtTime(0.12,t+i*1.4+0.25);g.gain.linearRampToValueAtTime(0,t+i*1.4+1.35);
        o.connect(f);f.connect(g);g.connect(this.musicGain);o.start(t+i*1.4);o.stop(t+i*1.4+1.4);
      });
      this.musicTimer=setTimeout(loop,5600);
    };
    this.musicOn=true;loop();
  },
  stopMusic(){this.musicOn=false;if(this.musicTimer)clearTimeout(this.musicTimer);}
};
