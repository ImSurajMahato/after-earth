import * as THREE from '../lib/three.module.js';
import {glowTexture} from './util.js';

/* smooth rounded humanoid (capsule torso, sphere head) - realistic look, still cheap */
export function makeHumanoid(opt={}){
  const suit=opt.suit??0x27c9ff, dark=opt.dark??0x141a30, visor=opt.visor??0x9ff3ff;
  const g=new THREE.Group();
  const matSuit=new THREE.MeshStandardMaterial({color:suit,roughness:0.42,metalness:0.38});
  const matDark=new THREE.MeshStandardMaterial({color:dark,roughness:0.55,metalness:0.32});
  const matVisor=new THREE.MeshBasicMaterial({color:visor});
  const matGlow=new THREE.MeshBasicMaterial({color:visor,transparent:true,opacity:0.95});

  const pelvis=new THREE.Mesh(new THREE.SphereGeometry(0.24,14,10),matDark);
  pelvis.scale.set(1.15,0.8,0.95);pelvis.position.y=1.02;g.add(pelvis);
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(0.30,0.42,6,14),matSuit);
  torso.scale.set(1.12,1,0.8);torso.position.y=1.56;g.add(torso);
  const chestGlow=new THREE.Mesh(new THREE.CapsuleGeometry(0.05,0.09,4,8),matGlow);
  chestGlow.position.set(0,1.68,0.26);g.add(chestGlow);
  const pack=new THREE.Mesh(new THREE.CapsuleGeometry(0.15,0.26,4,10),matDark);
  pack.position.set(0,1.56,-0.27);g.add(pack);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.095,0.12,10),matDark);
  neck.position.y=1.94;g.add(neck);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.195,18,14),matSuit);
  head.scale.set(1,1.08,1.04);head.position.y=2.15;g.add(head);
  const visorM=new THREE.Mesh(new THREE.SphereGeometry(0.175,16,12),matVisor);
  visorM.scale.set(0.92,0.5,0.62);visorM.position.set(0,2.17,0.09);g.add(visorM);
  const padL=new THREE.Mesh(new THREE.SphereGeometry(0.13,10,8),matDark);padL.position.set(-0.37,1.83,0);g.add(padL);
  const padR=new THREE.Mesh(new THREE.SphereGeometry(0.13,10,8),matDark);padR.position.set(0.37,1.83,0);g.add(padR);

  function limb(rad,len,mat,px,py){
    const pivot=new THREE.Group();pivot.position.set(px,py,0);
    const m=new THREE.Mesh(new THREE.CapsuleGeometry(rad,len,4,10),mat);m.position.y=-len/2;pivot.add(m);
    g.add(pivot);return pivot;
  }
  const armL=limb(0.082,0.30,matSuit,-0.44,1.80);
  const armR=limb(0.082,0.30,matSuit,0.44,1.80);
  const foreL=limb(0.068,0.26,matDark,-0.44,0);foreL.position.y=-0.30;armL.add(foreL);
  const foreR=limb(0.068,0.26,matDark,0.44,0);foreR.position.y=-0.30;armR.add(foreR);
  const legL=limb(0.10,0.32,matDark,-0.15,1.02);
  const legR=limb(0.10,0.32,matDark,0.15,1.02);
  const shinL=limb(0.084,0.30,matSuit,-0.15,0);shinL.position.y=-0.32;legL.add(shinL);
  const shinR=limb(0.084,0.30,matSuit,0.15,0);shinR.position.y=-0.32;legR.add(shinR);
  const bootL=new THREE.Mesh(new THREE.CapsuleGeometry(0.092,0.14,4,8),matDark);bootL.position.set(-0.15,0.10,0.05);g.add(bootL);
  const bootR=new THREE.Mesh(new THREE.CapsuleGeometry(0.092,0.14,4,8),matDark);bootR.position.set(0.15,0.10,0.05);g.add(bootR);

  /* plasma pistol in right hand */
  const gun=new THREE.Group();
  const gb=new THREE.Mesh(new THREE.CapsuleGeometry(0.055,0.16,4,10),new THREE.MeshStandardMaterial({color:0x2a3050,metalness:0.75,roughness:0.25}));
  gb.rotation.x=Math.PI/2;gun.add(gb);
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(0.038,0.038,0.3,10),new THREE.MeshStandardMaterial({color:0x4a5578,metalness:0.85,roughness:0.18}));
  barrel.rotation.x=Math.PI/2;barrel.position.z=0.28;gun.add(barrel);
  const tip=new THREE.Mesh(new THREE.SphereGeometry(0.055,8,6),new THREE.MeshBasicMaterial({color:0x7df3ff}));
  tip.position.z=0.44;gun.add(tip);
  gun.position.set(0,-0.42,0.14);foreR.add(gun);

  /* v4 optional character features (hidden by default; setSuit toggles) */
  const skinMat=new THREE.MeshStandardMaterial({color:0xf2c39b,roughness:0.6});
  const hairMat=new THREE.MeshStandardMaterial({color:0x16130f,roughness:0.8});
  const capeMat=new THREE.MeshStandardMaterial({color:0xa31f2b,roughness:0.65});
  const headSkin=new THREE.Mesh(new THREE.SphereGeometry(0.195,18,14),skinMat);
  headSkin.scale.set(1,1.08,1.04);headSkin.position.y=2.15;headSkin.visible=false;g.add(headSkin);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(0.208,14,10),hairMat);
  hair.scale.set(0.98,0.7,0.98);hair.position.y=2.27;hair.visible=false;g.add(hair);
  const cape=new THREE.Mesh(new THREE.BoxGeometry(0.66,0.8,0.035),capeMat);
  cape.position.set(0,1.5,-0.33);cape.rotation.x=0.07;cape.visible=false;g.add(cape);
  const shield=new THREE.Group();
  const sd1=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,0.04,24),new THREE.MeshStandardMaterial({color:0x1b3a6b,metalness:0.5,roughness:0.4}));
  sd1.rotation.x=Math.PI/2;
  const sd2=new THREE.Mesh(new THREE.TorusGeometry(0.3,0.038,8,28),new THREE.MeshBasicMaterial({color:0xd23b3b}));
  const sd3=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,0.055,16),new THREE.MeshStandardMaterial({color:0xdfe7ff,metalness:0.6,roughness:0.3}));
  sd3.rotation.x=Math.PI/2;sd3.position.z=0.03;
  shield.add(sd1);shield.add(sd2);shield.add(sd3);
  shield.position.set(-0.5,1.42,0.14);shield.rotation.y=Math.PI/2;shield.visible=false;g.add(shield);
  const facePlate=new THREE.Mesh(new THREE.SphereGeometry(0.16,14,10),new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.35}));
  facePlate.scale.set(0.95,0.82,0.55);facePlate.position.set(0,2.13,0.085);facePlate.visible=false;g.add(facePlate);
  const nose=new THREE.Mesh(new THREE.SphereGeometry(0.034,8,6),new THREE.MeshBasicMaterial({color:0xd23b3b}));
  nose.position.set(0,2.17,0.215);nose.visible=false;g.add(nose);
  const bell=new THREE.Mesh(new THREE.SphereGeometry(0.058,10,8),new THREE.MeshStandardMaterial({color:0xf5c542,metalness:0.85,roughness:0.2}));
  bell.position.set(0,1.86,0.23);bell.visible=false;g.add(bell);
  const glMat=new THREE.MeshStandardMaterial({color:0x14100c,roughness:0.3});
  const gl1=new THREE.Mesh(new THREE.TorusGeometry(0.055,0.013,6,16),glMat);gl1.position.set(-0.078,2.16,0.17);
  const gl2=gl1.clone();gl2.position.x=0.078;
  const glB=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.014,0.014),glMat);glB.position.set(0,2.16,0.185);
  const gls=new THREE.Group();gls.add(gl1);gls.add(gl2);gls.add(glB);gls.visible=false;g.add(gls);
  const eyeMat=new THREE.MeshBasicMaterial({color:0x14100c});
  const eL=new THREE.Mesh(new THREE.SphereGeometry(0.022,8,6),eyeMat);eL.position.set(-0.07,2.18,0.165);
  const eR=eL.clone();eR.position.x=0.07;
  const eyes=new THREE.Group();eyes.add(eL);eyes.add(eR);eyes.visible=false;g.add(eyes);
  const belly=new THREE.Mesh(new THREE.SphereGeometry(0.36,14,10),matSuit);
  belly.scale.set(1,0.6,0.82);belly.position.y=1.4;belly.visible=false;g.add(belly);
  /* blob shadow */
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(0.55,16),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.35,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=0.03;g.add(shadow);

  const rig={group:g,armL,armR,foreL,foreR,legL,legR,shinL,shinR,torso,head,gun,walkT:0};
  rig.setWalk=function(t,speedF=1){
    const s=Math.sin(t*2)*Math.min(1,speedF);
    legL.rotation.x=s*0.62;legR.rotation.x=-s*0.62;
    shinL.rotation.x=Math.max(0,-s)*0.7;shinR.rotation.x=Math.max(0,s)*0.7;
    if(!rig.aiming){armL.rotation.x=-s*0.5;armR.rotation.x=s*0.5;}
    torso.position.y=1.56+Math.abs(Math.cos(t*2))*0.05*speedF;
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
  rig.setSuit=function(c){
    if(c.suit!==undefined)matSuit.color.setHex(c.suit);
    if(c.dark!==undefined)matDark.color.setHex(c.dark);
    if(c.visor!==undefined){matVisor.color.setHex(c.visor);matGlow.color.setHex(c.visor);}
    if(c.robot){
      head.visible=false;visorM.visible=false;headSkin.visible=false;hair.visible=false;
      facePlate.visible=true;nose.visible=true;bell.visible=true;eyes.visible=true;
      gls.visible=!!c.glasses;
    }else{
      facePlate.visible=false;nose.visible=false;bell.visible=false;
      if(c.skin!==undefined){
        skinMat.color.setHex(c.skin);
        head.visible=false;visorM.visible=false;headSkin.visible=true;eyes.visible=true;
      }else{
        head.visible=true;visorM.visible=true;headSkin.visible=false;eyes.visible=false;
      }
      hair.visible=!!c.hair;if(c.hair)hairMat.color.setHex(c.hair);
      gls.visible=!!c.glasses;
    }
    cape.visible=!!c.cape;if(c.cape)capeMat.color.setHex(c.cape);
    shield.visible=!!c.shield;
    belly.visible=!!c.belly;
    if(c.belly){torso.scale.set(1.38,1,1.04);}else{torso.scale.set(1.12,1,0.8);}
    g.scale.setScalar(c.scale||1);
  };
  return rig;
}

/* Ravager patrol bot: mercenary machine with red optics */
export function makeBot(){
  const rig=makeHumanoid({suit:0x5c1522,dark:0x190708,visor:0xff2d55});
  const eye=new THREE.Mesh(new THREE.SphereGeometry(0.05,8,6),new THREE.MeshBasicMaterial({color:0xff2d55}));
  eye.position.set(0,1.68,0.27);rig.group.add(eye);
  const bc=new THREE.Mesh(new THREE.CapsuleGeometry(0.028,0.12,4,6),new THREE.MeshBasicMaterial({color:0xff2d55}));
  bc.position.set(0.37,2.02,0);rig.group.add(bc);
  rig.hp=3;
  return rig;
}

/* first-person arms + gun attached to camera */
export function makeFPPArms(){
  const g=new THREE.Group();
  const matSuit=new THREE.MeshStandardMaterial({color:0x27c9ff,roughness:0.6,metalness:0.25});
  const matDark=new THREE.MeshStandardMaterial({color:0x141a30,roughness:0.7});
  const armR=new THREE.Mesh(new THREE.CapsuleGeometry(0.045,0.36,4,8),matSuit);
  armR.rotation.x=Math.PI/2;armR.position.set(0.26,-0.26,-0.3);armR.rotation.y=-0.12;g.add(armR);
  const handR=new THREE.Mesh(new THREE.SphereGeometry(0.055,10,8),matDark);
  handR.position.set(0.2,-0.26,-0.5);g.add(handR);
  const armL=new THREE.Mesh(new THREE.CapsuleGeometry(0.045,0.3,4,8),matSuit);
  armL.rotation.x=Math.PI/2;armL.position.set(-0.14,-0.3,-0.44);armL.rotation.set(0.35,-0.5,0);g.add(armL);
  const handL=new THREE.Mesh(new THREE.SphereGeometry(0.05,10,8),matDark);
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
