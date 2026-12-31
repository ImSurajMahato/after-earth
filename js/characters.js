/* SURVIVOR SPARK — Next-Gen 360° PUBG/AAA Tactical Character Rig, 4 Playable Heroes,
   4 Hairstyles, 4 Face/Beard Styles, Cyber Half-Mask / Elite Helmet, Backpacks, Energy Wings,
   7 Weapon Visuals, Aim Pitch Tracking, Climb/Dodge/Sprint Animations & Creature Ecosystem */
import * as THREE from '../lib/three.module.js';
import { CHAR_HIFI } from './charhifi.js';

export const HERO_PRESETS = {
  kael: {
    name: 'KAEL VANCE', role: 'Field Recon Specialist',
    jacket: 0x2a3648, pants: 0x202a38, armor: 0x5c728e, accent: 0x38c8ff,
    skin: '#e0b294', hair: '#1c1613', cape: 0x1d2638, capeOn: true,
    hairStyle: 'spiky', faceStyle: 'stubble', beard: true, mask: 'none', backpack: 'none', wings: 'none',
    perk: { speed: 1.0, maxHp: 110, dmg: 1.0 },
  },
  mira: {
    name: 'MIRA SATO', role: 'Signal Cryptographer',
    jacket: 0x2e425c, pants: 0x243040, armor: 0x7088a4, accent: 0x3ef0d8,
    skin: '#eac6a8', hair: '#181822', cape: 0x22364e, capeOn: true,
    hairStyle: 'wolf', faceStyle: 'clean', beard: false, mask: 'none', backpack: 'tactical', wings: 'none',
    perk: { speed: 1.12, maxHp: 100, dmg: 1.05 },
  },
  dev: {
    name: 'DEV RAO', role: 'Heavy Systems Engineer',
    jacket: 0x423a32, pants: 0x2b303a, armor: 0x867a68, accent: 0xffb03a,
    skin: '#c48d6a', hair: '#1a1613', cape: 0x332d25, capeOn: false,
    hairStyle: 'fade', faceStyle: 'full', beard: true, mask: 'none', backpack: 'heavy', wings: 'none',
    perk: { speed: 0.96, maxHp: 135, dmg: 1.14 },
  },
  aria: {
    name: 'ARIA KHAN', role: 'Aerial Strike Operative',
    jacket: 0x3c2c52, pants: 0x262038, armor: 0x7d68a2, accent: 0xe65aff,
    skin: '#d9a480', hair: '#28181b', cape: 0x2c1e3e, capeOn: true,
    hairStyle: 'swept', faceStyle: 'clean', beard: false, mask: 'halfmask', backpack: 'none', wings: 'energy',
    perk: { speed: 1.14, maxHp: 105, dmg: 1.08 },
  },
};

const __hifiCache = {};
function hifiGeo(name) {
  const d = CHAR_HIFI && CHAR_HIFI[name];
  if (!d) return null;
  let g = __hifiCache[name];
  if (g) return g;
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
  if (d.n && d.n.length === d.p.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
  else g.computeVertexNormals();
  if (d.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
  g.setIndex(d.i);
  g.computeBoundingSphere();
  __hifiCache[name] = g;
  return g;
}

export function makeHeroRig(texBank, opts = {}) {
  const cfg = Object.assign({
    jacket: 0x2a3648, pants: 0x202a38, armor: 0x5c728e, accent: 0x38c8ff,
    skin: '#e0b294', hair: '#1c1613', cape: 0x1d2638, capeOn: true,
    beard: true, faceStyle: 'stubble', hairStyle: 'spiky',
    mask: 'none', backpack: 'none', wings: 'none',
    decay: false, horns: false, seed: 1,
    isCivilian: false,
  }, opts);

  const g = new THREE.Group();
  const fabricNrm = texBank.cloneTiled(texBank.fabricNrm, 3, 3);
  const weaveNrm = texBank.cloneTiled(texBank.fabricNrm, 4, 4);
  const armorNrm = cfg.isCivilian ? fabricNrm : (texBank.carbonArmorNrm || texBank.brushedMetalNrm);
  const metalNrm = texBank.brushedMetalNrm;

  /* Textile-grade cloth: physical sheen/clearcoat weave for a premium fabric read */
  const matJacket = new THREE.MeshPhysicalMaterial({ envMapIntensity: 0.5, color: cfg.jacket, roughness: 0.52, metalness: 0.10, clearcoat: 0.28, clearcoatRoughness: 0.55, sheen: 0.30, sheenRoughness: 0.7, normalMap: fabricNrm, normalScale: new THREE.Vector2(1.15, 1.15) });
  const matPants  = new THREE.MeshPhysicalMaterial({ envMapIntensity: 0.5, color: cfg.pants,  roughness: 0.60, metalness: 0.12, clearcoat: 0.16, clearcoatRoughness: 0.6, sheen: 0.24, sheenRoughness: 0.75, normalMap: weaveNrm, normalScale: new THREE.Vector2(1.05, 1.05) });
  const matArmor  = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: cfg.armor,  roughness: 0.34, metalness: 0.58, normalMap: armorNrm,  normalScale: new THREE.Vector2(0.75, 0.75) });
  const matStrap  = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x222936, roughness: 0.54, metalness: 0.20 });
  const matBoot   = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x252e3c, roughness: 0.44, metalness: 0.26 });
  const matAccent = new THREE.MeshBasicMaterial({ color: cfg.accent });
  const matSkin   = new THREE.MeshPhysicalMaterial({ envMapIntensity: 0.5, color: cfg.skin, roughness: 0.42, metalness: 0.02, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffd9c2) });
  const matHair   = new THREE.MeshPhysicalMaterial({ envMapIntensity: 0.5, color: cfg.hair, roughness: 0.62, metalness: 0.10, sheen: 0.35, sheenRoughness: 0.35, sheenColor: new THREE.Color(0x9fb4d8) });
  const capeTex   = cfg.isCivilian ? null : texBank.makeCapeTexture(cfg.cape, '#' + Number(cfg.accent).toString(16).padStart(6, '0'));
  const matCape   = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    color: cfg.isCivilian ? cfg.cape : 0xffffff, map: capeTex,
    roughness: 0.74, metalness: 0.12, side: THREE.DoubleSide,
  });

  const body = new THREE.Group();
  g.add(body);

  /* ---- Sculpted Athletic Legs + Armored Greaves & Cobalt LED Seams ---- */
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.108, 0.95, 0);
    body.add(hip);

    const tPts = [
      new THREE.Vector2(0.064, -0.43),
      new THREE.Vector2(0.076, -0.26),
      new THREE.Vector2(0.095, -0.08),
      new THREE.Vector2(0.088, 0.03),
    ];
    const thighGeo = hifiGeo('thigh');
    const thigh = new THREE.Mesh(thighGeo || new THREE.LatheGeometry(tPts, 16), matPants);
    thigh.scale.set(thighGeo ? 1.12 : 1.06, 1.0, thighGeo ? 1.10 : 1.14);
    thigh.castShadow = true; hip.add(thigh);

    if (!cfg.isCivilian) {
      // Sculpted carbon thigh plate + leg harness straps
      const tPlate = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.21, 0.036), matArmor);
      tPlate.position.set(side * 0.02, -0.20, 0.082); tPlate.castShadow = true; hip.add(tPlate);
      const tGlow = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.14, 0.012), matAccent);
      tGlow.position.set(side * 0.048, -0.20, 0.098); hip.add(tGlow);
      // Holster / cargo pouch on outer thigh
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.17, 0.115), matStrap);
      pouch.position.set(side * 0.092, -0.21, 0.01); hip.add(pouch);
      for (const sy of [-0.14, -0.28]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 6, 16), matStrap);
        strap.rotation.x = Math.PI / 2; strap.position.y = sy; hip.add(strap);
      }
    }

    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);

    if (!cfg.isCivilian) {
      // Beveled armored knee cap with blue core dot
      const kPad = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.125, 8), matArmor);
      kPad.scale.set(1.06, 1.0, 0.62); kPad.position.set(0, 0.0, 0.068); kPad.castShadow = true; knee.add(kPad);
      const kGlow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.012, 0.012), matAccent);
      kGlow.position.set(0, 0.01, 0.105); knee.add(kGlow);
    }

    const sPts = [
      new THREE.Vector2(0.050, -0.41),
      new THREE.Vector2(0.068, -0.19),
      new THREE.Vector2(0.072, -0.04),
      new THREE.Vector2(0.062, 0.02),
    ];
    const shinGeo = hifiGeo('shin');
    const shin = new THREE.Mesh(shinGeo || new THREE.LatheGeometry(sPts, 16), matPants);
    shin.scale.set(1.08, 1.0, 1.08);
    shin.castShadow = true; knee.add(shin);

    if (!cfg.isCivilian) {
      // Sculpted armored shin greave matching Image 2
      const greave = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.29, 0.048), matArmor);
      greave.position.set(0, -0.21, 0.058); greave.rotation.x = -0.06; greave.castShadow = true; knee.add(greave);
      const gStrip = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.23, 0.012), matAccent);
      gStrip.position.set(side * 0.022, -0.21, 0.083); knee.add(gStrip);
    }

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.388, 0);
    knee.add(ankle);
    if (hifiGeo('boot')) {
      const bootM = new THREE.Mesh(hifiGeo('boot'), matBoot);
      bootM.castShadow = true; ankle.add(bootM);
    } else {
      const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.060, 0.19, 14), matBoot);
      bootShaft.position.set(0, 0.025, 0); bootShaft.castShadow = true; ankle.add(bootShaft);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.076, 0.235), matBoot);
      foot.position.set(0, -0.062, 0.056); foot.castShadow = true; ankle.add(foot);
      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), matArmor);
      toeCap.scale.set(1.02, 0.60, 1.15); toeCap.position.set(0, -0.065, 0.152); ankle.add(toeCap);
    }
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.030, 0.255), matStrap);
    sole.position.set(0, -0.098, 0.056); ankle.add(sole);

    return { hip, knee, ankle };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  /* ---- Sculpted Pelvis & V-Taper Armored Torso ---- */
  const pelvisGeo = hifiGeo('pelvis');
  const pelvis = new THREE.Mesh(pelvisGeo || new THREE.CylinderGeometry(0.165, 0.152, 0.15, 16), matPants);
  if (!pelvisGeo) pelvis.scale.set(1.14, 1, 0.80);
  pelvis.position.y = 0.96; pelvis.castShadow = true; body.add(pelvis);

  const torsoG = new THREE.Group();
  torsoG.position.y = 1.01;
  body.add(torsoG);

  const torsoPts = [
    new THREE.Vector2(0.145, 0.00),
    new THREE.Vector2(0.144, 0.10),
    new THREE.Vector2(0.172, 0.24),
    new THREE.Vector2(0.212, 0.39),
    new THREE.Vector2(0.186, 0.48),
    new THREE.Vector2(0.078, 0.52),
  ];
  const torsoGeo = hifiGeo('torso');
  const torsoMesh = new THREE.Mesh(torsoGeo || new THREE.LatheGeometry(torsoPts, 20), matJacket);
  if (!torsoGeo) torsoMesh.scale.set(1.16, 1.0, 0.74);
  torsoMesh.castShadow = true; torsoMesh.receiveShadow = true;
  torsoG.add(torsoMesh);

  if (!cfg.isCivilian) {
    // Segmented armored abdominal belt + glowing buckle + utility pouches
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.170, 0.172, 0.062, 18), matStrap);
    belt.scale.set(1.13, 1, 0.82); belt.position.y = 0.024; torsoG.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.056, 0.032), matArmor);
    buckle.position.set(0, 0.024, 0.140); torsoG.add(buckle);
    const bGlow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.016, 0.012), matAccent);
    bGlow.position.set(0, 0.024, 0.158); torsoG.add(bGlow);
    for (const px of [-0.15, 0.15, -0.095, 0.095]) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.096, 0.056), matStrap);
      pouch.position.set(px, 0.018, Math.abs(px) > 0.12 ? -0.105 : 0.122);
      pouch.castShadow = true; torsoG.add(pouch);
    }

    // Layered Cyber Chest Cuirass with Glowing V-Core Emblem (matches Images 1/2/3!)
    for (const s of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.175, 0.068), matArmor);
      pec.position.set(s * 0.085, 0.355, 0.128);
      pec.rotation.set(-0.08, -s * 0.22, s * 0.05);
      pec.castShadow = true; torsoG.add(pec);
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.014, 0.014), matAccent);
      seam.position.set(s * 0.105, 0.405, 0.162);
      seam.rotation.z = s * 0.36; torsoG.add(seam);
      const ab = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.11, 0.048), matArmor);
      ab.position.set(s * 0.062, 0.20, 0.124);
      ab.rotation.y = -s * 0.16; torsoG.add(ab);
    }
    // Glowing chest core V-triangle
    const coreC = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), matAccent);
    coreC.scale.set(1.2, 1.35, 0.45); coreC.position.set(0, 0.365, 0.168); torsoG.add(coreC);

    // Armored dorsal spine pack & glowing cyan back core
    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 0.068), matArmor);
    backPlate.position.set(0, 0.33, -0.142); backPlate.castShadow = true; torsoG.add(backPlate);
    const backCore = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.17, 0.020), matAccent);
    backCore.position.set(0, 0.35, -0.178); torsoG.add(backCore);
    for (const side of [-1, 1]) {
      const hStrap = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.27, 0.028), matStrap);
      hStrap.position.set(side * 0.11, 0.37, -0.156); hStrap.rotation.z = side * 0.46; torsoG.add(hStrap);
    }

    // Sleek Low Tactical Collar (keeps jawline & neck natural!)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.134, 0.048, 18, 1, true, 0.68, Math.PI * 2 - 1.36), matArmor.clone());
    collar.position.set(0, 0.494, 0); collar.rotation.y = Math.PI; collar.material.side = THREE.DoubleSide;
    torsoG.add(collar);
  }

  /* ---- Selectable Backpacks & Glider Wings (visible 360°!) ---- */
  const gearBack = new THREE.Group();
  gearBack.position.set(0, 0.30, -0.20);
  torsoG.add(gearBack);
  const packTac = new THREE.Group();
  {
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.14), matArmor); b1.castShadow = true; packTac.add(b1);
    const bGlow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.02), matAccent); bGlow.position.set(-0.08, 0, -0.075); packTac.add(bGlow);
    const bGlow2 = bGlow.clone(); bGlow2.position.x = 0.08; packTac.add(bGlow2);
  }
  gearBack.add(packTac);

  const packHeavy = new THREE.Group();
  {
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.20), matStrap); b1.castShadow = true; packHeavy.add(b1);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 10), matArmor);
    top.rotation.z = Math.PI / 2; top.position.set(0, 0.23, -0.02); packHeavy.add(top);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.48, 6), matArmor);
    ant.position.set(0.14, 0.42, -0.06); packHeavy.add(ant);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), matAccent);
    dot.position.set(0.14, 0.67, -0.06); packHeavy.add(dot);
  }
  gearBack.add(packHeavy);

  const wingJet = new THREE.Group();
  {
    for (const s of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.38, 12), matArmor);
      pod.position.set(s * 0.16, 0.0, -0.06); pod.rotation.x = 0.12; wingJet.add(pod);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.18), matArmor);
      wing.position.set(s * 0.42, 0.12, -0.08); wing.rotation.z = s * 0.24; wingJet.add(wing);
      const thr = new THREE.Mesh(new THREE.CircleGeometry(0.062, 10), matAccent);
      thr.rotation.x = Math.PI / 2; thr.position.set(s * 0.16, -0.19, -0.08); wingJet.add(thr);
    }
  }
  gearBack.add(wingJet);

  const wingEnergy = new THREE.Group();
  const energyWingMat = new THREE.MeshBasicMaterial({ color: cfg.accent, transparent: true, opacity: 0.62, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  {
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.68 - k * 0.14, 0.055, 0.015), energyWingMat);
        blade.position.set(s * (0.42 - k * 0.08), 0.18 - k * 0.11, -0.10 - k * 0.03);
        blade.rotation.z = s * (0.36 - k * 0.24);
        blade.rotation.y = -s * 0.28;
        wingEnergy.add(blade);
      }
    }
  }
  gearBack.add(wingEnergy);

  function applyGear(backpack, wings) {
    packTac.visible = !cfg.isCivilian && backpack === 'tactical';
    packHeavy.visible = !cfg.isCivilian && backpack === 'heavy';
    wingJet.visible = !cfg.isCivilian && wings === 'jetpack';
    wingEnergy.visible = !cfg.isCivilian && wings === 'energy';
  }
  applyGear(cfg.backpack, cfg.wings);

  /* ---- Tailored Flowing Cape with Emblem (never hides athletic legs!) ---- */
  const capeGeo = new THREE.PlaneGeometry(0.40, 0.88, 6, 10);
  capeGeo.translate(0, -0.44, 0);
  const capeMesh = new THREE.Mesh(capeGeo, matCape);
  capeMesh.position.set(0, 0.45, -0.195);
  capeMesh.castShadow = true;
  capeMesh.visible = !cfg.isCivilian && !!cfg.capeOn;
  torsoG.add(capeMesh);
  const capeBasePos = capeGeo.attributes.position.array.slice();

  /* ---- Anatomical Head, 4 Selectable Hairstyles, Masks & Helmets ---- */
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.098, 14), matSkin);
  neck.position.set(0, 0.520, 0.006); neck.castShadow = true; torsoG.add(neck);

  const headG = new THREE.Group();
  headG.position.set(0, 0.638, 0.012);
  headG.scale.setScalar(1.09);
  torsoG.add(headG);

  const faceTex = texBank.makeFaceTexture(cfg.skin, cfg.hair, cfg.beard, cfg.faceStyle, cfg.decay);
  const headMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, map: faceTex, roughness: 0.48, metalness: 0.02 });
  const skullGeo = new THREE.SphereGeometry(0.108, 28, 22);
  skullGeo.rotateY(-Math.PI / 2);
  const hp = skullGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    y *= 1.19;
    if (y < 0) {
      const f = Math.min(1, -y / 0.125);
      x *= 1.0 - f * 0.23;
      if (z > 0) z += f * 0.020; // defined jaw & chin
    }
    hp.setXYZ(i, x, y, z);
  }
  skullGeo.computeVertexNormals();
  const skull = new THREE.Mesh(skullGeo, headMat);
  if (hifiGeo('head')) skull.geometry = hifiGeo('head');
  skull.castShadow = true; headG.add(skull);

  if (!hifiGeo('head')) {
    const noseGeo = hifiGeo('nose');
    const nose = new THREE.Mesh(noseGeo || new THREE.ConeGeometry(0.016, 0.048, 8), matSkin);
    if (noseGeo) nose.position.set(0, 0, 0);
    else { nose.rotation.x = Math.PI * 0.48; nose.position.set(0, -0.008, 0.110); }
    headG.add(nose);
  }
  const facialGeo = hifiGeo('facial');
  if (facialGeo && !hifiGeo('head')) {
    const facial = new THREE.Mesh(facialGeo, matSkin);
    facial.castShadow = true; headG.add(facial);
  }
  for (const side of [-1, 1]) {
    const earGeo = hifiGeo(side < 0 ? 'earL' : 'earR');
    if (earGeo) {
      const ear = new THREE.Mesh(earGeo, matSkin);
      ear.position.set(side * 0.098, -0.030, -0.008); ear.castShadow = true; headG.add(ear);
    } else {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 8), matSkin);
      ear.scale.set(0.45, 1.0, 0.72); ear.position.set(side * 0.100, -0.004, -0.008); headG.add(ear);
      const concha = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), matSkin);
      concha.scale.set(0.5, 0.85, 0.55); concha.position.set(side * 0.106, -0.006, -0.004);
      concha.rotation.y = side * 0.5; headG.add(concha);
    }
  }

  // 4 Distinct 3D Hairstyles!
  const hairSets = {};
  function buildHair(styleName) {
    const hg = new THREE.Group();
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.116, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44), matHair);
    crown.scale.set(1.03, 1.11, 1.07); crown.position.set(0, 0.010, -0.012); crown.rotation.x = -0.22; hg.add(crown);
    const backCap = new THREE.Mesh(new THREE.SphereGeometry(0.113, 14, 10, Math.PI * 0.65, Math.PI * 1.7, 0.25, Math.PI * 0.58), matHair);
    backCap.scale.set(1.02, 1.11, 1.05); backCap.position.set(0, 0.002, -0.014); hg.add(backCap);
    for (const side of [-1, 1]) {
      const burn = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.052, 0.028), matHair);
      burn.position.set(side * 0.095, -0.020, 0.028); burn.rotation.y = side * 0.35; hg.add(burn);
    }
    if (styleName === 'spiky') {
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * Math.PI * 2;
        const isF = Math.cos(ang) > 0.25;
        const isEdge = !isF && Math.sin(ang) > 0.55;
        const lock = new THREE.Mesh(new THREE.ConeGeometry(0.024 + (i % 4) * 0.007, isF ? 0.088 : isEdge ? 0.125 : 0.105, 6), matHair);
        lock.position.set(Math.sin(ang) * 0.078, isF ? 0.102 : isEdge ? 0.038 : 0.068, Math.cos(ang) * 0.072 - 0.012);
        lock.rotation.set(Math.cos(ang) * (isF ? 0.52 : isEdge ? -0.28 : -0.78), ang, Math.sin(ang) * 0.36);
        hg.add(lock);
      }
    } else if (styleName === 'swept') {
      for (let i = 0; i < 12; i++) {
        const lock = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.12, 6), matHair);
        lock.position.set(-0.07 + i * 0.013, 0.108, 0.068 - Math.abs(i - 6) * 0.01);
        lock.rotation.set(0.85, 0.25, -0.45);
        hg.add(lock);
      }
    } else if (styleName === 'wolf') {
      for (const s of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const side = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.22, 6), matHair);
          side.position.set(s * (0.095 + k * 0.004), -0.01 - k * 0.012, 0.035 - k * 0.032);
          side.rotation.set(0.18 + k * 0.14, 0, Math.PI + s * 0.18);
          hg.add(side);
        }
      }
    } else {
      // 'fade' clean short crop
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.048, 0.17), matHair);
      top.position.set(0, 0.115, 0.008); top.rotation.x = -0.10; hg.add(top);
    }
    return hg;
  }
  for (const st of ['spiky', 'swept', 'wolf', 'fade']) {
    hairSets[st] = buildHair(st);
    hairSets[st].visible = st === (cfg.hairStyle || 'spiky');
    headG.add(hairSets[st]);
  }

  // Cyber Respirator Half-Mask (matches store_hero.jpg!)
  const maskHalf = new THREE.Group();
  {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.082, 0.095, 10, 1, false, -0.95, 1.9), matArmor);
    plate.position.set(0, -0.056, 0.044); plate.scale.set(1.06, 1.0, 1.02); maskHalf.add(plate);
    for (const s of [-1, 1]) {
      const filt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.036, 10), matStrap);
      filt.rotation.z = Math.PI / 2; filt.rotation.y = s * 0.45; filt.position.set(s * 0.072, -0.064, 0.084); maskHalf.add(filt);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 12), matAccent);
      glow.rotation.y = Math.PI / 2 + s * 0.45; glow.position.set(s * 0.088, -0.064, 0.092); maskHalf.add(glow);
    }
  }
  headG.add(maskHalf);

  // Full Elite Sci-Fi Visor Helmet (matches Image 3 Elite Helmet!)
  const maskElite = new THREE.Group();
  {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.138, 18, 14), matArmor);
    shell.scale.set(0.96, 1.10, 1.06); shell.position.set(0, 0.012, 0.006); maskElite.add(shell);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.048, 0.055), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x091626, roughness: 0.08, metalness: 0.96, emissive: cfg.accent, emissiveIntensity: 0.42 }));
    visor.position.set(0, 0.018, 0.125); maskElite.add(visor);
    const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.012, 0.012), matAccent);
    eyeSlit.position.set(0, 0.018, 0.155); maskElite.add(eyeSlit);
  }
  headG.add(maskElite);

  function applyMask(maskName) {
    maskHalf.visible = !cfg.isCivilian && maskName === 'halfmask';
    maskElite.visible = !cfg.isCivilian && maskName === 'elite';
    Object.values(hairSets).forEach((h) => { if (maskName === 'elite') h.visible = false; });
    if (maskName !== 'elite') {
      Object.entries(hairSets).forEach(([k, h]) => { h.visible = k === (cfg.hairStyle || 'spiky'); });
    }
  }
  applyMask(cfg.mask);

  /* ---- Articulated Armored Arms & Gauntlets ---- */
  function makeArm(side) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.242, 0.425, 0);
    torsoG.add(sh);

    if (!cfg.isCivilian) {
      const paul = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.068, 0.115, 14), matArmor);
      paul.scale.set(0.85, 1.0, 1.05);
      paul.position.set(side * 0.008, -0.02, 0); paul.rotation.z = -side * 0.16; paul.castShadow = true; sh.add(paul);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.068, 0.072), matAccent);
      trim.position.set(side * 0.056, -0.018, 0.0); trim.rotation.z = -side * 0.16; sh.add(trim);
    }

    const upGeo = hifiGeo('uparm');
    const up = new THREE.Mesh(upGeo || new THREE.CylinderGeometry(0.060, 0.052, 0.295, 14), matJacket);
    up.position.y = upGeo ? 0 : -0.145; up.castShadow = true; sh.add(up);

    const el = new THREE.Group();
    el.position.set(0, -0.29, 0);
    sh.add(el);

    const foreGeo = hifiGeo('foream');
    const fore = new THREE.Mesh(foreGeo || new THREE.CylinderGeometry(0.049, 0.041, 0.265, 14), cfg.isCivilian ? matJacket : matArmor);
    fore.position.y = foreGeo ? 0 : -0.132; fore.castShadow = true; el.add(fore);

    if (!cfg.isCivilian) {
      const bracerGlow = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.14, 0.014), matAccent);
      bracerGlow.position.set(side * 0.044, -0.13, 0.026); el.add(bracerGlow);
      const handGeo = hifiGeo(side < 0 ? 'handL' : 'handR');
      if (handGeo) {
        const hand = new THREE.Mesh(handGeo, matBoot);
        hand.position.set(0, -0.225, 0.002); hand.castShadow = true; el.add(hand);
      } else {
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
      }
      if (side === -1) {
        const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.062, 0.072), matArmor);
        wrist.position.set(0, -0.20, 0); el.add(wrist);
        const wGlow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, 0.014), matAccent);
        wGlow.position.set(-0.02, -0.20, 0.038); el.add(wGlow);
      }
    } else {
      const handGeo = hifiGeo(side < 0 ? 'handL' : 'handR');
      if (handGeo) {
        const hand = new THREE.Mesh(handGeo, matSkin);
        hand.position.set(0, -0.24, 0.002); hand.castShadow = true; el.add(hand);
      } else {
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.040, 8, 8), matSkin);
        hand.position.y = -0.27; el.add(hand);
      }
    }
    return { sh, el };
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  /* ---- Detailed Weapon System (7 Weapon Visual Styles!) ---- */
  const rifle = new THREE.Group();
  let gunGlowMat = new THREE.MeshBasicMaterial({ color: 0x2ec8ff });
  let gunAccentBar = null;
  let gunBlade = null;
  let gunStock = null;
  let gunBarrel = null;
  let muzzleTip = null;
  if (!cfg.isCivilian) {
    const gunMetal = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x262c36, roughness: 0.28, metalness: 0.88, normalMap: metalNrm });
    const gunTrim  = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x5c6c82, roughness: 0.24, metalness: 0.92 });
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.105, 0.46), gunMetal); rec.castShadow = true; rifle.add(rec);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.072, 0.30), gunTrim); guard.position.set(0, 0.012, 0.30); rifle.add(guard);
    gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.38, 10), gunTrim);
    gunBarrel.rotation.x = Math.PI / 2; gunBarrel.position.set(0, 0.016, 0.56); rifle.add(gunBarrel);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.165, 0.062), gunMetal);
    mag.position.set(0, -0.10, 0.07); mag.rotation.x = -0.22; rifle.add(mag);
    gunStock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.098, 0.25), gunMetal);
    gunStock.position.set(0, -0.01, -0.30); rifle.add(gunStock);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.056, 0.11), gunTrim);
    optic.position.set(0, 0.076, 0.02); rifle.add(optic);
    gunAccentBar = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.018, 0.26), gunGlowMat);
    gunAccentBar.position.set(0, 0.026, 0.14); gunAccentBar.visible = false; rifle.add(gunAccentBar);
    gunBlade = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.075, 0.95), new THREE.MeshBasicMaterial({ color: 0x3ef0ff, transparent: true, opacity: 0.9 }));
    gunBlade.position.set(0, 0.02, 0.56); gunBlade.visible = false; rifle.add(gunBlade);
    muzzleTip = new THREE.Object3D(); muzzleTip.position.set(0, 0.016, 0.78); rifle.add(muzzleTip);
    // Clean vertical sling beside right shoulder blade, completely outside torso & cape!
    rifle.position.set(0.24, 0.34, -0.23); rifle.rotation.set(-Math.PI * 0.46, 0.08, 0.06); torsoG.add(rifle);
  }

  function setWeaponStyle(style = 'rifle') {
    if (cfg.isCivilian) return;
    gunGlowMat.color.setHex(style === 'plasma' ? 0x2ec8ff : style === 'ak47' ? 0xffa838 : style === 'sniper' ? 0xc26eff : 0x3ef0ff);
    gunAccentBar.visible = style === 'plasma' || style === 'sniper' || style === 'ak47';
    gunBlade.visible = style === 'blade';
    gunBarrel.visible = style !== 'blade';
    gunBarrel.scale.y = style === 'sniper' ? 1.55 : style === 'smg' ? 0.55 : style === 'shotgun' ? 0.92 : 1.0;
    gunBarrel.scale.x = gunBarrel.scale.z = style === 'shotgun' ? 1.55 : 1.0;
    gunStock.visible = style !== 'blade' && style !== 'smg';
  }

  let rifleEquipped = false;
  function setRifleEquipped(eq) {
    if (cfg.isCivilian || rifleEquipped === eq) return;
    rifleEquipped = eq;
    if (eq) {
      // Trigger grip cleanly inside right palm, barrel straight forward, optic straight up, stock clear of chest!
      armR.el.add(rifle);
      rifle.position.set(-0.02, -0.34, 0.04);
      rifle.rotation.set(Math.PI * 0.5, 0, 0);
    } else {
      // Neat vertical back sling outside right shoulder (zero chest/cape stab!)
      torsoG.add(rifle);
      rifle.position.set(0.24, 0.34, -0.23);
      rifle.rotation.set(-Math.PI * 0.46, 0.08, 0.06);
    }
  }

  /* ---- Infected decay extras: necrotic lumps, tattered strips, boss horns (v10.2) ---- */
  if (cfg.decay) {
    let lsd = 3 + (cfg.seed || 1) * 17;
    const lr = () => { lsd = (lsd * 16807) % 2147483647; return lsd / 2147483647; };
    const lumpMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: new THREE.Color(cfg.skin).offsetHSL(0.03, 0.05, -0.16), roughness: 0.9 });
    const lumpCount = 4 + Math.floor(lr() * 3);
    for (let i = 0; i < lumpCount; i++) {
      const lump = new THREE.Mesh(new THREE.SphereGeometry(0.018 + lr() * 0.02, 7, 6), lumpMat);
      if (i < 2) lump.position.set((lr() - 0.5) * 0.12, 0.04 + lr() * 0.06, 0.07 + lr() * 0.02);
      else lump.position.set((lr() - 0.5) * 0.2, 0.2 + lr() * 0.5, (lr() - 0.5) * 0.3);
      headG.add(lump);
    }
    for (let i = 0; i < 3; i++) {
      const tear = new THREE.Mesh(new THREE.PlaneGeometry(0.05 + lr() * 0.05, 0.16 + lr() * 0.1), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x14161a, roughness: 0.95, side: THREE.DoubleSide }));
      tear.position.set((lr() - 0.5) * 0.34, 0.08 + lr() * 0.3, (i % 2 === 0 ? 1 : -1) * 0.16);
      tear.rotation.set((lr() - 0.5) * 0.4, 0, (lr() - 0.5) * 0.5);
      torsoG.add(tear);
    }
    if (cfg.horns) {
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.17, 7), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x2a2126, roughness: 0.35, metalness: 0.4 }));
        horn.position.set(side * 0.095, 0.12, -0.02);
        horn.rotation.z = side * 0.85;
        headG.add(horn);
      }
    }
  }

  const contactSh = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
  );
  contactSh.rotation.x = -Math.PI / 2; contactSh.position.y = 0.025; g.add(contactSh);

  /* ---- Full 360° Live Customization API ---- */
  function applyLook(look = {}) {
    if (look.jacket !== undefined) matJacket.color.setHex(look.jacket);
    if (look.pants !== undefined) matPants.color.setHex(look.pants);
    if (look.armor !== undefined) matArmor.color.setHex(look.armor);
    if (look.accent !== undefined) {
      matAccent.color.setHex(look.accent);
      energyWingMat.color.setHex(look.accent);
      cfg.accent = look.accent;
    }
    if (look.cape !== undefined || look.accent !== undefined) {
      if (look.cape !== undefined) cfg.cape = look.cape;
      if (!cfg.isCivilian) {
        const nt = texBank.makeCapeTexture(cfg.cape, '#' + Number(cfg.accent).toString(16).padStart(6, '0'));
        if (matCape.map) matCape.map.dispose();
        matCape.map = nt; matCape.needsUpdate = true;
      }
    }
    if (look.capeOn !== undefined && !cfg.isCivilian) capeMesh.visible = !!look.capeOn;
    if (look.hairStyle !== undefined) {
      cfg.hairStyle = look.hairStyle;
      Object.entries(hairSets).forEach(([k, h]) => { h.visible = k === cfg.hairStyle && cfg.mask !== 'elite'; });
    }
    if (look.mask !== undefined) { cfg.mask = look.mask; applyMask(cfg.mask); }
    if (look.backpack !== undefined || look.wings !== undefined) {
      if (look.backpack !== undefined) cfg.backpack = look.backpack;
      if (look.wings !== undefined) cfg.wings = look.wings;
      applyGear(cfg.backpack, cfg.wings);
    }
    if (look.skin !== undefined || look.hair !== undefined || look.beard !== undefined || look.faceStyle !== undefined || look.decay !== undefined) {
      cfg.skin = look.skin ?? cfg.skin;
      cfg.hair = look.hair ?? cfg.hair;
      cfg.beard = look.beard ?? cfg.beard;
      cfg.faceStyle = look.faceStyle ?? cfg.faceStyle;
      cfg.decay = look.decay ?? cfg.decay;
      matSkin.color.set(cfg.skin);
      matHair.color.set(cfg.hair);
      const nt = texBank.makeFaceTexture(cfg.skin, cfg.hair, cfg.beard, cfg.faceStyle, cfg.decay);
      headMat.map.dispose(); headMat.map = nt; headMat.needsUpdate = true;
    }
  }

  /* ---- Procedural Animation Controller (Full aimPitch tracking + Climbing + Dodge + Sprint!) ---- */
  let animT = 0;
  function flashHit(on) {
    matJacket.emissive.setHex(on ? 0xff3b3b : 0x000000); matJacket.emissiveIntensity = on ? 0.65 : 0;
    matArmor.emissive.setHex(on ? 0xff5a5a : 0x000000);  matArmor.emissiveIntensity = on ? 0.45 : 0;
  }

  function animate(dt, state = {}) {
    const {
      speed = 0, sprint = false, crouch = false, airborne = false, swim = false,
      climbing = false, aiming = false, aimPitch = 0, turnDelta = 0,
      dodge = 0, zombie = false, recoil = 0, stagger = 0, dead = false, falling = false,
    } = state;
    animT += dt;

    if (dead) {
      body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, -Math.PI * 0.48, Math.min(1, dt * 7));
      body.position.y = THREE.MathUtils.lerp(body.position.y, 0.16, Math.min(1, dt * 7));
      armL.sh.rotation.set(-0.6, 0, -0.5); armR.sh.rotation.set(-0.4, 0, 0.6);
      return;
    }
    if (dodge > 0) {
      const p = 1 - dodge;
      body.rotation.x = p * Math.PI * 2;
      body.position.y = Math.sin(p * Math.PI) * 0.36 - 0.14;
      legL.hip.rotation.x = -1.2; legR.hip.rotation.x = -1.2;
      legL.knee.rotation.x = 1.6; legR.knee.rotation.x = 1.6;
      armL.sh.rotation.set(-0.85, 0, 0.38); armR.sh.rotation.set(-0.85, 0, -0.38);
      return;
    }
    body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, stagger > 0 ? -0.28 : 0, Math.min(1, dt * 12));

    const breathe = Math.sin(animT * 1.9) * 0.008;
    body.position.y = crouch ? -0.24 : (swim ? -0.55 : 0);
    torsoG.position.y = 1.01 + breathe;

    if (climbing) {
      const c = Math.sin(animT * 9.0);
      torsoG.rotation.x = 0.25;
      armL.sh.rotation.set(-2.3 + c * 0.65, 0, 0.22); armR.sh.rotation.set(-2.3 - c * 0.65, 0, -0.22);
      armL.el.rotation.x = -0.5; armR.el.rotation.x = -0.5;
      legL.hip.rotation.x = -0.8 - c * 0.55; legR.hip.rotation.x = -0.8 + c * 0.55;
      legL.knee.rotation.x = 1.1; legR.knee.rotation.x = 1.1;
    } else if (swim) {
      if (speed > 0.35) {
        const k = Math.sin(animT * 5.2);
        torsoG.rotation.x = THREE.MathUtils.lerp(torsoG.rotation.x, 0.62, dt * 6);
        armL.sh.rotation.set(-1.75 + k * 0.85, 0, 0.35); armR.sh.rotation.set(-1.75 - k * 0.85, 0, -0.35);
        armL.el.rotation.x = -0.35; armR.el.rotation.x = -0.35;
        legL.hip.rotation.x = -k * 0.42; legR.hip.rotation.x = k * 0.42;
        legL.knee.rotation.x = 0.28; legR.knee.rotation.x = 0.28;
      } else {
        // Calm idle water treading (no arm flailing when joystick is untouched!)
        const bob = Math.sin(animT * 1.9);
        torsoG.position.y = 1.01 + bob * 0.032;
        torsoG.rotation.x = THREE.MathUtils.lerp(torsoG.rotation.x, 0.06, dt * 6);
        torsoG.rotation.z = THREE.MathUtils.lerp(torsoG.rotation.z, 0, dt * 6);
        armL.sh.rotation.set(THREE.MathUtils.lerp(armL.sh.rotation.x, -0.18 + bob * 0.08, dt * 6), 0, 0.42 + bob * 0.06);
        armR.sh.rotation.set(THREE.MathUtils.lerp(armR.sh.rotation.x, -0.18 - bob * 0.08, dt * 6), 0, -0.42 - bob * 0.06);
        armL.el.rotation.x = -0.42; armR.el.rotation.x = -0.42;
        legL.hip.rotation.x = bob * 0.14; legR.hip.rotation.x = -bob * 0.14;
        legL.knee.rotation.x = 0.26; legR.knee.rotation.x = 0.26;
      }
    } else if (airborne) {
      if (falling) {
        /* Real freefall panic: windmilling arms, cycling legs, tumbling torso (airship drop!) */
        const w = animT * 13.0, s1 = Math.sin(w), s2 = Math.sin(w + 1.2), s3 = Math.sin(w * 0.5);
        torsoG.rotation.x = 0.34 + s3 * 0.14;
        torsoG.rotation.z = Math.sin(w * 0.72) * 0.22;
        torsoG.rotation.y = Math.sin(w * 0.45) * 0.10;
        armL.sh.rotation.set(-2.5 + s1 * 0.9, 0, 0.7 + s2 * 0.35);
        armR.sh.rotation.set(-2.5 - s2 * 0.9, 0, -0.7 - s1 * 0.35);
        armL.el.rotation.x = -0.9 - Math.max(0, s1) * 0.5;
        armR.el.rotation.x = -0.9 - Math.max(0, -s2) * 0.5;
        legL.hip.rotation.x = -0.5 + s1 * 0.55; legL.knee.rotation.x = 0.9 + s2 * 0.45;
        legR.hip.rotation.x = 0.15 - s2 * 0.55; legR.knee.rotation.x = 0.75 - s1 * 0.4;
      } else {
        torsoG.rotation.x = 0.16;
        legL.hip.rotation.x = -0.45; legL.knee.rotation.x = 0.65;
        legR.hip.rotation.x = 0.28; legR.knee.rotation.x = 0.50;
        armL.sh.rotation.set(-0.45, 0, 0.38); armR.sh.rotation.set(-0.35, 0, -0.38);
      }
    } else if (speed > 0.25) {
      const freq = sprint ? 12.6 : zombie ? 5.8 : crouch ? 5.6 : 8.4;
      const amp = sprint ? 0.85 : zombie ? 0.42 : crouch ? 0.38 : 0.54;
      const ph = animT * freq, s = Math.sin(ph), c = Math.cos(ph);
      legL.hip.rotation.x = s * amp; legR.hip.rotation.x = -s * amp;
      legL.knee.rotation.x = Math.max(0, -c) * amp * 1.25; legR.knee.rotation.x = Math.max(0, c) * amp * 1.25;
      torsoG.position.y = 1.01 + Math.abs(Math.sin(ph)) * (sprint ? 0.072 : 0.030);
      torsoG.rotation.x = sprint ? 0.26 : zombie ? 0.32 : crouch ? 0.24 : 0.07;
      torsoG.rotation.y = -s * (sprint ? 0.12 : 0.07);
      torsoG.rotation.z = THREE.MathUtils.clamp(-turnDelta * 2.8, -0.18, 0.18) + (zombie ? Math.sin(animT * 3.1) * 0.10 : 0);
      if (zombie) {
        armL.sh.rotation.set(-1.35 + Math.sin(animT * 4.2) * 0.12, 0, 0.22);
        armR.sh.rotation.set(-1.42 - Math.sin(animT * 3.8) * 0.12, 0, -0.22);
        armL.el.rotation.x = -0.3; armR.el.rotation.x = -0.35;
      } else if (!aiming) {
        armL.sh.rotation.set(-s * amp * 0.9, 0, 0.14); armR.sh.rotation.set(s * amp * 0.9, 0, -0.14);
        armL.el.rotation.x = sprint ? -1.12 : (-0.32 - Math.max(0, s) * 0.45);
        armR.el.rotation.x = sprint ? -1.12 : (-0.32 - Math.max(0, -s) * 0.45);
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
        armL.sh.rotation.set(Math.sin(animT * 1.4) * 0.03, 0, 0.14);
        armR.sh.rotation.set(-Math.sin(animT * 1.4) * 0.03, 0, -0.14);
        armL.el.rotation.x = -0.14; armR.el.rotation.x = -0.14;
      }
    }

    // Two-handed tactical aiming pose WITH FULL 360° VERTICAL aimPitch tracking (aim UP at drones / DOWN off cliffs!)
    if (aiming && !cfg.isCivilian) {
      setRifleEquipped(true);
      const pClamp = THREE.MathUtils.clamp(aimPitch, -1.25, 1.25);
      const kick = recoil * 0.22;
      armR.sh.rotation.set(-1.42 - pClamp - kick, -0.10, -0.10);
      armR.el.rotation.x = -0.16 - kick * 0.6;
      armL.sh.rotation.set(-1.24 - pClamp - kick * 0.7, 0.56, 0.22);
      armL.el.rotation.x = -0.76;
      torsoG.rotation.y = -0.18;
      headG.rotation.x = -pClamp * 0.6;
    } else {
      headG.rotation.x = THREE.MathUtils.lerp(headG.rotation.x, 0, dt * 8);
      if (!cfg.isCivilian && !zombie) setRifleEquipped(false);
    }

    if (capeMesh.visible) {
      const p = capeGeo.attributes.position;
      const windPush = 0.18 + Math.min(0.68, speed * 0.068) + (airborne ? 0.30 : 0);
      for (let i = 0; i < p.count; i++) {
        const bx = capeBasePos[i * 3], by = capeBasePos[i * 3 + 1], bz = capeBasePos[i * 3 + 2];
        const row = Math.min(1, -by / 0.88);
        const flutter = Math.sin(animT * (2.6 + speed * 0.62) + bx * 5.2 - row * 4.4) * (0.042 + speed * 0.015);
        const sideSway = -turnDelta * 2.2 * row * row + Math.sin(animT * 1.7 + row * 2.5) * 0.045 * row;
        p.setXYZ(i, bx * (1 + row * 0.16) + sideSway, by, bz - row * windPush + flutter * row);
      }
      p.needsUpdate = true; capeGeo.computeVertexNormals();
    }
    if (wingEnergy.visible) energyWingMat.opacity = 0.52 + Math.sin(animT * 4.2) * 0.18;
  }

  return { group: g, animate, applyLook, setRifleEquipped, setWeaponStyle, flashHit, muzzleTip, rifle, headG };
}

export function makeCivilian(texBank, idx) {
  const jackets = [0x3d4f63, 0x5c3e3a, 0x2c3e35, 0x6c6558, 0x2f3138, 0x4b4258, 0x735b43];
  const skins = ['#e2b898', '#c89270', '#a97352', '#efd0b6', '#8d5b3e'];
  const hairs = ['#1c1613', '#3d2a1c', '#18181b', '#523c2a'];
  return makeHeroRig(texBank, {
    jacket: jackets[idx % jackets.length], pants: 0x20242c, armor: 0x3b424d,
    skin: skins[idx % skins.length], hair: hairs[idx % hairs.length],
    beard: idx % 3 === 0, faceStyle: idx % 3 === 0 ? 'stubble' : 'clean',
    capeOn: false, isCivilian: true,
  });
}

export function makeDrLin(texBank) {
  return makeHeroRig(texBank, {
    jacket: 0xe6ebf2, pants: 0x2a3342, armor: 0x59738c, accent: 0x38d8ff,
    skin: '#e5be9e', hair: '#1b1a1f', beard: false, faceStyle: 'clean', hairStyle: 'wolf', capeOn: false, isCivilian: true,
  });
}

export function makeOM8(texBank) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 18, 14),
    new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x3b4858, roughness: 0.28, metalness: 0.85, normalMap: texBank.brushedMetalNrm })
  );
  g.add(shell);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.018, 8, 24),
    new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x202732, roughness: 0.3, metalness: 0.88 })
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

export function makeSentinel(texBank) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x232933, roughness: 0.32, metalness: 0.85, normalMap: texBank.brushedMetalNrm });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 12), bodyMat);
  hull.scale.set(1.05, 0.68, 1.25); hull.castShadow = true; g.add(hull);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.16, 12), bodyMat); g.add(collar);
  for (const [ox, oz] of [[-0.68, 0.5], [0.68, 0.5], [-0.68, -0.5], [0.68, -0.5]]) {
    const pod = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), bodyMat);
    pod.rotation.x = Math.PI / 2; pod.position.set(ox, 0.06, oz); g.add(pod);
    const jet = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), new THREE.MeshBasicMaterial({ color: 0x44c8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }));
    jet.rotation.x = Math.PI / 2; jet.position.set(ox, -0.02, oz); g.add(jet);
  }
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2f4a });
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), eyeMat); eye.position.set(0, -0.02, 0.64); g.add(eye);
  const eyeHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texBank.glowTex('rgba(255,48,70,1)', 64), transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  eyeHalo.scale.set(1.7, 1.7, 1); eyeHalo.position.set(0, -0.02, 0.74); g.add(eyeHalo);
  const hpBg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0d14, transparent: true, opacity: 0.78 }));
  hpBg.scale.set(1.1, 0.12, 1); hpBg.position.y = 0.95; g.add(hpBg);
  const hpFg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3b52 }));
  hpFg.center.set(0, 0.5); hpFg.scale.set(1.0, 0.075, 1); hpFg.position.set(-0.5, 0.95, 0.01); g.add(hpFg);
  return { kind: 'sentinel', name: 'Sentinel Drone', group: g, eyeMat, eyeHalo, hpFg, hp: 100, maxHp: 100, speed: 4.5, dmg: 9, spark: 65, gold: 120, xp: 60, dead: false, empTimer: 0, shootCd: 1.5, baseY: 3.4, hitFlash: 0, deathT: 0 };
}

export function makeEnemyHumanoid(texBank, kind = 'shambler', customName = '', customHp = 0) {
  const presets = {
    shambler: { name: 'Infected Shambler', skin: '#6b7d66', jacket: 0x3b4238, pants: 0x262924, armor: 0x3a3e38, accent: 0xaaff55, scale: 1.0,  hp: 65,  speed: 2.3, dmg: 7,  spark: 35,  gold: 75,  xp: 35 },
    runner:   { name: 'Runner Infected',   skin: '#7e625a', jacket: 0x4b2626, pants: 0x221b1b, armor: 0x3f2c2c, accent: 0xff4c3b, scale: 0.98, hp: 85,  speed: 5.4, dmg: 10, spark: 55,  gold: 110, xp: 50 },
    brute:    { name: 'Armored Brute',     skin: '#4f5a56', jacket: 0x242830, pants: 0x1c2026, armor: 0x5c6674, accent: 0xff9e2c, scale: 1.32, hp: 220, speed: 3.1, dmg: 16, spark: 110, gold: 220, xp: 95 },
    boss:     { name: customName || 'APEX TITAN', skin: '#2a2234', jacket: 0x1c1428, pants: 0x161220, armor: 0x70284c, accent: 0xff2f6d, scale: 1.85, hp: customHp || 650, speed: 3.6, dmg: 22, spark: 450, gold: 900, xp: 300 },
  };
  const cfg = presets[kind] || presets.shambler;
  const rig = makeHeroRig(texBank, {
    jacket: cfg.jacket, pants: cfg.pants, armor: cfg.armor, accent: cfg.accent,
    skin: cfg.skin, hair: '#1d1d1c', beard: kind !== 'runner', capeOn: kind === 'boss',
    cape: 0x3a0f28, decay: true, horns: kind === 'boss',
    seed: Math.floor(Math.random() * 100000) + 2,
    isCivilian: kind === 'shambler' || kind === 'runner',
    mask: kind === 'brute' || kind === 'boss' ? 'elite' : 'none',
  });
  rig.group.scale.setScalar(cfg.scale);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texBank.glowTex(kind === 'shambler' ? 'rgba(170,255,90,1)' : kind === 'boss' ? 'rgba(255,48,110,1)' : 'rgba(255,90,48,1)', 64),
    transparent: true, opacity: kind === 'boss' ? 0.65 : 0.42, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.setScalar(kind === 'boss' ? 1.8 : 0.55); glow.position.set(0, 1.66, 0.16); rig.group.add(glow);
  const hpBg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0d14, transparent: true, opacity: 0.78 }));
  hpBg.scale.set(1.0, 0.11, 1); hpBg.position.y = 2.05; rig.group.add(hpBg);
  const hpFg = new THREE.Sprite(new THREE.SpriteMaterial({ color: cfg.accent }));
  hpFg.center.set(0, 0.5); hpFg.scale.set(0.92, 0.068, 1); hpFg.position.set(-0.46, 2.05, 0.01); rig.group.add(hpFg);
  return {
    kind, name: cfg.name, group: rig.group, rig, hpFg,
    hp: cfg.hp, maxHp: cfg.hp, speed: cfg.speed, dmg: cfg.dmg, spark: cfg.spark, gold: cfg.gold, xp: cfg.xp,
    dead: false, empTimer: 0, attackCd: 0.8, shootCd: 2.2, hitFlash: 0, deathT: 0, stagger: 0,
    isBoss: kind === 'boss',
  };
}

/* Biome Creature Ecosystem (ambient living wildlife per habitat!) */
export function makeCreature(texBank, species = 'stag') {
  const g = new THREE.Group();
  const cols = {
    stag: 0x8b6848, wolf: 0xc2ccd6, stalker: 0xb8643c, cyber_hound: 0x263248, void_ray: 0x26e8d4,
  };
  const mat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    color: cols[species] || 0x8b6848, roughness: species === 'cyber_hound' ? 0.3 : 0.82,
    metalness: species === 'cyber_hound' ? 0.8 : 0.05,
    emissive: species === 'void_ray' ? 0x18a8a8 : 0x000000, emissiveIntensity: species === 'void_ray' ? 0.6 : 0,
  });
  if (species === 'void_ray') {
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 1), mat);
    body.scale.set(1.8, 0.25, 1.0); g.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.6, 5), mat);
    tail.rotation.x = Math.PI / 2; tail.position.z = -1.3; g.add(tail);
    return { group: g, fly: true };
  }
  const hi = hifiGeo('stagTorso');
  const legs = [];
  if (hi) {
    for (const pn of ['stagTorso', 'stagNeck', 'stagHead', 'stagExtras']) {
      const m = new THREE.Mesh(hifiGeo(pn), mat); m.castShadow = true; g.add(m);
    }
    for (const [lx, lz] of [[-0.2, 0.45], [0.2, 0.45], [-0.2, -0.45], [0.2, -0.45]]) {
      const leg = new THREE.Mesh(hifiGeo('stagLeg'), mat);
      leg.position.set(lx, 0.72, lz); leg.castShadow = true; g.add(leg); legs.push(leg);
    }
  } else {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 1.3), mat);
    torso.position.y = 0.88; torso.castShadow = true; g.add(torso);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.44), mat);
    head.position.set(0, 1.25, 0.72); g.add(head);
    for (const [lx, lz] of [[-0.2, 0.45], [0.2, 0.45], [-0.2, -0.45], [0.2, -0.45]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.12), mat);
      leg.position.set(lx, 0.36, lz); g.add(leg); legs.push(leg);
    }
  }
  if (species === 'stag' && hi) {
    const antM = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0xd9cba8, roughness: 0.62, metalness: 0.04 });
    const ant = new THREE.Mesh(hifiGeo('stagAntlers'), antM); ant.castShadow = true; g.add(ant);
  } else if (species === 'stag') {
    const antM = new THREE.MeshBasicMaterial({ color: 0xe6dac4 });
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.05), antM);
      a.position.set(s * 0.14, 1.56, 0.65); a.rotation.z = -s * 0.4; g.add(a);
    }
  } else if (species === 'cyber_hound') {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.06), new THREE.MeshBasicMaterial({ color: 0xf052ff }));
    eye.position.set(0, 1.28, 0.96); g.add(eye);
  }
  return { group: g, legs, fly: false };
}
