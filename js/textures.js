/* AFTER EARTH — PBR Texture Manager, procedural normal/detail helpers, signage, face UV, and dynamic Sky IBL (PMREM) */
import * as THREE from '../lib/three.module.js';

const loader = new THREE.TextureLoader();

export function createTextureBank(renderer) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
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
    g.font = 'bold 46px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(title, 260, subtitle ? 50 : 66);
    if (subtitle) {
      g.fillStyle = accent;
      g.font = '600 20px "Segoe UI", system-ui, sans-serif';
      g.fillText(subtitle, 260, 92);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
  };

  /* Procedural anatomical face albedo v2 — 1024px, layered iris, skin pores, decay variant for infected */
  bank.makeFaceTexture = (skinHex = '#d8a688', hairHex = '#1f1813', beard = true, decay = false) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = skinHex; g.fillRect(0, 0, 1024, 512);
    const cx = 512, cy = 256;

    // Ambient occlusion under chin, temples and brow
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0.0, 'rgba(20,14,10,0.45)');
    bg.addColorStop(0.22, 'rgba(20,14,10,0.0)');
    bg.addColorStop(0.75, 'rgba(30,15,10,0.05)');
    bg.addColorStop(1.0, 'rgba(20,12,8,0.42)');
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 512);

    // Deterministic RNG so every face stays stable between loads
    let sd = 7;
    const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };

    // Skin pore micro-noise (soft dark + light passes)
    for (let i = 0; i < 3600; i++) {
      const rx = rnd() * 1024, ry = rnd() * 512;
      g.fillStyle = `rgba(60,34,24,${(0.02 + rnd() * 0.035).toFixed(3)})`;
      g.fillRect(rx, ry, 1.6, 1.6);
    }
    for (let i = 0; i < 1500; i++) {
      const rx = rnd() * 1024, ry = rnd() * 512;
      g.fillStyle = `rgba(255,230,208,${(0.02 + rnd() * 0.05).toFixed(3)})`;
      g.fillRect(rx, ry, 2.6, 1.5);
    }

    // Trimmed beard / stubble
    if (beard) {
      const sg = g.createRadialGradient(cx, 376, 24, cx, 368, 144);
      sg.addColorStop(0, 'rgba(28,22,18,0.58)');
      sg.addColorStop(0.65, 'rgba(28,22,18,0.34)');
      sg.addColorStop(1, 'rgba(28,22,18,0)');
      g.fillStyle = sg; g.fillRect(cx - 172, 264, 344, 220);
      g.fillStyle = 'rgba(24,18,14,0.35)';
      for (let i = 0; i < 2200; i++) {
        const rx = cx + (((i * 73) % 1000) / 1000 - 0.5) * 228;
        const ry = 304 + (((i * 127) % 1000) / 1000) * 136;
        const dx = (rx - cx) / 114, dy = (ry - 372) / 76;
        if (dx * dx + dy * dy < 1.0 && !(Math.abs(rx - cx) < 32 && ry > 316 && ry < 340)) {
          g.fillRect(rx, ry, 2.8, 4.0);
        }
      }
      g.fillStyle = 'rgba(26,20,16,0.55)';
      g.beginPath(); g.ellipse(cx, 320, 42, 11, 0, 0, Math.PI * 2); g.fill();
    }

    // Cheek warmth
    for (const side of [-1, 1]) {
      const cg = g.createRadialGradient(cx + side * 68, 276, 8, cx + side * 68, 276, 56);
      cg.addColorStop(0, 'rgba(185,95,82,0.22)');
      cg.addColorStop(1, 'rgba(185,95,82,0)');
      g.fillStyle = cg; g.fillRect(cx + side * 68 - 60, 216, 120, 120);
    }

    // Brow ridges & crisp eyebrows
    for (const side of [-1, 1]) {
      g.strokeStyle = hairHex; g.lineWidth = 13; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx + side * 24, 208);
      g.quadraticCurveTo(cx + side * 56, 194, cx + side * 88, 206);
      g.stroke();
      g.fillStyle = 'rgba(55,32,24,0.24)';
      g.beginPath(); g.ellipse(cx + side * 52, 226, 32, 14, 0, 0, Math.PI * 2); g.fill();
    }

    // Realistic eyes: socket AO, sclera, layered iris, limbal ring, pupil, catchlight, lashes
    for (const side of [-1, 1]) {
      const ex = cx + side * 52, ey = 232;
      g.fillStyle = 'rgba(60,34,26,0.30)';
      g.beginPath(); g.ellipse(ex, ey, 26, 15, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = decay ? '#cfd4c2' : '#ece9e1';
      g.beginPath(); g.ellipse(ex, ey, 21, 11, 0, 0, Math.PI * 2); g.fill();
      const ir = g.createRadialGradient(ex, ey, 1, ex, ey, 10);
      ir.addColorStop(0, decay ? '#e8ecdd' : '#6f8a66');
      ir.addColorStop(0.7, decay ? '#b9c4ae' : '#4c6148');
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

    // Nose bridge highlight & nostril shadows
    g.fillStyle = 'rgba(255,236,220,0.22)';
    g.fillRect(cx - 8, 224, 16, 56);
    g.fillStyle = 'rgba(85,48,36,0.28)';
    g.beginPath(); g.ellipse(cx - 12, 292, 9, 5.2, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + 12, 292, 9, 5.2, 0, 0, Math.PI * 2); g.fill();

    // Sculpted lips with soft two-tone
    g.fillStyle = decay ? '#6e4a48' : '#a06a60';
    g.beginPath(); g.ellipse(cx, 340, 30, 9.6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,214,200,0.25)';
    g.beginPath(); g.ellipse(cx, 336, 22, 4.2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(58,28,24,0.65)'; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(cx - 32, 339); g.quadraticCurveTo(cx, 342, cx + 32, 339); g.stroke();

    // Decay overlay for infected: sickly tint, necrotic blotches, dark veins (clipped to face)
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

    // Hairline wrap at top/back
    g.fillStyle = hairHex;
    g.fillRect(0, 0, 1024, 92);
    g.fillRect(0, 0, 224, 336);
    g.fillRect(800, 0, 224, 336);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };

  /* Dynamic Sky IBL Environment Map for real PBR reflections on glass skyscrapers, water, cars, and armor! */
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let envRT = null;
  let lastEnvKey = '';

  bank.updateEnvironment = (topRGB, midRGB, horRGB, gndRGB, sunDir) => {
    const key = [
      Math.round(topRGB[0] * 12), Math.round(topRGB[1] * 12),
      Math.round(horRGB[0] * 12), Math.round(horRGB[1] * 12),
      Math.round(sunDir.y * 8),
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
    grd.addColorStop(1.0, 'rgb(18,22,26)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 128);

    // Bright solar glint lobe for razor metallic/glass specular highlights
    const sx = ((Math.atan2(sunDir.x, sunDir.z) / (Math.PI * 2)) + 0.5) * 256;
    const sy = (0.5 - Math.asin(Math.max(-1, Math.min(1, sunDir.y))) / Math.PI) * 128;
    const sg = g.createRadialGradient(sx, sy, 2, sx, sy, 36);
    sg.addColorStop(0, 'rgba(255,248,225,1)');
    sg.addColorStop(0.25, 'rgba(255,205,140,0.6)');
    sg.addColorStop(1, 'rgba(255,180,100,0)');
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
