import * as THREE from './lib/three.module.js';
import {mulberry32,clamp,lerp,smoothstep,glowTexture} from './js/util.js';
import {Sfx} from './js/audio.js';
import {buildWorld,terrainHeight} from './js/world.js';
import {makeHumanoid,makeBot,makeFPPArms,makeOM8,makeCreature,makeSurvivor,makeDrLin} from './js/characters.js';
import {STORY} from './js/missions.js';
import {api} from './js/net.js';

/* ================= boot ================= */
const canvas=document.getElementById('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
let quality='high';
function applyQuality(){
  const pr=Math.min(window.devicePixelRatio||1,quality==='high'?1.5:1);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=(quality==='high');
}
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.1;
applyQuality();
addEventListener('resize',applyQuality);

const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,0.1,1200);
scene.add(camera);

const world=buildWorld(scene);
const rng=mulberry32(9999);

/* ================= state ================= */
const player={
  pos:new THREE.Vector3(0,0,260),vy:0,onGround:true,
  yaw:Math.PI,hp:100,energy:100,oxygen:100,ammo:12,ammoT:0,
  score:0,kills:0,huntKills:0,mission:-1,shardsTaken:[false,false,false],moving:false,sprint:false,speedF:0,walkT:0
};
player.maxHp=100;
let camMode='tpp',camYaw=0,camPitch=-0.06,aiming=false;
let paused=false,started=false,introRunning=false,dead=false,ended=false;
let holdE=0,holdTarget=null;
const keys={};

/* ================= rig ================= */
let bodyRig=makeHumanoid({suit:0x27c9ff,dark:0x141a30,visor:0x9ff3ff});
bodyRig.group.traverse(o=>{if(o.isMesh)o.castShadow=true;});
scene.add(bodyRig.group);
/* second playable soldier: KAV-9 waits at the plaza beacon; press Q to switch */
const kavRig=makeHumanoid({suit:0xff8a3c,dark:0x2a1408,visor:0xffd166});
kavRig.group.position.set(0,0,-108);kavRig.group.rotation.y=Math.PI;
scene.add(kavRig.group);
const chars={aria:{rig:bodyRig,name:'ARIA-7',pos:new THREE.Vector3(0,0,260)},kav:{rig:kavRig,name:'KAV-9',pos:new THREE.Vector3(0,0,-108)}};
let activeChar='aria';
/* character select: 12 famous characters, saved in localStorage */
const CHARS_META={
  doraemon:{name:'DORAEMON',role:'GADGET MASTER',suit:0x1f8fe5,dark:0x0d2b52,visor:0xffffff,robot:1,perk:{speed:1.0,maxHp:130,dmg:1.2,stealth:1}},
  nobita:{name:'NOBITA',role:'SHARPSHOOTER',suit:0xf2d24b,dark:0x22315e,visor:0xbfe9ff,skin:0xf2c39b,hair:0x16130f,glasses:1,perk:{speed:1.05,maxHp:95,dmg:1.6,stealth:1}},
  shizuka:{name:'SHIZUKA',role:'AGILE MEDIC',suit:0xf58bc0,dark:0x5e2246,visor:0xffe3f2,skin:0xf6cfae,hair:0x5a3218,perk:{speed:1.15,maxHp:95,dmg:1.0,stealth:0.9}},
  gian:{name:'GIAN',role:'POWER TANK',suit:0x3f9e4d,dark:0xf5a742,visor:0xffe9b0,skin:0xf2c39b,scale:1.15,perk:{speed:0.9,maxHp:160,dmg:1.5,stealth:1}},
  suneo:{name:'SUNEO',role:'SPEEDSTER',suit:0xd9d43f,dark:0x3a3d12,visor:0xf4ffb0,skin:0xf2c39b,hair:0x2a2018,perk:{speed:1.3,maxHp:85,dmg:1.0,stealth:0.85}},
  motu:{name:'MOTU',role:'SAMOSA TANK',suit:0xf57e20,dark:0x6e2d0a,visor:0xffd9a0,skin:0xf2b285,belly:1,scale:1.1,perk:{speed:0.92,maxHp:155,dmg:1.4,stealth:1}},
  patlu:{name:'PATLU',role:'SMART GUNNER',suit:0xf5a742,dark:0x8a4d12,visor:0xfff3d9,skin:0xf2b285,glasses:1,scale:0.92,perk:{speed:1.1,maxHp:100,dmg:1.15,stealth:0.8}},
  ironman:{name:'IRON MAN',role:'REPULSOR GUNNER',suit:0xc8102e,dark:0x6b0f1c,visor:0xffc72c,perk:{speed:1.05,maxHp:120,dmg:2,stealth:1}},
  cap:{name:'CAPTAIN AMERICA',role:'SHIELD TANK',suit:0x1b3a6b,dark:0x0d1c38,visor:0x9fd0ff,shield:1,perk:{speed:1.0,maxHp:140,dmg:1.25,stealth:1}},
  thor:{name:'THOR',role:'THUNDER STRIKER',suit:0x4a4f63,dark:0x23262f,visor:0xcfe4ff,cape:0xa31f2b,perk:{speed:0.98,maxHp:125,dmg:1.8,stealth:1}},
  hulk:{name:'HULK',role:'SMASH BRUTE',suit:0x3f9e4d,dark:0x5b2d86,visor:0xcfffd9,skin:0x3f9e4d,scale:1.25,perk:{speed:1.0,maxHp:200,dmg:1.6,stealth:1}},
  widow:{name:'BLACK WIDOW',role:'STEALTH AGENT',suit:0x17171f,dark:0x0a0a10,visor:0xff4d5e,perk:{speed:1.18,maxHp:100,dmg:1.15,stealth:0.45}}
};
const PERK={speed:1,maxHp:100,dmg:1,stealth:1};
function applyChar(key){
  const c=CHARS_META[key]||CHARS_META.ironman;
  PERK.speed=c.perk.speed;PERK.maxHp=c.perk.maxHp;PERK.dmg=c.perk.dmg;PERK.stealth=c.perk.stealth;
  const tint=parseInt(localStorage.getItem('ae_tint')||'0',10);
  bodyRig.setSuit({suit:tint||c.suit,dark:c.dark,visor:c.visor,skin:c.skin,hair:c.hair,cape:c.cape,shield:c.shield,robot:c.robot,glasses:c.glasses,belly:c.belly,scale:c.scale});
  chars.aria.name=c.name;
  player.maxHp=PERK.maxHp;
  if(!started)player.hp=PERK.maxHp;
  $('charName').textContent=activeChar==='aria'?c.name:'KAV-9';
}
function syncRigVisibility(){
  bodyRig.group.visible=camMode!=='fpp';
  chars[activeChar==='aria'?'kav':'aria'].rig.group.visible=true;
  fpp.group.visible=camMode==='fpp';
}
function switchChar(){
  const other=activeChar==='aria'?'kav':'aria';
  chars[activeChar].pos.copy(player.pos);
  activeChar=other;
  const c=chars[activeChar];
  player.pos.copy(c.pos);player.vy=0;
  bodyRig=c.rig;
  syncRigVisibility();
  $('charName').textContent=c.name;
  toast('Switched to '+c.name);
  Sfx.ui();
}
const fpp=makeFPPArms();
fpp.group.traverse(o=>{o.frustumCulled=false;});
camera.add(fpp.group);
fpp.group.visible=false;
const om8=makeOM8();
scene.add(om8.group);

/* NPCs */
const survivors=[];
{
  const suits=[0xff8a3c,0x51e07a,0xc79bff,0x8a94b8,0xb88a5a,0x7d9e6a,0xa86f8a];
  for(let i=0;i<14;i++){
    const s=makeSurvivor(suits[i%suits.length]);
    const x=(rng()-0.5)*300,z=-30+(rng()-0.5)*230;
    s.group.position.set(x,terrainHeight(x,z),z);
    s.waypoint=new THREE.Vector2(x,z);
    s.waitT=rng()*4;
    s.group.traverse(o=>{if(o.isMesh)o.castShadow=true;});scene.add(s.group);survivors.push(s);
  }
}
const drLin=makeDrLin();
drLin.group.position.set(world.drlin.x,0,world.drlin.z);
scene.add(drLin.group);

const creatures=[];
function spawnCreature(x,z){
  const c=makeCreature();
  c.group.position.set(x,terrainHeight(x,z),z);
  scene.add(c.group);
  creatures.push(c);
  Sfx.growl();
  return c;
}

/* objective marker */
const marker=new THREE.Mesh(new THREE.OctahedronGeometry(0.55,0),new THREE.MeshBasicMaterial({color:0xffd166}));
marker.visible=false;scene.add(marker);
const markerGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(255,209,102,1)',64),transparent:true,depthWrite:false}));
markerGlow.scale.set(3,3,1);marker.add(markerGlow);

/* ================= input ================= */
document.addEventListener('keydown',e=>{
  keys[e.code]=true;
  if(e.code==='Tab')e.preventDefault();
  if(!started)return;
  if(e.code==='KeyV'&&!introRunning){toggleCam();}
  if(e.code==='KeyQ'&&!introRunning&&!cine&&!dead&&!ended){switchChar();}
  if(e.code==='KeyF'&&!introRunning&&!cine&&!dead&&!ended)toggleVehicle();
  if(e.code==='KeyB'&&!introRunning&&!cine&&!dead&&!ended)toggleBuild();
  if(e.code==='Digit1')selectWeapon('pistol');
  if(e.code==='Digit2')selectWeapon('laser');
  if(e.code==='Digit3')selectWeapon('rail');
  if(e.code==='Escape'){setPaused(true);}
  if(e.code==='Enter'&&introRunning){skipIntro();}
  if(e.code==='KeyE'&&!introRunning)tryInteract();
  if(e.code==='Tab'){showLeaderboard(true);}
});
document.addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='Tab')showLeaderboard(false);});
canvas.addEventListener('click',()=>{
  if(!started||paused||dead||ended)return;
  if(document.pointerLockElement!==canvas){canvas.requestPointerLock();return;}
  if(introRunning)return;
  if(buildMode){placeBuild();return;}
  shoot();
});
document.addEventListener('mousedown',e=>{if(e.button===2&&document.pointerLockElement===canvas)aiming=true;});
document.addEventListener('mouseup',e=>{if(e.button===2)aiming=false;});
document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('mousemove',e=>{
  if(document.pointerLockElement!==canvas)return;
  const sens=(aiming?0.0013:0.0023)*settings.sens;
  camYaw-=e.movementX*sens;
  const dy=e.movementY*sens*(settings.invertY?-1:1);
  camPitch=clamp(camPitch-dy,-1.15,1.15);
});

const CAM_ORDER=['tpp','tppfar','fpp'];
function applyCam(m){
  camMode=m;
  syncRigVisibility();
  document.getElementById('crosshair').style.display=camMode==='fpp'?'block':'none';
  document.getElementById('camLabel').textContent=camMode==='fpp'?'FPP':(camMode==='tppfar'?'TPP FAR':'TPP');
  Sfx.ui();
}
function toggleCam(){applyCam(CAM_ORDER[(CAM_ORDER.indexOf(camMode)+1)%3]);}
function setPaused(on){
  paused=on;
  document.getElementById('pause').style.display=on?'flex':'none';
  if(on&&document.pointerLockElement===canvas)document.exitPointerLock();
}
document.getElementById('btnResume').addEventListener('click',()=>{setPaused(false);canvas.requestPointerLock();});
document.getElementById('btnCam').addEventListener('click',()=>{toggleCam();});
document.getElementById('btnQual').addEventListener('click',()=>{
  quality=quality==='high'?'low':'high';
  document.getElementById('btnQual').textContent='Quality: '+quality.toUpperCase();
  applyQuality();Sfx.ui();
});
document.getElementById('btnLogout').addEventListener('click',()=>{api.logout();location.reload();});
document.getElementById('btnSaveNow').addEventListener('click',()=>{saveGame(true);});

/* ================= shooting ================= */
let shootCd=0,muzzleT=0;
const bullets=[];
function shoot(){
  const W=WEAPONS[curWeapon];
  if(shootCd>0)return;
  if(player.ammo<=0){Sfx.tone(140,0.08,'square',0.1);return;}
  shootCd=W.rate;player.ammo--;Sfx.shot();
  muzzleT=0.07;fpp.flash.visible=true;fpp.flashLight.intensity=6;
  /* tracer */
  const dir=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);
  const origin=new THREE.Vector3();
  if(camMode==='fpp'){camera.getWorldPosition(origin);}
  else{camera.getWorldPosition(origin);}
  const t={pos:origin.clone().add(dir.clone().multiplyScalar(1.2)),dir:dir.clone(),life:0.09};
  const tm=new THREE.Mesh(new THREE.BoxGeometry(curWeapon==='rail'?0.13:0.06,curWeapon==='rail'?0.13:0.06,1.6),new THREE.MeshBasicMaterial({color:W.color}));
  tm.position.copy(t.pos);tm.lookAt(t.pos.clone().add(dir));scene.add(tm);t.mesh=tm;bullets.push(t);
  /* hit test: angle between cam forward and creature dir */
  const fwd=dir;let hitF=false;
  for(const c of creatures){
    if(c.dead)continue;
    const to=c.group.position.clone().add(new THREE.Vector3(0,1.2,0)).sub(origin);
    const dist=to.length();
    if(dist>90)continue;
    const ang=fwd.angleTo(to.normalize());
    if(ang<(aiming?0.05:0.09)+0.6/dist){
      c.hp-=W.dmg*PERK.dmg;Sfx.hit();
      c.flashT=0.12;
      burst(origin.clone().addScaledVector(dir,dist),0xffd166,10,5,0.45,0.35);
      if(c.hp<=0){killCreature(c);}
      hitF=true;
      break;
    }
  }
  if(!hitF)for(const b of bots){
    if(b.dead)continue;
    const to=b.group.position.clone().add(new THREE.Vector3(0,1.2,0)).sub(origin);
    const dist=to.length();
    if(dist>90)continue;
    const ang=fwd.angleTo(to.normalize());
    if(ang<(aiming?0.05:0.09)+0.6/dist){
      b.hp-=W.dmg*PERK.dmg;Sfx.hit();
      b.flashT=0.12;
      burst(origin.clone().addScaledVector(dir,dist),0xff6a4d,10,5,0.45,0.35);
      if(b.hp<=0)killBot(b);
      break;
    }
  }
}
function killCreature(c){
  c.dead=true;Sfx.kill();
  player.kills++;player.score+=50;
  toast('Shade down +50');
  burst(c.group.position.clone().add(new THREE.Vector3(0,1.2,0)),0x9d6bff,20,9,0.9,0.65);
  c.deathT=0.8;
}

/* ===== Ravager patrol bots: PUBG-style enemies ===== */
const bots=[];const botShots=[];const tracers=[];let botSeq=0;
function spawnBot(){
  const b=makeBot();b.name='RAVAGER-'+String(++botSeq).padStart(2,'0');
  let x,z,tries=0;
  do{x=(Math.random()*2-1)*200;z=-40+(Math.random()*2-1)*170;tries++;}
  while(tries<25&&Math.hypot(x-player.pos.x,z-player.pos.z)<55);
  b.group.position.set(x,terrainHeight(x,z),z);
  b.wp={x:(Math.random()*2-1)*200,z:-40+(Math.random()*2-1)*170};
  b.shootCd=1+Math.random()*2;b.t=Math.random()*10;b.state='patrol';
  const barBg=new THREE.Sprite(new THREE.SpriteMaterial({color:0x0a0a14,transparent:true,opacity:0.75,depthWrite:false}));
  barBg.scale.set(0.82,0.1,1);barBg.position.y=2.62;b.group.add(barBg);
  const barFg=new THREE.Sprite(new THREE.SpriteMaterial({color:0xff2d55,depthWrite:false}));
  barFg.scale.set(0.72,0.062,1);barFg.center.set(0,0.5);barFg.position.set(-0.36,2.62,0.001);
  b.group.add(barFg);b.barFg=barFg;
  b.group.traverse(o=>{if(o.isMesh)o.castShadow=true;});scene.add(b.group);bots.push(b);
}
function spawnBots(n){for(let i=0;i<n;i++)spawnBot();}
function killBot(b){
  b.dead=true;Sfx.kill();
  player.kills++;player.score+=50;
  toast('Ravager down +50');
  feedMsg('YOU knocked '+b.name+'  +50');
  b.deathT=0.8;
  burst(b.group.position.clone().add(new THREE.Vector3(0,1.2,0)),0xff8844,22,10,0.9,0.7);
  const m=currentMission();
  if(m&&m.type==='hunt')player.huntKills++;
}
function updateBots(dt){
  for(const b of bots){
    if(b.dead){
      if(b.deathT!==undefined){
        b.deathT-=dt;
        b.group.scale.multiplyScalar(1-dt*2.2);
        b.group.rotation.x+=dt*2;
        if(b.deathT<=0){b.group.visible=false;b.gone=true;}
      }
      continue;
    }
    b.t+=dt;
    const toP=player.pos.clone().sub(b.group.position);toP.y=0;
    const d=toP.length();
    const aggro=38*PERK.stealth;
    let mv=null,spd=0;
    if(d<aggro){
      b.state='chase';toP.normalize();mv=toP;spd=4.6;
    }else{
      const toW=new THREE.Vector3(b.wp.x-b.group.position.x,0,b.wp.z-b.group.position.z);
      if(toW.length()<3)b.wp={x:(Math.random()*2-1)*200,z:-40+(Math.random()*2-1)*170};
      else{toW.normalize();mv=toW;spd=2.4;}
    }
    if(mv){
      const nx=b.group.position.x+mv.x*spd*dt,nz=b.group.position.z+mv.z*spd*dt;
      const [cx,cz]=collide(nx,nz);
      b.group.position.x=cx;b.group.position.z=cz;
      b.group.position.y=terrainHeight(cx,cz);
      b.group.rotation.y=Math.atan2(mv.x,mv.z);
      b.setWalk(b.t*7,spd>3?1.2:0.8);
      if(!(b.state==='chase'&&d<24))b.clearPose();
    }
    b.shootCd-=dt;
    if(b.state==='chase'&&d<24*PERK.stealth&&b.shootCd<=0){
      b.shootCd=1.5+Math.random()*0.8;
      b.aimPose();
      const dir=new THREE.Vector3(player.pos.x-b.group.position.x,(player.pos.y+1.2)-(b.group.position.y+1.5),player.pos.z-b.group.position.z).normalize();
      const s={pos:b.group.position.clone().add(new THREE.Vector3(0,1.5,0)).add(dir.clone().multiplyScalar(0.8)),dir,life:2.2};
      const sm=new THREE.Mesh(new THREE.SphereGeometry(0.09,8,6),new THREE.MeshBasicMaterial({color:0xff2d55}));
      const halo=new THREE.Mesh(new THREE.SphereGeometry(0.24,8,6),new THREE.MeshBasicMaterial({color:0xff2d55,transparent:true,opacity:0.3}));
      sm.add(halo);
      sm.position.copy(s.pos);scene.add(sm);s.mesh=sm;s.fromName=b.name;botShots.push(s);
      const tg=new THREE.BufferGeometry().setFromPoints([s.pos.clone(),s.pos.clone().add(dir.clone().multiplyScalar(7))]);
      const tl=new THREE.Line(tg,new THREE.LineBasicMaterial({color:0xff5a77,transparent:true,opacity:0.75}));
      scene.add(tl);tracers.push({line:tl,life:0.09});
      Sfx.tone(220,0.12,'sawtooth',0.12);
    }
    if(b.flashT!==undefined&&b.flashT>0){b.flashT-=dt;}
    if(b.barFg)b.barFg.scale.x=Math.max(0.02,0.72*Math.max(0,b.hp)/3);
  }
  /* dead bots respawn elsewhere: the colony keeps fighting back */
  for(let i=bots.length-1;i>=0;i--){
    if(bots[i].gone){
      if(bots[i].respawnT===undefined)bots[i].respawnT=18+Math.random()*10;
      bots[i].respawnT-=dt;
      if(bots[i].respawnT<=0){bots.splice(i,1);spawnBot();}
    }
  }
  /* enemy plasma bolts */
  for(let i=botShots.length-1;i>=0;i--){
    const s=botShots[i];s.life-=dt;
    s.pos.add(s.dir.clone().multiplyScalar(16*dt));s.mesh.position.copy(s.pos);
    const dp=s.pos.distanceTo(new THREE.Vector3(player.pos.x,player.pos.y+1.2,player.pos.z));
    if(dp<1.4){
      player.hp=clamp(player.hp-7,0,player.maxHp);
      Sfx.hurt();
      feedMsg((s.fromName||'RAVAGER')+' hit you  -7');
      const v=document.getElementById('dmgVignette');v.style.opacity='0.85';
      setTimeout(()=>{v.style.opacity='0';},220);
      scene.remove(s.mesh);botShots.splice(i,1);continue;
    }
    if(s.life<=0){scene.remove(s.mesh);botShots.splice(i,1);}
  }
}

/* ================= dialogue + cinematic ================= */
let dlgQueue=[],dlgActive=false,dlgTimer=0,letterOn=false,cine=null;
const dlgBox=document.getElementById('dlg'),dlgWho=document.getElementById('dlgWho'),dlgText=document.getElementById('dlgText');
function say(lines,after){
  dlgQueue=lines.slice();dlgActive=true;
  dlgBox.style.display='block';
  nextLine(after);
}
function nextLine(after){
  if(dlgQueue.length===0){
    dlgActive=false;dlgBox.style.display='none';setLetter(false);
    dlgDone=after||null;
    if(dlgDone)dlgDone();
    return;
  }
  const l=dlgQueue.shift();
  dlgWho.textContent=l.who;
  dlgText.textContent=l.text;
  Sfx.radio();
  dlgTimer=Math.max(3.2,l.text.length*0.055);
  const isCine=l.who!=='';
  setLetter(isCine);
}
let dlgDone=null;
document.getElementById('dlgNext').addEventListener('click',()=>{if(dlgActive){dlgTimer=0.01;}});
function setLetter(on){
  letterOn=on;
  document.getElementById('lbTop').style.height=on?'9vh':'0';
  document.getElementById('lbBot').style.height=on?'9vh':'0';
}
/* cinematic camera orbit for intro of each mission */
function startCine(center){
  cine={t:0,dur:5.2,center:center.clone()};
  document.getElementById('skipHint').style.display='block';
}
function skipIntro(){
  if(!cine)return;
  cine.t=cine.dur;
  document.getElementById('skipHint').style.display='none';
}

/* ================= HUD helpers ================= */
const $=id=>document.getElementById(id);
function toast(msg,danger){
  const t=document.createElement('div');
  t.className='toast'+(danger?' danger':'');
  t.textContent=msg;
  $('toasts').appendChild(t);
  setTimeout(()=>{t.style.opacity='0';},2600);
  setTimeout(()=>{t.remove();},3200);
}
function bar(id,v){const el=$(id).querySelector('.fill');el.style.width=clamp(v,0,100)+'%';}
function feedMsg(txt){
  const f=document.getElementById('feed');if(!f)return;
  const d=document.createElement('div');d.className='feedRow';d.textContent=txt;
  f.prepend(d);
  while(f.children.length>5)f.removeChild(f.lastChild);
  setTimeout(()=>{d.style.opacity='0';},3600);
  setTimeout(()=>{if(d.parentNode)d.parentNode.removeChild(d);},4200);
}
function setObjective(txt){$('objective').textContent=txt;}
function banner(title){
  const b=$('banner');
  b.textContent=title;b.style.opacity='1';
  Sfx.quest();
  setTimeout(()=>{b.style.opacity='0';},3200);
}
function showPrompt(txt){$('prompt').textContent=txt;$('prompt').style.display=txt?'block':'none';}
function showLeaderboard(on){const p=$('lbPanel');if(p)p.style.display=on?'block':'none';}
async function renderLeaderboard(){
  try{
    const rows=await api.leaderboard();
    const el=$('lbList');
    const el2=$('lbList2');
    if(!rows.length){el.innerHTML='<div class="lbRow dim">No pilots ranked yet. Be the first.</div>';return;}
    if(el2)el2.innerHTML=el.innerHTML=rows.map((r,i)=>`<div class="lbRow"><span class="rk">${i+1}</span><span class="nm">${esc(r.username||'pilot')}</span><span class="sc">${r.score|0}</span></div>`).join('');
  }catch(e){}
}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}

/* ================= missions ================= */
let waveActive=false,waveLeft=0;
function currentMission(){return player.mission>=0&&player.mission<STORY.length?STORY[player.mission]:null;}

function startMission(i){
  player.mission=i;
  const m=STORY[i];
  if(!m)return;
  banner('MISSION '+(i+1)+': '+m.title);
  setObjective(m.objective);
  const mb=document.getElementById('missionBar');
  if(mb){mb.style.display='block';mb.textContent='LEVEL '+(i+1)+' / '+STORY.length+' : '+m.title.toUpperCase();}
  say(m.lines,()=>{
    startCine(missionCineCenter(m));
    if(m.type==='defend'){/* generator interaction handled by prompt */}
  });
  saveGame();
}
function missionCineCenter(m){
  if(m.type==='goto'&&m.id===0)return new THREE.Vector3(0,6,-120);
  if(m.type==='talk')return new THREE.Vector3(world.drlin.x,4,world.drlin.z);
  if(m.type==='defend')return new THREE.Vector3(world.generator.x,3,world.generator.z);
  if(m.type==='upload')return new THREE.Vector3(0,8,-200);
  if(m.type==='final')return new THREE.Vector3(0,6,-285);
  if(m.type==='extr')return new THREE.Vector3(60,6,-240);
  return player.pos.clone().add(new THREE.Vector3(0,4,-10));
}
function completeMission(){
  const m=currentMission();if(!m)return;
  player.score+=100;
  say(m.debrief,()=>{
    if(player.mission>=STORY.length-1){endGame();return;}
    startMission(player.mission+1);
  });
  banner('MISSION COMPLETE +100');
  saveGame();
}
function missionTarget(){
  const m=currentMission();if(!m)return null;
  if(m.type==='goto')return new THREE.Vector3(m.target.x,terrainHeight(m.target.x,m.target.z),m.target.z);
  if(m.type==='talk')return new THREE.Vector3(world.drlin.x,0,world.drlin.z);
  if(m.type==='defend')return new THREE.Vector3(world.generator.x,0,world.generator.z);
  if(m.type==='upload')return new THREE.Vector3(0,0,-197);
  if(m.type==='extr')return new THREE.Vector3(m.target.x,0,m.target.z);
  if(m.type==='hunt'){let best=null,bd=1e9;for(const b of bots){if(b.dead)continue;const d=Math.hypot(b.group.position.x-player.pos.x,b.group.position.z-player.pos.z);if(d<bd){bd=d;best=b.group.position;}}return best;}
  if(m.type==='final')return new THREE.Vector3(0,0,-285);
  if(m.type==='collect'){
    const s=world.shards.find(s=>!s.taken);
    return s?new THREE.Vector3(s.x,s.y,s.z):null;
  }
  return null;
}

/* interactables */
function nearestInteract(){
  if(player.mission===2){
    const d=player.pos.distanceTo(new THREE.Vector3(world.drlin.x,0,world.drlin.z));
    if(d<5)return {kind:'talk',label:'[E] Talk to Dr. Lin'};
  }
  if(player.mission===3){
    const d=player.pos.distanceTo(new THREE.Vector3(world.generator.x,0,world.generator.z));
    if(d<6&&!waveActive)return {kind:'generator',label:'[E] Restart generator'};
  }
  if(player.mission===4){
    const d=player.pos.distanceTo(new THREE.Vector3(0,0,-197));
    if(d<7)return {kind:'upload',label:'[E] HOLD to upload counter-signal'};
  }
  return null;
}
function tryInteract(){
  const n=nearestInteract();
  if(!n)return;
  if(n.kind==='talk'){
    completeMission();
  }else if(n.kind==='generator'){
    waveActive=true;waveLeft=3;
    toast('Generator online. Shades incoming!',true);
    for(let i=0;i<3;i++){
      const a=rng()*Math.PI*2,d=28+rng()*14;
      spawnCreature(world.generator.x+Math.cos(a)*d,world.generator.z+Math.sin(a)*d);
    }
    setObjective('Destroy the Shades ('+waveLeft+' left)');
  }
}

/* ================= accounts / save ================= */
let autosaveT=0;
async function saveGame(manual){
  if(!api.loggedIn||!started)return;
  const data={name:api.user,mission:player.mission,score:player.score,kills:player.kills,
    shards:player.shardsTaken,px:player.pos.x,pz:player.pos.z,hp:player.hp,mode:camMode};
  try{
    await api.save(data);
    if(manual)toast('Progress saved');
  }catch(e){if(manual)toast('Save failed: '+e.message,true);}
}
async function authAction(kind){
  const u=$('authUser').value.trim(),p=$('authPass').value;
  const msg=$('authMsg');
  msg.textContent='...';msg.style.color='#9fb4d8';
  try{
    if(kind==='login')await api.login(u,p);
    else await api.register(u,p);
    msg.textContent='Welcome, '+u;msg.style.color='#39f0c8';
    $('authPanel').style.display='none';
    const ub=$('userBadge');ub.textContent=api.user;ub.style.display='block';
    const me=await api.me();
    if(me.save&&me.save.mission>=0)applySave(me.save);
    else toast('Progress will save automatically');
  }catch(e){
    msg.textContent=e.message;msg.style.color='#ff4d6d';
  }
}
function applySave(s){
  player.mission=s.mission;
  player.score=s.score|0;player.kills=s.kills|0;
  player.shardsTaken=(s.shards||[]).slice(0,3);
  player.hp=clamp(s.hp||100,1,100);
  if(typeof s.px==='number'){player.pos.x=s.px;player.pos.z=s.pz;player.pos.y=terrainHeight(s.px,s.pz);}
  if(s.mode)camMode=s.mode==='fpp'?'fpp':'tpp';
  syncRigVisibility();
  $('camLabel').textContent=camMode==='tpp'?'TPP':'FPP';
  world.shards.forEach((sh,i)=>{if(player.shardsTaken[i]){sh.taken=true;sh.mesh.visible=false;}});
  if(player.mission>=0){
    const m=STORY[player.mission];
    setObjective(m?m.objective:'');
    toast('Progress restored. Mission '+(player.mission+1)+': '+m.title);
  }
}
$('btnLogin').addEventListener('click',()=>authAction('login'));
$('btnRegister').addEventListener('click',()=>authAction('register'));
$('btnGuest').addEventListener('click',()=>{
  $('authPanel').style.display='none';
  const ub=$('userBadge');ub.textContent='guest (unsaved)';ub.style.display='block';
  toast('Guest mode: progress will NOT be saved');
});

/* ================= minimap ================= */
const mm=$('minimap'),mmx=mm.getContext('2d');
function drawMinimap(){
  const S=mm.width,range=300,k=(S/2-4)/range;
  mmx.clearRect(0,0,S,S);
  mmx.save();
  mmx.beginPath();mmx.arc(S/2,S/2,S/2-3,0,7);mmx.clip();
  mmx.fillStyle='rgba(10,8,26,0.88)';mmx.fillRect(0,0,S,S);
  /* rotate map with the camera: heading always points up, GTA-style */
  mmx.translate(S/2,S/2);mmx.rotate(camYaw);
  const W2M=(x,z)=>[(x-player.pos.x)*k,(z-player.pos.z)*k];
  mmx.strokeStyle='rgba(90,110,190,0.55)';mmx.lineWidth=3;
  for(const s of [-111,-37,37,111]){
    let p=W2M(s,-235);mmx.beginPath();mmx.moveTo(p[0],p[1]);p=W2M(s,235);mmx.lineTo(p[0],p[1]);mmx.stroke();
    p=W2M(-235,s);mmx.beginPath();mmx.moveTo(p[0],p[1]);p=W2M(235,s);mmx.lineTo(p[0],p[1]);mmx.stroke();
  }
  mmx.fillStyle='rgba(48,40,92,0.95)';
  for(const b of world.buildingsInfo){const p=W2M(b.x,b.z);mmx.fillRect(p[0]-b.w*k/2,p[1]-b.d*k/2,b.w*k,b.d*k);}
  mmx.fillStyle='rgba(110,220,255,0.55)';
  for(const d of world.domes){const p=W2M(d.x,d.z);mmx.beginPath();mmx.arc(p[0],p[1],15*k,0,7);mmx.fill();}
  {const p=W2M(0,-205);mmx.fillStyle='#E11D48';mmx.fillRect(p[0]-2,p[1]-2,4,4);}
  for(const b of world.beacons){const p=W2M(b.x,b.z);mmx.fillStyle='#ffd166';mmx.beginPath();mmx.arc(p[0],p[1],3,0,7);mmx.fill();}
  world.shards.forEach(s=>{if(!s.taken){const p=W2M(s.x,s.z);mmx.fillStyle='#7df3ff';mmx.fillRect(p[0]-2,p[1]-2,4,4);}});
  for(const c of creatures){if(c.dead)continue;const p=W2M(c.group.position.x,c.group.position.z);mmx.fillStyle='#ff2d55';mmx.beginPath();mmx.arc(p[0],p[1],2.5,0,7);mmx.fill();}
  for(const s of survivors){const p=W2M(s.group.position.x,s.group.position.z);mmx.fillStyle='#9fe8b0';mmx.fillRect(p[0]-1.5,p[1]-1.5,3,3);}
  for(const b of bots){if(b.dead)continue;const p=W2M(b.group.position.x,b.group.position.z);mmx.fillStyle='#ff4d4d';mmx.beginPath();mmx.arc(p[0],p[1],2.5,0,7);mmx.fill();}
  const tgt=missionTarget();
  if(tgt){
    let p=W2M(tgt.x,tgt.z);const d=Math.hypot(p[0],p[1]);const lim=S/2-14;
    if(d>lim){p=[p[0]/d*lim,p[1]/d*lim];}
    mmx.strokeStyle='#ffd166';mmx.lineWidth=2;mmx.beginPath();mmx.arc(p[0],p[1],6,0,7);mmx.stroke();
  }
  mmx.restore();
  mmx.save();mmx.translate(S/2,S/2);
  mmx.fillStyle='#29d7ff';mmx.beginPath();mmx.moveTo(0,-8);mmx.lineTo(5.5,7);mmx.lineTo(0,4);mmx.lineTo(-5.5,7);mmx.closePath();mmx.fill();
  mmx.restore();
  const nx=S/2+Math.sin(camYaw)*(S/2-12),ny=S/2-Math.cos(camYaw)*(S/2-12);
  mmx.fillStyle='#ffd166';mmx.font='bold 11px sans-serif';mmx.textAlign='center';mmx.textBaseline='middle';
  mmx.fillText('N',nx,ny);
  mmx.strokeStyle='rgba(120,160,255,0.45)';mmx.lineWidth=2;mmx.beginPath();mmx.arc(S/2,S/2,S/2-3,0,7);mmx.stroke();
}

/* ================= end / death ================= */
function endGame(){
  ended=true;setPaused(false);
  if(document.pointerLockElement===canvas)document.exitPointerLock();
  $('end').style.display='flex';
  $('endStats').innerHTML='Final score: <b>'+player.score+'</b> &middot; Shades destroyed: '+player.kills+
    (api.loggedIn?'<br>Saved to your account: '+api.user:'<br><span class="dim">Guest mode. Sign in next time to save this.</span>');
  renderLeaderboard();
}
$('btnAgain').addEventListener('click',()=>location.reload());
function die(){
  if(dead)return;
  dead=true;
  if(document.pointerLockElement===canvas)document.exitPointerLock();
  $('death').style.display='flex';
  Sfx.hurt();
}
$('btnRespawn').addEventListener('click',()=>{
  dead=false;$('death').style.display='none';
  player.hp=player.maxHp;player.oxygen=100;player.energy=100;
  player.pos.set(0,0,260);player.vy=0;
  for(const c of creatures){if(!c.dead){c.dead=true;c.group.visible=false;}}
  toast('Systems rebooted at drop zone. Get back out there.');
  canvas.requestPointerLock();
});

/* ================= settings ================= */
const settings=Object.assign({sens:1,invertY:false,sound:true,vol:0.5,cam:'tpp',quality:'high'},JSON.parse(localStorage.getItem('ae_settings')||'{}'));
function saveSettings(){localStorage.setItem('ae_settings',JSON.stringify(settings));}
function applySound(){if(Sfx.master)Sfx.master.gain.value=settings.sound?settings.vol:0;}
function applySettingsUI(){
  document.querySelectorAll('input[name=camOpt]').forEach(r=>{r.checked=r.value===camMode;});
  $('setSens').value=settings.sens;
  $('setInvert').checked=settings.invertY;
  $('setSound').checked=settings.sound;
  $('setVol').value=settings.vol;
  $('setQual').textContent='Quality: '+quality.toUpperCase();
}
function openSettings(on){
  const el=$('settings');if(!el)return;
  el.style.display=on?'flex':'none';
  if(on){applySettingsUI();if(document.pointerLockElement===canvas)document.exitPointerLock();}
}
document.querySelectorAll('input[name=camOpt]').forEach(r=>r.addEventListener('change',()=>{if(r.checked){settings.cam=r.value;saveSettings();applyCam(r.value);}}));
$('setSens').addEventListener('input',e=>{settings.sens=parseFloat(e.target.value);saveSettings();});
$('setInvert').addEventListener('change',e=>{settings.invertY=e.target.checked;saveSettings();});
$('setSound').addEventListener('change',e=>{settings.sound=e.target.checked;saveSettings();applySound();});
$('setVol').addEventListener('input',e=>{settings.vol=parseFloat(e.target.value);saveSettings();applySound();});
$('setQual').addEventListener('click',()=>{quality=quality==='high'?'low':'high';settings.quality=quality;saveSettings();applyQuality();applySettingsUI();});
$('setClose').addEventListener('click',()=>openSettings(false));
$('btnSettings').addEventListener('click',()=>openSettings(true));
$('btnSettings2').addEventListener('click',()=>openSettings(true));
quality=settings.quality||'high';applyQuality();
applyCam(settings.cam||'tpp');

/* ================= main loop ================= */
const clock=new THREE.Clock();
let mmT=0,o2T=0;
const tmpV=new THREE.Vector3();

function collide(nx,nz){
  let x=nx,z=nz;
  for(const c of world.colliders){
    if(c.r!==undefined){
      const dx=x-c.x,dz=z-c.z,d=Math.hypot(dx,dz);
      if(d<c.r+0.6){const push=(c.r+0.6)/(d||0.001);x=c.x+dx*push;z=c.z+dz*push;}
    }else{
      const dx=x-c.x,dz=z-c.z;
      if(Math.abs(dx)<c.hw+0.5&&Math.abs(dz)<c.hd+0.5){
        const ox=c.hw+0.5-Math.abs(dx),oz=c.hd+0.5-Math.abs(dz);
        if(ox<oz)x=c.x+Math.sign(dx||1)*(c.hw+0.5);
        else z=c.z+Math.sign(dz||1)*(c.hd+0.5);
      }
    }
  }
  const lim=820;
  x=clamp(x,-lim,lim);z=clamp(z,-lim,lim);
  return [x,z];
}

function updatePlayer(dt){
  if(inVehicle){
    const v=inVehicle;
    vehThrottle=(keys['KeyW']?1:0)-(keys['KeyS']?0.5:0);
    const turn=(keys['KeyA']?1:0)-(keys['KeyD']?1:0);
    v.speed=lerp(v.speed||0,vehThrottle*22,dt*2);
    v.group.rotation.y+=turn*dt*1.9*Math.min(1,Math.abs(v.speed)/8);
    const fx=Math.sin(v.group.rotation.y),fz=Math.cos(v.group.rotation.y);
    const cc=collide(v.group.position.x+fx*v.speed*dt,v.group.position.z+fz*v.speed*dt);
    v.group.position.set(cc[0],terrainHeight(cc[0],cc[1]),cc[1]);
    player.pos.set(v.group.position.x,v.group.position.y+1.15,v.group.position.z);
    player.vy=0;player.onGround=true;
    bodyRig.group.position.copy(player.pos);
    bodyRig.setWalk(0,0);
    camYaw=lerp(camYaw,v.group.rotation.y+Math.PI,dt*2.2);
    return;
  }
  const fwdIn=(keys['KeyW']?1:0)-(keys['KeyS']?1:0);
  const strIn=(keys['KeyD']?1:0)-(keys['KeyA']?1:0);
  if(dropMode){
    let dx=0,dz=0;
    if(fwdIn||strIn){
      const s=Math.sin(camYaw),c=Math.cos(camYaw);
      dx=(-s*fwdIn + c*strIn);dz=(-c*fwdIn - s*strIn);
      const l=Math.hypot(dx,dz)||1;dx=dx/l*12;dz=dz/l*12;
    }
    player.pos.x=clamp(player.pos.x+dx*dt,-260,260);
    player.pos.z=clamp(player.pos.z+dz*dt,-290,290);
    const targetFall=player.pos.y>70?-32:-6.8;
    player.vy=lerp(player.vy,targetFall,dt*1.4);
    player.pos.y+=player.vy*dt;
    const gy=terrainHeight(player.pos.x,player.pos.z);
    if(player.pos.y<=gy){
      player.pos.y=gy;player.vy=0;player.onGround=true;
      dropMode=false;parachute.visible=false;
      Sfx.tone(150,0.5,'sine',0.14);
      banner('LANDED - SURVIVE. KILL THEM ALL.');
      burst(player.pos.clone().add(new THREE.Vector3(0,0.6,0)),0xcbb7e8,26,9,0.9,0.8);
      player.landT=0.9;player.flailT=0;bodyRig.stopFlail();
    }
    bodyRig.group.position.copy(player.pos);
    parachute.position.set(player.pos.x,player.pos.y,player.pos.z);
    if(player.pos.y>70){
      /* freefall: panic flail, like a person thrown from the sky */
      player.flailT=(player.flailT||0)+dt;
      bodyRig.flail(player.flailT);
      bodyRig.group.rotation.z=Math.sin(player.flailT*3)*0.14;
    }else{
      if(player.flailT){player.flailT=0;bodyRig.stopFlail();}
      bodyRig.group.rotation.z*= (1-Math.min(1,dt*6));
      player.walkT+=dt*6;bodyRig.setWalk(player.walkT,0.3);
    }
    return;
  }
  player.sprint=!!keys['ShiftLeft']&&player.energy>1;
  player.crouch=!!keys['KeyC'];
  const speed=(player.sprint?10.5:(player.crouch?3.2:6))*PERK.speed;
  let vx=0,vz=0;
  if(fwdIn||strIn){
    const s=Math.sin(camYaw),c=Math.cos(camYaw);
    vx=(-s*fwdIn + c*strIn);vz=(-c*fwdIn - s*strIn);
    const l=Math.hypot(vx,vz);vx/=l;vz/=l;
    vx*=speed;vz*=speed;
    if(player.sprint)player.energy=clamp(player.energy-9*dt,0,100);
  }else{
    player.energy=clamp(player.energy+6*dt,0,100);
  }
  player.moving=!!(fwdIn||strIn);
  const [nx,nz]=collide(player.pos.x+vx*dt,player.pos.z+vz*dt);
  player.pos.x=nx;player.pos.z=nz;
  /* jump + gravity */
  if(keys['Space']&&player.onGround){player.vy=8.4;player.onGround=false;Sfx.jump();}
  player.vy-=22*dt;
  const groundY=terrainHeight(player.pos.x,player.pos.z);
  player.pos.y+=player.vy*dt;
  if(player.pos.y<=groundY){player.pos.y=groundY;player.vy=0;player.onGround=true;}
  /* walk anim */
  const spdF=player.moving?(player.sprint?1.6:1):0;
  player.speedF=lerp(player.speedF,spdF,dt*8);
  player.walkT+=dt*(player.sprint?12:7)*player.speedF;
  bodyRig.setWalk(player.walkT,player.speedF);
  bodyRig.group.position.copy(player.pos);
  if(player.landT>0)player.landT-=dt;
  bodyRig.group.scale.y=lerp(bodyRig.group.scale.y,(player.landT>0)?0.68:(player.crouch?0.78:1),dt*10);
  /* body faces move dir or camera */
  let targetYaw=camYaw+Math.PI;
  if(camMode==='tpp'&&player.moving&&!aiming)targetYaw=Math.atan2(vx,vz);
  if(aiming||player.mission===4)bodyRig.aimPose&&bodyRig.setAim(true);else bodyRig.setAim(false);
  if(bodyRig.aiming)bodyRig.aimPose();else if(player.moving)bodyRig.clearPose();
  let dy=targetYaw-bodyRig.group.rotation.y;
  while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;
  bodyRig.group.rotation.y+=dy*Math.min(1,dt*10);
  /* footsteps */
  if(player.moving&&player.onGround){
    o2T+=dt;
    if(o2T>0.42/(player.sprint?1.5:1)){o2T=0;Sfx.step();}
  }
  /* oxygen: domes and beacons refill, elsewhere drains */
  let inO2=false;
  for(const d of world.domes)if(Math.hypot(player.pos.x-d.x,player.pos.z-d.z)<16)inO2=true;
  for(const b of world.beacons)if(Math.hypot(player.pos.x-b.x,player.pos.z-b.z)<10)inO2=true;
  player.oxygen=inO2?clamp(player.oxygen+22*dt,0,100):clamp(player.oxygen-0.55*dt,0,100);
  if(player.oxygen<=0)player.hp=clamp(player.hp-4*dt,0,100);
  /* ammo regen */
  player.ammoT+=dt;
  const AW=WEAPONS[curWeapon];
  if(player.ammoT>AW.regen&&player.ammo<AW.ammoMax){player.ammoT=0;player.ammo++;}
}

function updateCamera(dt){
  if(cine){
    cine.t+=dt;
    const a=cine.t*0.45;
    const r=16;
    tmpV.set(cine.center.x+Math.cos(a)*r,cine.center.y+7+Math.sin(cine.t*0.5)*2,cine.center.z+Math.sin(a)*r);
    camera.position.lerp(tmpV,Math.min(1,dt*3));
    camera.lookAt(cine.center.x,cine.center.y+3,cine.center.z);
    if(cine.t>=cine.dur){cine=null;document.getElementById('skipHint').style.display='none';}
    return;
  }
  const eyeH=player.crouch?0.95:1.62;
  if(camMode==='fpp'){
    camera.position.set(player.pos.x,player.pos.y+eyeH+(player.moving?Math.abs(Math.sin(player.walkT))*0.06:0),player.pos.z);
    camera.rotation.set(0,0,0);
    camera.rotation.order='YXZ';
    camera.rotation.y=camYaw;camera.rotation.x=camPitch;
    /* arms sway + recoil */
    fpp.group.position.y=player.moving?Math.sin(player.walkT)*0.02:0;
    fpp.group.position.z=lerp(fpp.group.position.z,muzzleT>0?0.08:0,dt*14);
  }else{
    const far=camMode==='tppfar';
    const back=aiming?2.4:(far?7.2:3.8),side=aiming?0.85:(far?1.1:0.7),up=far?2.9:1.9;
    const off=new THREE.Vector3(Math.sin(camYaw),0,Math.cos(camYaw)).multiplyScalar(back);
    const rightv=new THREE.Vector3(Math.cos(camYaw),0,-Math.sin(camYaw)).multiplyScalar(side);
    let cx=player.pos.x+off.x+rightv.x;
    let cz=player.pos.z+off.z+rightv.z;
    let cy=player.pos.y+up-camPitch*2.2;
    cy=Math.max(cy,terrainHeight(cx,cz)+0.6);
    camera.position.set(cx,cy,cz);
    camera.rotation.order='YXZ';
    camera.rotation.y=camYaw;camera.rotation.x=camPitch;
  }
  camera.fov=lerp(camera.fov,aiming?58:70,dt*8);
  camera.updateProjectionMatrix();
}

function updateWorldFX(dt,t){
  /* aurora drift */
  world.auroras.forEach((a,i)=>{a.position.x=Math.sin(t*0.05+i*2)*80+(i?120:-150);a.material.opacity=0.08+Math.sin(t*0.3+i)*0.03;});
  if(world.towerBlink)world.towerBlink.material.opacity=0.4+0.6*(Math.sin(t*3)>0?1:0);
  /* shards spin */
  for(const s of world.shards){if(!s.taken){s.mesh.rotation.y+=dt*2;s.mesh.rotation.x+=dt*0.7;s.mesh.position.y=s.y+Math.sin(t*2+s.x)*0.3;}}
  /* marker */
  const tgt=missionTarget();
  if(tgt){marker.visible=true;marker.position.set(tgt.x,tgt.y+(mTypeCollect()?3.2:4.6),tgt.z);marker.rotation.y+=dt*2;}
  else marker.visible=false;
  /* dust follows player */
  const dp=world.dust;
  dp.position.set(Math.round(player.pos.x/30)*30,0,Math.round(player.pos.z/30)*30);
  dp.rotation.y=t*0.01;
  /* om8 follow */
  om8.bobT+=dt*2.4;
  const rightv=new THREE.Vector3(Math.cos(camYaw),0,-Math.sin(camYaw));
  tmpV.copy(player.pos).add(rightv.multiplyScalar(-1.4)).add(new THREE.Vector3(0,2.3+Math.sin(om8.bobT)*0.18,0));
  om8.group.position.lerp(tmpV,Math.min(1,dt*3.5));
  const ahead=tmpV.clone().sub(player.pos);
  om8.group.rotation.y=Math.atan2(-ahead.x,-ahead.z);
  om8.ring.rotation.z+=dt*1.5;
  /* bullets */
  for(let i=bullets.length-1;i>=0;i--){
    const b=bullets[i];b.life-=dt;
    b.mesh.position.add(b.dir.clone().multiplyScalar(60*dt));
    if(b.life<=0){scene.remove(b.mesh);bullets.splice(i,1);}
  }
  if(muzzleT>0){muzzleT-=dt;if(muzzleT<=0){fpp.flash.visible=false;fpp.flashLight.intensity=0;}}
  if(shootCd>0)shootCd-=dt;
}
function mTypeCollect(){const m=currentMission();return m&&m.type==='collect';}

function updateNPCs(dt,t){
  for(const s of survivors){
    if(s.waitT>0){s.waitT-=dt;}
    else{
      let fx=0,fz=0,fleeing=false;
      for(const b of bots){
        if(b.dead)continue;
        const bx=s.group.position.x-b.group.position.x,bz=s.group.position.z-b.group.position.z;
        if(bx*bx+bz*bz<169){fx=bx;fz=bz;fleeing=true;break;}
      }
      if(fleeing){
        const fl=Math.hypot(fx,fz)||1;
        const vx=fx/fl*3.2,vz=fz/fl*3.2;
        s.group.position.x+=vx*dt;s.group.position.z+=vz*dt;
        s.group.position.y=terrainHeight(s.group.position.x,s.group.position.z);
        s.group.rotation.y=Math.atan2(-vx,-vz)+Math.PI;
        s.walkT=(s.walkT||0)+dt*8;s.setWalk(t*6+s.walkT,1.15);
        continue;
      }
      const dx=s.waypoint.x-s.group.position.x,dz=s.waypoint.y-s.group.position.z;
      const d=Math.hypot(dx,dz);
      if(d<1.5){s.waypoint.set((rng()-0.5)*300,-60+(rng()-0.5)*260);s.waitT=2+rng()*5;}
      else{
        const vx=dx/d*1.6,vz=dz/d*1.6;
        s.group.position.x+=vx*dt;s.group.position.z+=vz*dt;
        s.group.position.y=terrainHeight(s.group.position.x,s.group.position.z);
        s.group.rotation.y=Math.atan2(-vx,-vz)+Math.PI;
        s.setWalk(t*6+s.walkT||t*6,0.8);
        s.walkT=(s.walkT||0)+dt*6;
      }
    }
    if(s.walkT===undefined)s.walkT=0;
  }
  /* Dr Lin idle */
  drLin.setWalk(t*1.2,0.15);
  drLin.group.rotation.y=camMode==='tpp'?Math.atan2(player.pos.x-drLin.group.position.x,player.pos.z-drLin.group.position.z):drLin.group.rotation.y;
  drLin.marker.position.y=2.9+Math.sin(t*2.5)*0.2;
  /* the soldier you are NOT controlling idles where you left him */
  const partner=chars[activeChar==='aria'?'kav':'aria'].rig;
  partner.setWalk(t*1.2,0.12);
  partner.clearPose();
  partner.group.rotation.y=Math.atan2(player.pos.x-partner.group.position.x,player.pos.z-partner.group.position.z);
}

function updateCreatures(dt,t){
  for(const c of creatures){
    if(c.dead){
      if(c.deathT!==undefined){
        c.deathT-=dt;
        c.group.scale.multiplyScalar(1-dt*2.2);
        c.group.rotation.x+=dt*2;
        if(c.deathT<=0){scene.remove(c.group);c.gone=true;}
      }
      continue;
    }
    c.t+=dt;
    const toP=player.pos.clone().sub(c.group.position);toP.y=0;
    const d=toP.length();
    if(d<70*PERK.stealth){
      toP.normalize();
      const sp=7.2;
      const nx=c.group.position.x+toP.x*sp*dt,nz=c.group.position.z+toP.z*sp*dt;
      const [cx,cz]=collide(nx,nz);
      c.group.position.x=cx;c.group.position.z=cz;
      c.group.position.y=terrainHeight(cx,cz);
      c.group.rotation.y=Math.atan2(toP.x,toP.z);
      for(const l of c.legs)l.rotation.x=Math.sin(c.t*10+c.legs.indexOf(l))*0.5;
      c.aura.material.opacity=0.35+Math.sin(c.t*6)*0.2;
      if(c.flashT!==undefined&&c.flashT>0){c.flashT-=dt;c.body.material.emissive=new THREE.Color(0xff2d55);c.body.material.emissiveIntensity=0.8;}
      else{c.body.material.emissiveIntensity=0;}
      c.attackCd-=dt;
      if(d<2.2&&c.attackCd<=0){
        c.attackCd=1.2;
        player.hp=clamp(player.hp-12,0,100);
        Sfx.hurt();
        document.getElementById('dmgVignette').style.opacity='0.85';
        setTimeout(()=>{document.getElementById('dmgVignette').style.opacity='0';},220);
        /* knockback */
        player.pos.add(toP.clone().multiplyScalar(-1.6));
      }
    }
  }
  /* cleanup gone */
  for(let i=creatures.length-1;i>=0;i--)if(creatures[i].gone)creatures.splice(i,1);
  /* wave check */
  if(waveActive){
    waveLeft=creatures.filter(c=>!c.dead).length;
    if(waveLeft===0){
      waveActive=false;
      toast('Area clear. Generator stable.');
      completeMission();
    }else{
      setObjective('Destroy the Shades ('+waveLeft+' left)');
    }
  }
}

function updateMissions(dt){
  const m=currentMission();if(!m||dlgActive||cine)return;
  if(m.type==='goto'){
    const d=Math.hypot(player.pos.x-m.target.x,player.pos.z-m.target.z);
    if(d<m.target.r)completeMission();
  }else if(m.type==='collect'){
    world.shards.forEach((s,i)=>{
      if(!s.taken&&!player.shardsTaken[i]&&Math.hypot(player.pos.x-s.x,player.pos.z-s.z)<2.6){
        s.taken=true;player.shardsTaken[i]=true;s.mesh.visible=false;
        Sfx.pickup();player.score+=25;
        say([m.pickupLines[player.shardsTaken.filter(x=>x).length-1]]);
        if(player.shardsTaken.every(x=>x))completeMission();
        else setObjective('Recover signal shards ('+player.shardsTaken.filter(x=>x).length+'/3)');
      }
    });
  }else if(m.type==='talk'){
    /* waiting for E interact */
  }else if(m.type==='upload'){
    const n=nearestInteract();
    if(n&&n.kind==='upload'){
      showPrompt(n.label+' ('+Math.ceil(5-holdE)+'s)');
      if(keys['KeyE']){
        holdE+=dt;
        if(holdE>=5){holdE=0;keys['KeyE']=false;completeMission();}
      }else holdE=0;
    }else{showPrompt('');holdE=0;}
  }else if(m.type==='final'){
    const d=Math.hypot(player.pos.x-m.target.x,player.pos.z-m.target.z);
    if(d<m.target.r)completeMission();
  }else if(m.type==='hunt'){
    const left=8-player.huntKills;
    setObjective(left>0?'Eliminate the Ravager patrols ('+left+'/8 left)':'Patrols cleared');
    if(left<=0)completeMission();
  }else if(m.type==='extr'){
    const d=Math.hypot(player.pos.x-m.target.x,player.pos.z-m.target.z);
    if(d<m.target.r)completeMission();
  }
  /* generic prompt for talk/generator */
  if(m.type!=='upload'){
    const n=nearestInteract();
    showPrompt(n?n.label:'');
  }
}

/* ================= HUD update ================= */
function updateHUD(dt){
  bar('barOx',player.oxygen);bar('barEn',player.energy);bar('barHp',player.hp/player.maxHp*100);
  $('ammoVal').textContent=player.ammo+' / '+WEAPONS[curWeapon].ammoMax;
  $('ammoLbl').textContent=WEAPONS[curWeapon].name;
  $('scoreVal').textContent=player.score;
  $('meters').textContent='M'+(player.mission+1>0?player.mission+1:'-');
  const tgt=missionTarget();
  if(tgt){
    const d=Math.round(Math.hypot(player.pos.x-tgt.x,player.pos.z-tgt.z));
    $('distVal').textContent=d+'m';
  }else $('distVal').textContent='--';
}

/* ================= intro ================= */
const INTRO=[
  'Year 2189',
  'Earth went silent eleven years ago.',
  'Colony Kepler-9 answered every call for forty years...',
  'until 47 days ago.',
  'You are Recon Officer ARIA-7.',
  'Your AI companion unit OM-8 flies beside you.',
  'Find the signal. Save whoever is left.'
];
async function playIntro(){
  introRunning=true;
  const el=$('intro');
  el.style.display='flex';
  Sfx.startMusic();
  for(const line of INTRO){
    if(!introRunning)break;
    el.innerHTML='<div class="introLine">'+line+'</div>';
    Sfx.tone(340,0.4,'sine',0.08);
    await new Promise(r=>setTimeout(r,1500));
  }
  el.style.display='none';
  el.innerHTML='';
  introRunning=false;
  /* v5: airship drop - you are left from the sky, PUBG style */
  player.pos.set(0,210,260);player.vy=-8;player.onGround=false;
  dropMode=true;parachute.visible=true;airship.visible=true;airT=0;
  started=true;
  $('hud').style.display='block';
  banner('AFTER EARTH');
  if(api.loggedIn&&player.mission>=0){
    startMissionRestored();
  }else{
    startMission(0);
  }
}
function startMissionRestored(){
  const m=STORY[player.mission];
  banner('RESUMED: '+m.title);
  setObjective(m.objective);
  say([{who:'OM-8',text:'Welcome back, chief. Picking up exactly where we left off.'}]);
}
$('btnBegin').addEventListener('click',()=>{
  Sfx.init();Sfx.resume();applySound();
  $('boot').style.display='none';
  canvas.requestPointerLock();
  playIntro();
});

/* character select wiring */
const savedChar=localStorage.getItem('ae_char')||'volt';
document.querySelectorAll('.charCard').forEach(el=>{
  if(el.dataset.char===savedChar)el.classList.add('on');
  el.addEventListener('click',()=>{
    document.querySelectorAll('.charCard').forEach(x=>x.classList.remove('on'));
    el.classList.add('on');
    localStorage.setItem('ae_char',el.dataset.char);
    applyChar(el.dataset.char);
    Sfx.ui();
  });
});
applyChar(savedChar);
spawnBots(12);

/* ================= v5: airship drop ================= */
const parachute=new THREE.Group();
{
  const canopy=new THREE.Mesh(new THREE.ConeGeometry(2.2,1.1,12,1,true),new THREE.MeshStandardMaterial({color:0xff5a3c,side:THREE.DoubleSide,roughness:0.7}));
  canopy.position.y=4.6;parachute.add(canopy);
  const lineMat=new THREE.MeshBasicMaterial({color:0xdfe7ff});
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    const line=new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,3.2,4),lineMat);
    line.position.set(Math.cos(a)*1.4,2.6,Math.sin(a)*1.4);
    line.rotation.z=Math.cos(a)*0.42;line.rotation.x=-Math.sin(a)*0.42;
    parachute.add(line);
  }
}
parachute.visible=false;scene.add(parachute);
const airship=new THREE.Group();
{
  const hull=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),new THREE.MeshStandardMaterial({color:0x3a4a66,metalness:0.5,roughness:0.4}));
  hull.scale.set(14,3.2,4.5);airship.add(hull);
  const fin=new THREE.Mesh(new THREE.BoxGeometry(2.4,1.6,0.2),new THREE.MeshStandardMaterial({color:0xff8a3c}));
  fin.position.set(-11,1.6,0);airship.add(fin);
  const cab=new THREE.Mesh(new THREE.BoxGeometry(3,1.2,1.6),new THREE.MeshStandardMaterial({color:0x2a3550,metalness:0.6}));
  cab.position.set(4,-2.2,0);airship.add(cab);
}
airship.visible=false;scene.add(airship);
let dropMode=false,airT=0;let dayT=0.34;
function updateAirship(dt){
  if(!airship.visible)return;
  airT+=dt;
  if(airT<7){airship.position.set(-60+airT*14,268+Math.sin(airT)*2,250);airship.rotation.y=-Math.PI/2;}
  else if(airT<22){airship.position.x+=dt*10;airship.position.z-=dt*6;}
  else airship.visible=false;
}

/* ================= v5: drivable hover buggies ================= */
function makeVehicle(color){
  const g=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial({color:color||0x2f9e6e,metalness:0.55,roughness:0.35});
  const body=new THREE.Mesh(new THREE.BoxGeometry(2.1,0.7,3.6),mat);body.position.y=0.9;g.add(body);
  const cab=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.55,1.6),new THREE.MeshStandardMaterial({color:0x9fd8ff,metalness:0.4,roughness:0.1,transparent:true,opacity:0.85}));
  cab.position.set(0,1.5,-0.3);g.add(cab);
  for(const off of [[-1.05,1.25],[1.05,1.25],[-1.05,-1.25],[1.05,-1.25]]){
    const w=new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.42,0.3,12),new THREE.MeshStandardMaterial({color:0x14161f,roughness:0.85}));
    w.rotation.z=Math.PI/2;w.position.set(off[0],0.42,off[1]);g.add(w);
  }
  const lampMat=new THREE.MeshBasicMaterial({color:0xfff3b0});
  const l1=new THREE.Mesh(new THREE.SphereGeometry(0.09,8,6),lampMat);l1.position.set(0.7,0.9,1.82);g.add(l1);
  const l2=l1.clone();l2.position.x=-0.7;g.add(l2);
  const sh=new THREE.Mesh(new THREE.CircleGeometry(2.2,16),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.3,depthWrite:false}));
  sh.rotation.x=-Math.PI/2;sh.position.y=0.03;g.add(sh);
  g.traverse(o=>{if(o.isMesh&&o.material&&o.material.transparent!==true)o.castShadow=true;});
  return {group:g,speed:0};
}
const vehicles=[];
{
  const spots=[[30,250,0],[-25,150,Math.PI/2],[80,-40,Math.PI],[-70,-150,-Math.PI/2],[40,60,0]];
  for(const sp of spots){
    const v=makeVehicle(0x2f9e6e);
    v.group.position.set(sp[0],terrainHeight(sp[0],sp[1]),sp[1]);
    v.group.rotation.y=sp[2];
    scene.add(v.group);vehicles.push(v);
  }
}
let inVehicle=null;
function toggleVehicle(){
  if(inVehicle){inVehicle.speed=0;inVehicle=null;banner('Exited vehicle');Sfx.ui();return;}
  let best=null,bd=6;
  for(const v of vehicles){const d=v.group.position.distanceTo(player.pos);if(d<bd){bd=d;best=v;}}
  if(best){inVehicle=best;banner('VEHICLE: W/S drive, A/D turn, F exit');Sfx.ui();}
  else banner('No vehicle nearby - walk to a green buggy');
}

/* ================= v5: weapon system ================= */
const WEAPONS={
  pistol:{name:'PLASMA PISTOL',dmg:1,rate:0.32,color:0x9ff3ff,ammoMax:12,regen:1.4},
  laser:{name:'LASER RIFLE',dmg:1.2,rate:0.14,color:0x59ff8a,ammoMax:30,regen:0.5},
  rail:{name:'RAILGUN',dmg:4,rate:1.1,color:0xc06bff,ammoMax:6,regen:2.2}
};
let curWeapon='pistol';
function selectWeapon(w){
  if(!WEAPONS[w]||w===curWeapon)return;
  curWeapon=w;player.ammo=WEAPONS[w].ammoMax;player.ammoT=0;
  banner(WEAPONS[w].name+' selected');Sfx.ui();
}

/* ================= v5: build mode ================= */
const buildables=[];let buildMode=false;
const buildWallMat=new THREE.MeshStandardMaterial({color:0x8a6a3c,roughness:0.85});
const buildMetalMat=new THREE.MeshStandardMaterial({color:0x5a6472,metalness:0.6,roughness:0.4});
const buildFireMat=new THREE.MeshBasicMaterial({color:0xff8a3c});
function toggleBuild(){
  buildMode=!buildMode;
  banner(buildMode?'BUILD MODE: click to place (2 = campfire, B exit)':'Build mode off');
  Sfx.ui();
}
function placeBuild(){
  const fx=-Math.sin(camYaw),fz=-Math.cos(camYaw);
  const px=player.pos.x+fx*4.5,pz=player.pos.z+fz*4.5;
  if(keys['Digit2']){
    const fire=new THREE.Group();
    const base=new THREE.Mesh(new THREE.CylinderGeometry(0.8,0.9,0.25,10),buildMetalMat);base.position.y=0.12;fire.add(base);
    const flame=new THREE.Mesh(new THREE.ConeGeometry(0.45,1.1,8),buildFireMat);flame.position.y=0.75;fire.add(flame);
    const light=new THREE.PointLight(0xff9a4d,1.4,14);light.position.y=1.4;fire.add(light);
    fire.position.set(px,terrainHeight(px,pz),pz);scene.add(fire);
    buildables.push({kind:'campfire',mesh:fire,flame});
    feedMsg('Campfire placed');
  }else{
    const wall=new THREE.Mesh(new THREE.BoxGeometry(3.2,2.2,0.35),buildWallMat);
    wall.position.set(px,terrainHeight(px,pz)+1.1,pz);
    wall.rotation.y=camYaw+Math.PI;
    scene.add(wall);
    const a=Math.abs(Math.sin(wall.rotation.y));
    world.colliders.push({x:px,z:pz,hw:a>0.7?0.35:1.6,hd:a>0.7?1.6:0.35});
    buildables.push({kind:'wall',mesh:wall});
    feedMsg('Wall placed');
  }
  Sfx.ui();
}
function updateBuildables(t){
  for(const b of buildables)if(b.flame)b.flame.scale.y=1+Math.sin(t*9+b.mesh.position.x)*0.15;
}

/* ================= v5: dost (friendly survivor) ================= */
const dost=makeSurvivor(0xffd166);
dost.group.position.set(6,terrainHeight(6,250),250);
scene.add(dost.group);
let dostFriend=false,dostT=0;
function updateDost(dt,t){
  dostT+=dt;
  const dx=player.pos.x-dost.group.position.x,dz=player.pos.z-dost.group.position.z;
  const d=Math.hypot(dx,dz);
  if(dostFriend&&d>4){
    const vx=dx/d*4.4,vz=dz/d*4.4;
    dost.group.position.x+=vx*dt;dost.group.position.z+=vz*dt;
    dost.group.position.y=terrainHeight(dost.group.position.x,dost.group.position.z);
    dost.group.rotation.y=Math.atan2(-vx,-vz)+Math.PI;
    dost.walkT=(dost.walkT||0)+dt*8;dost.setWalk(t*6+dost.walkT,1.0);
  }else if(!dostFriend)dost.setWalk(t*1.2,0.12);
  if(d<3.5&&!dostFriend){
    const p=$('prompt');p.textContent='Press E: RAVI se dosti karo';p.style.display='block';
    if(keys['KeyE']){
      keys['KeyE']=false;dostFriend=true;
      say([
        {who:'RAVI',text:'Bhai! Tum bhi zinda ho? Mujhe laga main akela hoon.'},
        {who:'RAVI',text:'Main tumhare saath chalta hoon. Ravager ek taraf, hum do taraf. Survive karte hain!'}
      ]);
      feedMsg('RAVI ab tumhara dost hai - woh follow karega');
    }
  }
}

/* ================= v5: suit tint customization ================= */
const TINTS=[['#27c9ff',0x27c9ff],['#ff5a3c',0xff5a3c],['#51e07a',0x51e07a],['#ffd166',0xffd166],['#c06bff',0xc06bff],['#ff4d6e',0xff4d6e],['#eaf4ff',0xeaf4ff],['#14161f',0x14161f]];
{
  const tr=document.getElementById('tintRow');
  if(tr){
    const cur=parseInt(localStorage.getItem('ae_tint')||'0',10);
    TINTS.forEach(pair=>{
      const d=document.createElement('div');
      d.className='tint'+(cur===pair[1]?' on':'');
      d.style.background=pair[0];
      d.addEventListener('click',()=>{
        localStorage.setItem('ae_tint',String(pair[1]));
        document.querySelectorAll('.tint').forEach(x=>x.classList.remove('on'));
        d.classList.add('on');
        bodyRig.setSuit({suit:pair[1]});Sfx.ui();
      });
      tr.appendChild(d);
    });
  }
}

/* ================= loop ================= */
/* v6: dynamic weather (rain + lightning) and impact bursts */
const glowTex=new THREE.CanvasTexture((()=>{const c=document.createElement('canvas');c.width=c.height=64;const g2=c.getContext('2d');const rg=g2.createRadialGradient(32,32,0,32,32,32);rg.addColorStop(0,'rgba(255,255,255,1)');rg.addColorStop(0.35,'rgba(255,255,255,0.55)');rg.addColorStop(1,'rgba(255,255,255,0)');g2.fillStyle=rg;g2.fillRect(0,0,64,64);return c;})());
const bursts=[];
function burst(p,color,n,speed,life,size){
  for(let i=0;i<n;i++){
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color,transparent:true,opacity:0.95,blending:THREE.AdditiveBlending,depthWrite:false}));
    s.scale.setScalar(size*(0.6+Math.random()));
    s.position.copy(p);
    s.userData.v=new THREE.Vector3((Math.random()-0.5)*speed,Math.random()*speed*0.8,(Math.random()-0.5)*speed);
    s.userData.life=life*(0.6+Math.random()*0.6);s.userData.max=s.userData.life;
    scene.add(s);bursts.push(s);
  }
}
function updateBursts(dt){
  for(let i=bursts.length-1;i>=0;i--){
    const s=bursts[i];s.userData.life-=dt;
    if(s.userData.life<=0){scene.remove(s);s.material.dispose();bursts.splice(i,1);continue;}
    s.position.addScaledVector(s.userData.v,dt);
    s.userData.v.y-=9*dt;
    s.material.opacity=0.95*(s.userData.life/s.userData.max);
  }
}
let rainOn=false,rainI=0,weatherT=14+Math.random()*18,lightT=6+Math.random()*10,flashT=0;
const RAIN_N=1300;
const rainPos=new Float32Array(RAIN_N*3),rainSpd=new Float32Array(RAIN_N);
const rainGeo=new THREE.BufferGeometry();
rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
const rainMat=new THREE.PointsMaterial({color:0xaad4ff,size:0.5,transparent:true,opacity:0,depthWrite:false});
const rain=new THREE.Points(rainGeo,rainMat);rain.frustumCulled=false;rain.visible=false;scene.add(rain);
function seedRain(i,fresh){
  rainPos[i*3]=player.pos.x+(Math.random()-0.5)*180;
  rainPos[i*3+2]=player.pos.z+(Math.random()-0.5)*180;
  rainPos[i*3+1]=player.pos.y+(fresh?Math.random()*80:50+Math.random()*40);
  rainSpd[i]=30+Math.random()*22;
}
const boltEl=document.createElement('div');
boltEl.style.cssText='position:fixed;inset:0;background:#dfe8ff;opacity:0;pointer-events:none;transition:opacity .09s;z-index:6';
document.body.appendChild(boltEl);
function updateWeatherFX(dt){
  weatherT-=dt;
  if(weatherT<=0){rainOn=!rainOn;weatherT=rainOn?(20+Math.random()*20):(26+Math.random()*36);}
  rainI=lerp(rainI,rainOn?1:0,dt*0.6);
  rain.visible=rainI>0.03;
  if(rain.visible){
    rainMat.opacity=0.5*rainI;
    for(let i=0;i<RAIN_N;i++){
      rainPos[i*3+1]-=rainSpd[i]*dt;
      if(rainPos[i*3+1]<terrainHeight(rainPos[i*3],rainPos[i*3+2])+0.4||Math.abs(rainPos[i*3]-player.pos.x)>95||Math.abs(rainPos[i*3+2]-player.pos.z)>95)seedRain(i,false);
    }
    rainGeo.attributes.position.needsUpdate=true;
    lightT-=dt;
    if(lightT<=0){
      lightT=5+Math.random()*9;flashT=0.16;
      boltEl.style.opacity=0.5;Sfx.tone(52,0.8,'sawtooth',0.09);
    }
  }
  if(flashT>0){flashT-=dt;if(flashT<=0)boltEl.style.opacity=0;}
  if(world.sun)world.sun.intensity=lerp(world.sun.intensity,rainOn?0.5:1.08,dt*0.4);
}
function tick(){
  requestAnimationFrame(tick);
  const dt=Math.min(clock.getDelta(),0.05);
  const t=clock.elapsedTime;
  if(started&&!paused&&!dead&&!ended){
    if(!cine&&!introRunning){
      updatePlayer(dt);
      updateMissions(dt);
    }
    updateCreatures(dt,t);
    updateBots(dt);
    updateAirship(dt);
    updateDost(dt,t);
    updateBuildables(t);
    updateNPCs(dt,t);
    updateWorldFX(dt,t);
    dayT=(dayT+dt/480)%1;world.setDaylight(dayT);
    updateWeatherFX(dt);updateBursts(dt);
    if(world.sun){const su=world.sun;su.position.set(player.pos.x-160,player.pos.y+130,player.pos.z+80);su.target.position.copy(player.pos);}
    updateHUD(dt);
    dlgTimer-=dt;
    if(dlgActive&&dlgTimer<=0)nextLine(dlgDone);
    autosaveT+=dt;
    if(autosaveT>12){autosaveT=0;saveGame();}
    mmT+=dt;if(mmT>0.1){mmT=0;drawMinimap();}
    if(player.hp<=0)die();
  }
  updateCamera(dt);
  renderer.render(scene,camera);
}
renderLeaderboard();
drawMinimap();
tick();
