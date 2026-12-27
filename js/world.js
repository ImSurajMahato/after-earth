import * as THREE from '../lib/three.module.js';
import {mulberry32,clamp,lerp,smoothstep,glowTexture,windowTexture} from './util.js';

const rng = mulberry32(20261227);

export function terrainHeight(x,z){
  const d=Math.hypot(x,z);
  const h=14*Math.sin(x*0.012)*Math.cos(z*0.010)+7*Math.sin(x*0.031+5)*Math.sin(z*0.024)+9*Math.sin((x+z)*0.007)+1.6*Math.sin(x*0.09)*Math.cos(z*0.08);
  let out=h*smoothstep(235,330,d);
  if(d>430)out+=(d-430)*0.10;
  return out;
}

/* mottled ground texture so the surface never reads as flat black */
function groundTexture(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  g.fillStyle='#9a8d70';g.fillRect(0,0,256,256);
  for(let i=0;i<900;i++){
    g.fillStyle=`rgba(${40+rng()*140|0},${30+rng()*110|0},${60+rng()*140|0},${0.10+rng()*0.35})`;
    g.beginPath();g.arc(rng()*256,rng()*256,1+rng()*7,0,7);g.fill();
  }
  g.strokeStyle='rgba(30,18,44,0.55)';g.lineWidth=1.6;
  for(let i=0;i<26;i++){
    g.beginPath();let x=rng()*256,y=rng()*256;g.moveTo(x,y);
    for(let k=0;k<5;k++){x+=(rng()-0.5)*70;y+=(rng()-0.5)*70;g.lineTo(x,y);}
    g.stroke();
  }
  for(let i=0;i<60;i++){
    g.fillStyle='rgba(20,12,30,0.30)';
    g.beginPath();g.arc(rng()*256,rng()*256,2+rng()*10,0,7);g.fill();
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
function asphaltTexture(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  g.fillStyle='#34322d';g.fillRect(0,0,256,256);
  for(let i=0;i<700;i++){
    g.fillStyle=`rgba(${30+rng()*70|0},${28+rng()*60|0},${50+rng()*80|0},${0.15+rng()*0.4})`;
    g.fillRect(rng()*256,rng()*256,1+rng()*3,1+rng()*3);
  }
  g.strokeStyle='rgba(16,14,26,0.8)';g.lineWidth=2;
  for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*64,0);g.lineTo(i*64,256);g.stroke();g.beginPath();g.moveTo(0,i*64);g.lineTo(256,i*64);g.stroke();}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}

export function buildWorld(scene){
  const colliders=[];const buildingsInfo=[];const beaconPts=[];const shards=[];
  const world={};
  world.heightFn=terrainHeight;world.colliders=colliders;world.buildingsInfo=buildingsInfo;world.beacons=beaconPts;world.shards=shards;

  /* ---------- sky (day / night cycle) ---------- */
  const skyGeo=new THREE.SphereGeometry(900,20,14);
  const skyMat=new THREE.ShaderMaterial({
    side:THREE.BackSide,fog:false,depthWrite:false,
    uniforms:{uTop:{value:new THREE.Vector3(0.25,0.52,0.90)},uMid:{value:new THREE.Vector3(0.55,0.78,0.96)},uHor:{value:new THREE.Vector3(0.98,0.92,0.80)}},
    vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform vec3 uTop;uniform vec3 uMid;uniform vec3 uHor;varying vec3 vP;
      void main(){
        float h=normalize(vP).y;
        vec3 c=mix(uHor,uMid,smoothstep(-0.05,0.3,h));
        c=mix(c,uTop,smoothstep(0.3,0.85,h));
        gl_FragColor=vec4(c,1.0);
      }`
  });
  scene.add(new THREE.Mesh(skyGeo,skyMat));

  { const n=1400,pos=new Float32Array(n*3);
    for(let i=0;i<n;i++){const t=rng()*Math.PI*2,u=rng()*0.95+0.05,r=850;
      pos[i*3]=r*Math.cos(t)*Math.sqrt(1-u*u);pos[i*3+1]=r*u;pos[i*3+2]=r*Math.sin(t)*Math.sqrt(1-u*u);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
    var starsMat=new THREE.PointsMaterial({color:0xcfe6ff,size:2.0,sizeAttenuation:false,transparent:true,opacity:0.9,fog:false});
    scene.add(new THREE.Points(g,starsMat));
  }
  { const tex=glowTexture('rgba(210,190,255,1)',128);
    var moon1=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,opacity:0.95,fog:false}));
    moon1.scale.set(64,64,1);moon1.position.set(320,240,-620);scene.add(moon1);
    var moon2=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,opacity:0.55,fog:false}));
    moon2.scale.set(30,30,1);moon2.position.set(-450,180,-500);scene.add(moon2);
  }
  const auroras=[];
  { for(let i=0;i<2;i++){
      const g=new THREE.PlaneGeometry(700,70,80,1);const p=g.attributes.position;
      for(let v=0;v<p.count;v++){p.setY(v,p.getY(v)+Math.sin(p.getX(v)*0.02+i*2)*18);}
      const m=new THREE.MeshBasicMaterial({color:i?0xb46bff:0x4dffc8,transparent:true,opacity:0.12,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
      const mesh=new THREE.Mesh(g,m);mesh.position.set(i?120:-150,200+i*40,-560+i*80);scene.add(mesh);auroras.push(mesh);
    }
  }
  world.auroras=auroras;

  /* ---------- lights ---------- */
  const hemi=new THREE.HemisphereLight(0xbcd4f0,0x8a7d60,0.9);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xfff3dd,1.9);sun.position.set(-160,120,80);scene.add(sun);
  const fill=new THREE.DirectionalLight(0xbfd8ff,0.5);fill.position.set(120,80,-140);scene.add(fill);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  {const sc=sun.shadow.camera;sc.left=-170;sc.right=170;sc.top=170;sc.bottom=-170;sc.near=10;sc.far=640;}
  sun.shadow.bias=-0.0006;
  sun.target.position.set(0,0,0);scene.add(sun.target);
  world.sun=sun;world.hemi=hemi;world.fill=fill;
  scene.fog=new THREE.FogExp2(0xa8c4e6,0.0011);
  world.fog=scene.fog;

  /* ---------- terrain (textured, colourful) ---------- */
  {
    const seg=150,size=1700;
    const g=new THREE.PlaneGeometry(size,size,seg,seg);
    g.rotateX(-Math.PI/2);
    const gtex=groundTexture();gtex.repeat.set(60,60);
    const pos=g.attributes.position,colors=[];
    const cLow=new THREE.Color(0x77704f),cMid=new THREE.Color(0x7c8a52),cHigh=new THREE.Color(0x9d9284),cFlat=new THREE.Color(0x5d5747);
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
    const terrain=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,map:gtex}));terrain.receiveShadow=true;scene.add(terrain);
  }

  /* ---------- colony asphalt ground ---------- */
  {
    const atex=asphaltTexture();atex.repeat.set(48,48);
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(480,480),new THREE.MeshLambertMaterial({map:atex}));
    plane.rotation.x=-Math.PI/2;plane.position.y=0.02;plane.receiveShadow=true;scene.add(plane);
  }

  /* ---------- roads (FIXED geometry + curbs + dashes) ---------- */
  const streets=[-111,-37,37,111];
  {
    const roadMat=new THREE.MeshLambertMaterial({color:0x232220});
    const curbMat=new THREE.MeshLambertMaterial({color:0x6a665c});
    const dashMat=new THREE.MeshBasicMaterial({color:0xd8e6c8,transparent:true,opacity:0.35});
    for(const s of streets){
      /* vertical road: along Z at x=s */
      const rv=new THREE.Mesh(new THREE.BoxGeometry(14,0.1,470),roadMat);rv.position.set(s,0.06,0);scene.add(rv);
      /* horizontal road: along X at z=s */
      const rh=new THREE.Mesh(new THREE.BoxGeometry(470,0.1,14),roadMat);rh.position.set(0,0.06,s);scene.add(rh);
      /* curbs */
      for(const off of [-7.6,7.6]){
        const cv=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.3,470),curbMat);cv.position.set(s+off,0.15,0);scene.add(cv);
        const ch=new THREE.Mesh(new THREE.BoxGeometry(470,0.3,0.6),curbMat);ch.position.set(0,0.15,s+off);scene.add(ch);
      }
      /* lane dashes: vertical road dashes run along Z */
      for(let d=-200;d<=200;d+=20){
        const lv=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.05,7),dashMat);lv.position.set(s,0.13,d);scene.add(lv);
        const lh=new THREE.Mesh(new THREE.BoxGeometry(7,0.05,0.5),dashMat);lh.position.set(d,0.13,s);scene.add(lh);
      }
    }
  }

  /* ---------- colony buildings (archetypes, richer detail) ---------- */
  const blockCenters=[-74,0,74];
  const winTexes=[windowTexture(rng,12,5),windowTexture(rng,9,6),windowTexture(rng,14,4)];
  const neonList=[],winMats=[],doorMats=[],doorGlows=[];
  const panelMat=new THREE.MeshLambertMaterial({color:0x53504a});
  const darkMat=new THREE.MeshLambertMaterial({color:0x2c2a28});
  const towerInfo={x:0,z:-205,r:9};
  const neonColors=[0x29d7ff,0xff4d94,0xffd166,0x9d6bff];
  function addRooftop(x,z,w,d,topY){
    const n=1+Math.floor(rng()*3);
    for(let i=0;i<n;i++){
      const bw=2+rng()*4,bh=1+rng()*2.2;
      const b=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,bw*0.8),darkMat);
      b.position.set(x+(rng()-0.5)*(w-bw),topY+bh/2,z+(rng()-0.5)*(d-bw*0.8));
      scene.add(b);
    }
    if(rng()<0.5){
      const tank=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,2.4,10),new THREE.MeshLambertMaterial({color:0x4a5578}));
      tank.position.set(x+w*0.25,topY+1.4,z-d*0.25);scene.add(tank);
    }
    if(rng()<0.6){
      const a=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.35,7,6),new THREE.MeshLambertMaterial({color:0x6a7299}));
      a.position.set(x,topY+3.5,z);scene.add(a);
      const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(225,29,72,1)',32),transparent:true,depthWrite:false}));
      s.scale.set(2.6,2.6,1);s.position.set(x,topY+7.2,z);scene.add(s);
    }
  }
  for(const bx of blockCenters)for(const bz of blockCenters){
    if(bx===0&&bz===0)continue;
    const per=rng()<0.65?1:2;
    for(let k=0;k<per;k++){
      const w=rng()*16+16,d=rng()*16+16;
      const h=rng()<0.3?rng()*42+20:rng()*20+10;
      const ox=(rng()-0.5)*(56-w),oz=(rng()-0.5)*(56-d);
      const x=bx+ox,z=bz+oz;
      const type=Math.floor(rng()*3);
      /* sidewalk slab */
      const walk=new THREE.Mesh(new THREE.BoxGeometry(w+7,0.14,d+7),panelMat);
      walk.position.set(x,0.09,z);scene.add(walk);
      const tex=winTexes[Math.floor(rng()*winTexes.length)].clone();tex.needsUpdate=true;
      const wrapType=type===1;
      tex.repeat.set(wrapType?Math.max(2,Math.round(w/6)):Math.max(1,Math.round(w/8)),Math.max(1,Math.round(h/6)));
      const wallMat=new THREE.MeshStandardMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0.6,color:0x9a948c,roughness:0.85,metalness:0.15});
      winMats.push(wallMat);
      let topY=h;
      if(type===0){ /* stepped tower */
        const h1=h*0.72;
        const b1=new THREE.Mesh(new THREE.BoxGeometry(w,h1,d),[wallMat,wallMat,darkMat,darkMat,wallMat,wallMat]);
        b1.position.set(x,h1/2,z);scene.add(b1);
        const w2=w*0.68,d2=d*0.68,h2=h*0.28;
        const tex2=tex.clone();tex2.needsUpdate=true;tex2.repeat.set(2,Math.max(1,Math.round(h2/6)));
        const wall2=wallMat.clone();wall2.map=tex2;wall2.emissiveMap=tex2;winMats.push(wall2);
        const b2=new THREE.Mesh(new THREE.BoxGeometry(w2,h2,d2),[wall2,wall2,darkMat,darkMat,wall2,wall2]);
        b2.position.set(x,h1+h2/2,z);scene.add(b2);
        topY=h1+h2;
        const crownMat=new THREE.MeshBasicMaterial({color:neonColors[Math.floor(rng()*neonColors.length)]});neonList.push({m:crownMat,c:crownMat.color.clone()});
        const crown=new THREE.Mesh(new THREE.BoxGeometry(w2+0.4,0.6,d2+0.4),crownMat);
        crown.position.set(x,topY+0.2,z);scene.add(crown);
      }else if(type===1){ /* cylindrical tower */
        const r=w*0.42;
        const c=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,16),wallMat);
        c.position.set(x,h/2,z);scene.add(c);
        topY=h;
        const cap=new THREE.Mesh(new THREE.SphereGeometry(r,14,8,0,Math.PI*2,0,Math.PI/2),darkMat);
        cap.position.set(x,topY,z);scene.add(cap);
      }else{ /* slab with light strip */
        const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),[wallMat,wallMat,darkMat,darkMat,wallMat,wallMat]);
        b.position.set(x,h/2,z);scene.add(b);
        const stripMat=new THREE.MeshBasicMaterial({color:neonColors[Math.floor(rng()*neonColors.length)]});neonList.push({m:stripMat,c:stripMat.color.clone()});
        const strip=new THREE.Mesh(new THREE.BoxGeometry(0.5,h*0.85,0.3),stripMat);
        strip.position.set(x+w/2+0.2,h*0.5,z);scene.add(strip);
      }
      colliders.push({x,z,hw:Math.max(w,d)/2+0.6,hd:Math.max(w,d)/2+0.6});
      buildingsInfo.push({x,z,w:Math.max(w,d),d:Math.max(w,d),h});
      /* glowing entrance on -z face */
      const doorMat=new THREE.MeshBasicMaterial({color:0xff6a3c});doorMats.push(doorMat);
      const door=new THREE.Mesh(new THREE.BoxGeometry(2.4,2.8,0.25),doorMat);
      door.position.set(x,1.4,z-(type===1?w*0.42:d)/2-0.14);scene.add(door);
      const doorGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(255,233,176,0.9)',64),transparent:true,opacity:0.55,depthWrite:false}));doorGlows.push(doorGlow);
      doorGlow.scale.set(5,4,1);doorGlow.position.set(x,1.8,z-(type===1?w*0.42:d)/2-1);scene.add(doorGlow);
      /* billboard */
      if(h>18&&rng()<0.55){
        const bcol=neonColors[Math.floor(rng()*neonColors.length)];
        const bbMat=new THREE.MeshBasicMaterial({color:bcol,side:THREE.DoubleSide});neonList.push({m:bbMat,c:bbMat.color.clone()});
        const bb=new THREE.Mesh(new THREE.PlaneGeometry(7,3.4),bbMat);
        bb.position.set(x,h*0.6,z+(type===1?w*0.42:d)/2+0.3);scene.add(bb);
      }
      addRooftop(x,z,w,d,type===1?h:topY);
    }
  }

  /* ---------- habitat domes ---------- */
  const domePos=[{x:-90,z:40},{x:96,z:-38}];
  for(const dp of domePos){
    const dome=new THREE.Mesh(new THREE.SphereGeometry(15,24,14,0,Math.PI*2,0,Math.PI/2),
      new THREE.MeshStandardMaterial({color:0x6fd8ff,transparent:true,opacity:0.30,roughness:0.15,metalness:0.4,emissive:0x2a6a9f,emissiveIntensity:0.6}));
    dome.position.set(dp.x,0,dp.z);scene.add(dome);
    const ribs=new THREE.Mesh(new THREE.SphereGeometry(15.15,12,7,0,Math.PI*2,0,Math.PI/2),new THREE.MeshBasicMaterial({color:0x8fe3ff,wireframe:true,transparent:true,opacity:0.35}));
    ribs.position.set(dp.x,0,dp.z);scene.add(ribs);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(15.4,15.8,1.6,24),new THREE.MeshLambertMaterial({color:0x2a2342}));
    base.position.set(dp.x,0.8,dp.z);scene.add(base);
    const gl=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(120,220,255,1)',64),transparent:true,opacity:0.5,depthWrite:false}));
    gl.scale.set(32,32,1);gl.position.set(dp.x,6,dp.z);scene.add(gl);
    colliders.push({x:dp.x,z:dp.z,r:15.8});
  }
  world.domes=domePos;

  /* ---------- central relay tower ---------- */
  {
    const t=new THREE.Mesh(new THREE.CylinderGeometry(1.6,7,92,10),new THREE.MeshStandardMaterial({color:0x454070,roughness:0.6,metalness:0.55}));
    t.position.set(towerInfo.x,46,towerInfo.z);scene.add(t);
    for(let i=0;i<5;i++){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(5-i*0.8,0.25,6,20),new THREE.MeshBasicMaterial({color:0x29d7ff,transparent:true,opacity:0.5}));
      ring.rotation.x=Math.PI/2;ring.position.set(towerInfo.x,14+i*16,towerInfo.z);scene.add(ring);
    }
    const dish=new THREE.Mesh(new THREE.SphereGeometry(6,16,10,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0xcdd8ff,metalness:0.7,roughness:0.3}));
    dish.position.set(towerInfo.x,78,towerInfo.z);dish.rotation.x=Math.PI*0.85;scene.add(dish);
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(225,29,72,1)',64),transparent:true,depthWrite:false}));
    s.scale.set(9,9,1);s.position.set(towerInfo.x,93,towerInfo.z);scene.add(s);
    world.towerBlink=s;
    colliders.push({x:towerInfo.x,z:towerInfo.z,r:8});
  }

  /* ---------- landing pad ---------- */
  {
    const pad=new THREE.Mesh(new THREE.CylinderGeometry(12,12,0.4,24),new THREE.MeshLambertMaterial({color:0x242038}));
    pad.position.set(110,0.25,-64);scene.add(pad);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(10,0.4,8,32),new THREE.MeshBasicMaterial({color:0xffb45e}));
    ring.rotation.x=Math.PI/2;ring.position.set(110,0.5,-64);scene.add(ring);
    const hMat=new THREE.MeshBasicMaterial({color:0xffb45e,transparent:true,opacity:0.85});
    const h1=new THREE.Mesh(new THREE.BoxGeometry(3,0.06,8),hMat);h1.position.set(110,0.5,-64);scene.add(h1);
    const h2=new THREE.Mesh(new THREE.BoxGeometry(8,0.06,3),hMat);h2.position.set(110,0.5,-64);scene.add(h2);
  }

  /* ---------- crates + pipes ---------- */
  {
    const crateMat=new THREE.MeshStandardMaterial({color:0x4a5a85,roughness:0.75,metalness:0.3});
    const crateGeo=new THREE.BoxGeometry(1.5,1.5,1.5);
    const inst=new THREE.InstancedMesh(crateGeo,crateMat,48);
    const m4=new THREE.Matrix4();let ci=0;
    for(let i=0;i<48;i++){
      const side=rng()<0.5;
      const x=side?(rng()<0.5?-111:111)+(rng()-0.5)*3:(rng()-0.5)*400;
      const z=side?(rng()-0.5)*400:(rng()<0.5?-111:111)+(rng()-0.5)*3;
      m4.makeTranslation(x,0.75+(rng()<0.3?1.5:0),z);inst.setMatrixAt(ci++,m4);
      if(rng()<0.3&&ci<48){m4.makeTranslation(x+2,0.75,z+1);inst.setMatrixAt(ci++,m4);}
      if(ci>=48)break;
    }
    inst.count=ci;inst.instanceMatrix.needsUpdate=true;scene.add(inst);
    const pipeMat=new THREE.MeshStandardMaterial({color:0x5a6590,metalness:0.6,roughness:0.4});
    for(let i=0;i<8;i++){
      const p=new THREE.Mesh(new THREE.CylinderGeometry(0.9,0.9,26,10),pipeMat);
      p.rotation.z=Math.PI/2;p.position.set(-90+i*24,1.2,-104);scene.add(p);
    }
  }

  /* ---------- street lamps ---------- */
  {
    const glow=glowTexture('rgba(140,220,255,1)',64);
    for(const s of streets)for(const a of [-148,-74,0,74,148]){
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.18,7,6),new THREE.MeshLambertMaterial({color:0x343450}));
      pole.position.set(s,3.5,a);scene.add(pole);
      const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,transparent:true,opacity:0.95,depthWrite:false}));
      sp.scale.set(4.5,4.5,1);sp.position.set(s,7.2,a);scene.add(sp);
      const pl=new THREE.PointLight(0x9fd8ff,0.55,32);pl.position.set(s,7,a);scene.add(pl);
    }
  }

  /* ---------- glow plants ---------- */
  {
    const geo=new THREE.ConeGeometry(0.3,1.5,6);
    const mat=new THREE.MeshBasicMaterial({color:0x39f0c8});
    const inst=new THREE.InstancedMesh(geo,mat,420);
    const m4=new THREE.Matrix4();const posArr=new Float32Array(420*3);
    for(let i=0;i<420;i++){
      const a=rng()*Math.PI*2,d=250+rng()*480;
      const x=Math.cos(a)*d,z=Math.sin(a)*d;const h=terrainHeight(x,z);
      m4.makeTranslation(x,h+0.7,z);inst.setMatrixAt(i,m4);
      posArr[i*3]=x;posArr[i*3+1]=h+1.2;posArr[i*3+2]=z;
    }
    inst.instanceMatrix.needsUpdate=true;scene.add(inst);
    const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.BufferAttribute(posArr,3));
    scene.add(new THREE.Points(g2,new THREE.PointsMaterial({color:0x66ffe0,size:1.4,map:glowTexture('rgba(80,255,210,1)',32),transparent:true,opacity:0.75,depthWrite:false})));
  }

  /* ---------- rocks ---------- */
  {
    const geo=new THREE.DodecahedronGeometry(1,0);
    const mat=new THREE.MeshStandardMaterial({color:0x4a3860,roughness:1});
    const inst=new THREE.InstancedMesh(geo,mat,220);
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new THREE.Vector3(),p=new THREE.Vector3();
    for(let i=0;i<220;i++){
      const a=rng()*Math.PI*2,d=200+rng()*500;
      const x=Math.cos(a)*d,z=Math.sin(a)*d;const s=1+rng()*4;
      p.set(x,terrainHeight(x,z)+s*0.3,z);
      q.setFromEuler(new THREE.Euler(rng()*3,rng()*3,rng()*3));sc.setScalar(s);
      m4.compose(p,q,sc);inst.setMatrixAt(i,m4);
      colliders.push({x,z,r:s*0.8});
    }
    inst.instanceMatrix.needsUpdate=true;scene.add(inst);
  }

  /* ---------- beacons ---------- */
  const beaconDef=[{x:0,z:-120},{x:150,z:60},{x:-180,z:-40},{x:0,z:-285}];
  for(const b of beaconDef){
    const grp=new THREE.Group();grp.position.set(b.x,terrainHeight(b.x,b.z),b.z);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(2.4,3,1.2,12),new THREE.MeshStandardMaterial({color:0x454070,metalness:0.5,roughness:0.5}));
    base.position.y=0.6;grp.add(base);
    const core=new THREE.Mesh(new THREE.CylinderGeometry(0.4,0.4,3.4,8),new THREE.MeshBasicMaterial({color:0x9ff3ff}));
    core.position.y=2.6;grp.add(core);
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.4,2.6,90,10,1,true),
      new THREE.MeshBasicMaterial({color:0x6ee7ff,transparent:true,opacity:0.22,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    beam.position.y=48;grp.add(beam);
    const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(110,231,255,1)',64),transparent:true,depthWrite:false}));
    glow.scale.set(15,15,1);glow.position.y=4;grp.add(glow);
    scene.add(grp);
    beaconPts.push({x:b.x,z:b.z,group:grp,glow});
  }
  world.tower=towerInfo;
  world.generator={x:82,z:-150};
  world.drlin={x:-90,z:28};
  world.final={x:0,z:-285};

  /* ---------- shards (on roads, always reachable) ---------- */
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

  /* ---------- dust ---------- */
  const dustN=260,dustPos=new Float32Array(dustN*3);
  for(let i=0;i<dustN;i++){dustPos[i*3]=(rng()-0.5)*60;dustPos[i*3+1]=rng()*14;dustPos[i*3+2]=(rng()-0.5)*60;}
  const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPos,3));
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xb9a3e0,size:0.35,transparent:true,opacity:0.55,depthWrite:false}));
  scene.add(dust);
  world.dust=dust;

    /* ---------- surface detail: rocks, tufts, extraction pad ---------- */
  {
    const detail=new THREE.Group();
    const rockMat=new THREE.MeshStandardMaterial({color:0x6b5f8a,roughness:0.95,metalness:0.05});
    const rockGeo=new THREE.DodecahedronGeometry(1,0);
    for(let i=0;i<90;i++){
      const x=(Math.random()*2-1)*430,z=(Math.random()*2-1)*430;
      if(Math.abs(x)<240&&z>-260&&z<245)continue;
      const r=new THREE.Mesh(rockGeo,rockMat);
      const s=0.35+Math.random()*1.5;
      r.scale.set(s,s*(0.6+Math.random()*0.5),s);
      r.position.set(x,terrainHeight(x,z)+s*0.25,z);
      r.rotation.y=Math.random()*7;r.rotation.x=(Math.random()-0.5)*0.6;
      detail.add(r);
    }
    const grassMat=new THREE.MeshStandardMaterial({color:0x3e7d6e,roughness:0.9});
    const grassGeo=new THREE.ConeGeometry(0.09,0.55,5);
    for(let i=0;i<260;i++){
      const x=(Math.random()*2-1)*460,z=(Math.random()*2-1)*460;
      if(Math.abs(x)<242&&z>-262&&z<247)continue;
      const tuft=new THREE.Mesh(grassGeo,grassMat);
      tuft.position.set(x,terrainHeight(x,z)+0.18,z);
      tuft.rotation.z=(Math.random()-0.5)*0.5;tuft.rotation.x=(Math.random()-0.5)*0.5;
      tuft.scale.setScalar(0.7+Math.random()*0.9);
      detail.add(tuft);
    }
    scene.add(detail);
  }
  /* extraction pad: the final mission LZ */
  {
    const py=terrainHeight(60,-240);
    const pad=new THREE.Mesh(new THREE.CylinderGeometry(9,9,0.3,28),new THREE.MeshStandardMaterial({color:0x24304a,roughness:0.5,metalness:0.4}));
    pad.position.set(60,py+0.15,-240);scene.add(pad);
    const lzRing=new THREE.Mesh(new THREE.TorusGeometry(7.4,0.35,8,40),new THREE.MeshBasicMaterial({color:0x7df3ff}));
    lzRing.rotation.x=Math.PI/2;lzRing.position.set(60,py+0.4,-240);scene.add(lzRing);
    const pillar=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,6,8),new THREE.MeshStandardMaterial({color:0x2a3550,metalness:0.6,roughness:0.3}));
    pillar.position.set(66,py+3,-246);scene.add(pillar);
    const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.35,10,8),new THREE.MeshBasicMaterial({color:0x7df3ff}));
    beacon.position.set(66,py+6.2,-246);scene.add(beacon);
  }
  /* ---------- v4: trees, streetlights, ground patches ---------- */
  {
    const trunkMat=new THREE.MeshStandardMaterial({color:0x5a4632,roughness:0.9});
    const leafA=new THREE.MeshStandardMaterial({color:0x2f7d46,roughness:0.85});
    const leafB=new THREE.MeshStandardMaterial({color:0x3f9e5d,roughness:0.85});
    for(let i=0;i<26;i++){
      const x=(Math.random()*2-1)*220,z=-40+(Math.random()*2-1)*175;
      if(Math.abs(x)<12)continue;
      const h=2.2+Math.random()*1.8;
      const t=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.2,h,6),trunkMat);
      t.position.set(x,terrainHeight(x,z)+h/2,z);
      const c1=new THREE.Mesh(new THREE.ConeGeometry(1.15,1.7,7),Math.random()>0.5?leafA:leafB);c1.position.y=h+0.55;
      const c2=new THREE.Mesh(new THREE.ConeGeometry(0.8,1.2,7),leafA);c2.position.y=h+1.45;
      t.add(c1);t.add(c2);scene.add(t);
    }
    const poleMat=new THREE.MeshStandardMaterial({color:0x2a3550,metalness:0.6,roughness:0.4});
    const lampMat=new THREE.MeshBasicMaterial({color:0xffe9b0});
    for(let i=0;i<10;i++){
      const z=50-i*34,side=i%2?5.2:-5.2;
      const p=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.09,4.4,6),poleMat);
      p.position.set(side,terrainHeight(side,z)+2.2,z);
      const arm=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,1.4,6),poleMat);
      arm.rotation.z=Math.PI/2;arm.position.set(side>0?-0.6:0.6,4.3,0);p.add(arm);
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6),lampMat);
      lamp.position.set(side>0?-1.25:1.25,4.22,0);p.add(lamp);
      scene.add(p);
    }
    const patchCols=[0x6b5b3e,0x4a7a3c,0x556b6e,0x7a6a45];
    for(let i=0;i<28;i++){
      const x=(Math.random()*2-1)*230,z=-40+(Math.random()*2-1)*180;
      const r=1.5+Math.random()*3.5;
      const patch=new THREE.Mesh(new THREE.CircleGeometry(r,10),
        new THREE.MeshStandardMaterial({color:patchCols[i%4],roughness:1}));
      patch.rotation.x=-Math.PI/2;
      patch.position.set(x,terrainHeight(x,z)+0.03,z);
      scene.add(patch);
    }
  }
  /* ---------- v5: jungle biome - dense trees and bushes in the east ---------- */
  {
    const jx=150,jz=90;
    const trunkMat=new THREE.MeshStandardMaterial({color:0x4a3826,roughness:0.95});
    const leafMat=new THREE.MeshStandardMaterial({color:0x1f6e38,roughness:0.85});
    const bushMat=new THREE.MeshStandardMaterial({color:0x2a7a3c,roughness:0.9});
    for(let i=0;i<90;i++){
      const a=Math.random()*Math.PI*2,r=Math.pow(Math.random(),0.6)*62;
      const x=jx+Math.cos(a)*r,z=jz+Math.sin(a)*r;
      const h=3+Math.random()*3.5;
      const t=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.26,h,6),trunkMat);
      t.position.set(x,terrainHeight(x,z)+h/2,z);
      const c=new THREE.Mesh(new THREE.SphereGeometry(1.3+Math.random()*0.9,7,5),leafMat);
      c.scale.y=0.75;c.position.y=h+0.6;t.add(c);scene.add(t);
    }
    for(let i=0;i<70;i++){
      const a=Math.random()*Math.PI*2,r=20+Math.random()*66;
      const x=jx+Math.cos(a)*r,z=jz+Math.sin(a)*r;
      const b=new THREE.Mesh(new THREE.SphereGeometry(0.5+Math.random()*0.5,6,4),bushMat);
      b.scale.y=0.6;b.position.set(x,terrainHeight(x,z)+0.3,z);scene.add(b);
    }
  }
  /* ---------- day / night cycle ---------- */
  const pal={
    day:{top:[0.25,0.52,0.90],mid:[0.55,0.78,0.96],hor:[0.98,0.92,0.80],sun:[1.0,0.97,0.88],sunI:1.9,fill:0.5,hs:[0.85,0.9,1.0],hg:[0.5,0.45,0.35],hI:0.9,fog:[0.80,0.88,0.97],fogD:0.0011},
    gold:{top:[0.18,0.28,0.62],mid:[0.85,0.55,0.45],hor:[1.0,0.62,0.32],sun:[1.0,0.55,0.25],sunI:1.5,fill:0.35,hs:[0.75,0.55,0.5],hg:[0.4,0.3,0.28],hI:0.7,fog:[0.85,0.62,0.45],fogD:0.0015},
    night:{top:[0.03,0.02,0.10],mid:[0.12,0.06,0.28],hor:[0.30,0.10,0.36],sun:[0.35,0.45,0.85],sunI:0.22,fill:0.12,hs:[0.25,0.2,0.5],hg:[0.1,0.07,0.16],hI:0.4,fog:[0.10,0.06,0.18],fogD:0.0019}
  };
  const mix=(a,b,f)=>a+(b-a)*f;
  const mix3=(a,b,f)=>[mix(a[0],b[0],f),mix(a[1],b[1],f),mix(a[2],b[2],f)];
  world.setDaylight=function(t){
    const ang=t*Math.PI*2,elev=Math.sin(ang);
    let A=pal.night,B=pal.night,f=0;
    if(elev>=0.30){A=pal.gold;B=pal.day;f=Math.min(1,(elev-0.30)/0.5);}
    else if(elev>-0.05){A=pal.night;B=pal.gold;f=Math.max(0,Math.min(1,(elev+0.05)/0.35));}
    const top=mix3(A.top,B.top,f),mid=mix3(A.mid,B.mid,f),hor=mix3(A.hor,B.hor,f);
    skyMat.uniforms.uTop.value.set(top[0],top[1],top[2]);
    skyMat.uniforms.uMid.value.set(mid[0],mid[1],mid[2]);
    skyMat.uniforms.uHor.value.set(hor[0],hor[1],hor[2]);
    const R=300;
    world.sun.position.set(Math.cos(ang)*R,Math.max(70,elev*R),150);
    const sc=mix3(A.sun,B.sun,f);
    world.sun.color.setRGB(sc[0],sc[1],sc[2]);
    world.sun.intensity=mix(A.sunI,B.sunI,f);
    world.fill.intensity=mix(A.fill,B.fill,f);
    const hs=mix3(A.hs,B.hs,f),hg=mix3(A.hg,B.hg,f);
    world.hemi.color.setRGB(hs[0],hs[1],hs[2]);
    world.hemi.groundColor.setRGB(hg[0],hg[1],hg[2]);
    world.hemi.intensity=mix(A.hI,B.hI,f);
    const fg=mix3(A.fog,B.fog,f);
    world.fog.color.setRGB(fg[0],fg[1],fg[2]);
    world.fog.density=mix(A.fogD,B.fogD,f);
    const nightF=1-Math.max(0,Math.min(1,(elev+0.05)/0.6));
    starsMat.opacity=0.9*nightF;
    moon1.material.opacity=0.95*nightF;
    moon2.material.opacity=0.55*nightF;
    for(const a of auroras)a.material.opacity=0.12*nightF;
    for(const n of neonList)n.m.color.copy(n.c).multiplyScalar(0.30+0.70*nightF);
    for(const w of winMats)w.emissiveIntensity=0.04+0.66*nightF;
    for(const d of doorMats)d.color.setRGB(1.0,0.42,0.24).multiplyScalar(0.25+0.75*nightF);
    for(const d of doorGlows)d.material.opacity=0.55*nightF;
  };
  world.setDaylight(0.34);

  /* ---------- colony decay: rubble, dead streetlights, overgrowth ---------- */
  {
    const rubMat=new THREE.MeshStandardMaterial({color:0x6e6a60,roughness:0.95});
    const poleMat=new THREE.MeshStandardMaterial({color:0x54565c,metalness:0.4,roughness:0.6});
    const tMat=new THREE.MeshStandardMaterial({color:0x4a3826,roughness:0.95});
    const lMat=new THREE.MeshStandardMaterial({color:0x3f7a34,roughness:0.85});
    const rubGeo=new THREE.BoxGeometry(1,1,1);
    for(let i=0;i<26;i++){
      const bx=(rng()-0.5)*420,bz=(rng()-0.5)*420;
      if(Math.abs(bx)<10||Math.abs(bz)<10)continue;
      const grp=new THREE.Group();
      const n=2+Math.floor(rng()*4);
      for(let k=0;k<n;k++){
        const sz=0.6+rng()*1.6;
        const m=new THREE.Mesh(rubGeo,rubMat);
        m.scale.set(sz,sz*(0.4+rng()*0.4),sz*(0.6+rng()*0.6));
        m.position.set((rng()-0.5)*4,sz*0.3,(rng()-0.5)*4);
        m.rotation.y=rng()*3;m.rotation.z=(rng()-0.5)*0.5;grp.add(m);
      }
      grp.position.set(bx,terrainHeight(bx,bz)+0.05,bz);grp.rotation.y=rng()*6;scene.add(grp);
    }
    for(let i=0;i<10;i++){
      const bx=(rng()-0.5)*440,bz=(rng()-0.5)*440;
      if(Math.abs(bx)<14||Math.abs(bz)<14)continue;
      const p=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.12,6.4,6),poleMat);
      p.position.set(bx,terrainHeight(bx,bz)+2.4,bz);
      p.rotation.z=(rng()<0.5?1:-1)*(0.25+rng()*0.5);
      scene.add(p);
    }
    for(let i=0;i<44;i++){
      const a=rng()*Math.PI*2,r=250+rng()*280;
      const x=Math.cos(a)*r,z=Math.sin(a)*r;
      const h=4+rng()*4;
      const t=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.3,h,6),tMat);
      t.position.set(x,terrainHeight(x,z)+h/2,z);
      const c=new THREE.Mesh(new THREE.SphereGeometry(1.3+rng()*0.9,7,5),lMat);
      c.scale.y=0.75;c.position.y=h+0.6;t.add(c);scene.add(t);
    }
  }
  scene.traverse(o=>{if(o.isMesh&&o.geometry&&o.geometry.type!=='PlaneGeometry'&&o.material&&o.material.transparent!==true&&o.material.type!=='ShaderMaterial'){o.castShadow=true;o.receiveShadow=true;}});
return world;
}
