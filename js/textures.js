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

  /* Procedural anatomical face albedo (supports 4 beard/face styles + scars + iris color) */
  bank.makeFaceTexture = (skinHex = '#d8a688', hairHex = '#1f1813', beard = true, faceStyle = 'stubble') => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = skinHex; g.fillRect(0, 0, 512, 256);
    const cx = 256;
    // Ambient occlusion & forehead/jaw shading
    const bg = g.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0.0, 'rgba(18,12,8,0.48)');
    bg.addColorStop(0.20, 'rgba(18,12,8,0.0)');
    bg.addColorStop(0.68, 'rgba(28,14,10,0.06)');
    bg.addColorStop(1.0, 'rgba(18,10,6,0.48)');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    // Side cheekbone sculpting
    for (const side of [-1, 1]) {
      const ck = g.createRadialGradient(cx + side * 66, 150, 8, cx + side * 66, 150, 44);
      ck.addColorStop(0, 'rgba(28,14,10,0.22)'); ck.addColorStop(1, 'rgba(28,14,10,0)');
      g.fillStyle = ck; g.fillRect(cx + side * 66 - 48, 100, 96, 100);
    }

    // Beard / Stubble / Goatee / Clean
    const bMode = beard === false ? 'clean' : (faceStyle === 'full' || faceStyle === 'goatee' || faceStyle === 'clean' ? faceStyle : 'stubble');
    if (bMode !== 'clean') {
      const rad = bMode === 'full' ? 78 : bMode === 'goatee' ? 38 : 70;
      const alpha = bMode === 'full' ? 0.78 : bMode === 'goatee' ? 0.68 : 0.44;
      const sg = g.createRadialGradient(cx, 190, 10, cx, 186, rad);
      sg.addColorStop(0, `rgba(24,18,14,${alpha})`);
      sg.addColorStop(0.68, `rgba(24,18,14,${alpha * 0.55})`);
      sg.addColorStop(1, 'rgba(24,18,14,0)');
      g.fillStyle = sg; g.fillRect(cx - 88, 134, 176, 114);
      g.fillStyle = `rgba(20,14,10,${alpha * 0.5})`;
      const dots = bMode === 'full' ? 1800 : 900;
      for (let i = 0; i < dots; i++) {
        const rx = cx + (((i * 73) % 1000) / 1000 - 0.5) * (bMode === 'goatee' ? 54 : 118);
        const ry = 152 + (((i * 127) % 1000) / 1000) * 68;
        const dx = (rx - cx) / (bMode === 'goatee' ? 28 : 58), dy = (ry - 186) / 38;
        if (dx * dx + dy * dy < 1.0 && !(Math.abs(rx - cx) < 16 && ry > 158 && ry < 171)) {
          g.fillRect(rx, ry, 1.5, 2.2);
        }
      }
      g.fillStyle = `rgba(22,16,12,${alpha * 0.72})`;
      g.beginPath(); g.ellipse(cx, 160, 21, 5.2, 0, 0, Math.PI * 2); g.fill();
    }

    // Cheek warmth & bridge contour
    for (const side of [-1, 1]) {
      const cg = g.createRadialGradient(cx + side * 34, 138, 4, cx + side * 34, 138, 28);
      cg.addColorStop(0, 'rgba(185,95,82,0.20)'); cg.addColorStop(1, 'rgba(185,95,82,0)');
      g.fillStyle = cg; g.fillRect(cx + side * 34 - 30, 108, 60, 60);
    }

    // Optional battle scar on left cheek & brow
    if (faceStyle === 'scar') {
      g.strokeStyle = 'rgba(155,72,62,0.62)'; g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(cx + 30, 92); g.lineTo(cx + 42, 138); g.stroke();
      g.strokeStyle = 'rgba(255,220,200,0.35)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx + 32, 92); g.lineTo(cx + 44, 138); g.stroke();
    }

    // Sharp arched eyebrows & deep eye-socket AO
    for (const side of [-1, 1]) {
      g.strokeStyle = hairHex; g.lineWidth = 6.2; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx + side * 11, 104);
      g.quadraticCurveTo(cx + side * 27, 96, cx + side * 44, 102);
      g.stroke();
      g.fillStyle = 'rgba(42,24,18,0.28)';
      g.beginPath(); g.ellipse(cx + side * 26, 113, 17, 8, 0, 0, Math.PI * 2); g.fill();
    }

    // Detailed realistic eyes (almond shape, dark iris ring, catchlight)
    for (const side of [-1, 1]) {
      const ex = cx + side * 26, ey = 115;
      g.fillStyle = '#eeeae2';
      g.beginPath(); g.ellipse(ex, ey, 11, 5.4, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = faceStyle === 'scar' ? '#4d6b7c' : '#4f6246';
      g.beginPath(); g.arc(ex, ey, 4.9, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#121216';
      g.beginPath(); g.arc(ex, ey, 2.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex + 1.8, ey - 1.6, 1.35, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#18100c'; g.lineWidth = 2.8;
      g.beginPath(); g.moveTo(ex - 11.5, ey + 0.4); g.quadraticCurveTo(ex, ey - 7.4, ex + 11.5, ey + 0.4); g.stroke();
      g.strokeStyle = 'rgba(45,25,18,0.35)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(ex - 10, ey + 3.2); g.quadraticCurveTo(ex, ey + 6.5, ex + 10, ey + 3.2); g.stroke();
    }

    // Nose bridge specular & nostrils
    g.fillStyle = 'rgba(255,238,220,0.28)'; g.fillRect(cx - 3.5, 112, 7, 30);
    g.fillStyle = 'rgba(72,40,30,0.32)';
    g.beginPath(); g.ellipse(cx - 6.5, 146, 4.6, 2.5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + 6.5, 146, 4.6, 2.5, 0, 0, Math.PI * 2); g.fill();

    // Sculpted lips with lower specular highlight
    g.fillStyle = '#9c645c';
    g.beginPath(); g.ellipse(cx, 170, 15.5, 4.9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,215,205,0.26)';
    g.beginPath(); g.ellipse(cx, 172.5, 8, 1.6, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(48,20,18,0.72)'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(cx - 16, 169.5); g.quadraticCurveTo(cx, 171.2, cx + 16, 169.5); g.stroke();

    // Sideburns & hairline
    g.fillStyle = hairHex;
    g.fillRect(0, 0, 512, 46);
    g.fillRect(0, 0, 114, 168);
    g.fillRect(398, 0, 114, 168);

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
