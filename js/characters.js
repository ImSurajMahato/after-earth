import * as THREE from '../lib/three.module.js';
import {glowTexture} from './util.js';

/* low-poly articulated humanoid, procedural walk cycle */
export function makeHumanoid(opt={}){
  const suit=opt.suit??0x27c9ff, dark=opt.dark??0x141a30, visor=opt.visor??0x9ff3ff;
  const g=new THREE.Group();
  const matSuit=new THREE.MeshStandardMaterial({color:suit,roughness:0.6,metalness:0.25});
  const matDark=new THREE.MeshStandardMaterial({color:dark,roughness:0.7,metalness:0.2});
  const matVisor=new THREE.MeshBasicMaterial({color:visor});

  const pelvis=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.3,0.32),matDark);pelvis.position.y=1.02;g.add(pelvis);
  const torso=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.66,0.36),matSuit);torso.position.y=1.52;g.add(torso);
  const chestGlow=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.08,0.05),matVisor);chestGlow.position.set(0,1.62,0.19);g.add(chestGlow);
  const neck=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.12,0.16),matDark);neck.position.y=1.92;g.add(neck);
  const head=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.34,0.34),matSuit);head.position.y=2.12;g.add(head);
  const visorM=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.12,0.03),matVisor);visorM.position.set(0,2.14,0.18);g.add(visorM);

  function limb(w,h,d,mat,px,py){
    const pivot=new THREE.Group();pivot.position.set(px,py,0);
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.y=-h/2;pivot.add(m);
    g.add(pivot);return pivot;
  }
  const armL=limb(0.17,0.44,0.17,matSuit,-0.42,1.78);
  const armR=limb(0.17,0.44,0.17,matSuit,0.42,1.78);
  const foreL=limb(0.14,0.4,0.14,matDark,-0.42,0);foreL.position.y=-0.44;armL.add(foreL);
  const foreR=limb(0.14,0.4,0.14,matDark,0.42,0);foreR.position.y=-0.44;armR.add(foreR);
  const legL=limb(0.2,0.5,0.22,matDark,-0.16,1.02);
  const legR=limb(0.2,0.5,0.22,matDark,0.16,1.02);
  const shinL=limb(0.17,0.48,0.18,matSuit,-0.16,0);shinL.position.y=-0.5;legL.add(shinL);
  const shinR=limb(0.17,0.48,0.18,matSuit,0.16,0);shinR.position.y=-0.5;legR.add(shinR);

  /* plasma pistol in right hand */
  const gun=new THREE.Group();
  const gb=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.14,0.46),new THREE.MeshStandardMaterial({color:0x2a3050,metalness:0.7,roughness:0.3}));
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.3,8),new THREE.MeshStandardMaterial({color:0x4a5578,metalness:0.8,roughness:0.2}));
  barrel.rotation.x=Math.PI/2;barrel.position.z=0.3;gun.add(gb,barrel);
  const tip=new THREE.Mesh(new THREE.SphereGeometry(0.06,8,6),new THREE.MeshBasicMaterial({color:0x7df3ff}));
  tip.position.z=0.46;gun.add(tip);
  gun.position.set(0,-0.4,0.12);foreR.add(gun);

  /* blob shadow */
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(0.55,16),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.35,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=0.03;g.add(shadow);

  const rig={group:g,armL,armR,foreL,foreR,legL,legR,shinL,shinR,torso,head,gun,walkT:0};
  rig.setWalk=function(t,speedF=1){
    const s=Math.sin(t*2)*Math.min(1,speedF);
    legL.rotation.x=s*0.62;legR.rotation.x=-s*0.62;
    shinL.rotation.x=Math.max(0,-s)*0.7;shinR.rotation.x=Math.max(0,s)*0.7;
    if(!rig.aiming){armL.rotation.x=-s*0.5;armR.rotation.x=s*0.5;}
    torso.position.y=1.52+Math.abs(Math.cos(t*2))*0.05*speedF;
    head.rotation.y=Math.sin(t*0.7)*0.12;
  };
  rig.setAim=function(on){rig.aiming=on;};
  rig.aimPose=function(){
    armR.rotation.x=-1.35;armR.rotation.z=-0.15;
    foreR.rotation.x=-0.25;
    armL.rotation.x=-1.1;armL.rotation.z=0.5;foreL.rotation.x=-0.7;
  };
  rig.clearPose=function(){
    armR.rotation.set(0,0,0);foreR.rotation.set(0,0,0);
    armL.rotation.set(0,0,0);foreL.rotation.set(0,0,0);
  };
  return rig;
}

/* first-person arms + gun attached to camera */
export function makeFPPArms(){
  const g=new THREE.Group();
  const matSuit=new THREE.MeshStandardMaterial({color:0x27c9ff,roughness:0.6,metalness:0.25});
  const matDark=new THREE.MeshStandardMaterial({color:0x141a30,roughness:0.7});
  const armR=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.09,0.46),matSuit);
  armR.position.set(0.26,-0.26,-0.3);armR.rotation.y=-0.12;g.add(armR);
  const handR=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.1,0.12),matDark);
  handR.position.set(0.2,-0.26,-0.5);g.add(handR);
  const armL=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.09,0.4),matSuit);
  armL.position.set(-0.14,-0.3,-0.44);armL.rotation.set(0.35,-0.5,0);g.add(armL);
  const handL=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.09,0.1),matDark);
  handL.position.set(-0.06,-0.27,-0.56);g.add(handL);
  const gun=new THREE.Group();
  const gb=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.13,0.42),new THREE.MeshStandardMaterial({color:0x2a3050,metalness:0.7,roughness:0.3}));
  gun.add(gb);
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,0.34,8),new THREE.MeshStandardMaterial({color:0x4a5578,metalness:0.8,roughness:0.2}));
  barrel.rotation.x=Math.PI/2;barrel.position.z=0.34;gun.add(barrel);
  const tip=new THREE.Mesh(new THREE.SphereGeometry(0.05,8,6),new THREE.MeshBasicMaterial({color:0x7df3ff}));
  tip.position.z=0.52;gun.add(tip);
  gun.position.set(0.2,-0.24,-0.66);g.add(gun);
  const flash=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(180,240,255,1)',64),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  flash.scale.set(0.9,0.9,1);flash.position.set(0.2,-0.22,-0.92);flash.visible=false;g.add(flash);
  const flashLight=new THREE.PointLight(0x9fe8ff,0,8);flashLight.position.set(0.2,-0.2,-0.9);g.add(flashLight);
  return {group:g,gun,flash,flashLight,armR,armL};
}

/* OM-8: floating robot sidekick (original character, mascot vibe) */
export function makeOM8(){
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.SphereGeometry(0.42,20,14),new THREE.MeshStandardMaterial({color:0xdfe7ff,metalness:0.75,roughness:0.25}));
  g.add(body);
  const eye=new THREE.Mesh(new THREE.CircleGeometry(0.2,20),new THREE.MeshBasicMaterial({color:0x29d7ff}));
  eye.position.set(0,0.03,0.38);g.add(eye);
  const eyeGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(41,215,255,1)',64),transparent:true,depthWrite:false}));
  eyeGlow.scale.set(1.4,1.4,1);eyeGlow.position.z=0.42;g.add(eyeGlow);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(0.55,0.035,8,32),new THREE.MeshBasicMaterial({color:0x29d7ff}));
  ring.rotation.x=Math.PI/2;g.add(ring);
  const antenna=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,0.3,6),new THREE.MeshBasicMaterial({color:0xff4d94}));
  antenna.position.set(0.25,0.44,0);antenna.rotation.z=-0.4;g.add(antenna);
  const tipGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(255,77,148,1)',32),transparent:true,depthWrite:false}));
  tipGlow.scale.set(0.7,0.7,1);tipGlow.position.set(0.32,0.6,0);g.add(tipGlow);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(0.4,16),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.25,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=0.03;g.add(shadow);
  return {group:g,ring,eyeGlow,bobT:0};
}

/* hostile creature: "the Shade" */
export function makeCreature(){
  const g=new THREE.Group();
  const matBody=new THREE.MeshStandardMaterial({color:0x1c0f24,roughness:0.85});
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),matBody);
  body.scale.set(1.2,0.85,1.7);body.position.y=1.15;g.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.5,12,8),matBody);
  head.position.set(0,1.5,1.5);g.add(head);
  const eyeMat=new THREE.MeshBasicMaterial({color:0xff2d55});
  const e1=new THREE.Mesh(new THREE.SphereGeometry(0.09,8,6),eyeMat);e1.position.set(-0.2,1.6,1.9);g.add(e1);
  const e2=e1.clone();e2.position.x=0.2;g.add(e2);
  const eyes=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(255,45,85,1)',64),transparent:true,depthWrite:false}));
  eyes.scale.set(2.2,2.2,1);eyes.position.set(0,1.6,2.0);g.add(eyes);
  for(let i=0;i<5;i++){
    const spike=new THREE.Mesh(new THREE.ConeGeometry(0.12,0.55,5),matBody);
    spike.position.set((i%2?0.4:-0.4),1.75+(i>2?0.25:0),0.8-i*0.35);
    spike.rotation.x=-0.4;g.add(spike);
  }
  const legs=[];
  for(let i=0;i<4;i++){
    const leg=new THREE.Mesh(new THREE.BoxGeometry(0.18,1.0,0.18),matBody);
    const px=i%2?0.55:-0.55,pz=i<2?0.8:-0.7;
    leg.position.set(px,0.55,pz);g.add(leg);legs.push(leg);
  }
  const aura=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(180,60,255,0.9)',64),transparent:true,opacity:0.5,depthWrite:false,blending:THREE.AdditiveBlending}));
  aura.scale.set(4,4,1);aura.position.y=1.2;g.add(aura);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(1.1,16),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.35,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=0.03;g.add(shadow);
  return {group:g,legs,eyes,aura,body,hp:3,dead:false,t:Math.random()*10,attackCd:0};
}

/* wandering survivors */
export function makeSurvivor(suit){
  const rig=makeHumanoid({suit,dark:0x1c2038,visor:0xffe9b0});
  rig.group.scale.setScalar(0.98);
  return rig;
}
export function makeDrLin(){
  const rig=makeHumanoid({suit:0xe8ecff,dark:0x30364f,visor:0xffd166});
  rig.group.scale.setScalar(0.95);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(0.9,0.05,8,32),new THREE.MeshBasicMaterial({color:0xffd166}));
  ring.rotation.x=Math.PI/2;ring.position.y=0.06;rig.group.add(ring);
  const marker=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(255,209,102,1)',64),transparent:true,depthWrite:false}));
  marker.scale.set(2.2,2.2,1);marker.position.y=2.9;rig.group.add(marker);
  rig.marker=marker;
  return rig;
}
