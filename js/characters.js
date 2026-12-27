import * as THREE from '../lib/three.module.js';
import {glowTexture} from './util.js';

/* v7 REALISTIC SOLDIER: human proportions, face with eyes/nose/mouth, hair,
   tactical jacket + armor plates + glowing back core. Same rig API as before,
   plus rig.flail(t) panic animation for the airship freefall. */
export function makeHumanoid(opt={}){
  const suit=opt.suit??0x27c9ff, dark=opt.dark??0x141a30, visor=opt.visor??0x9ff3ff;
  const g=new THREE.Group();
  const matSuit=new THREE.MeshStandardMaterial({color:suit,roughness:0.78,metalness:0.06});   /* jacket fabric */
  const matDark=new THREE.MeshStandardMaterial({color:dark,roughness:0.6,metalness:0.15});    /* pants/gear */
  const matArmor=new THREE.MeshStandardMaterial({color:0x2e3540,roughness:0.32,metalness:0.72});/* plates */
  const matVisor=new THREE.MeshBasicMaterial({color:visor});
  const matGlow=new THREE.MeshBasicMaterial({color:visor,transparent:true,opacity:0.95});
  const skinMat=new THREE.MeshStandardMaterial({color:0xd9a184,roughness:0.62});
  const hairMat=new THREE.MeshStandardMaterial({color:0x1a1410,roughness:0.88});
  const eyeW=new THREE.MeshBasicMaterial({color:0xf4f1ea});
  const eyeD=new THREE.MeshBasicMaterial({color:0x241a12});

  /* ---- legs ---- */
  function legSide(sx){
    const hip=new THREE.Group();hip.position.set(sx*0.155,1.04,0);g.add(hip);
    const thigh=new THREE.Mesh(new THREE.CapsuleGeometry(0.095,0.3,5,10),matDark);
    thigh.position.y=-0.17;hip.add(thigh);
    const knee=new THREE.Group();knee.position.y=-0.32;hip.add(knee);
    const kneeCap=new THREE.Mesh(new THREE.SphereGeometry(0.078,10,8),matArmor);knee.add(kneeCap);
    const pad=new THREE.Mesh(new THREE.BoxGeometry(0.11,0.13,0.06),matArmor);pad.position.set(0,-0.02,0.07);knee.add(pad);
    const shin=new THREE.Mesh(new THREE.CapsuleGeometry(0.072,0.5,5,10),matDark);
    shin.position.y=-0.28;knee.add(shin);
    const boot=new THREE.Mesh(new THREE.BoxGeometry(0.15,0.13,0.27),matArmor);
    boot.position.set(0,-0.60,0.03);knee.add(boot);
    const toe=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.07,0.1),matArmor);
    toe.position.set(0,-0.63,0.19);knee.add(toe);
    return {hip,knee};
  }
  const L=legSide(-1),R=legSide(1);

  /* ---- pelvis / torso ---- */
  const pelvis=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.2,0.25),matDark);
  pelvis.position.y=1.06;g.add(pelvis);
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(0.26,0.36,6,14),matSuit);
  torso.scale.set(1.18,1,0.76);torso.position.y=1.55;g.add(torso);
  const chestPlate=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.34,0.1),matArmor);
  chestPlate.position.set(0,1.63,0.15);g.add(chestPlate);
  const zip=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.3,0.015),new THREE.MeshBasicMaterial({color:visor}));
  zip.position.set(0,1.62,0.205);g.add(zip);
  const belt=new THREE.Mesh(new THREE.BoxGeometry(0.36,0.08,0.27),matDark);
  belt.position.y=1.19;g.add(belt);
  for(let i=-1;i<=1;i++){
    const p=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.11,0.06),matDark);
    p.position.set(i*0.12,1.13,0.15);g.add(p);
  }
  const pack=new THREE.Mesh(new THREE.BoxGeometry(0.36,0.42,0.16),matDark);
  pack.position.set(0,1.56,-0.26);g.add(pack);
  const core=new THREE.Mesh(new THREE.CapsuleGeometry(0.045,0.16,4,10),matGlow);
  core.position.set(0,1.58,-0.35);g.add(core);
  const collar=new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.15,0.09,12),matSuit);
  collar.position.y=1.86;g.add(collar);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(0.062,0.075,0.12,10),skinMat);
  neck.position.y=1.92;g.add(neck);

  /* ---- arms ---- */
  function armSide(sx){
    const sh=new THREE.Group();sh.position.set(sx*0.36,1.80,0);g.add(sh);
    const delt=new THREE.Mesh(new THREE.SphereGeometry(0.095,12,9),matArmor);sh.add(delt);
    const pad=new THREE.Mesh(new THREE.BoxGeometry(0.15,0.11,0.19),matArmor);
    pad.position.set(sx*0.04,0.06,0);pad.rotation.z=sx*-0.25;g.add(pad);
    const up=new THREE.Mesh(new THREE.CapsuleGeometry(0.068,0.24,4,10),matSuit);
    up.position.y=-0.16;sh.add(up);
    const el=new THREE.Group();el.position.y=-0.30;sh.add(el);
    const elbow=new THREE.Mesh(new THREE.SphereGeometry(0.06,10,8),matSuit);el.add(elbow);
    const fore=new THREE.Mesh(new THREE.CapsuleGeometry(0.058,0.22,4,10),matSuit);
    fore.position.y=-0.14;el.add(fore);
    const hand=new THREE.Mesh(new THREE.SphereGeometry(0.068,10,8),matDark);
    hand.position.y=-0.28;el.add(hand);
    return {sh,el};
  }
  const AL=armSide(-1),AR=armSide(1);
  const armL=AL.sh,armR=AR.sh,foreL=AL.el,foreR=AR.el;

  /* ---- head ---- */
  const headG=new THREE.Group();headG.position.y=2.12;g.add(headG);
  const head=headG;                      /* compat: rig.head points at head group */
  const skull=new THREE.Mesh(new THREE.SphereGeometry(0.165,18,14),skinMat);
  skull.scale.set(0.95,1.12,1.0);headG.add(skull);
  const jaw=new THREE.Mesh(new THREE.SphereGeometry(0.11,12,9),skinMat);
  jaw.scale.set(0.85,0.7,0.9);jaw.position.set(0,-0.09,0.035);headG.add(jaw);
  const earL=new THREE.Mesh(new THREE.SphereGeometry(0.035,8,6),skinMat);earL.position.set(-0.155,0,0);headG.add(earL);
  const earR=earL.clone();earR.position.x=0.155;headG.add(earR);
  const eyeL=new THREE.Mesh(new THREE.SphereGeometry(0.03,8,6),eyeW);eyeL.position.set(-0.062,0.02,0.145);headG.add(eyeL);
  const eyeR=eyeL.clone();eyeR.position.x=0.062;headG.add(eyeR);
  const irL=new THREE.Mesh(new THREE.SphereGeometry(0.015,8,6),eyeD);irL.position.set(-0.062,0.02,0.168);headG.add(irL);
  const irR=irL.clone();irR.position.x=0.062;headG.add(irR);
  const brL=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.012,0.012),hairMat);brL.position.set(-0.064,0.075,0.15);brL.rotation.z=0.12;headG.add(brL);
  const brR=brL.clone();brR.position.x=0.064;brR.rotation.z=-0.12;headG.add(brR);
  const nose=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.055,0.05),skinMat);nose.position.set(0,-0.01,0.16);headG.add(nose);
  const mouth=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.01,0.012),new THREE.MeshBasicMaterial({color:0x6b3a2e}));
  mouth.position.set(0,-0.075,0.135);headG.add(mouth);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(0.172,14,10,0,Math.PI*2,0,Math.PI*0.56),hairMat);
  hair.scale.set(1.0,1.05,1.02);hair.position.y=0.005;headG.add(hair);
  const fringe=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.045,0.06),hairMat);
  fringe.position.set(0,0.09,0.13);headG.add(fringe);
  /* robot face parts (bots) */
  const visorM=new THREE.Mesh(new THREE.SphereGeometry(0.15,16,12),matVisor);
  visorM.scale.set(0.92,0.5,0.62);visorM.position.set(0,0.02,0.075);headG.add(visorM);visorM.visible=false;
  const facePlate=new THREE.Mesh(new THREE.SphereGeometry(0.145,14,10),new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.35}));
  facePlate.scale.set(0.95,0.82,0.55);facePlate.position.set(0,0.01,0.085);facePlate.visible=false;headG.add(facePlate);
  const bell=new THREE.Mesh(new THREE.SphereGeometry(0.055,10,8),new THREE.MeshStandardMaterial({color:0xf5c542,metalness:0.85,roughness:0.2}));
  bell.position.set(0,-0.24,0.2);bell.visible=false;g.add(bell);
  const eyeMat=new THREE.MeshBasicMaterial({color:0x14100c});
  const eL=new THREE.Mesh(new THREE.SphereGeometry(0.022,8,6),eyeMat);eL.position.set(-0.065,0.04,0.15);
  const eR=eL.clone();eR.position.x=0.065;
  const eyes=new THREE.Group();eyes.add(eL);eyes.add(eR);eyes.visible=false;headG.add(eyes);
  const glMat=new THREE.MeshStandardMaterial({color:0x14100c,roughness:0.3});
  const gl1=new THREE.Mesh(new THREE.TorusGeometry(0.05,0.012,6,16),glMat);gl1.position.set(-0.062,0.03,0.145);
  const gl2=gl1.clone();gl2.position.x=0.062;
  const glB=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.014,0.014),glMat);glB.position.set(0,0.03,0.155);
  const gls=new THREE.Group();gls.add(gl1);gls.add(gl2);gls.add(glB);gls.visible=false;headG.add(gls);
  const capeMat=new THREE.MeshStandardMaterial({color:0xa31f2b,roughness:0.65});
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
  const belly=new THREE.Mesh(new THREE.SphereGeometry(0.34,14,10),matSuit);
  belly.scale.set(1,0.62,0.85);belly.position.y=1.38;belly.visible=false;g.add(belly);

  /* plasma pistol in right hand */
  const gun=new THREE.Group();
  const gb=new THREE.Mesh(new THREE.CapsuleGeometry(0.055,0.16,4,10),new THREE.MeshStandardMaterial({color:0x2a3050,metalness:0.75,roughness:0.25}));
  gb.rotation.x=Math.PI/2;gun.add(gb);
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(0.038,0.038,0.3,10),new THREE.MeshStandardMaterial({color:0x4a5578,metalness:0.85,roughness:0.18}));
  barrel.rotation.x=Math.PI/2;barrel.position.z=0.28;gun.add(barrel);
  const tip=new THREE.Mesh(new THREE.SphereGeometry(0.055,8,6),new THREE.MeshBasicMaterial({color:0x7df3ff}));
  tip.position.z=0.44;gun.add(tip);
  gun.position.set(0,-0.30,0.14);foreR.add(gun);

  /* blob shadow */
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(0.55,16),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.35,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=0.03;g.add(shadow);

  const rig={group:g,armL,armR,foreL,foreR,legL:L.hip,legR:R.hip,shinL:L.knee,shinR:R.knee,torso,head,gun,walkT:0};
  rig.setWalk=function(t,speedF=1){
    const s=Math.sin(t*2)*Math.min(1,speedF);
    L.hip.rotation.x=s*0.62;R.hip.rotation.x=-s*0.62;
    L.knee.rotation.x=Math.max(0,-s)*0.7;R.knee.rotation.x=Math.max(0,s)*0.7;
    if(!rig.aiming){armL.rotation.x=-s*0.5;armR.rotation.x=s*0.5;}
    torso.position.y=1.55+Math.abs(Math.cos(t*2))*0.05*speedF;
    headG.rotation.y=Math.sin(t*0.7)*0.12;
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
  /* panic freefall: arms flailing overhead, legs kicking, body wobbling */
  rig.flail=function(t){
    const f=Math.sin(t*13);
    armL.rotation.set(-2.4+f*0.7,0,0.5+Math.cos(t*13)*0.3);
    armR.rotation.set(-2.4-f*0.7,0,-0.5+Math.cos(t*13)*0.3);
    foreL.rotation.set(-0.4,0,0.25);foreR.rotation.set(-0.4,0,-0.25);
    const k=Math.sin(t*11);
    L.hip.rotation.x=0.7+k*0.7;R.hip.rotation.x=0.7-k*0.7;
    L.knee.rotation.x=-0.55*Math.max(0,k);R.knee.rotation.x=-0.55*Math.max(0,-k);
    torso.rotation.x=0.22+Math.sin(t*7)*0.08;torso.rotation.z=Math.sin(t*5)*0.1;
    headG.rotation.x=0.4+Math.sin(t*17)*0.06;headG.rotation.y=0;
  };
  rig.stopFlail=function(){
    torso.rotation.set(0,0,0);headG.rotation.set(0,0,0);
    L.hip.rotation.set(0,0,0);R.hip.rotation.set(0,0,0);
    L.knee.rotation.set(0,0,0);R.knee.rotation.set(0,0,0);
  };
  rig.setSuit=function(c){
    if(c.suit!==undefined)matSuit.color.setHex(c.suit);
    if(c.dark!==undefined)matDark.color.setHex(c.dark);
    if(c.visor!==undefined){matVisor.color.setHex(c.visor);matGlow.color.setHex(c.visor);}
    if(c.robot){
      skull.visible=false;jaw.visible=false;earL.visible=false;earR.visible=false;
      eyeL.visible=false;eyeR.visible=false;irL.visible=false;irR.visible=false;
      brL.visible=false;brR.visible=false;nose.visible=false;mouth.visible=false;hair.visible=false;fringe.visible=false;
      visorM.visible=true;facePlate.visible=true;bell.visible=true;eyes.visible=true;
      gls.visible=!!c.glasses;
      neck.visible=true;
    }else{
      visorM.visible=false;facePlate.visible=false;bell.visible=false;
      skull.visible=true;jaw.visible=true;earL.visible=true;earR.visible=true;
      eyeL.visible=true;eyeR.visible=true;irL.visible=true;irR.visible=true;
      brL.visible=true;brR.visible=true;nose.visible=true;mouth.visible=true;
      if(c.skin!==undefined)skinMat.color.setHex(c.skin);
      hair.visible=!c.bald;if(c.hair){hairMat.color.setHex(c.hair);hair.visible=true;fringe.visible=true;}
      else fringe.visible=hair.visible;
      gls.visible=!!c.glasses;
    }
    cape.visible=!!c.cape;if(c.cape)capeMat.color.setHex(c.cape);
    shield.visible=!!c.shield;
    belly.visible=!!c.belly;
    if(c.belly){torso.scale.set(1.38,1,1.0);belly.scale.set(1.15,0.62,0.95);}else{torso.scale.set(1.18,1,0.76);belly.scale.set(1,0.62,0.85);}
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
