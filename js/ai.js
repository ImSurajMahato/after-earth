/* SURVIVOR SPARK v13 — Dynamic Multi-World Traffic AI & Sidewalk Pedestrian AI
   Automatically rebuilds car routes & pedestrian paths whenever switching between the 10 unique maps! */
import * as THREE from '../lib/three.module.js';
import { lerpAngle, lerp } from './util.js';
import { ROAD_NODES, TRAFFIC_LOOPS, INTERSECTIONS, POIS, terrainHeight, getSurfaceY, isInWater, isOnBridge } from './worldData.js';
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
    const carCount = noCivs ? 4 : 12;
    for (let i = 0; i < carCount; i++) {
      const loop = TRAFFIC_LOOPS[i % TRAFFIC_LOOPS.length];
      if (!loop || loop.length < 2) continue;
      const idx = i % loop.length;
      const nextIdx = (idx + 1) % loop.length;
      const a = ROAD_NODES[loop[idx]], b = ROAD_NODES[loop[nextIdx]];
      if (!a || !b) continue;
      const parts = makeTrafficCar(texBank, i);
      const isSUV = i % 3 === 0;
      const dirX = b.x - a.x, dirZ = b.z - a.z;
      const len = Math.hypot(dirX, dirZ) || 1;
      const nx = -dirZ / len, nz = dirX / len;
      const t0 = 0.20 + (i % 4) * 0.19;
      const px = lerp(a.x, b.x, t0) - nx * 2.9;
      const pz = lerp(a.z, b.z, t0) - nz * 2.9;
      const py = getSurfaceY(px, pz, terrainHeight(px, pz));
      parts.root.position.set(px, py, pz);
      const yaw = Math.atan2(dirX, dirZ);
      parts.root.rotation.y = yaw;
      aiGroup.add(parts.root);

      traffic.push({
        ...parts,
        isTraffic: true, hijacked: false,
        spec: {
          id: isSUV ? 'atlas' : 'strider',
          name: isSUV ? 'OUTLANDER SUV' : 'METRO SEDAN',
          len: isSUV ? 4.6 : 4.4, wid: 1.88, hgt: isSUV ? 1.72 : 1.38,
          wheelR: isSUV ? 0.40 : 0.34, wheelW: 0.24, groundClear: isSUV ? 0.28 : 0.19,
          maxSpeed: isSUV ? 29 : 34, accel: isSUV ? 15 : 18, brake: 24,
          mass: isSUV ? 2150 : 1620, grip: 5.5, steerRate: 2.1,
        },
        custom: { headlightColor: 0xfff5dc },
        loop, segIdx: idx, t: t0,
        speed: 8.2 + (i % 3) * 1.6, curSpeed: 6,
        pitch: 0, roll: 0, steer: 0, fuel: 100, damage: 0, gear: 1, rpm: 0.32,
        drifting: false, headlightsOn: false, indicator: 0,
        yaw, pos: parts.root.position, brake: false,
      });
    }

    /* ---- 2. Ambient Pedestrians (strictly on walkable DRY flat land — NEVER on bridges!) ---- */
    if (!noCivs && POIS.length >= 2) {
      const safePois = POIS.filter((p) => p.type !== 'landmark' && p.type !== 'vista' && !isOnBridge(p.x, p.z, 10) && !isInWater(p.x, p.z));
      const list = safePois.length ? safePois : POIS.filter((p) => !isOnBridge(p.x, p.z, 10));
      const pedN = Math.min(16, list.length * 3);
      for (let i = 0; i < pedN; i++) {
        const pA = list[i % list.length];
        if (!pA) continue;
        const cx = pA.x + ((i % 3) - 1) * 4.5, cz = pA.z + (Math.floor(i / list.length) - 1) * 4.5;
        const path = [
          [cx - 6, cz - 5], [cx + 6, cz - 5], [cx + 6, cz + 5], [cx - 6, cz + 5],
        ].filter(([qx, qz]) => !isOnBridge(qx, qz, 6) && !isInWater(qx, qz));
        if (path.length < 2) continue;
        const rig = makeCivilian(texBank, i);
        const start = path[i % path.length];
        rig.group.position.set(start[0], getSurfaceY(start[0], start[1], terrainHeight(start[0], start[1])), start[1]);
        aiGroup.add(rig.group);
        pedestrians.push({
          rig, path, wp: (i + 1) % path.length,
          baseSpeed: 1.3 + (i % 4) * 0.22,
          waitT: 0, panicT: 0, pos: rig.group.position,
          hp: 60, dead: false, deadT: 0, vel: new THREE.Vector3(),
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
      if (c.hijacked) continue; // Player owns & drives this car via stepVehiclePhysics!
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
      // Ride EXACTLY flush on arched bridge decks & sloped roads!
      const ty = getSurfaceY(tx, tz, terrainHeight(tx, tz));
      c.pos.set(tx, ty, tz);
      c.yaw = lerpAngle(c.yaw, Math.atan2(ndx, ndz), Math.min(1, dt * 6));
      c.root.rotation.y = c.yaw;

      for (const sp of c.wheelSpins) sp.rotation.x += (c.curSpeed / 0.36) * dt;
      c.headMat.color.setHex(nightF > 0.3 || rain > 0.4 ? 0xfff0cc : 0x5c626b);
      c.brakeMat.color.setHex(c.brake ? 0xff2233 : 0xc81e28);
    }

    for (let i = 0; i < pedestrians.length; i++) {
      const p = pedestrians[i];
      if (p.dead) {
        p.deadT += dt;
        // Tumble/knockback slide onto ground then respawn cleanly later
        if (p.vel.lengthSq() > 0.05) {
          p.pos.x += p.vel.x * dt;
          p.pos.z += p.vel.z * dt;
          p.pos.y += p.vel.y * dt;
          p.vel.y -= 18 * dt;
          p.vel.x *= Math.max(0, 1 - dt * 3.5);
          p.vel.z *= Math.max(0, 1 - dt * 3.5);
          const gy = getSurfaceY(p.pos.x, p.pos.z, terrainHeight(p.pos.x, p.pos.z));
          if (p.pos.y <= gy) { p.pos.y = gy; p.vel.set(0, 0, 0); }
        }
        p.rig.animate(dt, { dead: true });
        if (p.deadT > 16) {
          p.dead = false; p.deadT = 0; p.hp = 60; p.vel.set(0, 0, 0);
          const st = p.path[0];
          p.pos.set(st[0], getSurfaceY(st[0], st[1], terrainHeight(st[0], st[1])), st[1]);
          p.rig.group.visible = true;
        }
        continue;
      }
      p.rig.group.visible = !(nightF > 0.85 && i > 8);
      if (!p.rig.group.visible) continue;
      if (alertPos && Math.hypot(p.pos.x - alertPos.x, p.pos.z - alertPos.z) < 28) p.panicT = 4.0;
      if (p.panicT > 0) p.panicT -= dt;
      if (p.waitT > 0 && p.panicT <= 0 && rain < 0.3) { p.waitT -= dt; p.rig.animate(dt, { speed: 0 }); continue; }
      const tgt = p.path[p.wp];
      const dx = tgt[0] - p.pos.x, dz = tgt[1] - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.2) { p.wp = (p.wp + 1) % p.path.length; if (Math.random() < 0.25 && p.panicT <= 0) p.waitT = 1.8 + Math.random() * 2.8; continue; }
      const spd = p.baseSpeed * (p.panicT > 0 ? 2.4 : rain > 0.3 ? 1.55 : 1.0);
      const nx = p.pos.x + (dx / d) * spd * dt;
      const nz = p.pos.z + (dz / d) * spd * dt;
      const ny = getSurfaceY(nx, nz, terrainHeight(nx, nz));
      const curY = p.pos.y;
      const blockedSlope = Math.abs(ny - curY) > 1.2 || isInWater(nx, nz) || isOnBridge(nx, nz, 1.5);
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
      p.pos.y = ny;
      p.rig.group.rotation.y = lerpAngle(p.rig.group.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 7));
      p.rig.animate(dt, { speed: spd, sprint: p.panicT > 0 });
    }
  }

  return { traffic, pedestrians, update, rebuildForWorld };
}
