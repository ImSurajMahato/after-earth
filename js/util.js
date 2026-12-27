/* AFTER EARTH — Core math, PRNG, smoothing, and road-graph A* GPS pathfinder */

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(a, b, t) {
  return a + wrapAngle(b - a) * t;
}

export function distToSegmentSq(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const wx = px - ax, wz = pz - az;
  const c1 = wx * vx + wz * vz;
  if (c1 <= 0) return { d2: wx * wx + wz * wz, t: 0, x: ax, z: az };
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) {
    const dx = px - bx, dz = pz - bz;
    return { d2: dx * dx + dz * dz, t: 1, x: bx, z: bz };
  }
  const t = c1 / c2;
  const cx = ax + t * vx, cz = az + t * vz;
  const dx = px - cx, dz = pz - cz;
  return { d2: dx * dx + dz * dz, t, x: cx, z: cz };
}

export function fmtDist(m) {
  if (m >= 1000) return (m / 1000).toFixed(2) + ' km';
  return Math.max(0, Math.round(m)) + ' m';
}

/* Fast deterministic 2D value noise for terrain & shaders */
function hash2(ix, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
export function fbm2(x, z, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, z * freq) * amp;
    norm += amp;
    freq *= 2.07;
    amp *= 0.48;
  }
  return sum / norm;
}

/* A* GPS pathfinder over undirected road graph nodes/edges */
export function findRoadPath(nodes, adj, startX, startZ, goalX, goalZ) {
  let startId = null, goalId = null, sd = 1e18, gd = 1e18;
  for (const id of Object.keys(nodes)) {
    const n = nodes[id];
    const d1 = (n.x - startX) ** 2 + (n.z - startZ) ** 2;
    if (d1 < sd) { sd = d1; startId = id; }
    const d2 = (n.x - goalX) ** 2 + (n.z - goalZ) ** 2;
    if (d2 < gd) { gd = d2; goalId = id; }
  }
  if (!startId || !goalId) return [];
  if (startId === goalId) return [{ x: startX, z: startZ }, { x: goalX, z: goalZ }];

  const open = new Set([startId]);
  const cameFrom = {};
  const gScore = { [startId]: 0 };
  const h = (id) => Math.hypot(nodes[id].x - nodes[goalId].x, nodes[id].z - nodes[goalId].z);
  const fScore = { [startId]: h(startId) };

  let guard = 0;
  while (open.size > 0 && guard++ < 200) {
    let cur = null, bestF = 1e18;
    for (const id of open) {
      const f = fScore[id] ?? 1e18;
      if (f < bestF) { bestF = f; cur = id; }
    }
    if (cur === goalId) {
      const pts = [{ x: goalX, z: goalZ }];
      let k = cur;
      while (k) {
        pts.push({ x: nodes[k].x, z: nodes[k].z });
        k = cameFrom[k];
      }
      pts.push({ x: startX, z: startZ });
      pts.reverse();
      return pts;
    }
    open.delete(cur);
    for (const nb of adj[cur] || []) {
      const alt = (gScore[cur] ?? 1e18) + Math.hypot(nodes[nb].x - nodes[cur].x, nodes[nb].z - nodes[cur].z);
      if (alt < (gScore[nb] ?? 1e18)) {
        cameFrom[nb] = cur;
        gScore[nb] = alt;
        fScore[nb] = alt + h(nb);
        open.add(nb);
      }
    }
  }
  return [{ x: startX, z: startZ }, { x: goalX, z: goalZ }];
}
