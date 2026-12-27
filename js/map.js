/* AFTER EARTH — Real-Time Satellite Minimap + Interactive Full-Screen World Map
   Uses the exact world terrain heightmap, river channel, roads, bridges, buildings, POIs,
   live vehicles, NPCs, GPS A* road-graph route line, and zoom/pan controls! */
import { clamp, findRoadPath } from './util.js';
import {
  WATER_Y, WORLD_LIMIT, CITADEL_CENTER, ROAD_NODES, ROAD_EDGES, ROAD_ADJ,
  CITY_BUILDINGS, POIS, naturalTerrainHeight,
} from './worldData.js';

const MAP_RES = 320;
const MAP_SPAN = 760; // covers expanded highway loop, canyon outpost, north alpine pass & valley!

/* Pre-bake crisp realistic satellite terrain canvas once on boot (fast 60 FPS blitting!) */
function bakeSatelliteCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = MAP_RES;
  const g = c.getContext('2d');
  const img = g.createImageData(MAP_RES, MAP_RES);
  const d = img.data;

  for (let py = 0; py < MAP_RES; py++) {
    const wz = ((py / MAP_RES) - 0.5) * 2 * MAP_SPAN;
    for (let px = 0; px < MAP_RES; px++) {
      const wx = ((px / MAP_RES) - 0.5) * 2 * MAP_SPAN;
      const h = naturalTerrainHeight(wx, wz);
      // Simple NW-lit hillshade
      const hx = naturalTerrainHeight(wx + 2.5, wz);
      const hz = naturalTerrainHeight(wx, wz + 2.5);
      const shade = clamp(0.76 + (h - hx) * 0.04 + (h - hz) * 0.04, 0.42, 1.25);

      let r, gr, b;
      if (h < WATER_Y) {
        const dep = clamp((WATER_Y - h) / 4, 0, 1);
        r = 16 * (1 - dep * 0.4); gr = 92 - dep * 28; b = 104 - dep * 20;
      } else if (h > 78) {
        r = 216 * shade; gr = 224 * shade; b = 232 * shade;
      } else if (h > 42) {
        r = 96 * shade; gr = 92 * shade; b = 82 * shade;
      } else {
        const f = clamp((h - WATER_Y) / 28, 0, 1);
        r = (58 + f * 18) * shade; gr = (82 + f * 10) * shade; b = (52 + f * 8) * shade;
      }
      const k = (py * MAP_RES + px) * 4;
      d[k] = clamp(r, 0, 255); d[k + 1] = clamp(gr, 0, 255); d[k + 2] = clamp(b, 0, 255); d[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  const w2p = (x, z) => [(x / (MAP_SPAN * 2) + 0.5) * MAP_RES, (z / (MAP_SPAN * 2) + 0.5) * MAP_RES];

  // Draw engineered city deck & Citadel platform
  g.fillStyle = '#3a3f46';
  {
    const [x0, y0] = w2p(-98, -106);
    const [x1, y1] = w2p(98, 42);
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  {
    const [cx, cy] = w2p(CITADEL_CENTER.x, CITADEL_CENTER.z);
    g.fillStyle = '#4c5766';
    g.beginPath(); g.arc(cx, cy, (50 / (MAP_SPAN * 2)) * MAP_RES, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3ad8ff'; g.lineWidth = 2; g.stroke();
  }

  // Draw roads & bridges
  for (const e of ROAD_EDGES) {
    const a = ROAD_NODES[e.a], b = ROAD_NODES[e.b];
    const [ax, ay] = w2p(a.x, a.z), [bx, by] = w2p(b.x, b.z);
    g.strokeStyle = e.bridge ? '#a0aab5' : '#262b33';
    g.lineWidth = Math.max(2, (e.w / (MAP_SPAN * 2)) * MAP_RES * 1.15);
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    g.strokeStyle = 'rgba(230,224,200,0.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  }

  // Draw exact building footprints
  for (const b of CITY_BUILDINGS) {
    const [cx, cy] = w2p(b.x, b.z);
    const pw = (b.w / (MAP_SPAN * 2)) * MAP_RES;
    const pd = (b.d / (MAP_SPAN * 2)) * MAP_RES;
    g.fillStyle = b.kind === 'garage' ? '#a07b40' : b.kind === 'clinic' ? '#c9505e' : b.kind === 'petrol' ? '#3694b8' : '#657282';
    g.fillRect(cx - pw / 2, cy - pd / 2, pw, pd);
  }

  return c;
}

export function createMapSystem(miniCanvas, fullCanvas) {
  const satCanvas = bakeSatelliteCanvas();
  const mctx = miniCanvas.getContext('2d');
  const fctx = fullCanvas ? fullCanvas.getContext('2d') : null;

  let zoom = 1.65;
  let panX = 0, panZ = 0;
  let customWaypoint = null;

  function worldToSat(x, z) {
    return [(x / (MAP_SPAN * 2) + 0.5) * MAP_RES, (z / (MAP_SPAN * 2) + 0.5) * MAP_RES];
  }

  function computeRoute(playerPos, tgt) {
    if (!tgt) return [];
    return findRoadPath(ROAD_NODES, ROAD_ADJ, playerPos.x, playerPos.z, tgt.x, tgt.z);
  }

  function drawOverlayPoints(ctx, toScreen, state, scalePx) {
    const { vehicles, pedestrians, traffic, shards, missionTarget } = state;

    // Route line (yellow GPS ribbon)
    const activeDest = customWaypoint || missionTarget;
    if (activeDest) {
      const route = computeRoute(state.playerPos, activeDest);
      if (route.length > 1) {
        ctx.strokeStyle = customWaypoint ? '#38d8ff' : '#ffd24c';
        ctx.lineWidth = Math.max(2.5, 3.2 * scalePx);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        route.forEach((p, idx) => {
          const [sx, sy] = toScreen(p.x, p.z);
          if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
      }
    }

    // Signal shards
    if (shards) {
      for (const s of shards) {
        if (s.taken) continue;
        const [sx, sy] = toScreen(s.x, s.z);
        ctx.fillStyle = '#4be8ff';
        ctx.beginPath(); ctx.arc(sx, sy, 3.5 * scalePx, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Traffic dots
    if (traffic) {
      ctx.fillStyle = 'rgba(220,230,240,0.65)';
      for (const c of traffic) {
        const [sx, sy] = toScreen(c.pos.x, c.pos.z);
        ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
      }
    }

    // Hero drivable vehicles
    if (vehicles) {
      for (const v of vehicles) {
        const [sx, sy] = toScreen(v.pos.x, v.pos.z);
        ctx.fillStyle = '#6cf0a0';
        ctx.strokeStyle = '#0c1614'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(sx, sy, 3.6 * scalePx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }

    // Active Mission diamond & Custom Waypoint pin
    if (missionTarget) {
      const [sx, sy] = toScreen(missionTarget.x, missionTarget.z);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffcf38'; ctx.strokeStyle = '#181408'; ctx.lineWidth = 1.5;
      const s = 5.5 * scalePx;
      ctx.fillRect(-s, -s, s * 2, s * 2); ctx.strokeRect(-s, -s, s * 2, s * 2);
      ctx.restore();
    }
    if (customWaypoint) {
      const [sx, sy] = toScreen(customWaypoint.x, customWaypoint.z);
      ctx.strokeStyle = '#38d8ff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, 7 * scalePx, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function renderMinimap(state) {
    const S = miniCanvas.width;
    const rangeM = 175; // visible radius in meters
    const pxPerM = (S * 0.5) / rangeM;

    mctx.clearRect(0, 0, S, S);
    mctx.save();
    mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); mctx.clip();

    // Rotate satellite backdrop with camera yaw so UP = forward!
    mctx.translate(S / 2, S / 2);
    mctx.rotate(state.camYaw);
    const [sx, sy] = worldToSat(state.playerPos.x, state.playerPos.z);
    const drawScale = (MAP_SPAN * 2 / MAP_RES) * pxPerM;
    mctx.drawImage(satCanvas, -sx * drawScale, -sy * drawScale, MAP_RES * drawScale, MAP_RES * drawScale);

    // Subtle dark outer radar tint
    mctx.restore();
    mctx.save();
    mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); mctx.clip();
    mctx.translate(S / 2, S / 2);
    mctx.rotate(state.camYaw);
    const toMini = (x, z) => [(x - state.playerPos.x) * pxPerM, (z - state.playerPos.z) * pxPerM];
    drawOverlayPoints(mctx, toMini, state, 1.0);
    mctx.restore();

    // Player chevron pointing straight up
    mctx.save();
    mctx.translate(S / 2, S / 2);
    mctx.fillStyle = '#ffe04a'; mctx.strokeStyle = '#14120c'; mctx.lineWidth = 1.6;
    mctx.beginPath(); mctx.moveTo(0, -8); mctx.lineTo(6, 7); mctx.lineTo(0, 3.5); mctx.lineTo(-6, 7); mctx.closePath();
    mctx.fill(); mctx.stroke();
    mctx.restore();

    // Rotating N compass pill
    const nx = S / 2 + Math.sin(state.camYaw) * (S / 2 - 11);
    const ny = S / 2 - Math.cos(state.camYaw) * (S / 2 - 11);
    mctx.fillStyle = 'rgba(10,14,20,0.85)'; mctx.beginPath(); mctx.arc(nx, ny, 9, 0, Math.PI * 2); mctx.fill();
    mctx.fillStyle = '#fff'; mctx.font = 'bold 10px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
    mctx.fillText('N', nx, ny + 0.5);

    // Crisp rim
    mctx.strokeStyle = 'rgba(220,235,255,0.45)'; mctx.lineWidth = 2.2;
    mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); mctx.stroke();
  }

  function renderFullMap(state) {
    if (!fctx || !fullCanvas) return;
    const W = fullCanvas.width, H = fullCanvas.height;
    fctx.clearRect(0, 0, W, H);
    fctx.fillStyle = '#0e161d'; fctx.fillRect(0, 0, W, H);

    const basePxPerM = (Math.min(W, H) / (MAP_SPAN * 2)) * zoom;
    const toScreen = (x, z) => [W / 2 + (x - panX) * basePxPerM, H / 2 + (z - panZ) * basePxPerM];

    const [lx, ly] = toScreen(-MAP_SPAN, -MAP_SPAN);
    const sizePx = MAP_SPAN * 2 * basePxPerM;
    fctx.drawImage(satCanvas, lx, ly, sizePx, sizePx);

    drawOverlayPoints(fctx, toScreen, state, 1.35);

    // Labeled POI markers with explicit collision-free alignment
    const labelPos = {
      overlook: ['left',  10,  10],
      westcamp: ['right', -10, 4],
      bridge:   ['left',  10,  0],
      plaza:    ['right', -10, 12],
      garage:   ['left',  10,  12],
      petrol:   ['left',  10,  -12],
      clinic:   ['right', -10, -12],
      westpark: ['right', -10, 0],
      eastloop: ['left',  10,  0],
      northhw:  ['left',  10,  0],
      citadel:  ['left',  10,  0],
    };
    for (const p of POIS) {
      const [sx, sy] = toScreen(p.x, p.z);
      fctx.fillStyle = p.type === 'mission' ? '#ffd24c' : p.type === 'garage' ? '#ff9d3b' : p.type === 'clinic' ? '#ff5568' : p.type === 'fuel' ? '#38d0ff' : '#dfe7f2';
      fctx.beginPath(); fctx.arc(sx, sy, 5, 0, Math.PI * 2); fctx.fill();
      fctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
      const [align, ox, oy] = labelPos[p.id] || [p.x < -8 ? 'right' : 'left', p.x < -8 ? -10 : 10, 0];
      fctx.textAlign = align;
      fctx.textBaseline = 'middle';
      const shortName = p.id === 'petrol' ? 'Helios Fuel' : p.id === 'clinic' ? 'Aegis Clinic' : p.id === 'garage' ? 'Meridian Garage' : p.name;
      const mx = fctx.measureText(shortName).width;
      const bx = align === 'right' ? sx + ox - mx - 4 : sx + ox - 4;
      fctx.fillStyle = 'rgba(8,12,18,0.72)';
      fctx.fillRect(bx, sy + oy - 7, mx + 8, 14);
      fctx.fillStyle = '#f2f6ff';
      fctx.fillText(shortName, sx + ox, sy + oy);
    }

    // Player arrow
    const [px, py] = toScreen(state.playerPos.x, state.playerPos.z);
    fctx.save(); fctx.translate(px, py); fctx.rotate(-state.camYaw);
    fctx.fillStyle = '#ffe04a'; fctx.strokeStyle = '#111'; fctx.lineWidth = 1.8;
    fctx.beginPath(); fctx.moveTo(0, -10); fctx.lineTo(7, 8); fctx.lineTo(0, 4); fctx.lineTo(-7, 8); fctx.closePath();
    fctx.fill(); fctx.stroke();
    fctx.restore();
  }

  function screenToWorld(mx, my) {
    const W = fullCanvas.width, H = fullCanvas.height;
    const basePxPerM = (Math.min(W, H) / (MAP_SPAN * 2)) * zoom;
    return {
      x: clamp(panX + (mx - W / 2) / basePxPerM, -WORLD_LIMIT, WORLD_LIMIT),
      z: clamp(panZ + (my - H / 2) / basePxPerM, -WORLD_LIMIT, WORLD_LIMIT),
    };
  }

  return {
    renderMinimap,
    renderFullMap,
    screenToWorld,
    setZoom: (z) => { zoom = clamp(z, 0.9, 4.5); },
    getZoom: () => zoom,
    panBy: (dx, dy) => {
      const W = fullCanvas.width, H = fullCanvas.height;
      const basePxPerM = (Math.min(W, H) / (MAP_SPAN * 2)) * zoom;
      panX = clamp(panX - dx / basePxPerM, -MAP_SPAN * 0.7, MAP_SPAN * 0.7);
      panZ = clamp(panZ - dy / basePxPerM, -MAP_SPAN * 0.7, MAP_SPAN * 0.7);
    },
    centerOn: (x, z) => { panX = x; panZ = z; },
    setWaypoint: (pt) => { customWaypoint = pt; },
    getWaypoint: () => customWaypoint,
  };
}
