/* SURVIVOR SPARK v13 — Dynamic Multi-World Traffic AI & Sidewalk Pedestrian AI
   Automatically rebuilds car routes & pedestrian paths whenever switching between the 10 unique maps! */
import * as THREE from '../lib/three.module.js';
import { lerpAngle, lerp } from './util.js';
import { ROAD_NODES, TRAFFIC_LOOPS, INTERSECTIONS, POIS, terrainHeight } from './worldData.js';
import { makeTrafficCar } from './vehicles.js';
import { makeCivilian } from './characters.js';

export function buildCityAI(scene, texBank) {
  const traffic = [];
  const pedestrians = [];
  const aiGroup = new THREE.Group();
  scene.add(aiGroup);

  function rebuildForWorld(wCfg) {
    while (aiGroup.children.length) aiGroup.remove(aiGroup.children[0]);
    traffic.length = 0;
    pedestrians.length = 0;
    if (!TRAFFIC_LOOPS.length) return;

    const noCivs = wCfg && (wCfg.id === 'astraia' || wCfg.id === 'voidrift' || wCfg.id === 'caldera');

    /* ---- 1. Autonomous Traffic Vehicles (Following ACTIVE World's Real Roads!) ---- */
    const carCount = noCivs ? 4 : 10;
    for (let i = 0; i < carCount; i++) {
      const loop = TRAFFIC_LOOPS[i % TRAFFIC_LOOPS.length];
      if (!loop || loop.length < 2) continue;
      const idx = i % loop.length;
      const nextIdx = (idx + 1) % loop.length;
      const a = ROAD_NODES[loop[idx]], b = ROAD_NODES[loop[nextIdx]];
      if (!a || !b) continue;
      const parts = makeTrafficCar(texBank, i);
      const dirX = b.x - a.x, dirZ = b.z - a.z;
      const len = Math.hypot(dirX, dirZ) || 1;
      const nx = -dirZ / len, nz = dirX / len;
      const t0 = 0.20 + (i % 4) * 0.19;
      const px = lerp(a.x, b.x, t0) - nx * 2.9;
      const pz = lerp(a.z, b.z, t0) - nz * 2.9;
      const py = terrainHeight(px, pz) + 0.04;
      parts.root.position.set(px, py, pz);
      const yaw = Math.atan2(dirX, dirZ);
      parts.root.rotation.y = yaw;
      aiGroup.add(parts.root);

      traffic.push({
        ...parts,
        spec: { len: i % 3 === 0 ? 4.6 : 4.4, wid: 1.88, hgt: i % 3 === 0 ? 1.72 : 1.38 },
        loop, segIdx: idx, t: t0,
        speed: 8.2 + (i % 3) * 1.6, curSpeed: 6,
        yaw, pos: parts.root.position, brake: false,
      });
    }

    /* ---- 2. Ambient Pedestrians Walking Between Active World's POIs ---- */
    if (!noCivs && POIS.length >= 2) {
      const pedN = Math.min(14, POIS.length * 2);
      for (let i = 0; i < pedN; i++) {
        const pA = POIS[i % POIS.length];
        const pB = POIS[(i + 1) % POIS.length];
        // Patrol near each POI compound rather than walking endlessly across mountains!
        const cx = pA.x, cz = pA.z;
        const path = [
          [cx - 9, cz - 7], [cx + 9, cz - 7], [cx + 9, cz + 7], [cx - 9, cz + 7],
        ];
        if (!pA || !pB) continue;
        const rig = makeCivilian(texBank, i);
        const start = path[i % 4];
        rig.group.position.set(start[0], terrainHeight(start[0], start[1]) + 0.08, start[1]);
        aiGroup.add(rig.group);
        pedestrians.push({
          rig, path, wp: (i + 1) % 4,
          baseSpeed: 1.3 + (i % 4) * 0.22,
          waitT: 0, panicT: 0, pos: rig.group.position,
        });
      }
    }
  }

  rebuildForWorld({ id: 'vanguard' });

  function update(dt, playerPos, world, alertPos = null) {
    const nightF = world.nightFactor;
    const rain = world.rainIntensity;

    for (let i = 0; i < traffic.length; i++) {
      const c = traffic[i];
      const a = ROAD_NODES[c.loop[c.segIdx]];
      const nextId = c.loop[(c.segIdx + 1) % c.loop.length];
      const b = ROAD_NODES[nextId];
      if (!a || !b) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const fx = dx / len, fz = dz / len;
      const isNS = Math.abs(dz) > Math.abs(dx);

      let shouldStop = false;
      if (INTERSECTIONS.includes(nextId) && c.t > 0.72 && c.t < 0.88) {
        if (isNS && !world.signalGreenNS) shouldStop = true;
        if (!isNS && !world.signalGreenEW) shouldStop = true;
      }
      const toPx = playerPos.x - c.pos.x, toPz = playerPos.z - c.pos.z;
      const pd = Math.hypot(toPx, toPz);
      if (pd < 11.5 && (toPx * fx + toPz * fz) / (pd || 1) > 0.68) shouldStop = true;

      for (let j = 0; j < traffic.length; j++) {
        if (i === j) continue;
        const o = traffic[j];
        const ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z;
        const od = Math.hypot(ox, oz);
        if (od < 10.5 && (ox * fx + oz * fz) / (od || 1) > 0.76) { shouldStop = true; break; }
      }

      c.brake = shouldStop;
      c.curSpeed = lerp(c.curSpeed, shouldStop ? 0 : c.speed * (rain > 0.4 ? 0.78 : 1.0), Math.min(1, dt * (shouldStop ? 6.5 : 2.2)));
      c.t += (c.curSpeed * dt) / len;
      if (c.t >= 1) { c.t -= 1; c.segIdx = (c.segIdx + 1) % c.loop.length; }
      const na = ROAD_NODES[c.loop[c.segIdx]], nb = ROAD_NODES[c.loop[(c.segIdx + 1) % c.loop.length]];
      if (!na || !nb) continue;
      const ndx = nb.x - na.x, ndz = nb.z - na.z, nlen = Math.hypot(ndx, ndz) || 1;
      const rx = -ndz / nlen, rz = ndx / nlen;
      const tx = lerp(na.x, nb.x, c.t) - rx * 2.9;
      const tz = lerp(na.z, nb.z, c.t) - rz * 2.9;
      c.pos.set(tx, lerp(na.y, nb.y, c.t) + 0.08, tz);
      c.yaw = lerpAngle(c.yaw, Math.atan2(ndx, ndz), Math.min(1, dt * 6));
      c.root.rotation.y = c.yaw;

      for (const sp of c.wheelSpins) sp.rotation.x += (c.curSpeed / 0.36) * dt;
      c.headMat.color.setHex(nightF > 0.3 || rain > 0.4 ? 0xfff0cc : 0x5c626b);
      c.brakeMat.color.setHex(c.brake ? 0xff2233 : 0x540a10);
    }

    for (let i = 0; i < pedestrians.length; i++) {
      const p = pedestrians[i];
      p.rig.group.visible = !(nightF > 0.85 && i > 6);
      if (!p.rig.group.visible) continue;
      if (alertPos && Math.hypot(p.pos.x - alertPos.x, p.pos.z - alertPos.z) < 28) p.panicT = 4.0;
      if (p.panicT > 0) p.panicT -= dt;
      if (p.waitT > 0 && p.panicT <= 0 && rain < 0.3) { p.waitT -= dt; p.rig.animate(dt, { speed: 0 }); continue; }
      const tgt = p.path[p.wp];
      const dx = tgt[0] - p.pos.x, dz = tgt[1] - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.2) { p.wp = (p.wp + 1) % p.path.length; if (Math.random() < 0.25 && p.panicT <= 0) p.waitT = 1.8 + Math.random() * 2.8; continue; }
      const spd = p.baseSpeed * (p.panicT > 0 ? 2.4 : rain > 0.3 ? 1.55 : 1.0);
      let nx = p.pos.x + (dx / d) * spd * dt;
      let nz = p.pos.z + (dz / d) * spd * dt;
      const ny = terrainHeight(nx, nz);
      const curY = p.pos.y;
      const blockedSlope = Math.abs(ny - curY) > 1.4 || ny < 1.85;
      let blockedWall = false;
      if (world?.colliders) {
        for (const c of world.colliders) {
          if (c.r !== undefined) {
            if (Math.hypot(nx - c.x, nz - c.z) < c.r + 0.65) { blockedWall = true; break; }
          } else if (Math.abs(nx - c.x) < c.hw + 0.65 && Math.abs(nz - c.z) < c.hd + 0.65) {
            blockedWall = true; break;
          }
        }
      }
      if (blockedSlope || blockedWall) {
        p.wp = (p.wp + 1) % p.path.length;
        p.waitT = 0.6;
        p.rig.animate(dt, { speed: 0 });
        continue;
      }
      p.pos.x = nx; p.pos.z = nz;
      p.pos.y = ny + 0.04;
      p.rig.group.rotation.y = lerpAngle(p.rig.group.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 7));
      p.rig.animate(dt, { speed: spd, sprint: p.panicT > 0 });
    }
  }

  return { traffic, pedestrians, update, rebuildForWorld };
}
