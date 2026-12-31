/* AFTER EARTH — PBR Texture Manager, procedural normal/detail helpers, signage, face UV, and dynamic Sky IBL (PMREM) */
import * as THREE from '../lib/three.module.js';

const loader = new THREE.TextureLoader();

export function createTextureBank(renderer) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 4;
  const cache = new Map();

  function loadTex(url, srgb = true, repeat = true) {
    if (cache.has(url + (srgb ? ':s' : ':l'))) return cache.get(url + (srgb ? ':s' : ':l'));
    const t = loader.load(url);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = maxAniso;
    if (repeat) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
    } else {
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
    }
    cache.set(url + (srgb ? ':s' : ':l'), t);
    return t;
  }

  function cloneTiled(base, rx, ry) {
    const t = base.clone();
    t.repeat.set(rx, ry);
    t.anisotropy = maxAniso;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }

  const bank = {
    maxAniso,
    cloneTiled,
    // Megascan PBR sets loaded from ./assets/
    rock:      { map: loadTex('./assets/rock_cliff.jpg', true), normalMap: loadTex('./assets/rock_cliff_nrm.jpg', false), roughnessMap: loadTex('./assets/rock_cliff_rgh.jpg', false) },
    asphalt:   { map: loadTex('./assets/asphalt.jpg', true),    normalMap: loadTex('./assets/asphalt_nrm.jpg', false),    roughnessMap: loadTex('./assets/asphalt_rgh.jpg', false) },
    concrete:  { map: loadTex('./assets/concrete.jpg', true),   normalMap: loadTex('./assets/concrete_nrm.jpg', false),   roughnessMap: loadTex('./assets/concrete_rgh.jpg', false) },
    grass:     { map: loadTex('./assets/grass.jpg', true),      normalMap: loadTex('./assets/grass_nrm.jpg', false),      roughnessMap: loadTex('./assets/grass_rgh.jpg', false) },
    glass:     {
      map: loadTex('./assets/glass_facade.jpg', true),
      normalMap: loadTex('./assets/glass_facade_nrm.jpg', false),
      roughnessMap: loadTex('./assets/glass_facade_rgh.jpg', false),
      emissiveMap: loadTex('./assets/glass_facade_emi.jpg', true),
    },
    bark:      { map: loadTex('./assets/bark.jpg', true), normalMap: loadTex('./assets/bark_nrm.jpg', false) },
    fabricNrm: loadTex('./assets/fabric_nrm.jpg', false),
    moon:      { map: loadTex('./assets/moon_albedo.jpg', true, false), normalMap: loadTex('./assets/moon_nrm.jpg', false, false) },
    pineCard:  loadTex('./assets/pine_branch.png', true, false),
    crimsonCard: loadTex('./assets/crimson_leaf.png', true, false),
  };

  /* Soft volumetric mist / cloud puff texture */
  bank.mistTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    rg.addColorStop(0.0, 'rgba(255,255,255,0.65)');
    rg.addColorStop(0.35, 'rgba(240,248,255,0.34)');
    rg.addColorStop(0.7, 'rgba(220,234,250,0.09)');
    rg.addColorStop(1.0, 'rgba(220,234,250,0.0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    // add organic soft puffs
    for (let i = 0; i < 8; i++) {
      const x = 32 + Math.sin(i * 2.1) * 24 + 20 * (i % 2);
      const y = 38 + Math.cos(i * 1.7) * 20 + 18 * ((i + 1) % 2);
      const r = 20 + (i % 3) * 10;
      const g2 = g.createRadialGradient(x, y, 2, x, y, r);
      g2.addColorStop(0, 'rgba(255,255,255,0.22)');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = g2; g.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();

  /* Radial glow halo */
  bank.glowTex = (color = 'rgba(160,220,255,1)', size = 64) => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grd.addColorStop(0, color);
    grd.addColorStop(0.28, color.replace(',1)', ',0.45)').replace(', 1)', ', 0.45)'));
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };

  /* Crisp animated scrolling waterfall foam texture */
  bank.waterfallTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, 'rgba(220,248,255,0.92)');
    bg.addColorStop(0.4, 'rgba(130,218,235,0.72)');
    bg.addColorStop(0.85, 'rgba(215,244,255,0.88)');
    bg.addColorStop(1, 'rgba(255,255,255,0.98)');
    g.fillStyle = bg; g.fillRect(0, 0, 256, 512);
    // vertical rushing streaks
    for (let i = 0; i < 160; i++) {
      const x = (i * 47) % 256;
      const y = (i * 83) % 512;
      const h = 40 + (i % 7) * 26;
      const w = 1.5 + (i % 4) * 1.4;
      const lg = g.createLinearGradient(x, y, x, y + h);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,0.68)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      g.fillRect(x, y, w, h);
      if (y + h > 512) g.fillRect(x, y - 512, w, h);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    return t;
  })();

  /* Procedural brushed metal micro-normal (for vehicles, rifle, armor plates) */
  bank.brushedMetalNrm = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y++) {
      const v = 120 + Math.sin(y * 2.1) * 5 + ((y * 37) % 9) - 4;
      g.fillStyle = `rgb(${v},128,252)`;
      g.fillRect(0, y, 128, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();

  /* Crisp tire tread bump map */
  bank.tireTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#181a1f'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#090a0d'; g.lineWidth = 5;
    for (let y = -16; y < 144; y += 18) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 10); g.lineTo(128, y); g.stroke();
    }
    g.fillStyle = '#0d0f14';
    g.fillRect(42, 0, 6, 128); g.fillRect(80, 0, 6, 128);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); return t;
  })();

  /* Crisp architectural signage texture */
  bank.makeSign = (title, subtitle = '', accent = '#29d7ff', bgCol = '#0c131d') => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = bgCol; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = accent; g.lineWidth = 4; g.strokeRect(6, 6, 500, 116);
    g.fillStyle = accent; g.fillRect(6, 6, 12, 116);
    g.fillStyle = '#f2f6ff';
    g.font = 'bold 42px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(title, 260, subtitle ? 50 : 66, 452);
    if (subtitle) {
      g.fillStyle = accent;
      g.font = '600 20px "Segoe UI", system-ui, sans-serif';
      g.fillText(subtitle, 260, 92, 452);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  };

  /* Carbon-fiber diagonal armor weave micro-normal map (for sleek PUBG/sci-fi plating) */
  bank.carbonArmorNrm = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 4) {
      for (let x = 0; x < 128; x += 8) {
        const off = ((y / 4) % 2) * 4;
        g.fillStyle = 'rgb(154,142,250)'; g.fillRect((x + off) % 128, y, 4, 2);
        g.fillStyle = 'rgb(104,116,250)'; g.fillRect((x + off + 4) % 128, y + 2, 4, 2);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6);
    return t;
  })();

  /* Stylized woven cloak texture with sharp futuristic emblem (matching battleground concept) */
  bank.makeCapeTexture = (baseHex = 0x1d232e, accentHex = '#e6f4ff') => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512;
    const g = c.getContext('2d');
    const col = '#' + Number(baseHex).toString(16).padStart(6, '0');
    g.fillStyle = col; g.fillRect(0, 0, 256, 512);
    // Vertical fabric drapery folds + lower wear gradient
    for (let i = 0; i < 9; i++) {
      const fx = i * 30;
      const fg = g.createLinearGradient(fx, 0, fx + 28, 0);
      fg.addColorStop(0, 'rgba(0,0,0,0.34)'); fg.addColorStop(0.5, 'rgba(255,255,255,0.06)'); fg.addColorStop(1, 'rgba(0,0,0,0.28)');
      g.fillStyle = fg; g.fillRect(fx, 0, 30, 512);
    }
    const bot = g.createLinearGradient(0, 340, 0, 512);
    bot.addColorStop(0, 'rgba(0,0,0,0)'); bot.addColorStop(1, 'rgba(0,0,0,0.52)');
    g.fillStyle = bot; g.fillRect(0, 340, 256, 172);
    // Sharp wing/chevron insignia
    g.strokeStyle = accentHex; g.fillStyle = accentHex; g.globalAlpha = 0.85; g.lineWidth = 6;
    g.beginPath(); g.moveTo(128, 128); g.lineTo(176, 200); g.lineTo(148, 200); g.lineTo(128, 166); g.lineTo(108, 200); g.lineTo(80, 200); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(92, 218); g.lineTo(128, 266); g.lineTo(164, 218); g.stroke();
    g.beginPath(); g.moveTo(128, 286); g.lineTo(128, 340); g.lineWidth = 3; g.stroke();
    g.globalAlpha = 0.25; g.fillRect(10, 0, 4, 512); g.fillRect(242, 0, 4, 512);
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
    return t;
  };

  /* Procedural 1024px anatomical face albedo (supports 4 v11 beard/face styles + scars + v10.1 decay variant for infected) */
  bank.makeFaceTexture = (skinHex = '#d8a688', hairHex = '#1f1813', beard = true, faceStyle = 'stubble', decay = false) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = skinHex; g.fillRect(0, 0, 1024, 512);
    const cx = 512, cy = 256;
    // Ambient occlusion & forehead/jaw shading
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0.0, 'rgba(18,12,8,0.48)');
    bg.addColorStop(0.20, 'rgba(18,12,8,0.0)');
    bg.addColorStop(0.68, 'rgba(28,14,10,0.06)');
    bg.addColorStop(1.0, 'rgba(18,10,6,0.48)');
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 512);
    // Side cheekbone sculpting
    for (const side of [-1, 1]) {
      const ck = g.createRadialGradient(cx + side * 132, 300, 16, cx + side * 132, 300, 88);
      ck.addColorStop(0, 'rgba(28,14,10,0.22)'); ck.addColorStop(1, 'rgba(28,14,10,0)');
      g.fillStyle = ck; g.fillRect(cx + side * 132 - 96, 200, 192, 200);
    }
    // Fine skin pores & micro-highlights (deterministic)
    let pr = 1337;
    const rnd = () => { pr = (pr * 16807) % 2147483647; return pr / 2147483647; };
    for (let i = 0; i < 4200; i++) {
      const rx = rnd() * 1024, ry = rnd() * 512;
      g.fillStyle = `rgba(60,34,24,${(0.02 + rnd() * 0.035).toFixed(3)})`;
      g.fillRect(rx, ry, 1.6, 1.6);
    }
    for (let i = 0; i < 1500; i++) {
      const rx = rnd() * 1024, ry = rnd() * 512;
      g.fillStyle = `rgba(255,230,208,${(0.02 + rnd() * 0.05).toFixed(3)})`;
      g.fillRect(rx, ry, 2.6, 1.5);
    }

    // Beard / Stubble / Goatee / Clean
    const bMode = beard === false ? 'clean' : (faceStyle === 'full' || faceStyle === 'goatee' || faceStyle === 'clean' ? faceStyle : 'stubble');
    if (bMode !== 'clean') {
      const rad = bMode === 'full' ? 156 : bMode === 'goatee' ? 76 : 140;
      const alpha = bMode === 'full' ? 0.78 : bMode === 'goatee' ? 0.68 : 0.48;
      const sg = g.createRadialGradient(cx, 380, 20, cx, 372, rad);
      sg.addColorStop(0, `rgba(24,18,14,${alpha})`);
      sg.addColorStop(0.68, `rgba(24,18,14,${alpha * 0.55})`);
      sg.addColorStop(1, 'rgba(24,18,14,0)');
      g.fillStyle = sg; g.fillRect(cx - 176, 268, 352, 228);
      g.fillStyle = `rgba(20,14,10,${alpha * 0.5})`;
      const dots = bMode === 'full' ? 3200 : 2000;
      for (let i = 0; i < dots; i++) {
        const rx = cx + (((i * 73) % 1000) / 1000 - 0.5) * (bMode === 'goatee' ? 108 : 236);
        const ry = 304 + (((i * 127) % 1000) / 1000) * 136;
        const dx = (rx - cx) / (bMode === 'goatee' ? 56 : 116), dy = (ry - 372) / 76;
        if (dx * dx + dy * dy < 1.0 && !(Math.abs(rx - cx) < 32 && ry > 316 && ry < 342)) {
          g.fillRect(rx, ry, 2.8, 4.0);
        }
      }
      g.fillStyle = `rgba(22,16,12,${alpha * 0.72})`;
      g.beginPath(); g.ellipse(cx, 320, 42, 11, 0, 0, Math.PI * 2); g.fill();
    }

    // Cheek warmth & bridge contour
    for (const side of [-1, 1]) {
      const cg = g.createRadialGradient(cx + side * 68, 276, 8, cx + side * 68, 276, 56);
      cg.addColorStop(0, 'rgba(185,95,82,0.20)'); cg.addColorStop(1, 'rgba(185,95,82,0)');
      g.fillStyle = cg; g.fillRect(cx + side * 68 - 60, 216, 120, 120);
    }

    // Optional battle scar on left cheek & brow
    if (faceStyle === 'scar') {
      g.strokeStyle = 'rgba(155,72,62,0.62)'; g.lineWidth = 5.2;
      g.beginPath(); g.moveTo(cx + 60, 184); g.lineTo(cx + 84, 276); g.stroke();
      g.strokeStyle = 'rgba(255,220,200,0.35)'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(cx + 64, 184); g.lineTo(cx + 88, 276); g.stroke();
    }

    // Sharp arched eyebrows & deep eye-socket AO
    for (const side of [-1, 1]) {
      g.strokeStyle = hairHex; g.lineWidth = 13; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx + side * 22, 208);
      g.quadraticCurveTo(cx + side * 54, 192, cx + side * 88, 204);
      g.stroke();
      g.fillStyle = 'rgba(42,24,18,0.28)';
      g.beginPath(); g.ellipse(cx + side * 52, 226, 34, 16, 0, 0, Math.PI * 2); g.fill();
    }

    // Realistic eyes: socket AO, sclera, layered iris, limbal ring, pupil, catchlight, lashes
    for (const side of [-1, 1]) {
      const ex = cx + side * 52, ey = 232;
      g.fillStyle = 'rgba(60,34,26,0.30)';
      g.beginPath(); g.ellipse(ex, ey, 26, 15, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = decay ? '#cfd4c2' : '#ece9e1';
      g.beginPath(); g.ellipse(ex, ey, 21, 11, 0, 0, Math.PI * 2); g.fill();
      const ir = g.createRadialGradient(ex, ey, 1, ex, ey, 10);
      ir.addColorStop(0, decay ? '#e8ecdd' : (faceStyle === 'scar' ? '#6d94aa' : '#6f8a66'));
      ir.addColorStop(0.7, decay ? '#b9c4ae' : (faceStyle === 'scar' ? '#4d6b7c' : '#4c6148'));
      ir.addColorStop(1, '#0d100c');
      g.fillStyle = ir;
      g.beginPath(); g.arc(ex, ey, 9.6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(10,12,10,0.85)'; g.lineWidth = 2.4;
      g.beginPath(); g.arc(ex, ey, 9.6, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#0a0a0c';
      g.beginPath(); g.arc(ex, ey, 4.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex + 3.4, ey - 3.2, 2.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#1d1410'; g.lineWidth = 4.5;
      g.beginPath(); g.moveTo(ex - 22, ey + 1); g.quadraticCurveTo(ex, ey - 14, ex + 22, ey + 1); g.stroke();
      g.strokeStyle = 'rgba(40,26,20,0.5)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(ex - 18, ey + 8); g.quadraticCurveTo(ex, ey + 12, ex + 18, ey + 8); g.stroke();
    }

    // Nose bridge specular & nostrils
    g.fillStyle = 'rgba(255,238,220,0.24)'; g.fillRect(cx - 8, 224, 16, 56);
    g.fillStyle = 'rgba(72,40,30,0.32)';
    g.beginPath(); g.ellipse(cx - 12, 292, 9, 5.2, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + 12, 292, 9, 5.2, 0, 0, Math.PI * 2); g.fill();

    // Sculpted two-tone lips with specular highlight
    g.fillStyle = decay ? '#6e4a48' : '#a06a60';
    g.beginPath(); g.ellipse(cx, 340, 30, 9.6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,214,200,0.25)';
    g.beginPath(); g.ellipse(cx, 336, 22, 4.2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(58,28,24,0.65)'; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(cx - 32, 339); g.quadraticCurveTo(cx, 342, cx + 32, 339); g.stroke();

    // Decay overlay for infected enemies: sickly tint, necrotic blotches, dark veins
    if (decay) {
      g.save();
      g.beginPath(); g.ellipse(cx, cy + 10, 300, 235, 0, 0, Math.PI * 2); g.clip();
      g.fillStyle = 'rgba(94,120,84,0.30)'; g.fillRect(cx - 320, 0, 640, 512);
      for (let i = 0; i < 26; i++) {
        const bx = cx + (rnd() - 0.5) * 440, by = 60 + rnd() * 380, r = 14 + rnd() * 34;
        const bg2 = g.createRadialGradient(bx, by, 1, bx, by, r);
        bg2.addColorStop(0, `rgba(${70 + (rnd() * 40 | 0)},${30 + (rnd() * 30 | 0)},${44 + (rnd() * 30 | 0)},0.5)`);
        bg2.addColorStop(1, 'rgba(60,24,36,0)');
        g.fillStyle = bg2; g.beginPath(); g.arc(bx, by, r, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgba(52,26,48,0.45)'; g.lineWidth = 2.2;
      for (let i = 0; i < 14; i++) {
        const sxp = cx + (rnd() - 0.5) * 360, syp = 90 + rnd() * 300;
        g.beginPath(); g.moveTo(sxp, syp);
        let pxp = sxp, pyp = syp;
        for (let s2 = 0; s2 < 5; s2++) { pxp += (rnd() - 0.5) * 60; pyp += (rnd() - 0.5) * 50; g.lineTo(pxp, pyp); }
        g.stroke();
      }
      g.restore();
    }

    // Sideburns & hairline
    g.fillStyle = hairHex;
    g.fillRect(0, 0, 1024, 92);
    g.fillRect(0, 0, 224, 336);
    g.fillRect(800, 0, 224, 336);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };

  /* Crisp earthy Forest Fern & Undergrowth alpha-cutout card (photoreal muted olive-moss tones!) */
  bank.fernCard = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    for (let f = 0; f < 9; f++) {
      const ang = (f - 4) * 0.24 + (f % 2 ? 0.04 : -0.04);
      g.save();
      g.translate(128, 254);
      g.rotate(ang);
      const len = 148 + (f % 3) * 28;
      g.strokeStyle = '#222f18'; g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len); g.stroke();
      for (let y = 18; y < len - 8; y += 9) {
        const u = y / len;
        const w = (1 - u) * 22 + 3.5;
        const shade = 0.58 + u * 0.42;
        const rd = Math.round((42 + (f % 2) * 8) * shade);
        const gr = Math.round((68 + (f % 3) * 6) * shade);
        const bl = Math.round(28 * shade);
        g.fillStyle = `rgba(${rd},${gr},${bl},0.96)`;
        g.beginPath(); g.ellipse(-w * 0.52, -y, w * 0.62, 3.0, -0.38, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(w * 0.52, -y, w * 0.62, 3.0, 0.38, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  })();

  /* Lush Broadleaf Tree Canopy alpha-cutout card (marshland & autumn alpine trees!) */
  bank.broadleafCard = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    let sd = 42;
    const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 240; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 104;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      const gr = 74 + Math.round(rnd() * 58);
      const rd = 56 + Math.round(rnd() * 44);
      const bl = 30 + Math.round(rnd() * 24);
      g.fillStyle = `rgba(${rd},${gr},${bl},0.94)`;
      g.beginPath();
      g.ellipse(x, y, 6 + rnd() * 8, 3.5 + rnd() * 5, rnd() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  })();

  /* Marsh Reeds / Cattails alpha card (wew1au.jpg pond banks!) */
  bank.reedCard = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 128, 256);
    for (let i = 0; i < 11; i++) {
      const bx = 18 + i * 9 + Math.sin(i * 2.3) * 4;
      const h = 155 + (i % 4) * 24;
      const lean = (i - 5) * 3.8;
      g.strokeStyle = i % 2 ? '#445226' : '#595f2e';
      g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(bx, 254); g.quadraticCurveTo(bx + lean * 0.4, 254 - h * 0.5, bx + lean, 254 - h); g.stroke();
      if (i % 3 === 1) {
        g.fillStyle = '#402a1a';
        g.beginPath(); g.ellipse(bx + lean * 0.85, 254 - h * 0.82, 4.2, 15, 0.08 * lean, 0, Math.PI * 2); g.fill();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  })();

  /* Natural Olive-Chartreuse Floating Duckweed / Lily-pad clusters (wew1au.jpg!) */
  bank.duckweedTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 256);
    let sd = 99;
    const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 200; i++) {
      const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.72) * 108;
      const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      const rad = 2.5 + rnd() * 8.5;
      const shade = 0.62 + rnd() * 0.28;
      g.fillStyle = `rgba(${Math.round(108 * shade)},${Math.round(126 * shade)},${Math.round(42 * shade)},${(0.72 + rnd() * 0.25).toFixed(2)})`;
      g.beginPath(); g.ellipse(x, y, rad, rad * (0.65 + rnd() * 0.3), rnd() * 3, 0, Math.PI * 2); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  /* Timber Cabin Log PBR (horizontal stacked wood grain + normal + warm glowing window emissive!) */
  bank.woodLog = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    const cn = document.createElement('canvas'); cn.width = 256; cn.height = 256;
    const gn = cn.getContext('2d');
    gn.fillStyle = 'rgb(128,128,255)'; gn.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      const lg = g.createLinearGradient(0, y, 0, y + 32);
      const v = (row % 2) * 10 - 5;
      lg.addColorStop(0.0, `rgb(${54 + v},${36 + v},${24 + v})`);
      lg.addColorStop(0.25, `rgb(${118 + v},${82 + v},${52 + v})`);
      lg.addColorStop(0.55, `rgb(${102 + v},${68 + v},${42 + v})`);
      lg.addColorStop(0.88, `rgb(${58 + v},${38 + v},${24 + v})`);
      lg.addColorStop(1.0, 'rgb(28,18,12)');
      g.fillStyle = lg; g.fillRect(0, y, 256, 32);
      // Grain lines
      g.fillStyle = 'rgba(30,18,10,0.22)';
      for (let k = 0; k < 6; k++) g.fillRect(0, y + 4 + k * 4.5, 256, 1.2);
      // Curved horizontal normal map per log!
      const ng = gn.createLinearGradient(0, y, 0, y + 32);
      ng.addColorStop(0.0, 'rgb(128,62,210)');
      ng.addColorStop(0.5, 'rgb(128,128,255)');
      ng.addColorStop(1.0, 'rgb(128,196,210)');
      gn.fillStyle = ng; gn.fillRect(0, y, 256, 32);
    }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = maxAniso;
    const normalMap = new THREE.CanvasTexture(cn); normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping; normalMap.anisotropy = maxAniso;
    return { map, normalMap };
  })();

  /* Soft Round Particle / Dust / Smoke / Firefly Sprite */
  bank.sparkDot = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(32, 32, 1, 32, 32, 30);
    rg.addColorStop(0.0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    rg.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();

  /* Dynamic Day & Night HDRI Sky IBL Environment Map for real PBR reflections on glass, water, cars, and armor! */
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let envRT = null;
  let lastEnvKey = '';

  bank.updateEnvironment = (topRGB, midRGB, horRGB, gndRGB, sunDir, nightF = 0) => {
    const key = [
      Math.round(topRGB[0] * 10), Math.round(topRGB[1] * 10),
      Math.round(horRGB[0] * 10), Math.round(horRGB[1] * 10),
      Math.round(sunDir.y * 6), Math.round(nightF * 6),
    ].join(',');
    if (key === lastEnvKey && envRT) return envRT.texture;
    lastEnvKey = key;

    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    const cTop = `rgb(${Math.round(topRGB[0]*255)},${Math.round(topRGB[1]*255)},${Math.round(topRGB[2]*255)})`;
    const cMid = `rgb(${Math.round(midRGB[0]*255)},${Math.round(midRGB[1]*255)},${Math.round(midRGB[2]*255)})`;
    const cHor = `rgb(${Math.round(horRGB[0]*255)},${Math.round(horRGB[1]*255)},${Math.round(horRGB[2]*255)})`;
    const cGnd = `rgb(${Math.round(gndRGB[0]*255)},${Math.round(gndRGB[1]*255)},${Math.round(gndRGB[2]*255)})`;

    const grd = g.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0.0, cTop);
    grd.addColorStop(0.32, cMid);
    grd.addColorStop(0.50, cHor);
    grd.addColorStop(0.54, cGnd);
    grd.addColorStop(1.0, 'rgb(14,18,22)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 128);

    // Night HDRI Milky Way + crisp star specular dots!
    if (nightF > 0.25) {
      g.save();
      g.globalAlpha = Math.min(1, (nightF - 0.2) * 1.15);
      const mw = g.createLinearGradient(40, 0, 220, 64);
      mw.addColorStop(0, 'rgba(60,90,150,0)');
      mw.addColorStop(0.5, 'rgba(95,120,195,0.42)');
      mw.addColorStop(1, 'rgba(60,90,150,0)');
      g.fillStyle = mw; g.fillRect(0, 0, 256, 62);
      g.fillStyle = 'rgba(220,238,255,0.92)';
      for (let i = 0; i < 65; i++) {
        const sx = (i * 97) % 256, sy = (i * 37) % 58;
        g.fillRect(sx, sy, (i % 7 === 0) ? 2 : 1, (i % 7 === 0) ? 2 : 1);
      }
      g.restore();
    }

    // Bright solar/lunar glint lobe for razor metallic/glass specular highlights
    const sx = ((Math.atan2(sunDir.x, sunDir.z) / (Math.PI * 2)) + 0.5) * 256;
    const sy = (0.5 - Math.asin(Math.max(-1, Math.min(1, sunDir.y))) / Math.PI) * 128;
    const sg = g.createRadialGradient(sx, sy, 2, sx, sy, 36);
    if (nightF > 0.55) {
      sg.addColorStop(0, 'rgba(220,236,255,0.95)');
      sg.addColorStop(0.28, 'rgba(130,170,230,0.48)');
      sg.addColorStop(1, 'rgba(80,120,180,0)');
    } else {
      sg.addColorStop(0, 'rgba(255,248,225,1)');
      sg.addColorStop(0.25, 'rgba(255,205,140,0.6)');
      sg.addColorStop(1, 'rgba(255,180,100,0)');
    }
    g.fillStyle = sg; g.fillRect(0, 0, 256, 128);

    const eq = new THREE.CanvasTexture(c);
    eq.mapping = THREE.EquirectangularReflectionMapping;
    eq.colorSpace = THREE.SRGBColorSpace;
    const nextRT = pmrem.fromEquirectangular(eq);
    eq.dispose();
    if (envRT) envRT.dispose();
    envRT = nextRT;
    return envRT.texture;
  };

  return bank;
}
