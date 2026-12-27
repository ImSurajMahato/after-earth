import * as THREE from '../lib/three.module.js';
import {mulberry32,clamp,lerp,smoothstep,glowTexture,windowTexture,panelTexture} from './util.js';

const rng = mulberry32(20261227);

export function terrainHeight(x,z){
  const d=Math.hypot(x,z);
  const h=14*Math.sin(x*0.012)*Math.cos(z*0.010)+7*Math.sin(x*0.031+5)*Math.sin(z*0.024)+9*Math.sin((x+z)*0.007)+1.6*Math.sin(x*0.09)*Math.cos(z*0.08);
  let out=h*smoothstep(235,330,d);
  if(d>430)out+=(d-430)*0.10;
  return out;
}

export function buildWorld(scene){
  const colliders=[];      // {x,z,hw,hd} boxes and {x,z,r} circles
  const buildingsInfo=[];  // for minimap
  const beaconPts=[];      // {x,z,group,ring,light}
  const shards=[];         // {x,y,z,mesh,taken}
  const world={};
  world.heightFn=terrainHeight;
  world.colliders=colliders;
  world.buildingsInfo=buildingsInfo;
  world.beacons=beaconPts;
  world.shards=shards;

  /* ---------- sky ---------- */
  const skyGeo=new THREE.SphereGeometry(900,20,14);
  const skyMat=new THREE.ShaderMaterial({
    side:THREE.BackSide,fog:false,depthWrite:false,
    uniforms:{},
    vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec3 vP;
      void main(){
        float h=normalize(vP).y;
        vec3 top=vec3(0.020,0.008,0.075);
        vec3 mid=vec3(0.145,0.066,0.310);
        vec3 hor=vec3(0.360,0.120,0.400);
        vec3 c=mix(hor,mid,smoothstep(-0.05,0.25,h));
        c=mix(c,top,smoothstep(0.25,0.8,h));
        float glow=pow(max(0.0,1.0-abs(h+0.02)*6.0),2.0);
        c+=vec3(0.55,0.20,0.25)*glow*0.35;
        gl_FragColor=vec4(c,1.0);
      }`
  });
  scene.add(new THREE.Mesh(skyGeo,skyMat));

  /* stars */
  {
    const n=1400,pos=new Float32Array(n*3);
    for(let i=0;i<n;i++){
      const t=rng()*Math.PI*2,u=rng()*0.95+0.05,r=850;
      pos[i*3]=r*Math.cos(t)*Math.sqrt(1-u*u);
      pos[i*3+1]=r*u;pos[i*3+2]=r*Math.sin(t)*Math.sqrt(1-u*u);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
    scene.add(new THREE.Points(g,new THREE.PointsMaterial({color:0xbfe3ff,size:2.2,sizeAttenuation:false,transparent:true,opacity:0.85,fog:false})));
  }
  /* two moons */
  {
    const tex=glowTexture('rgba(210,190,255,1)',128);
    const m1=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,opacity:0.9,fog:false}));
    m1.scale.set(60,60,1);m1.position.set(320,240,-620);scene.add(m1);
    const m2=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,opacity:0.5,fog:false}));
    m2.scale.set(28,28,1);m2.position.set(-450,180,-500);scene.add(m2);
  }
  /* aurora ribbons */
  const auroras=[];
  {
    for(let i=0;i<2;i++){
      const g=new THREE.PlaneGeometry(700,70,80,1);
      const p=g.attributes.position;
      for(let v=0;v<p.count;v++){p.setY(v,p.getY(v)+Math.sin(p.getX(v)*0.02+i*2)*18);}
      const m=new THREE.MeshBasicMaterial({color:i?0xb46bff:0x4dffc8,transparent:true,opacity:0.10,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
      const mesh=new THREE.Mesh(g,m);
      mesh.position.set(i?120:-150,200+i*40,-560+i*80);
      scene.add(mesh);auroras.push(mesh);
    }
  }
  world.auroras=auroras;

  /* ---------- lights ---------- */
  scene.add(new THREE.HemisphereLight(0x8a7cff,0x1a0b2e,0.85));
  const sun=new THREE.DirectionalLight(0xff9a5c,0.85);
  sun.position.set(-160,120,80);scene.add(sun);
  const fill=new THREE.DirectionalLight(0x4dc8ff,0.25);
  fill.position.set(120,80,-140);scene.add(fill);

  /* fog */
  scene.fog=new THREE.FogExp2(0x150a26,0.0016);

  /* ---------- terrain ---------- */
  {
    const seg=150,size=1700;
    const g=new THREE.PlaneGeometry(size,size,seg,seg);
    g.rotateX(-Math.PI/2);
    const pos=g.attributes.position,colors=[];
    const cLow=new THREE.Color(0x2a1740),cMid=new THREE.Color(0x452a5e),cHigh=new THREE.Color(0x6b3f7a),cFlat=new THREE.Color(0x241d33);
    const tmp=new THREE.Color();
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i);
      const h=terrainHeight(x,z);
      pos.setY(i,h);
      const d=Math.hypot(x,z);
      tmp.copy(cLow);
      if(h>4)tmp.lerp(cMid,clamp(h/14,0,1));
      if(h>12)tmp.lerp(cHigh,clamp((h-12)/12,0,1));
      tmp.lerp(cFlat,1-smoothstep(180,300,d));
      colors.push(tmp.r,tmp.g,tmp.b);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    const m=new THREE.MeshLambertMaterial({vertexColors:true});
    const mesh=new THREE.Mesh(g,m);mesh.position.y=0;scene.add(mesh);
  }

  /* ---------- roads ---------- */
  const streets=[-111,-37,37,111];
  {
    const roadMat=new THREE.MeshLambertMaterial({color:0x14111f});
    const lineMat=new THREE.MeshBasicMaterial({color:0x2ee6ff,transparent:true,opacity:0.35});
    for(const s of streets){
      const r1=new THREE.Mesh(new THREE.BoxGeometry(470,0.1,14),roadMat);
      r1.position.set(s,0.06,0);scene.add(r1);
      const r2=new THREE.Mesh(new THREE.BoxGeometry(14,0.1,470),roadMat);
      r2.position.set(0,0.06,s);scene.add(r2);
      for(let d=-200;d<=200;d+=20){
        const l1=new THREE.Mesh(new THREE.BoxGeometry(6,0.06,0.5),lineMat);
        l1.position.set(s,0.12,d);scene.add(l1);
        const l2=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.06,6),lineMat);
        l2.position.set(d,0.12,s);scene.add(l2);
      }
    }
  }

  /* ---------- colony buildings ---------- */
  const blockCenters=[-74,0,74];
  const winTexBase=windowTexture(rng,10,6);
  const panelTex=panelTexture();
  const roofMat=new THREE.MeshLambertMaterial({color:0x1d1832});
  const towerInfo={x:0,z:-205,r:9};
  for(const bx of blockCenters)for(const bz of blockCenters){
    if(bx===0&&bz===0)continue; // central plaza kept open
    const per=rng()<0.7?1:2;
    for(let k=0;k<per;k++){
      const w=rng()*16+16,d=rng()*16+16,h=(rng()<0.25?rng()*45+18:rng()*22+9);
      const ox=(rng()-0.5)*(58-w),oz=(rng()-0.5)*(58-d);
      const x=bx+ox,z=bz+oz;
      const tex=winTexBase.clone();tex.needsUpdate=true;tex.repeat.set(Math.max(1,Math.round(w/8)),Math.max(1,Math.round(h/6)));
      const wallMat=new THREE.MeshStandardMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0.55,color:0x8a8fb0,roughness:0.9,metalness:0.1});
      const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),[wallMat,wallMat,roofMat,roofMat,wallMat,wallMat]);
      b.position.set(x,h/2,z);
      scene.add(b);
      colliders.push({x,z,hw:w/2+0.6,hd:d/2+0.6});
      buildingsInfo.push({x,z,w,d,h});
      /* roof antenna */
      if(rng()<0.5){
        const a=new THREE.Mesh(new THREE.CylinderGeometry(0.25,0.4,6),new THREE.MeshLambertMaterial({color:0x555f88}));
        a.position.set(x,h+3,z);scene.add(a);
        const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(225,29,72,1)',32),transparent:true,depthWrite:false}));
        s.scale.set(2.4,2.4,1);s.position.set(x,h+6.4,z);scene.add(s);
      }
      /* neon sign band */
      if(h>24&&rng()<0.6){
        const band=new THREE.Mesh(new THREE.BoxGeometry(w*0.8,1.6,0.3),new THREE.MeshBasicMaterial({color:rng()<0.5?0x29d7ff:0xff4d94}));
        band.position.set(x,h*rng()*0.5+8,d/2+0.2);scene.add(band);
      }
    }
  }

  /* ---------- habitat domes ---------- */
  const domePos=[{x:-90,z:40},{x:96,z:-38}];
  const domes=[];
  for(const dp of domePos){
    const dome=new THREE.Mesh(new THREE.SphereGeometry(15,24,14,0,Math.PI*2,0,Math.PI/2),
      new THREE.MeshStandardMaterial({color:0x6fd8ff,transparent:true,opacity:0.28,roughness:0.15,metalness:0.4,emissive:0x2a6a9f,emissiveIntensity:0.5}));
    dome.position.set(dp.x,0,dp.z);scene.add(dome);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(15.4,15.8,1.6,24),new THREE.MeshLambertMaterial({color:0x2a2342}));
    base.position.set(dp.x,0.8,dp.z);scene.add(base);
    const gl=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(120,220,255,1)',64),transparent:true,opacity:0.5,depthWrite:false}));
    gl.scale.set(30,30,1);gl.position.set(dp.x,6,dp.z);scene.add(gl);
    colliders.push({x:dp.x,z:dp.z,r:15.8});
    domes.push(dp);
  }
  world.domes=domePos;

  /* ---------- central relay tower ---------- */
  {
    const t=new THREE.Mesh(new THREE.CylinderGeometry(1.6,7,92,10),new THREE.MeshStandardMaterial({color:0x3a3556,roughness:0.7,metalness:0.5}));
    t.position.set(towerInfo.x,46,towerInfo.z);scene.add(t);
    const dish=new THREE.Mesh(new THREE.SphereGeometry(6,16,10,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0xbcc8ff,metalness:0.7,roughness:0.3}));
    dish.position.set(towerInfo.x,78,towerInfo.z);dish.rotation.x=Math.PI*0.85;scene.add(dish);
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(225,29,72,1)',64),transparent:true,depthWrite:false}));
    s.scale.set(8,8,1);s.position.set(towerInfo.x,93,towerInfo.z);scene.add(s);
    world.towerBlink=s;
    colliders.push({x:towerInfo.x,z:towerInfo.z,r:8});
  }

  /* ---------- landing pad ---------- */
  {
    const pad=new THREE.Mesh(new THREE.CylinderGeometry(12,12,0.4,24),new THREE.MeshLambertMaterial({color:0x191527}));
    pad.position.set(110,0.2,-64);scene.add(pad);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(10,0.4,8,32),new THREE.MeshBasicMaterial({color:0xffb45e}));
    ring.rotation.x=Math.PI/2;ring.position.set(110,0.5,-64);scene.add(ring);
    const hMat=new THREE.MeshBasicMaterial({color:0xffb45e,transparent:true,opacity:0.8});
    const hBar=new THREE.Mesh(new THREE.BoxGeometry(3,0.06,8),hMat);hBar.position.set(110,0.5,-64);scene.add(hBar);
    const hBar2=new THREE.Mesh(new THREE.BoxGeometry(8,0.06,3),hMat);hBar2.position.set(110,0.5,-64);scene.add(hBar2);
  }

  /* ---------- crates + pipes ---------- */
  {
    const crateMat=new THREE.MeshStandardMaterial({color:0x3d4a6b,roughness:0.8,metalness:0.3});
    const crateGeo=new THREE.BoxGeometry(1.5,1.5,1.5);
    const inst=new THREE.InstancedMesh(crateGeo,crateMat,48);
    const m4=new THREE.Matrix4();let ci=0;
    for(let i=0;i<48;i++){
      const side=rng()<0.5;
      const x=side?(rng()<0.5?-111:111)+(rng()-0.5)*3:(rng()-0.5)*400;
      const z=side?(rng()-0.5)*400:(rng()<0.5?-111:111)+(rng()-0.5)*3;
      m4.makeTranslation(x,0.75+ (rng()<0.3?1.5:0),z);inst.setMatrixAt(ci++,m4);
      if(rng()<0.3){m4.makeTranslation(x+2,0.75,z+1);inst.setMatrixAt(ci++,m4);}
      if(ci>=48)break;
    }
    inst.count=ci;inst.instanceMatrix.needsUpdate=true;scene.add(inst);
    const pipeMat=new THREE.MeshStandardMaterial({color:0x4a5578,metalness:0.6,roughness:0.4});
    for(let i=0;i<8;i++){
      const p=new THREE.Mesh(new THREE.CylinderGeometry(0.9,0.9,26,10),pipeMat);
      p.rotation.z=Math.PI/2;p.position.set(-90+i*24,1.2,-111+7);scene.add(p);
    }
  }

  /* ---------- street lamps ---------- */
  {
    const glow=glowTexture('rgba(140,220,255,1)',64);
    for(const s of streets)for(const a of [-148,-74,0,74,148]){
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.18,7,6),new THREE.MeshLambertMaterial({color:0x2b2b40}));
      pole.position.set(s,3.5,a);scene.add(pole);
      const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,transparent:true,opacity:0.9,depthWrite:false}));
      sp.scale.set(4,4,1);sp.position.set(s,7.2,a);scene.add(sp);
      const pl=new THREE.PointLight(0x9fd8ff,0.5,30);pl.position.set(s,7,a);scene.add(pl);
    }
  }

  /* ---------- glow plants ---------- */
  {
    const geo=new THREE.ConeGeometry(0.3,1.5,6);
    const mat=new THREE.MeshBasicMaterial({color:0x39f0c8});
    const inst=new THREE.InstancedMesh(geo,mat,420);
    const m4=new THREE.Matrix4();
    const posArr=new Float32Array(420*3);
    for(let i=0;i<420;i++){
      const a=rng()*Math.PI*2,d=250+rng()*480;
      const x=Math.cos(a)*d,z=Math.sin(a)*d;
      const h=terrainHeight(x,z);
      m4.makeTranslation(x,h+0.7,z);inst.setMatrixAt(i,m4);
      posArr[i*3]=x;posArr[i*3+1]=h+1.2;posArr[i*3+2]=z;
    }
    inst.instanceMatrix.needsUpdate=true;scene.add(inst);
    const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.BufferAttribute(posArr,3));
    scene.add(new THREE.Points(g2,new THREE.PointsMaterial({color:0x66ffe0,size:1.4,map:glowTexture('rgba(80,255,210,1)',32),transparent:true,opacity:0.7,depthWrite:false})));
  }

  /* ---------- rocks ---------- */
  {
    const geo=new THREE.DodecahedronGeometry(1,0);
    const mat=new THREE.MeshStandardMaterial({color:0x2c2140,roughness:1});
    const inst=new THREE.InstancedMesh(geo,mat,220);
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new THREE.Vector3(),p=new THREE.Vector3();
    for(let i=0;i<220;i++){
      const a=rng()*Math.PI*2,d=200+rng()*500;
      const x=Math.cos(a)*d,z=Math.sin(a)*d;
      const s=1+rng()*4;p.set(x,terrainHeight(x,z)+s*0.3,z);
      q.setFromEuler(new THREE.Euler(rng()*3,rng()*3,rng()*3));sc.setScalar(s);
      m4.compose(p,q,sc);inst.setMatrixAt(i,m4);
      colliders.push({x,z,r:s*0.8});
    }
    inst.instanceMatrix.needsUpdate=true;scene.add(inst);
  }

  /* ---------- beacons ---------- */
  const beaconDef=[{x:0,z:-120},{x:150,z:60},{x:-180,z:-40},{x:0,z:-285}];
  const beamMat=()=>new THREE.MeshBasicMaterial({color:0x6ee7ff,transparent:true,opacity:0.22,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
  for(const b of beaconDef){
    const grp=new THREE.Group();grp.position.set(b.x,terrainHeight(b.x,b.z),b.z);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(2.4,3,1.2,12),new THREE.MeshStandardMaterial({color:0x3a3556,metalness:0.5,roughness:0.5}));
    base.position.y=0.6;grp.add(base);
    const core=new THREE.Mesh(new THREE.CylinderGeometry(0.4,0.4,3.4,8),new THREE.MeshBasicMaterial({color:0x9ff3ff}));
    core.position.y=2.6;grp.add(core);
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.4,2.6,90,10,1,true),beamMat());
    beam.position.y=48;grp.add(beam);
    const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(110,231,255,1)',64),transparent:true,depthWrite:false}));
    glow.scale.set(14,14,1);glow.position.y=4;grp.add(glow);
    scene.add(grp);
    beaconPts.push({x:b.x,z:b.z,group:grp,glow});
  }
  world.tower=towerInfo;
  world.generator={x:82,z:-150};
  world.drlin={x:-90,z:28};
  world.final={x:0,z:-285};

  /* ---------- shards ---------- */
  const shardGeo=new THREE.OctahedronGeometry(0.7,0);
  const shardMat=new THREE.MeshBasicMaterial({color:0x7df3ff});
  const shardDef=[[37,-8,2.2],[-37,-92,2.6],[111,-64,2.0]];
  for(const sd of shardDef){
    const m=new THREE.Mesh(shardGeo,shardMat);
    m.position.set(sd[0],sd[2],sd[1]);
    const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(125,243,255,1)',64),transparent:true,depthWrite:false}));
    glow.scale.set(6,6,1);m.add(glow);
    scene.add(m);
    shards.push({x:sd[0],y:sd[2],z:sd[1],mesh:m,taken:false});
  }

  /* ---------- dust particles ---------- */
  const dustN=260,dustPos=new Float32Array(dustN*3);
  for(let i=0;i<dustN;i++){dustPos[i*3]=(rng()-0.5)*60;dustPos[i*3+1]=rng()*14;dustPos[i*3+2]=(rng()-0.5)*60;}
  const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPos,3));
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0x9a86c9,size:0.35,transparent:true,opacity:0.5,depthWrite:false}));
  scene.add(dust);
  world.dust=dust;

  return world;
}
