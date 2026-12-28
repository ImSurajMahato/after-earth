/* SURVIVOR SPARK — Live Multi-Biome Satellite Minimap & Interactive Full World Map
   Re-bakes dynamically via rebakeForWorld(wCfg) so EVERY ONE of the 10 worlds displays its
   TRUE distinct geography (mesas, ocean coast, caldera lava moat, craters, cyber canals, void islands)! */
import { clamp, findRoadPath } from './util.js';
import {
  WATER_Y, WORLD_LIMIT, CITADEL_CENTER, ROAD_NODES, ROAD_EDGES, ROAD_ADJ,
  CITY_BUILDINGS, POIS, naturalTerrainHeight,
} from './worldData.js';

const MAP_RES = 320;
const MAP_SPAN = 960; // Covers expanded 3200x3200m biome map!

function hexToRgb(h) {
  return [(h >> 16) & 255, (h >> 8) & 255, h & 255];
}

function bakeSatelliteCanvas(wCfg = null) {
  const c = document.createElement('canvas');
  c.width = c.height = MAP_RES;
  const g = c.getContext('2d');
  const img = g.createImageData(MAP_RES, MAP_RES);
  const d = img.data;

  const palLow  = wCfg ? hexToRgb(wCfg.terrain.low)  : [92, 118, 78];
  const palMid  = wCfg ? hexToRgb(wCfg.terrain.mid)  : [62, 88, 56];
  const palRock = wCfg ? hexToRgb(wCfg.terrain.rock) : [98, 94, 86];
  const palSnow = wCfg ? hexToRgb(wCfg.terrain.snow) : [218, 226, 236];
  const wDeep   = wCfg ? wCfg.water.deep.map((v) => v * 255)    : [10, 56, 74];
  const wShal   = wCfg ? wCfg.water.shallow.map((v) => v * 255) : [28, 122, 126];

  for (let py = 0; py < MAP_RES; py++) {
    const wz = ((py / MAP_RES) - 0.5) * 2 * MAP_SPAN;
    for (let px = 0; px < MAP_RES; px++) {
      const wx = ((px / MAP_RES) - 0.5) * 2 * MAP_SPAN;
      const h = naturalTerrainHeight(wx, wz);
      const hx = naturalTerrainHeight(wx + 3.5, wz);
      const hz = naturalTerrainHeight(wx, wz + 3.5);
      const shade = clamp(0.78 + (h - hx) * 0.036 + (h - hz) * 0.036, 0.38, 1.28);

      let r, gr, b;
      if (h < WATER_Y) {
        const dep = clamp((WATER_Y - h) / 6, 0, 1);
        r = wShal[0] * (1 - dep) + wDeep[0] * dep;
        gr = wShal[1] * (1 - dep) + wDeep[1] * dep;
        b = wShal[2] * (1 - dep) + wDeep[2] * dep;
      } else if (h > 68) {
        r = palSnow[0] * shade; gr = palSnow[1] * shade; b = palSnow[2] * shade;
      } else if (h > 36) {
        r = palRock[0] * shade; gr = palRock[1] * shade; b = palRock[2] * shade;
      } else {
        const f = clamp((h - WATER_Y) / 30, 0, 1);
        r = (palLow[0] * (1 - f) + palMid[0] * f) * shade * 0.72;
        gr = (palLow[1] * (1 - f) + palMid[1] * f) * shade * 0.72;
        b = (palLow[2] * (1 - f) + palMid[2] * f) * shade * 0.72;
      }
      const k = (py * MAP_RES + px) * 4;
      d[k] = clamp(r, 0, 255); d[k + 1] = clamp(gr, 0, 255); d[k + 2] = clamp(b, 0, 255); d[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  const w2p = (x, z) => [(x / (MAP_SPAN * 2) + 0.5) * MAP_RES, (z / (MAP_SPAN * 2) + 0.5) * MAP_RES];

  g.fillStyle = '#363c46';
  const [x0, y0] = w2p(-98, -106), [x1, y1] = w2p(98, 42);
  g.fillRect(x0, y0, x1 - x0, y1 - y0);

  const [cx, cy] = w2p(CITADEL_CENTER.x, CITADEL_CENTER.z);
  g.fillStyle = '#4c5766'; g.beginPath(); g.arc(cx, cy, (50 / (MAP_SPAN * 2)) * MAP_RES, 0, Math.PI * 2); g.fill();
  g.strokeStyle = wCfg ? wCfg.accent : '#3ad8ff'; g.lineWidth = 2; g.stroke();

  for (const e of ROAD_EDGES) {
    const a = ROAD_NODES[e.a], b = ROAD_NODES[e.b];
    const [ax, ay] = w2p(a.x, a.z), [bx, by] = w2p(b.x, b.z);
    g.strokeStyle = e.bridge ? '#aeb8c4' : '#252a32';
    g.lineWidth = Math.max(1.8, (e.w / (MAP_SPAN * 2)) * MAP_RES * 1.15);
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    g.strokeStyle = 'rgba(230,224,200,0.4)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  }

  for (const b of CITY_BUILDINGS) {
    const [bx, by] = w2p(b.x, b.z);
    const pw = (b.w / (MAP_SPAN * 2)) * MAP_RES, pd = (b.d / (MAP_SPAN * 2)) * MAP_RES;
    g.fillStyle = b.kind === 'garage' ? '#a07b40' : b.kind === 'clinic' ? '#c9505e' : b.kind === 'petrol' ? '#3694b8' : '#657282';
    g.fillRect(bx - pw / 2, by - pd / 2, pw, pd);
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
        ctx.strokeStyle = customWaypoint ? '#38d8ff' : '#ffd24c';
        ctx.lineWidth = Math.max(2.2, 3.0 * scalePx);
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.beginPath();
        route.forEach((p, idx) => { const [sx, sy] = toScreen(p.x, p.z); if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
        ctx.stroke();
      }
    }
    if (shards) {
      for (const s of shards) { if (s.taken) continue; const [sx, sy] = toScreen(s.x, s.z); ctx.fillStyle = '#4be8ff'; ctx.beginPath(); ctx.arc(sx, sy, 3.2 * scalePx, 0, Math.PI * 2); ctx.fill(); }
    }
    if (traffic) {
      ctx.fillStyle = 'rgba(220,230,240,0.6)';
      for (const c of traffic) { const [sx, sy] = toScreen(c.pos.x, c.pos.z); ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3); }
    }
    // Red enemy radar blips (matches Battleground Image 1!)
    if (enemies) {
      ctx.fillStyle = '#ff3b52';
      for (const e of enemies) {
        if (e.dead) continue;
        const [sx, sy] = toScreen(e.group.position.x, e.group.position.z);
        ctx.beginPath(); ctx.arc(sx, sy, (e.isBoss ? 5.2 : 3.2) * scalePx, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (vehicles) {
      for (const v of vehicles) {
        const [sx, sy] = toScreen(v.pos.x, v.pos.z);
        ctx.fillStyle = '#6cf0a0'; ctx.strokeStyle = '#0c1614'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(sx, sy, 3.5 * scalePx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    if (missionTarget) {
      const [sx, sy] = toScreen(missionTarget.x, missionTarget.z);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffcf38'; ctx.strokeStyle = '#181408'; ctx.lineWidth = 1.5;
      const s = 5.2 * scalePx; ctx.fillRect(-s, -s, s * 2, s * 2); ctx.strokeRect(-s, -s, s * 2, s * 2);
      ctx.restore();
    }
    if (customWaypoint) {
      const [sx, sy] = toScreen(customWaypoint.x, customWaypoint.z);
      ctx.strokeStyle = '#38d8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, 7 * scalePx, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function renderMinimap(state) {
    const S = miniCanvas.width, rangeM = 195, pxPerM = (S * 0.5) / rangeM;
    mctx.clearRect(0, 0, S, S);
    mctx.save(); mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); mctx.clip();
    mctx.translate(S / 2, S / 2); mctx.rotate(state.camYaw);
    const [sx, sy] = worldToSat(state.playerPos.x, state.playerPos.z);
    const drawScale = (MAP_SPAN * 2 / MAP_RES) * pxPerM;
    mctx.drawImage(satCanvas, -sx * drawScale, -sy * drawScale, MAP_RES * drawScale, MAP_RES * drawScale);
    const toMini = (x, z) => [(x - state.playerPos.x) * pxPerM, (z - state.playerPos.z) * pxPerM];
    mctx.restore();
    mctx.save(); mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); mctx.clip();
    mctx.translate(S / 2, S / 2); mctx.rotate(state.camYaw);
    drawOverlayPoints(mctx, toMini, state, 1.0);
    mctx.restore();
    mctx.save(); mctx.translate(S / 2, S / 2);
    mctx.fillStyle = '#ffe04a'; mctx.strokeStyle = '#14120c'; mctx.lineWidth = 1.6;
    mctx.beginPath(); mctx.moveTo(0, -8); mctx.lineTo(6, 7); mctx.lineTo(0, 3.5); mctx.lineTo(-6, 7); mctx.closePath();
    mctx.fill(); mctx.stroke(); mctx.restore();
    const nx = S / 2 + Math.sin(state.camYaw) * (S / 2 - 11), ny = S / 2 - Math.cos(state.camYaw) * (S / 2 - 11);
    mctx.fillStyle = 'rgba(10,14,20,0.85)'; mctx.beginPath(); mctx.arc(nx, ny, 9, 0, Math.PI * 2); mctx.fill();
    mctx.fillStyle = '#fff'; mctx.font = 'bold 10px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText('N', nx, ny + 0.5);
    mctx.strokeStyle = 'rgba(120,210,255,0.6)'; mctx.lineWidth = 2.2; mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); mctx.stroke();
  }

  function renderFullMap(state) {
    if (!fctx || !fullCanvas) return;
    const W = fullCanvas.width, H = fullCanvas.height;
    fctx.clearRect(0, 0, W, H); fctx.fillStyle = '#0c141d'; fctx.fillRect(0, 0, W, H);
    const basePxPerM = (Math.min(W, H) / (MAP_SPAN * 2)) * zoom;
    const toScreen = (x, z) => [W / 2 + (x - panX) * basePxPerM, H / 2 + (z - panZ) * basePxPerM];
    const [lx, ly] = toScreen(-MAP_SPAN, -MAP_SPAN);
    fctx.drawImage(satCanvas, lx, ly, MAP_SPAN * 2 * basePxPerM, MAP_SPAN * 2 * basePxPerM);
    drawOverlayPoints(fctx, toScreen, state, 1.3);

    const labelPos = {
      overlook: ['left', 10, 10], westcamp: ['right', -10, 6], bridge: ['left', 10, 0],
      plaza: ['right', -10, 12], garage: ['left', 10, 12], petrol: ['left', 10, -12],
      clinic: ['right', -10, -12], westpark: ['right', -10, 0], eastloop: ['left', 10, 0],
      northhw: ['left', 10, 0], citadel: ['left', 10, 0],
    };
    for (const p of POIS) {
      const [sx, sy] = toScreen(p.x, p.z);
      fctx.fillStyle = p.type === 'mission' ? '#ffd24c' : p.type === 'garage' ? '#ff9d3b' : p.type === 'clinic' ? '#ff5568' : p.type === 'fuel' ? '#38d0ff' : '#dfe7f2';
      fctx.beginPath(); fctx.arc(sx, sy, 5, 0, Math.PI * 2); fctx.fill();
      fctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
      const [align, ox, oy] = labelPos[p.id] || ['left', 10, 0];
      fctx.textAlign = align; fctx.textBaseline = 'middle';
      const shortName = p.id === 'petrol' ? 'Helios Fuel' : p.id === 'clinic' ? 'Aegis Clinic' : p.id === 'garage' ? 'Meridian Garage' : p.name;
      const mx = fctx.measureText(shortName).width;
      const bx = align === 'right' ? sx + ox - mx - 4 : sx + ox - 4;
      fctx.fillStyle = 'rgba(8,12,18,0.78)'; fctx.fillRect(bx, sy + oy - 7, mx + 8, 14);
      fctx.fillStyle = '#f2f6ff'; fctx.fillText(shortName, sx + ox, sy + oy);
    }
    const [px, py] = toScreen(state.playerPos.x, state.playerPos.z);
    fctx.save(); fctx.translate(px, py); fctx.rotate(-state.camYaw);
    fctx.fillStyle = '#ffe04a'; fctx.strokeStyle = '#111'; fctx.lineWidth = 1.8;
    fctx.beginPath(); fctx.moveTo(0, -10); fctx.lineTo(7, 8); fctx.lineTo(0, 4); fctx.lineTo(-7, 8); fctx.closePath();
    fctx.fill(); fctx.stroke(); fctx.restore();
  }

  function screenToWorld(mx, my) {
    const W = fullCanvas.width, H = fullCanvas.height;
    const basePxPerM = (Math.min(W, H) / (MAP_SPAN * 2)) * zoom;
    return { x: clamp(panX + (mx - W / 2) / basePxPerM, -WORLD_LIMIT, WORLD_LIMIT), z: clamp(panZ + (my - H / 2) / basePxPerM, -WORLD_LIMIT, WORLD_LIMIT) };
  }

  return {
    rebakeForWorld: (wCfg) => { satCanvas = bakeSatelliteCanvas(wCfg); },
    renderMinimap, renderFullMap, screenToWorld,
    setZoom: (z) => { zoom = clamp(z, 0.75, 4.5); },
    getZoom: () => zoom,
    panBy: (dx, dy) => {
      const W = fullCanvas.width, H = fullCanvas.height;
      const basePxPerM = (Math.min(W, H) / (MAP_SPAN * 2)) * zoom;
      panX = clamp(panX - dx / basePxPerM, -MAP_SPAN * 0.85, MAP_SPAN * 0.85);
      panZ = clamp(panZ - dy / basePxPerM, -MAP_SPAN * 0.85, MAP_SPAN * 0.85);
    },
    centerOn: (x, z) => { panX = x; panZ = z; },
    setWaypoint: (pt) => { customWaypoint = pt; },
    getWaypoint: () => customWaypoint,
  };
}
