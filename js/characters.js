/* AFTER EARTH — Realistic Articulated Tactical Protagonist (inspired by reference sheet),
   Civilians, Dr. Elena Lin, OM-8 Drone & Armored Sentinel Drones */
import * as THREE from '../lib/three.module.js';

export const HERO_PRESETS = {
  kael: {
    name: 'KAEL VANCE', role: 'Field Recon Specialist', level: 15,
    jacket: 0x2c333d, pants: 0x282f38, armor: 0x626c7a, accent: 0x38dcff,
    skin: '#d9a88a', hair: '#1d1714', cape: 0x303640, capeOn: true, beard: true,
    perk: { speed: 1.0, maxHp: 100, dmg: 1.0 },
  },
  mira: {
    name: 'MIRA SATO', role: 'Signal Cryptographer', level: 15,
    jacket: 0x2c3c4f, pants: 0x222933, armor: 0x6b7c90, accent: 0x49f0d8,
    skin: '#e0b79a', hair: '#181920', cape: 0x243448, capeOn: true, beard: false,
    perk: { speed: 1.12, maxHp: 95, dmg: 1.05 },
  },
  dev: {
    name: 'DEV RAO', role: 'Heavy Systems Engineer', level: 15,
    jacket: 0x3a342e, pants: 0x26292f, armor: 0x766c5c, accent: 0xffb23f,
    skin: '#b88362', hair: '#161311', cape: 0x302a24, capeOn: false, beard: true,
    perk: { speed: 0.94, maxHp: 125, dmg: 1.15 },
  },
};

export function makeHeroRig(texBank, opts = {}) {
  const cfg = Object.assign({
    jacket: 0x2c333d, pants: 0x282f38, armor: 0x626c7a, accent: 0x38dcff,
    skin: '#d9a88a', hair: '#1d1714', cape: 0x303640, capeOn: true, beard: true,
    decay: false,
    horns: false,
    seed: 1,
    isCivilian: false,
  }, opts);

  const g = new THREE.Group();
  const fabricNrm = texBank.cloneTiled(texBank.fabricNrm, 2, 2);
  const metalNrm = texBank.brushedMetalNrm;

  const matJacket = new THREE.MeshStandardMaterial({ color: cfg.jacket, roughness: 0.50, metalness: 0.18, normalMap: fabricNrm, normalScale: new THREE.Vector2(0.85, 0.85) });
  const matPants  = new THREE.MeshStandardMaterial({ color: cfg.pants,  roughness: 0.62, metalness: 0.12, normalMap: fabricNrm, normalScale: new THREE.Vector2(0.65, 0.65) });
  const matArmor  = new THREE.MeshStandardMaterial({ color: cfg.armor,  roughness: 0.26, metalness: 0.85, normalMap: metalNrm,  normalScale: new THREE.Vector2(0.5, 0.5) });
  const matStrap  = new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.55, metalness: 0.20 });
  const matBoot   = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.48, metalness: 0.26 });
  const matAccent = new THREE.MeshBasicMaterial({ color: cfg.accent });
  const matSkin   = new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.54, metalness: 0.02 });
  if (cfg.decay) { matSkin.roughness = 0.85; matSkin.color.offsetHSL(0.02, -0.05, -0.03); }
  const matHair   = new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.72, metalness: 0.08 });
  const matCape   = new THREE.MeshStandardMaterial({ color: cfg.cape, roughness: 0.76, metalness: 0.08, side: THREE.DoubleSide, normalMap: fabricNrm, normalScale: new THREE.Vector2(0.55, 0.55) });

  // Root hip pivot for natural breathing / landing bounce
  const body = new THREE.Group();
  g.add(body);

  /* ---- Sculpted Legs (human 1.82 m anatomical proportions!) ---- */
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, 0.94, 0);
    body.add(hip);

    // Tapered thigh via LatheGeometry
    const tPts = [new THREE.Vector2(0.062, -0.42), new THREE.Vector2(0.072, -0.26), new THREE.Vector2(0.088, -0.08), new THREE.Vector2(0.082, 0.02)];
    const thigh = new THREE.Mesh(new THREE.LatheGeometry(tPts, 14), matPants);
    thigh.scale.set(0.95, 1, 1.05);
    thigh.castShadow = true;
    hip.add(thigh);

    if (!cfg.isCivilian) {
      // Tactical thigh cargo pouch + leg straps
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.11), matStrap);
      pouch.position.set(side * 0.088, -0.20, 0.01);
      hip.add(pouch);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.011, 6, 16), matStrap);
      strap.rotation.x = Math.PI / 2; strap.position.y = -0.14;
      hip.add(strap);
      const strap2 = strap.clone(); strap2.position.y = -0.27;
      hip.add(strap2);
    }

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hip.add(knee);

    if (!cfg.isCivilian) {
      // Beveled metallic knee armor pad
      const kPad = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.11, 8), matArmor);
      kPad.scale.set(1.05, 1.0, 0.55);
      kPad.position.set(0, 0.0, 0.062);
      kPad.castShadow = true;
      knee.add(kPad);
    }

    // Tapered calf / cargo shin
    const sPts = [new THREE.Vector2(0.048, -0.41), new THREE.Vector2(0.064, -0.19), new THREE.Vector2(0.068, -0.04), new THREE.Vector2(0.060, 0.02)];
    const shin = new THREE.Mesh(new THREE.LatheGeometry(sPts, 14), matPants);
    shin.castShadow = true;
    knee.add(shin);

    // Rugged lug-sole combat boot
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.42, 0);
    knee.add(ankle);
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.14, 12), matBoot);
    bootShaft.position.set(0, 0.01, 0); bootShaft.castShadow = true; ankle.add(bootShaft);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.072, 0.22), matBoot);
    foot.position.set(0, -0.06, 0.052); foot.castShadow = true; ankle.add(foot);
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.049, 10, 8), matArmor);
    toeCap.scale.set(1.0, 0.62, 1.1); toeCap.position.set(0, -0.065, 0.145); ankle.add(toeCap);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.106, 0.026, 0.24), matStrap);
    sole.position.set(0, -0.095, 0.052); ankle.add(sole);

    return { hip, knee, ankle };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  /* ---- Sculpted Pelvis & V-Taper Athletic Torso ---- */
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.14, 14), matPants);
  pelvis.scale.set(1.12, 1, 0.78); pelvis.position.y = 0.96; pelvis.castShadow = true;
  body.add(pelvis);

  const torsoG = new THREE.Group();
  torsoG.position.y = 1.01;
  body.add(torsoG);

  const torsoPts = [
    new THREE.Vector2(0.145, 0.00),
    new THREE.Vector2(0.142, 0.10),
    new THREE.Vector2(0.165, 0.24),
    new THREE.Vector2(0.198, 0.39),
    new THREE.Vector2(0.175, 0.47),
    new THREE.Vector2(0.072, 0.50),
  ];
  const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), matJacket);
  torsoMesh.scale.set(1.16, 1.0, 0.72); torsoMesh.castShadow = true; torsoMesh.receiveShadow = true;
  torsoG.add(torsoMesh);

  if (!cfg.isCivilian) {
    // Utility belt with buckle & side ammo pouches
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.164, 0.055, 16), matStrap);
    belt.scale.set(1.12, 1, 0.80); belt.position.y = 0.02; torsoG.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.025), matArmor);
    buckle.position.set(0, 0.02, 0.132); torsoG.add(buckle);
    for (const px of [-0.14, 0.14, -0.09, 0.09]) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.09, 0.05), matStrap);
      pouch.position.set(px, 0.015, Math.abs(px) > 0.11 ? -0.10 : 0.115);
      pouch.castShadow = true; torsoG.add(pouch);
    }

    // Chest armor rig & diagonal tactical sling strap
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.22, 0.06), matArmor);
    chest.position.set(0, 0.34, 0.118); chest.rotation.x = -0.06; chest.castShadow = true;
    torsoG.add(chest);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.44, 0.018), matStrap);
    strap.position.set(0, 0.28, 0.146); strap.rotation.z = 0.56; torsoG.add(strap);

    // Glowing cyan V-shaped BACK CORE module (Screenshot 2 back view signature!)
    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.055), matArmor);
    backPlate.position.set(0, 0.34, -0.135); backPlate.castShadow = true; torsoG.add(backPlate);
    const coreGlow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.14, 0.018), matAccent);
    coreGlow.position.set(0, 0.35, -0.166); torsoG.add(coreGlow);
    for (const side of [-1, 1]) {
      const hStrap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.025), matStrap);
      hStrap.position.set(side * 0.10, 0.38, -0.15);
      hStrap.rotation.z = side * 0.48;
      torsoG.add(hStrap);
    }

    // Raised tactical collar & folded hoodie at back of neck (Screenshot 2!)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.095, 16, 1, true, 0.45, Math.PI * 2 - 0.9), matJacket);
    collar.position.set(0, 0.505, 0); collar.rotation.y = Math.PI;
    collar.material = matJacket.clone(); collar.material.side = THREE.DoubleSide;
    torsoG.add(collar);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 10), matJacket);
    hood.scale.set(1.1, 0.65, 0.9); hood.position.set(0, 0.475, -0.095); hood.castShadow = true;
    torsoG.add(hood);
  }

  /* ---- Flowing Physics-Simulated Cloak / Cape (Screenshot 1 diagonal shoulder drape!) ---- */
  const capeGeo = new THREE.PlaneGeometry(0.46, 1.04, 6, 10);
  capeGeo.translate(0, -0.52, 0);
  const capeMesh = new THREE.Mesh(capeGeo, matCape);
  capeMesh.position.set(-0.08, 0.44, -0.175);
  capeMesh.rotation.z = -0.14;
  capeMesh.castShadow = true;
  capeMesh.visible = !cfg.isCivilian && !!cfg.capeOn;
  torsoG.add(capeMesh);
  const capeBasePos = capeGeo.attributes.position.array.slice();

  /* ---- Sculpted Neck & Anatomical Head (Matches Screenshot 2 Close-Up!) ---- */
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.11, 12), matSkin);
  neck.position.set(0, 0.53, 0.005); neck.castShadow = true;
  torsoG.add(neck);

  const headG = new THREE.Group();
  headG.position.set(0, 0.655, 0.012);
  torsoG.add(headG);

  const faceTex = texBank.makeFaceTexture(cfg.skin, cfg.hair, cfg.beard, cfg.decay);
  const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.52, metalness: 0.02 });
  // Rotate sphere -PI/2 so U=0.5 (the painted face) points cleanly along +Z!
  const skullGeo = new THREE.SphereGeometry(0.106, 24, 20);
  skullGeo.rotateY(-Math.PI / 2);
  // Subtle sculpted jawline taper
  const hp = skullGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    y *= 1.18;
    if (y < 0) {
      const f = Math.min(1, -y / 0.12);
      x *= 1.0 - f * 0.24;
      if (z > 0) z += f * 0.018; // stronger chin
    }
    hp.setXYZ(i, x, y, z);
  }
  skullGeo.computeVertexNormals();
  const skull = new THREE.Mesh(skullGeo, headMat);
  skull.castShadow = true;
  headG.add(skull);

  // Subtle 3D sculpted nose & ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.044, 6), matSkin);
  nose.rotation.x = Math.PI * 0.48; nose.position.set(0, -0.006, 0.106); headG.add(nose);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), matSkin);
    ear.scale.set(0.45, 1.0, 0.7); ear.position.set(side * 0.098, -0.005, -0.008);
    headG.add(ear);
    const concha = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), matSkin);
    concha.scale.set(0.5, 0.85, 0.55);
    concha.position.set(side * 0.104, -0.006, -0.004);
    concha.rotation.y = side * 0.5;
    headG.add(concha);
  }

  // Tousled multi-lock layered hair (NOT a smooth cap!)
  const hairG = new THREE.Group();
  headG.add(hairG);
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), matHair);
  hairCrown.scale.set(1.0, 1.12, 1.06); hairCrown.position.set(0, 0.015, -0.006);
  hairG.add(hairCrown);
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2;
    const isFront = Math.cos(ang) > 0.3;
    const isEdge = !isFront && Math.sin(ang) > 0.55;
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.024 + (i % 4) * 0.007, isFront ? 0.095 : isEdge ? 0.14 : 0.115, 6), matHair);
    const r = 0.082;
    lock.position.set(Math.sin(ang) * r, isFront ? 0.095 : isEdge ? 0.045 : 0.068, Math.cos(ang) * r - 0.008);
    lock.rotation.set(Math.cos(ang) * (isFront ? 0.95 : isEdge ? -0.25 : -0.7), ang, Math.sin(ang) * 0.35);
    hairG.add(lock);
  }
  for (const side of [-1, 1]) {
    const burn = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.05, 0.028), matHair);
    burn.position.set(side * 0.093, -0.02, 0.036); burn.rotation.y = side * 0.35;
    hairG.add(burn);
  }

  /* ---- Articulated Arms, Pauldrons, Bracers & Wrist Telemetry ---- */
  function makeArm(side) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.255, 0.415, 0);
    torsoG.add(sh);

    if (!cfg.isCivilian) {
      // Sculpted gunmetal shoulder pauldron
      const paul = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), matArmor);
      paul.scale.set(1.1, 0.92, 1.18);
      paul.position.set(side * 0.018, 0.015, 0);
      paul.rotation.z = -side * 0.42; paul.castShadow = true;
      sh.add(paul);
      const glowDot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.012), matAccent);
      glowDot.position.set(side * 0.065, 0.045, 0.02); sh.add(glowDot);
    }

    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.29, 12), matJacket);
    up.position.y = -0.14; up.castShadow = true; sh.add(up);

    const el = new THREE.Group();
    el.position.set(0, -0.285, 0);
    sh.add(el);

    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.26, 12), cfg.isCivilian ? matJacket : matSkin);
    fore.position.y = -0.13; fore.castShadow = true; el.add(fore);

    if (!cfg.isCivilian) {
      // Tactical forearm sleeve cuff & wrist telemetry unit on left arm (Screenshot 2!)
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.045, 0.08, 10), matJacket);
      cuff.position.y = -0.02; el.add(cuff);
      // Sculpted tactical glove with individual fingers + thumb
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.075, 0.052), matBoot);
      palm.position.set(0, -0.258, 0.002); palm.castShadow = true; el.add(palm);
      const knuckleRow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.048), matStrap);
      knuckleRow.position.set(0, -0.292, 0.002); el.add(knuckleRow);
      for (let fi = 0; fi < 4; fi++) {
        const fg = new THREE.Mesh(new THREE.BoxGeometry(0.0115, 0.06, 0.0125), matBoot);
        fg.position.set(-0.021 + fi * 0.014, -0.326, 0.004);
        fg.rotation.x = fi === 0 ? 0.22 : fi === 3 ? -0.16 : 0.05;
        el.add(fg);
      }
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.05, 0.013), matBoot);
      thumb.position.set(-side * 0.031, -0.283, 0.022);
      thumb.rotation.z = side * 0.55; thumb.rotation.x = 0.3;
      el.add(thumb);
      if (side === -1) {
        const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.06, 0.068), matArmor);
        wrist.position.set(0, -0.20, 0); el.add(wrist);
        const wGlow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.036, 0.012), matAccent);
        wGlow.position.set(-0.02, -0.20, 0.035); el.add(wGlow);
      }
    } else {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), matSkin);
      hand.position.y = -0.27; el.add(hand);
    }

    return { sh, el };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  /* ---- Detailed Modular Tactical Rifle (Slung on Back ↔ Drawn in Hands!) ---- */
  const rifle = new THREE.Group();
  let muzzleTip = null;
  if (!cfg.isCivilian) {
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x353c46, roughness: 0.30, metalness: 0.85, normalMap: metalNrm });
    const gunTrim  = new THREE.MeshStandardMaterial({ color: 0x707d8f, roughness: 0.24, metalness: 0.90 });
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.10, 0.44), gunMetal); rec.castShadow = true; rifle.add(rec);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.068, 0.29), gunTrim); guard.position.set(0, 0.012, 0.30); rifle.add(guard);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.34, 10), gunTrim);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.016, 0.54); rifle.add(barrel);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.15, 0.058), gunMetal);
    mag.position.set(0, -0.095, 0.06); mag.rotation.x = -0.18; rifle.add(mag);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.095, 0.24), gunMetal);
    stock.position.set(0, -0.01, -0.29); rifle.add(stock);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.050, 0.10), gunTrim);
    optic.position.set(0, 0.070, 0.02); rifle.add(optic);
    muzzleTip = new THREE.Object3D();
    muzzleTip.position.set(0, 0.016, 0.72);
    rifle.add(muzzleTip);

    // Default: slung diagonally OUTSIDE the back harness & cape just like Screenshot 1!
    rifle.position.set(0.06, 0.29, -0.27);
    rifle.rotation.set(0.10, Math.PI, -0.82);
    torsoG.add(rifle);
  }
  let rifleEquipped = false;
  function setRifleEquipped(eq) {
    if (cfg.isCivilian || rifleEquipped === eq) return;
    rifleEquipped = eq;
    if (eq) {
      armR.el.add(rifle);
      rifle.position.set(0, -0.24, 0.18);
      rifle.rotation.set(Math.PI * 0.5, 0, 0);
    } else {
      torsoG.add(rifle);
      rifle.position.set(0.06, 0.29, -0.27);
      rifle.rotation.set(0.10, Math.PI, -0.82);
    }
  }

  /* ---- Infected decay extras: necrotic lumps, tattered strips, boss horns ---- */
  if (cfg.decay) {
    let lsd = 3 + (cfg.seed || 1) * 17;
    const lr = () => { lsd = (lsd * 16807) % 2147483647; return lsd / 2147483647; };
    const lumpMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(cfg.skin).offsetHSL(0.03, 0.05, -0.16), roughness: 0.9 });
    const lumpCount = 4 + Math.floor(lr() * 3);
    for (let i = 0; i < lumpCount; i++) {
      const lump = new THREE.Mesh(new THREE.SphereGeometry(0.018 + lr() * 0.02, 7, 6), lumpMat);
      if (i < 2) lump.position.set((lr() - 0.5) * 0.12, 0.04 + lr() * 0.06, 0.07 + lr() * 0.02);
      else lump.position.set((lr() - 0.5) * 0.2, 0.2 + lr() * 0.5, (lr() - 0.5) * 0.3);
      headG.add(lump);
    }
    for (let i = 0; i < 3; i++) {
      const tear = new THREE.Mesh(new THREE.PlaneGeometry(0.05 + lr() * 0.05, 0.16 + lr() * 0.1), new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.95, side: THREE.DoubleSide }));
      tear.position.set((lr() - 0.5) * 0.34, 0.08 + lr() * 0.3, (i % 2 === 0 ? 1 : -1) * 0.16);
      tear.rotation.set((lr() - 0.5) * 0.4, 0, (lr() - 0.5) * 0.5);
      torsoG.add(tear);
    }
    if (cfg.horns) {
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.13, 7), new THREE.MeshStandardMaterial({ color: 0x2a2126, roughness: 0.35, metalness: 0.4 }));
        horn.position.set(side * 0.075, 0.095, -0.02);
        horn.rotation.z = side * 0.95;
        headG.add(horn);
      }
    }
  }

  /* ---- Soft contact shadow disc (subtle grounding even when shadows low) ---- */
  const contactSh = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  contactSh.rotation.x = -Math.PI / 2; contactSh.position.y = 0.025;
  g.add(contactSh);

  /* ---- Customization API ---- */
  function applyLook(look) {
    if (look.jacket !== undefined) matJacket.color.setHex(look.jacket);
    if (look.pants !== undefined) matPants.color.setHex(look.pants);
    if (look.armor !== undefined) matArmor.color.setHex(look.armor);
    if (look.accent !== undefined) matAccent.color.setHex(look.accent);
    if (look.cape !== undefined) matCape.color.setHex(look.cape);
    if (look.capeOn !== undefined && !cfg.isCivilian) capeMesh.visible = !!look.capeOn;
    if (look.skin !== undefined || look.hair !== undefined || look.beard !== undefined || look.decay !== undefined) {
      const sk = look.skin ?? cfg.skin, hr = look.hair ?? cfg.hair, bd = look.beard ?? cfg.beard, dc = look.decay ?? cfg.decay, hn = look.horns ?? cfg.horns;
      cfg.skin = sk; cfg.hair = hr; cfg.beard = bd; cfg.decay = dc; cfg.horns = hn;
      matSkin.color.set(sk);
      matHair.color.set(hr);
      const nt = texBank.makeFaceTexture(sk, hr, bd, dc);
      headMat.map.dispose();
      headMat.map = nt;
      headMat.needsUpdate = true;
    }
  }

  /* ---- Procedural Animation Controller ---- */
  let animT = 0;
  function flashHit(on) {
    matJacket.emissive.setHex(on ? 0xff3b3b : 0x000000);
    matJacket.emissiveIntensity = on ? 0.65 : 0;
    matArmor.emissive.setHex(on ? 0xff5a5a : 0x000000);
    matArmor.emissiveIntensity = on ? 0.45 : 0;
  }

  function animate(dt, state = {}) {
    const {
      speed = 0, sprint = false, crouch = false, airborne = false, swim = false,
      aiming = false, turnDelta = 0, dodge = 0, zombie = false, recoil = 0,
      stagger = 0, dead = false,
    } = state;
    animT += dt;

    if (dead) {
      body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, -Math.PI * 0.48, Math.min(1, dt * 7));
      body.position.y = THREE.MathUtils.lerp(body.position.y, 0.16, Math.min(1, dt * 7));
      armL.sh.rotation.set(-0.6, 0, -0.5);
      armR.sh.rotation.set(-0.4, 0, 0.6);
      return;
    }

    // Combat Dodge Roll tuck (360° flip!)
    if (dodge > 0) {
      const p = 1 - dodge;
      body.rotation.x = p * Math.PI * 2;
      body.position.y = Math.sin(p * Math.PI) * 0.35 - 0.15;
      legL.hip.rotation.x = -1.2; legR.hip.rotation.x = -1.2;
      legL.knee.rotation.x = 1.6; legR.knee.rotation.x = 1.6;
      armL.sh.rotation.set(-0.8, 0, 0.4); armR.sh.rotation.set(-0.8, 0, -0.4);
      return;
    } else {
      body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, stagger > 0 ? -0.28 : 0, Math.min(1, dt * 12));
    }

    // Breathing + subtle height offsets
    const breathe = Math.sin(animT * 1.9) * 0.008;
    body.position.y = crouch ? -0.24 : (swim ? -0.55 : 0);
    torsoG.position.y = 1.01 + breathe;

    if (swim) {
      const k = Math.sin(animT * 5.2);
      torsoG.rotation.x = 0.65;
      armL.sh.rotation.set(-1.8 + k * 0.9, 0, 0.35);
      armR.sh.rotation.set(-1.8 - k * 0.9, 0, -0.35);
      legL.hip.rotation.x = -k * 0.45; legR.hip.rotation.x = k * 0.45;
      legL.knee.rotation.x = 0.25; legR.knee.rotation.x = 0.25;
    } else if (airborne) {
      torsoG.rotation.x = 0.18;
      legL.hip.rotation.x = -0.42; legL.knee.rotation.x = 0.62;
      legR.hip.rotation.x = 0.28;  legR.knee.rotation.x = 0.48;
      armL.sh.rotation.set(-0.45, 0, 0.36); armR.sh.rotation.set(-0.35, 0, -0.36);
    } else if (speed > 0.25) {
      const freq = sprint ? 12.2 : zombie ? 5.8 : crouch ? 5.6 : 8.2;
      const amp = sprint ? 0.82 : zombie ? 0.42 : crouch ? 0.38 : 0.52;
      const ph = animT * freq;
      const s = Math.sin(ph), c = Math.cos(ph);

      legL.hip.rotation.x = s * amp;
      legR.hip.rotation.x = -s * amp;
      legL.knee.rotation.x = Math.max(0, -c) * amp * 1.25;
      legR.knee.rotation.x = Math.max(0, c) * amp * 1.25;
      torsoG.position.y = 1.01 + Math.abs(Math.sin(ph)) * (sprint ? 0.068 : 0.028);
      torsoG.rotation.x = sprint ? 0.24 : zombie ? 0.32 : crouch ? 0.24 : 0.07;
      torsoG.rotation.y = -s * (sprint ? 0.11 : 0.07);
      torsoG.rotation.z = THREE.MathUtils.clamp(-turnDelta * 2.8, -0.18, 0.18) + (zombie ? Math.sin(animT * 3.1) * 0.10 : 0);

      if (zombie) {
        armL.sh.rotation.set(-1.35 + Math.sin(animT * 4.2) * 0.12, 0, 0.22);
        armR.sh.rotation.set(-1.42 - Math.sin(animT * 3.8) * 0.12, 0, -0.22);
        armL.el.rotation.x = -0.3; armR.el.rotation.x = -0.35;
      } else if (!aiming) {
        armL.sh.rotation.set(-s * amp * 0.88, 0, 0.12);
        armR.sh.rotation.set(s * amp * 0.88, 0, -0.12);
        armL.el.rotation.x = sprint ? -1.05 : (-0.30 - Math.max(0, s) * 0.45);
        armR.el.rotation.x = sprint ? -1.05 : (-0.30 - Math.max(0, -s) * 0.45);
      }
    } else {
      legL.hip.rotation.x = THREE.MathUtils.lerp(legL.hip.rotation.x, crouch ? -0.45 : 0, dt * 8);
      legR.hip.rotation.x = THREE.MathUtils.lerp(legR.hip.rotation.x, crouch ? -0.45 : 0, dt * 8);
      legL.knee.rotation.x = THREE.MathUtils.lerp(legL.knee.rotation.x, crouch ? 0.85 : 0.04, dt * 8);
      legR.knee.rotation.x = THREE.MathUtils.lerp(legR.knee.rotation.x, crouch ? 0.85 : 0.04, dt * 8);
      torsoG.rotation.x = THREE.MathUtils.lerp(torsoG.rotation.x, zombie ? 0.28 : crouch ? 0.26 : 0, dt * 8);
      torsoG.rotation.z = THREE.MathUtils.lerp(torsoG.rotation.z, 0, dt * 8);
      torsoG.rotation.y = Math.sin(animT * 0.7) * 0.03;
      if (zombie) {
        armL.sh.rotation.set(-1.25 + Math.sin(animT * 2.1) * 0.08, 0, 0.2);
        armR.sh.rotation.set(-1.32 - Math.sin(animT * 2.1) * 0.08, 0, -0.2);
      } else if (!aiming) {
        armL.sh.rotation.set(Math.sin(animT * 1.4) * 0.03, 0, 0.11);
        armR.sh.rotation.set(-Math.sin(animT * 1.4) * 0.03, 0, -0.11);
        armL.el.rotation.x = -0.14;
        armR.el.rotation.x = -0.14;
      }
    }

    // Two-handed tactical aiming rifle pose + recoil kick!
    if (aiming && !cfg.isCivilian) {
      setRifleEquipped(true);
      const kick = recoil * 0.18;
      armR.sh.rotation.set(-1.38 - kick, -0.12, -0.10);
      armR.el.rotation.x = -0.18 - kick * 0.6;
      armL.sh.rotation.set(-1.18 - kick * 0.7, 0.56, 0.22);
      armL.el.rotation.x = -0.78;
      torsoG.rotation.y = -0.18;
    } else if (!cfg.isCivilian && speed > 0.2 && !aiming && !zombie) {
      setRifleEquipped(false);
    }

    // Dynamic cape billowing with wind, running speed & turning inertia!
    if (capeMesh.visible) {
      const p = capeGeo.attributes.position;
      const windPush = 0.22 + Math.min(0.72, speed * 0.072) + (airborne ? 0.35 : 0);
      for (let i = 0; i < p.count; i++) {
        const bx = capeBasePos[i * 3], by = capeBasePos[i * 3 + 1], bz = capeBasePos[i * 3 + 2];
        const row = Math.min(1, -by / 1.04);
        const flutter = Math.sin(animT * (2.6 + speed * 0.62) + bx * 5.2 - row * 4.4) * (0.045 + speed * 0.015);
        const sideSway = -turnDelta * 2.5 * row * row + Math.sin(animT * 1.7 + row * 2.5) * 0.055 * row;
        p.setXYZ(i, bx * (1 + row * 0.16) + sideSway, by, bz - row * windPush + flutter * row);
      }
      p.needsUpdate = true;
      capeGeo.computeVertexNormals();
    }
  }

  return { group: g, animate, applyLook, setRifleEquipped, flashHit, muzzleTip, rifle };
}

/* Diverse realistic civilian pedestrian */
export function makeCivilian(texBank, idx) {
  const jackets = [0x3d4f63, 0x5c3e3a, 0x2c3e35, 0x6c6558, 0x2f3138, 0x4b4258, 0x735b43];
  const skins = ['#e2b898', '#c89270', '#a97352', '#efd0b6', '#8d5b3e'];
  const hairs = ['#1c1613', '#3d2a1c', '#18181b', '#523c2a'];
  return makeHeroRig(texBank, {
    jacket: jackets[idx % jackets.length],
    pants: 0x20242c,
    armor: 0x3b424d,
    skin: skins[idx % skins.length],
    hair: hairs[idx % hairs.length],
    beard: idx % 3 === 0,
    capeOn: false,
    isCivilian: true,
  });
}

/* Dr. Elena Lin inside Research Citadel */
export function makeDrLin(texBank) {
  const rig = makeHeroRig(texBank, {
    jacket: 0xe6ebf2,
    pants: 0x2a3342,
    armor: 0x59738c,
    accent: 0x38d8ff,
    skin: '#e5be9e',
    hair: '#1b1a1f',
    beard: false,
    capeOn: false,
    isCivilian: true,
  });
  return rig;
}

/* OM-8 floating reconnaissance companion drone (compact sleek scale so it never blocks camera!) */
export function makeOM8(texBank) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x3b4858, roughness: 0.28, metalness: 0.85, normalMap: texBank.brushedMetalNrm })
  );
  g.add(shell);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.018, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x202732, roughness: 0.3, metalness: 0.88 })
  );
  ring.rotation.x = Math.PI / 2; g.add(ring);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), new THREE.MeshBasicMaterial({ color: 0x3be0ff }));
  lens.position.set(0, 0.01, 0.155); g.add(lens);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texBank.glowTex('rgba(50,220,255,1)', 64), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.set(0.55, 0.55, 1); glow.position.z = 0.18; g.add(glow);
  return { group: g, ring, glow };
}

/* High-tech armored Sentinel Security Drone */
export function makeSentinel(texBank) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x232933, roughness: 0.32, metalness: 0.85, normalMap: texBank.brushedMetalNrm });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 12), bodyMat);
  hull.scale.set(1.05, 0.68, 1.25); hull.castShadow = true; g.add(hull);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 0.16, 12), bodyMat);
  g.add(collar);
  for (const [ox, oz] of [[-0.65, 0.48], [0.65, 0.48], [-0.65, -0.48], [0.65, -0.48]]) {
    const pod = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), bodyMat);
    pod.rotation.x = Math.PI / 2; pod.position.set(ox, 0.06, oz); g.add(pod);
    const jet = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), new THREE.MeshBasicMaterial({ color: 0x44c8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }));
    jet.rotation.x = Math.PI / 2; jet.position.set(ox, -0.02, oz); g.add(jet);
  }
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2f4a });
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), eyeMat);
  eye.position.set(0, -0.02, 0.62); g.add(eye);
  const eyeHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texBank.glowTex('rgba(255,48,70,1)', 64), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  eyeHalo.scale.set(1.6, 1.6, 1); eyeHalo.position.set(0, -0.02, 0.72); g.add(eyeHalo);
  const hpBg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0d14, transparent: true, opacity: 0.78 }));
  hpBg.scale.set(1.1, 0.12, 1); hpBg.position.y = 0.9; g.add(hpBg);
  const hpFg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3b52 }));
  hpFg.center.set(0, 0.5); hpFg.scale.set(1.0, 0.075, 1); hpFg.position.set(-0.5, 0.9, 0.01); g.add(hpFg);
  return { kind: 'sentinel', name: 'Sentinel Drone', group: g, eyeMat, eyeHalo, hpFg, hp: 100, maxHp: 100, speed: 4.5, dmg: 9, spark: 65, xp: 60, dead: false, empTimer: 0, shootCd: 1.5, baseY: 3.4, hitFlash: 0, deathT: 0 };
}

/* Articulated Infected Zombies, Runners, Armored Brutes & Apex Titan Boss! */
export function makeEnemyHumanoid(texBank, kind = 'shambler', customName = '', customHp = 0) {
  const presets = {
    shambler: { name: 'Infected Shambler', skin: '#6b7d66', jacket: 0x3b4238, pants: 0x262924, armor: 0x3a3e38, accent: 0xaaff55, scale: 1.0,  hp: 65,  speed: 2.3, dmg: 7,  spark: 35, xp: 35 },
    runner:   { name: 'Runner Infected',   skin: '#7e625a', jacket: 0x4b2626, pants: 0x221b1b, armor: 0x3f2c2c, accent: 0xff4c3b, scale: 0.98, hp: 85,  speed: 5.4, dmg: 10, spark: 55, xp: 50 },
    brute:    { name: 'Armored Brute',     skin: '#4f5a56', jacket: 0x242830, pants: 0x1c2026, armor: 0x5c6674, accent: 0xff9e2c, scale: 1.32, hp: 220, speed: 3.1, dmg: 16, spark: 110, xp: 95 },
    boss:     { name: customName || 'APEX TITAN', skin: '#2a2234', jacket: 0x1c1428, pants: 0x161220, armor: 0x70284c, accent: 0xff2f6d, scale: 1.85, hp: customHp || 650, speed: 3.6, dmg: 22, spark: 450, xp: 300 },
  };
  const cfg = presets[kind] || presets.shambler;
  const rig = makeHeroRig(texBank, {
    jacket: cfg.jacket, pants: cfg.pants, armor: cfg.armor, accent: cfg.accent,
    skin: cfg.skin, hair: '#1d1d1c', beard: kind !== 'runner', capeOn: kind === 'boss',
    cape: 0x3a0f28, decay: true, horns: kind === 'boss', isCivilian: kind === 'shambler' || kind === 'runner',
    seed: Math.floor(Math.random() * 100000) + 2,
  });
  rig.group.scale.setScalar(cfg.scale);

  // Glowing menacing eyes/aura badge so enemies read clearly at dusk & night!
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texBank.glowTex(kind === 'shambler' ? 'rgba(170,255,90,1)' : kind === 'boss' ? 'rgba(255,48,110,1)' : 'rgba(255,90,48,1)', 64),
    transparent: true, opacity: kind === 'boss' ? 0.65 : 0.42, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.setScalar(kind === 'boss' ? 1.8 : 0.55);
  glow.position.set(0, 1.66, 0.16);
  rig.group.add(glow);

  // World-space HP bar above head (boss also gets big screen-top bar!)
  const hpBg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0d14, transparent: true, opacity: 0.78 }));
  hpBg.scale.set(1.0, 0.11, 1); hpBg.position.y = 2.05; rig.group.add(hpBg);
  const hpFg = new THREE.Sprite(new THREE.SpriteMaterial({ color: cfg.accent }));
  hpFg.center.set(0, 0.5); hpFg.scale.set(0.92, 0.068, 1); hpFg.position.set(-0.46, 2.05, 0.01); rig.group.add(hpFg);

  return {
    kind, name: cfg.name, group: rig.group, rig, hpFg,
    hp: cfg.hp, maxHp: cfg.hp, speed: cfg.speed, dmg: cfg.dmg, spark: cfg.spark, xp: cfg.xp,
    dead: false, empTimer: 0, attackCd: 0.8, shootCd: 2.2, hitFlash: 0, deathT: 0, stagger: 0,
    isBoss: kind === 'boss',
  };
}
