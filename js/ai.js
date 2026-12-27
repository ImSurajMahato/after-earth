/* AFTER EARTH — Intelligent City Traffic AI & Ambient Pedestrian AI
   Right-hand lane navigation, animated traffic light compliance, vehicle-ahead braking,
   pedestrians on sidewalks reacting to rain, vehicles, gunfire, and time-of-day routines. */
import * as THREE from '../lib/three.module.js';
import { lerpAngle, lerp } from './util.js';
import { ROAD_NODES, TRAFFIC_LOOPS, INTERSECTIONS, CITY_Y } from './worldData.js';
import { makeTrafficCar } from './vehicles.js';
import { makeCivilian } from './characters.js';

export function buildCityAI(scene, texBank) {
  const traffic = [];
  const pedestrians = [];

  /* ---- 1. Autonomous Traffic Vehicles ---- */
  for (let i = 0; i < 8; i++) {
    const loop = TRAFFIC_LOOPS[i % TRAFFIC_LOOPS.length];
    const idx = i % loop.length;
    const nextIdx = (idx + 1) % loop.length;
    const parts = makeTrafficCar(texBank, i);
    const a = ROAD_NODES[loop[idx]], b = ROAD_NODES[loop[nextIdx]];
    const dirX = b.x - a.x, dirZ = b.z - a.z;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = -dirZ / len, nz = dirX / len; // right-hand lane offset!
    const t0 = 0.25 + (i % 3) * 0.22;
    const px = lerp(a.x, b.x, t0) - nx * 2.9;
    const pz = lerp(a.z, b.z, t0) - nz * 2.9;
    parts.root.position.set(px, CITY_Y, pz);
    const yaw = Math.atan2(dirX, dirZ);
    parts.root.rotation.y = yaw;
    scene.add(parts.root);

    traffic.push({
      ...parts,
      loop,
      segIdx: idx,
      t: t0,
      speed: 7.5 + (i % 3) * 1.4,
      curSpeed: 6,
      yaw,
      pos: parts.root.position,
      brake: false,
    });
  }

  /* ---- 2. Ambient Sidewalk Pedestrians ---- */
  const pedLoops = [
    [[-71.5, 24], [-71.5, -72], [-56.5, -72], [-56.5, 24]],
    [[-7.8, 24],  [-7.8, -72],  [-56.5, -72], [-56.5, 24]],
    [[7.8, 24],   [7.8, -72],   [56.5, -72],  [56.5, 24]],
    [[71.5, 24],  [71.5, -72],  [56.5, -72],  [56.5, 24]],
    [[-56, 39.5], [56, 39.5]],
    [[-56, -16.5], [56, -16.5]],
  ];
  for (let i = 0; i < 16; i++) {
    const path = pedLoops[i % pedLoops.length];
    const rig = makeCivilian(texBank, i);
    const wp = i % path.length;
    const start = path[wp];
    const jitter = (i % 3 - 1) * 0.7;
    rig.group.position.set(start[0] + jitter, CITY_Y + 0.14, start[1] + jitter);
    scene.add(rig.group);
    pedestrians.push({
      rig,
      path,
      wp: (wp + 1) % path.length,
      baseSpeed: 1.35 + (i % 4) * 0.25,
      waitT: 0,
      panicT: 0,
      pos: rig.group.position,
    });
  }

  function update(dt, playerPos, world, alertPos = null) {
    const nightF = world.nightFactor;
    const rain = world.rainIntensity;

    // Update Traffic
    for (let i = 0; i < traffic.length; i++) {
      const c = traffic[i];
      const a = ROAD_NODES[c.loop[c.segIdx]];
      const nextId = c.loop[(c.segIdx + 1) % c.loop.length];
      const b = ROAD_NODES[nextId];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const fx = dx / len, fz = dz / len;
      const isNS = Math.abs(dz) > Math.abs(dx);

      let shouldStop = false;
      // 1) Obey traffic lights approaching intersections
      if (INTERSECTIONS.includes(nextId) && c.t > 0.68 && c.t < 0.86) {
        if (isNS && !world.signalGreenNS) shouldStop = true;
        if (!isNS && !world.signalGreenEW) shouldStop = true;
      }
      // 2) Brake for player on road ahead
      const toPx = playerPos.x - c.pos.x, toPz = playerPos.z - c.pos.z;
      const pd = Math.hypot(toPx, toPz);
      if (pd < 11 && (toPx * fx + toPz * fz) / (pd || 1) > 0.72) shouldStop = true;

      // 3) Maintain safe gap behind other traffic cars
      for (let j = 0; j < traffic.length; j++) {
        if (i === j) continue;
        const o = traffic[j];
        const ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z;
        const od = Math.hypot(ox, oz);
        if (od < 10.5 && (ox * fx + oz * fz) / (od || 1) > 0.78) { shouldStop = true; break; }
      }

      c.brake = shouldStop;
      c.curSpeed = lerp(c.curSpeed, shouldStop ? 0 : c.speed * (rain > 0.4 ? 0.78 : 1.0), Math.min(1, dt * (shouldStop ? 6.5 : 2.2)));
      c.t += (c.curSpeed * dt) / len;
      if (c.t >= 1) {
        c.t -= 1;
        c.segIdx = (c.segIdx + 1) % c.loop.length;
      }
      const na = ROAD_NODES[c.loop[c.segIdx]], nb = ROAD_NODES[c.loop[(c.segIdx + 1) % c.loop.length]];
      const ndx = nb.x - na.x, ndz = nb.z - na.z, nlen = Math.hypot(ndx, ndz) || 1;
      const rx = -ndz / nlen, rz = ndx / nlen;
      const tx = lerp(na.x, nb.x, c.t) - rx * 2.9;
      const tz = lerp(na.z, nb.z, c.t) - rz * 2.9;
      c.pos.set(tx, CITY_Y + 0.04, tz);
      const tgtYaw = Math.atan2(ndx, ndz);
      c.yaw = lerpAngle(c.yaw, tgtYaw, Math.min(1, dt * 6));
      c.root.rotation.y = c.yaw;

      // Spin wheels & auto-night headlights/brake lights
      for (const sp of c.wheelSpins) sp.rotation.x += (c.curSpeed / 0.36) * dt;
      c.headMat.color.setHex(nightF > 0.3 || rain > 0.4 ? 0xfff0cc : 0x5c626b);
      c.brakeMat.color.setHex(c.brake ? 0xff2233 : 0x540a10);
    }

    // Update Pedestrians (quieter crowd at deep night, faster walk in rain, flee gunfire!)
    for (let i = 0; i < pedestrians.length; i++) {
      const p = pedestrians[i];
      p.rig.group.visible = !(nightF > 0.85 && i > 8);
      if (!p.rig.group.visible) continue;

      if (alertPos && Math.hypot(p.pos.x - alertPos.x, p.pos.z - alertPos.z) < 28) {
        p.panicT = 4.0;
      }
      if (p.panicT > 0) p.panicT -= dt;

      if (p.waitT > 0 && p.panicT <= 0 && rain < 0.3) {
        p.waitT -= dt;
        p.rig.animate(dt, { speed: 0 });
        continue;
      }

      const tgt = p.path[p.wp];
      const dx = tgt[0] - p.pos.x, dz = tgt[1] - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.2) {
        p.wp = (p.wp + 1) % p.path.length;
        if (Math.random() < 0.25 && p.panicT <= 0) p.waitT = 1.8 + Math.random() * 3.0;
        continue;
      }
      const spd = p.baseSpeed * (p.panicT > 0 ? 2.4 : rain > 0.3 ? 1.55 : 1.0);
      p.pos.x += (dx / d) * spd * dt;
      p.pos.z += (dz / d) * spd * dt;
      p.pos.y = CITY_Y + 0.14;
      p.rig.group.rotation.y = lerpAngle(p.rig.group.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 7));
      p.rig.animate(dt, { speed: spd, sprint: p.panicT > 0 });
    }
  }

  return { traffic, pedestrians, update };
}
