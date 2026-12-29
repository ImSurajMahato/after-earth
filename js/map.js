/* SURVIVOR SPARK — Ultra-Crisp HDR Multi-Biome Satellite Map & Minimap (PC + Mobile)
   - High-resolution 640×640 bake with dual-directional HDR hillshade relief
   - Topographic elevation contour lines (minor 10m + major 40m) for instant terrain clarity
   - Bathymetric water depth gradients, bright glowing shorelines & subtle specular sheen
   - Shadow-cased asphalt roads, double-line highways, glowing silver bridges, beveled 3D buildings
   - Tactical coordinate grid, scale bar, compass rose, outlined glowing GPS route & non-overlapping POI badges */
import { clamp, findRoadPath } from './util.js';
import {
  WATER_Y, WORLD_LIMIT, CITADEL_CENTER, ROAD_NODES, ROAD_EDGES, ROAD_ADJ,
  CITY_BUILDINGS, POIS, naturalTerrainHeight,
} from './worldData.js';

const MAP_RES = 640;
const MAP_SPAN = 960; // Covers expanded 3200x3200m biome world!

function hexToRgb(h) {
  return [(h >> 16) & 255, (h >> 8) & 255, h & 255];
}
function mix3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function bakeSatelliteCanvas(wCfg = null) {
  const c = document.createElement('canvas');
  c.width = c.height = MAP_RES;
  const g = c.getContext('2d');
  const img = g.createImageData(MAP_RES, MAP_RES);
  const d = img.data;

  const palLow  = wCfg ? hexToRgb(wCfg.terrain.low)  : [110, 146, 92];
  const palMid  = wCfg ? hexToRgb(wCfg.terrain.mid)  : [72, 108, 66];
  const palRock = wCfg ? hexToRgb(wCfg.terrain.rock) : [126, 118, 106];
  const palSand = wCfg ? hexToRgb(wCfg.terrain.sand) : [192, 174, 142];
  const palSnow = wCfg ? hexToRgb(wCfg.terrain.snow) : [236, 244, 252];
  const wDeep   = wCfg ? wCfg.water.deep.map((v) => v * 255)    : [8, 46, 72];
  const wShal   = wCfg ? wCfg.water.shallow.map((v) => v * 255) : [24, 152, 172];
  const isLava  = !!(wCfg && wCfg.lava);
  const isSnowAll = wCfg && wCfg.id === 'frostpeak';

  // Sample heights once for crisp finite-difference hillshade + contours + shoreline detection
  const H = new Float32Array(MAP_RES * MAP_RES);
  const step = (MAP_SPAN * 2) / MAP_RES;
  for (let py = 0; py < MAP_RES; py++) {
    const wz = ((py / MAP_RES) - 0.5) * 2 * MAP_SPAN;
    for (let px = 0; px < MAP_RES; px++) {
      const wx = ((px / MAP_RES) - 0.5) * 2 * MAP_SPAN;
      H[py * MAP_RES + px] = naturalTerrainHeight(wx, wz);
    }
  }

  // Normalized NW sun direction for HDR topographic relief
  const lx = -0.62, ly = -0.58, lz = 0.53;

  for (let py = 0; py < MAP_RES; py++) {
    const pUp = Math.max(0, py - 1), pDn = Math.min(MAP_RES - 1, py + 1);
    for (let px = 0; px < MAP_RES; px++) {
      const idx = py * MAP_RES + px;
      const h = H[idx];
      const pL = Math.max(0, px - 1), pR = Math.min(MAP_RES - 1, px + 1);
      const dhx = (H[py * MAP_RES + pR] - H[py * MAP_RES + pL]) / (2 * step);
      const dhz = (H[pDn * MAP_RES + px] - H[pUp * MAP_RES + px]) / (2 * step);

      // True surface normal dot sun -> crisp dramatic relief!
      const invLen = 1 / Math.hypot(-dhx * 2.1, -dhz * 2.1, 1);
      const nx = -dhx * 2.1 * invLen, nz = -dhz * 2.1 * invLen, ny = invLen;
      const ndl = clamp(nx * lx + nz * ly + ny * lz, 0, 1);
      const slope = clamp(1 - ny, 0, 1);
      // Warm sun highlight + cool sky shadow (subtle HDR color split!)
      const warm = ndl * 0.62;
      const cool = (1 - ndl) * 0.28;
      const shade = clamp(0.68 + warm - cool * 0.35, 0.38, 1.38);

      let col;
      if (h < WATER_Y) {
        const dep = clamp((WATER_Y - h) / 7.5, 0, 1);
        col = mix3(wShal, wDeep, Math.pow(dep, 0.72));
        // Subtle crisp caustic shimmer & specular ridge on shallow water
        const caust = Math.sin(px * 0.22 + py * 0.14) * Math.cos(py * 0.18 - px * 0.09);
        const rim = Math.exp(-((WATER_Y - h) ** 2) / 0.32);
        if (isLava) {
          col = [
            clamp(col[0] + rim * 120 + Math.max(0, caust) * 45, 0, 255),
            clamp(col[1] + rim * 70 + Math.max(0, caust) * 28, 0, 255),
            clamp(col[2] + rim * 12, 0, 255),
          ];
        } else {
          col = [
            clamp(col[0] + rim * 115 + Math.max(0, caust) * 10, 0, 255),
            clamp(col[1] + rim * 150 + Math.max(0, caust) * 16, 0, 255),
            clamp(col[2] + rim * 165 + Math.max(0, caust) * 20, 0, 255),
          ];
        }
      } else {
        const elev = h - WATER_Y;
        const sandF = 1 - clamp((elev - 0.1) / 3.8, 0, 1);
        const midF = clamp(elev / 32, 0, 1);
        const rockF = clamp((slope - 0.20) / 0.36, 0, 1);
        const snowF = isSnowAll
          ? clamp(0.62 + elev / 48, 0, 1) * (1 - rockF * 0.42)
          : clamp((elev - 48) / 30, 0, 1) * (1 - rockF * 0.55);

        col = mix3(palLow, palMid, midF);
        col = mix3(col, palSand, sandF * 0.78);
        col = mix3(col, palRock, rockF * 0.92);
        col = mix3(col, palSnow, snowF * 0.96);

        // Apply crisp HDR warm/cool relief lighting
        col = [
          col[0] * (shade + warm * 0.06),
          col[1] * shade,
          col[2] * (shade + cool * 0.14),
        ];

        // Clean topographic elevation contours (minor 12m, major 48m)
        const c12 = Math.abs(((h / 12) % 1 + 1) % 1 - 0.5);
        const c48 = Math.abs(((h / 48) % 1 + 1) % 1 - 0.5);
        if (c48 > 0.472) {
          col = mix3(col, isSnowAll ? [105, 136, 170] : [18, 22, 28], 0.34);
        } else if (c12 > 0.478 && elev > 5) {
          col = mix3(col, [255, 255, 255], 0.08);
        }

        // Subtle dry beach lip highlight right next to water
        if (elev < 1.2) col = mix3(col, palSand, 0.35);
      }

      const k = idx * 4;
      // Subtle HDR contrast pop + saturation boost
      const lum = col[0] * 0.2126 + col[1] * 0.7152 + col[2] * 0.0722;
      d[k]     = clamp(lum + (col[0] - lum) * 1.18, 0, 255);
      d[k + 1] = clamp(lum + (col[1] - lum) * 1.18, 0, 255);
      d[k + 2] = clamp(lum + (col[2] - lum) * 1.18, 0, 255);
      d[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  const w2p = (x, z) => [(x / (MAP_SPAN * 2) + 0.5) * MAP_RES, (z / (MAP_SPAN * 2) + 0.5) * MAP_RES];
  const m2p = (m) => (m / (MAP_SPAN * 2)) * MAP_RES;

  // Subtle tactical sector grid lines
  g.strokeStyle = 'rgba(180,224,255,0.08)';
  g.lineWidth = 1;
  for (let w = -800; w <= 800; w += 200) {
    const [gx] = w2p(w, 0);
    g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, MAP_RES); g.stroke();
    const [, gy] = w2p(0, w);
    g.beginPath(); g.moveTo(0, gy); g.lineTo(MAP_RES, gy); g.stroke();
  }

  // City concrete deck with crisp border + subtle bevel
  const [x0, y0] = w2p(-98, -106), [x1, y1] = w2p(98, 42);
  g.fillStyle = 'rgba(8,14,22,0.55)';
  g.fillRect(x0 + 2, y0 + 2, x1 - x0, y1 - y0);
  g.fillStyle = '#323c4a';
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.strokeStyle = 'rgba(160,210,255,0.28)';
  g.lineWidth = 1.2;
  g.strokeRect(x0, y0, x1 - x0, y1 - y0);

  // Research Citadel glowing circular energy pad
  const [cx, cy] = w2p(CITADEL_CENTER.x, CITADEL_CENTER.z);
  const cRad = m2p(50);
  const cGrad = g.createRadialGradient(cx, cy, cRad * 0.25, cx, cy, cRad * 1.45);
  cGrad.addColorStop(0, 'rgba(56,216,255,0.34)');
  cGrad.addColorStop(0.7, 'rgba(56,216,255,0.12)');
  cGrad.addColorStop(1, 'rgba(56,216,255,0)');
  g.fillStyle = cGrad; g.beginPath(); g.arc(cx, cy, cRad * 1.45, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#475569'; g.beginPath(); g.arc(cx, cy, cRad, 0, Math.PI * 2); g.fill();
  g.strokeStyle = wCfg?.accent || '#3ad8ff'; g.lineWidth = 2.6; g.stroke();

  // Pass 1: Road outer dark casing (super crisp contrast over snow/sand/grass!)
  g.lineCap = 'round';
  for (const e of ROAD_EDGES) {
    const a = ROAD_NODES[e.a], b = ROAD_NODES[e.b];
    const [ax, ay] = w2p(a.x, a.z), [bx, by] = w2p(b.x, b.z);
    g.strokeStyle = 'rgba(8,12,18,0.85)';
    g.lineWidth = Math.max(4.4, m2p(e.w) * 1.55);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  }
  // Pass 2: Road surface (bright silver steel bridges vs crisp asphalt)
  for (const e of ROAD_EDGES) {
    const a = ROAD_NODES[e.a], b = ROAD_NODES[e.b];
    const [ax, ay] = w2p(a.x, a.z), [bx, by] = w2p(b.x, b.z);
    g.strokeStyle = e.bridge ? '#d4e2f0' : '#4a5565';
    g.lineWidth = Math.max(2.6, m2p(e.w) * 1.12);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  }
  // Pass 3: Subtle dashed centerline
  g.save();
  g.setLineDash([4, 4]);
  for (const e of ROAD_EDGES) {
    const a = ROAD_NODES[e.a], b = ROAD_NODES[e.b];
    const [ax, ay] = w2p(a.x, a.z), [bx, by] = w2p(b.x, b.z);
    g.strokeStyle = e.bridge ? 'rgba(56,216,255,0.72)' : 'rgba(255,222,120,0.68)';
    g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  }
  g.restore();

  // Crisp 3D-feel city buildings with drop shadows & color-coded rooftops
  for (const b of CITY_BUILDINGS) {
    const [bx, by] = w2p(b.x, b.z);
    const pw = Math.max(3, m2p(b.w)), pd = Math.max(3, m2p(b.d));
    const sh = clamp((b.h || 14) * 0.08, 1.5, 4.2);
    g.fillStyle = 'rgba(0,0,0,0.52)';
    g.fillRect(bx - pw / 2 + sh, by - pd / 2 + sh, pw, pd);
    const fill =
      b.kind === 'garage' ? '#d49a38'
      : b.kind === 'clinic' ? '#e04f62'
      : b.kind === 'petrol' ? '#2cb6e8'
      : b.kind === 'tower' ? '#8ca8c8'
      : '#6e8096';
    g.fillStyle = fill;
    g.fillRect(bx - pw / 2, by - pd / 2, pw, pd);
    g.strokeStyle = 'rgba(255,255,255,0.34)';
    g.lineWidth = 0.7;
    g.strokeRect(bx - pw / 2, by - pd / 2, pw, pd);
  }
  return c;
}

export function createMapSystem(miniCanvas, fullCanvas) {
  let satCanvas = bakeSatelliteCanvas(null);
  const mctx = miniCanvas.getContext('2d');
  const fctx = fullCanvas ? fullCanvas.getContext('2d') : null;

  let zoom = 1.25;
  let panX = 0, panZ = 0;
  let customWaypoint = null;

  function worldToSat(x, z) { return [(x / (MAP_SPAN * 2) + 0.5) * MAP_RES, (z / (MAP_SPAN * 2) + 0.5) * MAP_RES]; }
  function computeRoute(playerPos, tgt) { return tgt ? findRoadPath(ROAD_NODES, ROAD_ADJ, playerPos.x, playerPos.z, tgt.x, tgt.z) : []; }

  function drawOverlayPoints(ctx, toScreen, state, scalePx) {
    const { vehicles, traffic, shards, enemies, missionTarget } = state;
    const activeDest = customWaypoint || missionTarget;
    if (activeDest) {
      const route = computeRoute(state.playerPos, activeDest);
      if (route.length > 1) {
        const path = () => {
          ctx.beginPath();
          route.forEach((p, idx) => { const [sx, sy] = toScreen(p.x, p.z); if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
        };
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        // Dark casing halo so GPS line pops cleanly over bright snow & lava!
        ctx.strokeStyle = 'rgba(4,10,18,0.88)';
        ctx.lineWidth = Math.max(4.6, 5.6 * scalePx);
        path(); ctx.stroke();
        ctx.strokeStyle = customWaypoint ? '#38e8ff' : '#ffd84c';
        ctx.lineWidth = Math.max(2.4, 3.0 * scalePx);
        path(); ctx.stroke();
      }
    }
    if (shards) {
      for (const s of shards) {
        if (s.taken) continue;
        const [sx, sy] = toScreen(s.x, s.z);
        ctx.fillStyle = '#4be8ff'; ctx.strokeStyle = '#06121a'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(sx, sy, 3.4 * scalePx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    if (traffic) {
      ctx.fillStyle = 'rgba(235,244,255,0.72)';
      for (const c of traffic) { const [sx, sy] = toScreen(c.pos.x, c.pos.z); ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3); }
    }
    if (enemies) {
      for (const e of enemies) {
        if (e.dead) continue;
        const [sx, sy] = toScreen(e.group.position.x, e.group.position.z);
        const r = (e.isBoss ? 5.8 : 3.4) * scalePx;
        ctx.fillStyle = 'rgba(255,40,70,0.32)'; ctx.beginPath(); ctx.arc(sx, sy, r * 1.9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff3b52'; ctx.strokeStyle = '#18060a'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    if (vehicles) {
      for (const v of vehicles) {
        const [sx, sy] = toScreen(v.pos.x, v.pos.z);
        ctx.fillStyle = '#6cf0a0'; ctx.strokeStyle = '#0a1812'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(sx, sy, 3.8 * scalePx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    if (missionTarget) {
      const [sx, sy] = toScreen(missionTarget.x, missionTarget.z);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.PI / 4);
      const s = 5.8 * scalePx;
      ctx.fillStyle = 'rgba(255,212,60,0.28)'; ctx.fillRect(-s * 1.5, -s * 1.5, s * 3, s * 3);
      ctx.fillStyle = '#ffd638'; ctx.strokeStyle = '#161206'; ctx.lineWidth = 1.6;
      ctx.fillRect(-s, -s, s * 2, s * 2); ctx.strokeRect(-s, -s, s * 2, s * 2);
      ctx.restore();
    }
    if (customWaypoint) {
      const [sx, sy] = toScreen(customWaypoint.x, customWaypoint.z);
      ctx.strokeStyle = '#06141e'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.arc(sx, sy, 8 * scalePx, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(sx, sy, 8 * scalePx, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function renderMinimap(state) {
    const S = miniCanvas.width, rangeM = 195, pxPerM = (S * 0.5) / rangeM;
    mctx.clearRect(0, 0, S, S);
    mctx.save(); mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2); mctx.clip();
    mctx.fillStyle = '#0b1520'; mctx.fillRect(0, 0, S, S);
    mctx.translate(S / 2, S / 2); mctx.rotate(state.camYaw);
    const [sx, sy] = worldToSat(state.playerPos.x, state.playerPos.z);
    const drawScale = (MAP_SPAN * 2 / MAP_RES) * pxPerM;
    mctx.imageSmoothingEnabled = true;
    mctx.drawImage(satCanvas, -sx * drawScale, -sy * drawScale, MAP_RES * drawScale, MAP_RES * drawScale);
    const toMini = (x, z) => [(x - state.playerPos.x) * pxPerM, (z - state.playerPos.z) * pxPerM];
    drawOverlayPoints(mctx, toMini, state, 1.05);
    mctx.restore();

    // Subtle radar inner shadow vignette for crisp HDR contrast
    const vg = mctx.createRadialGradient(S / 2, S / 2, S * 0.34, S / 2, S / 2, S * 0.5);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(2,8,18,0.52)');
    mctx.fillStyle = vg; mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2); mctx.fill();

    // Sharp player heading chevron
    mctx.save(); mctx.translate(S / 2, S / 2);
    mctx.fillStyle = '#ffe04a'; mctx.strokeStyle = '#0e0c08'; mctx.lineWidth = 1.8;
    mctx.beginPath(); mctx.moveTo(0, -9); mctx.lineTo(6.5, 7.5); mctx.lineTo(0, 3.8); mctx.lineTo(-6.5, 7.5); mctx.closePath();
    mctx.fill(); mctx.stroke(); mctx.restore();

    // Crisp outer HDR glowing cyan bezel + N cardinal pill
    mctx.strokeStyle = 'rgba(72,210,255,0.82)'; mctx.lineWidth = 2.6;
    mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); mctx.stroke();
    const nx = S / 2 + Math.sin(state.camYaw) * (S / 2 - 12), ny = S / 2 - Math.cos(state.camYaw) * (S / 2 - 12);
    mctx.fillStyle = 'rgba(6,14,24,0.92)'; mctx.beginPath(); mctx.arc(nx, ny, 9.5, 0, Math.PI * 2); mctx.fill();
    mctx.strokeStyle = '#38d8ff'; mctx.lineWidth = 1.2; mctx.stroke();
    mctx.fillStyle = '#fff'; mctx.font = 'bold 10px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText('N', nx, ny + 0.5);
  }

  function renderFullMap(state) {
    if (!fctx || !fullCanvas) return;
    const W = fullCanvas.width, H = fullCanvas.height;
    fctx.clearRect(0, 0, W, H);
    const bg = fctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#07111c'); bg.addColorStop(1, '#0c1826');
    fctx.fillStyle = bg; fctx.fillRect(0, 0, W, H);

    // Fill nicely across wide container while preserving aspect ratio
    const basePxPerM = (Math.min(W * 0.92, H) / (MAP_SPAN * 2)) * zoom;
    const toScreen = (x, z) => [W / 2 + (x - panX) * basePxPerM, H / 2 + (z - panZ) * basePxPerM];
    const [lx, ly] = toScreen(-MAP_SPAN, -MAP_SPAN);
    fctx.imageSmoothingEnabled = true;
    fctx.drawImage(satCanvas, lx, ly, MAP_SPAN * 2 * basePxPerM, MAP_SPAN * 2 * basePxPerM);

    // Crisp outer map border
    fctx.strokeStyle = 'rgba(72,210,255,0.45)'; fctx.lineWidth = 2;
    fctx.strokeRect(lx, ly, MAP_SPAN * 2 * basePxPerM, MAP_SPAN * 2 * basePxPerM);

    drawOverlayPoints(fctx, toScreen, state, 1.25);

    const compact = W < 640;
    const labelPos = {
      overlook: ['left', 10, 14], westcamp: ['right', -10, 8], bridge: ['left', 10, 0],
      plaza: ['right', -10, 12], garage: ['left', 10, 12], petrol: ['left', 10, -14],
      clinic: ['right', -10, -14], westpark: ['right', -10, 0], eastloop: ['left', 10, 0],
      northhw: ['left', 10, -2], citadel: ['left', 10, -4],
    };
    for (const p of POIS) {
      const [sx, sy] = toScreen(p.x, p.z);
      if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
      const col = p.type === 'mission' ? '#ffd24c' : p.type === 'garage' ? '#ff9d3b' : p.type === 'clinic' ? '#ff5568' : p.type === 'fuel' ? '#38d8ff' : '#e6f2ff';
      fctx.fillStyle = col; fctx.strokeStyle = '#08101a'; fctx.lineWidth = 2;
      fctx.beginPath(); fctx.arc(sx, sy, 5.2, 0, Math.PI * 2); fctx.fill(); fctx.stroke();

      fctx.font = compact ? '700 9.5px system-ui, sans-serif' : '700 11px "Segoe UI", system-ui, sans-serif';
      const [align, ox, oy] = labelPos[p.id] || ['left', 10, 0];
      fctx.textAlign = align; fctx.textBaseline = 'middle';
      const shortName = p.id === 'petrol' ? 'Helios Fuel' : p.id === 'clinic' ? 'Aegis Clinic' : p.id === 'garage' ? 'Meridian Garage' : p.name;
      const mx = fctx.measureText(shortName).width;
      const bx = align === 'right' ? sx + ox - mx - 6 : sx + ox - 6;
      const by = sy + oy - 9;
      fctx.fillStyle = 'rgba(6,12,22,0.88)';
      fctx.fillRect(bx, by, mx + 12, 18);
      fctx.strokeStyle = col; fctx.lineWidth = 1;
      fctx.strokeRect(bx, by, mx + 12, 18);
      fctx.fillStyle = '#f6fbff'; fctx.fillText(shortName, sx + ox, sy + oy);
    }

    // Crisp Player Arrow
    const [px, py] = toScreen(state.playerPos.x, state.playerPos.z);
    fctx.save(); fctx.translate(px, py); fctx.rotate(-state.camYaw);
    fctx.fillStyle = 'rgba(255,224,74,0.28)'; fctx.beginPath(); fctx.arc(0, 0, 15, 0, Math.PI * 2); fctx.fill();
    fctx.fillStyle = '#ffe04a'; fctx.strokeStyle = '#0e0c08'; fctx.lineWidth = 2;
    fctx.beginPath(); fctx.moveTo(0, -11); fctx.lineTo(7.5, 9); fctx.lineTo(0, 4.5); fctx.lineTo(-7.5, 9); fctx.closePath();
    fctx.fill(); fctx.stroke(); fctx.restore();

    // Scale bar & Compass Rose overlay
    const barM = 200;
    const barPx = barM * basePxPerM;
    fctx.fillStyle = 'rgba(6,12,22,0.82)'; fctx.fillRect(14, H - 38, Math.max(82, barPx + 18), 26);
    fctx.strokeStyle = '#38d8ff'; fctx.lineWidth = 2;
    fctx.beginPath(); fctx.moveTo(22, H - 20); fctx.lineTo(22 + barPx, H - 20); fctx.stroke();
    fctx.fillStyle = '#d8efff'; fctx.font = '700 10px system-ui, sans-serif'; fctx.textAlign = 'left';
    fctx.fillText(`${barM} m`, 22, H - 30);

    // Top-right Compass Rose
    fctx.fillStyle = 'rgba(6,12,22,0.86)'; fctx.beginPath(); fctx.arc(W - 36, 36, 22, 0, Math.PI * 2); fctx.fill();
    fctx.strokeStyle = 'rgba(56,216,255,0.72)'; fctx.lineWidth = 1.6; fctx.stroke();
    fctx.fillStyle = '#fff'; fctx.font = '800 10px system-ui, sans-serif'; fctx.textAlign = 'center'; fctx.textBaseline = 'middle';
    fctx.fillText('N', W - 36, 23);
    fctx.fillStyle = '#ff5c72'; fctx.beginPath(); fctx.moveTo(W - 36, 30); fctx.lineTo(W - 30, 46); fctx.lineTo(W - 42, 46); fctx.closePath(); fctx.fill();
    fctx.fillStyle = '#9ec6e6'; fctx.font = '700 10px system-ui, sans-serif'; fctx.textAlign = 'left';
    fctx.fillText(`POS ${Math.round(state.playerPos.x)}, ${Math.round(state.playerPos.z)}`, 14, 20);
  }

  function screenToWorld(mx, my) {
    const W = fullCanvas.width, H = fullCanvas.height;
    const basePxPerM = (Math.min(W * 0.92, H) / (MAP_SPAN * 2)) * zoom;
    return { x: clamp(panX + (mx - W / 2) / basePxPerM, -WORLD_LIMIT, WORLD_LIMIT), z: clamp(panZ + (my - H / 2) / basePxPerM, -WORLD_LIMIT, WORLD_LIMIT) };
  }

  return {
    rebakeForWorld: (wCfg) => { satCanvas = bakeSatelliteCanvas(wCfg); },
    renderMinimap, renderFullMap, screenToWorld,
    setZoom: (z) => { zoom = clamp(z, 0.72, 4.8); },
    getZoom: () => zoom,
    panBy: (dx, dy) => {
      const W = fullCanvas.width, H = fullCanvas.height;
      const basePxPerM = (Math.min(W * 0.92, H) / (MAP_SPAN * 2)) * zoom;
      panX = clamp(panX - dx / basePxPerM, -MAP_SPAN * 0.85, MAP_SPAN * 0.85);
      panZ = clamp(panZ - dy / basePxPerM, -MAP_SPAN * 0.85, MAP_SPAN * 0.85);
    },
    centerOn: (x, z) => { panX = x; panZ = z; },
    setWaypoint: (pt) => { customWaypoint = pt; },
    getWaypoint: () => customWaypoint,
  };
}
