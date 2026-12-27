import * as THREE from '../lib/three.module.js';

export function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
export const lerp=(a,b,t)=>a+(b-a)*t;
export function smoothstep(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}

export function glowTexture(color='rgba(160,220,255,1)',size=64){
  const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');
  const grd=g.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);
  grd.addColorStop(0,color);grd.addColorStop(0.3,color.replace(',1)',',0.45)'));grd.addColorStop(1,'rgba(0,0,0,0)');
  g.fillStyle=grd;g.fillRect(0,0,size,size);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}

/* building facade: dark panels + lit windows */
export function windowTexture(seedFn,floors=8,bays=6){
  const c=document.createElement('canvas');c.width=128;c.height=192;const g=c.getContext('2d');
  g.fillStyle='#131126';g.fillRect(0,0,128,192);
  const fw=128/bays, fh=192/floors;
  for(let i=0;i<floors;i++)for(let j=0;j<bays;j++){
    const lit=seedFn()<0.55;
    if(lit){
      const r=seedFn();
      g.fillStyle=r<0.6?'#8fd8ff':(r<0.8?'#ffb45e':'#c79bff');
      g.globalAlpha=0.25+seedFn()*0.75;
    } else {g.fillStyle='#1b1834';g.globalAlpha=1;}
    g.fillRect(j*fw+3,i*fh+4,fw-6,fh-9);g.globalAlpha=1;
  }
  g.strokeStyle='rgba(90,120,200,0.25)';g.lineWidth=1;
  for(let i=0;i<=floors;i++){g.beginPath();g.moveTo(0,i*fh);g.lineTo(128,i*fh);g.stroke();}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}

export function panelTexture(base='#1a1630',line='rgba(120,140,255,0.20)'){
  const c=document.createElement('canvas');c.width=128;c.height=128;const g=c.getContext('2d');
  g.fillStyle=base;g.fillRect(0,0,128,128);
  g.strokeStyle=line;g.lineWidth=2;
  for(let i=0;i<4;i++){g.strokeRect(8+i*30,8+i*30,112-i*60,112-i*60);}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
