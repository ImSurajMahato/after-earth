/* AFTER EARTH — Detailed Sculpted Vehicles & Weight/Suspension/Gear/Drift Physics
   3 hero drivable classes: APEX GT-R (Sports Coupe), ATLAS X4 (Off-Road SUV), STRIDER R9 (Urban Sedan)
   plus autonomous traffic car builder. Real headlights, brake lights, indicators, damage smoke! */
import * as THREE from '../lib/three.module.js';
import { clamp, lerp } from './util.js';
import { terrainHeight, isInWater, WATER_Y } from './worldData.js';

export const VEHICLE_SPECS = {
  apex: {
    id: 'apex', name: 'APEX GT-R', category: 'Sports Coupe',
    color: 0x9b1b2c, maxSpeed: 38, accel: 20, brake: 28, mass: 1380, grip: 6.2, steerRate: 2.35,
    len: 4.5, wid: 1.98, hgt: 1.18, wheelR: 0.34, wheelW: 0.27, groundClear: 0.16,
    spawn: { x: -20, z: 22, yaw: Math.PI / 2 },
  },
  atlas: {
    id: 'atlas', name: 'ATLAS X4', category: 'Tactical SUV',
    color: 0x2d3a34, maxSpeed: 28, accel: 14, brake: 22, mass: 2350, grip: 5.0, steerRate: 1.95,
    len: 4.85, wid: 2.12, hgt: 1.82, wheelR: 0.45, wheelW: 0.31, groundClear: 0.34,
    spawn: { x: 14, z: 214, yaw: -2.1 }, // Overlook Ridge pullout!
  },
  strider: {
    id: 'strider', name: 'STRIDER R9', category: 'Urban Sedan',
    color: 0x2a486b, maxSpeed: 32, accel: 16, brake: 24, mass: 1680, grip: 5.6, steerRate: 2.1,
    len: 4.7, wid: 1.92, hgt: 1.40, wheelR: 0.36, wheelW: 0.24, groundClear: 0.21,
    spawn: { x: 32, z: 21, yaw: -Math.PI / 2 }, // Parked right outside Meridian Auto Garage!
  },
};

export function createVehicleMesh(texBank, spec, custom = {}, withSpotLight = true) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group(); // pitches/rolls on suspension!
  root.add(bodyPivot);

  const paintHex = custom.color ?? spec.color;
  const paintMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    color: paintHex, roughness: 0.22, metalness: 0.72,
    normalMap: texBank.brushedMetalNrm, normalScale: new THREE.Vector2(0.18, 0.18),
  });
  const trimMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x16191f, roughness: 0.55, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x111a26, roughness: 0.06, metalness: 0.92, transparent: true, opacity: 0.58 });
  const tireMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x15171c, roughness: 0.88, metalness: 0.04, map: texBank.tireTex });
  const rimMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: custom.rimColor ?? 0xb8c0cc, roughness: 0.22, metalness: 0.9 });
  const headMat = new THREE.MeshBasicMaterial({ color: custom.headlightColor ?? 0xfff5dc });
  const brakeMat = new THREE.MeshBasicMaterial({ color: 0x4a0c12 });
  const indLMat = new THREE.MeshBasicMaterial({ color: 0x3b2a08 });
  const indRMat = new THREE.MeshBasicMaterial({ color: 0x3b2a08 });

  const { len, wid, hgt, wheelR, wheelW, groundClear } = spec;

  // Lower sculpted aerodynamic side-profile extruded chassis!
  const shape = new THREE.Shape();
  const hl = len * 0.5;
  if (spec.id === 'atlas') {
    shape.moveTo(-hl, groundClear);
    shape.lineTo(hl - 0.15, groundClear);
    shape.lineTo(hl, groundClear + 0.55);
    shape.lineTo(hl - 0.25, groundClear + 0.88);
    shape.lineTo(hl * 0.38, groundClear + 0.92);
    shape.lineTo(hl * 0.12, hgt);
    shape.lineTo(-hl + 0.32, hgt);
    shape.lineTo(-hl, groundClear + 0.85);
    shape.closePath();
  } else if (spec.id === 'apex') {
    shape.moveTo(-hl, groundClear);
    shape.lineTo(hl - 0.12, groundClear);
    shape.lineTo(hl, groundClear + 0.36);
    shape.lineTo(hl * 0.32, groundClear + 0.62);
    shape.lineTo(-hl * 0.06, hgt);
    shape.lineTo(-hl * 0.58, hgt - 0.08);
    shape.lineTo(-hl, groundClear + 0.56);
    shape.closePath();
  } else {
    shape.moveTo(-hl, groundClear);
    shape.lineTo(hl - 0.14, groundClear);
    shape.lineTo(hl, groundClear + 0.44);
    shape.lineTo(hl * 0.35, groundClear + 0.68);
    shape.lineTo(hl * 0.05, hgt);
    shape.lineTo(-hl * 0.48, hgt);
    shape.lineTo(-hl, groundClear + 0.62);
    shape.closePath();
  }
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: wid - 0.12, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 3 });
  bodyGeo.translate(0, 0, -(wid - 0.12) * 0.5);
  bodyGeo.rotateY(-Math.PI / 2); // Align profile +X to vehicle forward +Z!
  const chassis = new THREE.Mesh(bodyGeo, paintMat);
  chassis.castShadow = true; chassis.receiveShadow = true;
  bodyPivot.add(chassis);

  // Dark splitter / lower rocker skirts / grille
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.04, 0.14, len - 0.3), trimMat);
  skirt.position.y = groundClear + 0.06; bodyPivot.add(skirt);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.62, 0.24, 0.08), trimMat);
  grille.position.set(0, groundClear + 0.32, hl + 0.02); bodyPivot.add(grille);

  // Recessed glossy reflective cabin greenhouse windows
  const winW = wid * 0.84, winL = spec.id === 'atlas' ? len * 0.56 : len * 0.42;
  const winY = groundClear + (hgt - groundClear) * 0.72;
  const winMesh = new THREE.Mesh(new THREE.BoxGeometry(winW, (hgt - groundClear) * 0.42, winL), glassMat);
  winMesh.position.set(0, winY, spec.id === 'atlas' ? -0.35 : -0.18);
  bodyPivot.add(winMesh);

  // Class-specific exterior details
  if (spec.id === 'apex') {
    // Rear carbon GT wing + side air intakes
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.06, 0.06, 0.34), trimMat);
    wing.position.set(0, hgt - 0.04, -hl + 0.18); wing.castShadow = true; bodyPivot.add(wing);
    for (const sx of [-0.55, 0.55]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.14), trimMat);
      p.position.set(sx, hgt - 0.20, -hl + 0.22); bodyPivot.add(p);
    }
  } else if (spec.id === 'atlas') {
    // Front bull-bar + roof expedition rack + light bar
    const bull = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.76, 0.38, 0.16), trimMat);
    bull.position.set(0, groundClear + 0.42, hl + 0.1); bodyPivot.add(bull);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.72, 0.08, 2.0), trimMat);
    rack.position.set(0, hgt + 0.12, -0.45); bodyPivot.add(rack);
  }

  // Headlights, Brake Lights & Turn Indicators
  for (const sx of [-1, 1]) {
    const hlM = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.08), headMat);
    hlM.position.set(sx * (wid * 0.33), groundClear + 0.46, hl + 0.02);
    bodyPivot.add(hlM);

    const tlM = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.08), brakeMat);
    tlM.position.set(sx * (wid * 0.32), groundClear + 0.50, -hl - 0.02);
    bodyPivot.add(tlM);

    const indM = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.09), sx < 0 ? indLMat : indRMat);
    indM.position.set(sx * (wid * 0.44), groundClear + 0.44, hl + 0.01);
    bodyPivot.add(indM);
  }

  /* ---- Part-by-part exterior + interior detail package ---- */
  const cabinZ = spec.id === 'atlas' ? -0.35 : -0.18;
  const intMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.4, color: 0x24262c, roughness: 0.9 });
  const intTrim = new THREE.MeshStandardMaterial({ envMapIntensity: 0.4, color: 0x3a3f47, roughness: 0.55, metalness: 0.5 });
  for (const sx of [-1, 1]) {
    // wing mirror on an arm
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.04), trimMat);
    arm.position.set(sx * (wid * 0.5 + 0.06), winY + 0.07, cabinZ + winL * 0.5 - 0.08);
    bodyPivot.add(arm);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.16), trimMat);
    mir.position.set(sx * (wid * 0.5 + 0.14), winY + 0.09, arm.position.z);
    mir.castShadow = true; bodyPivot.add(mir);
    // door seam + handle
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, hgt * 0.34, 0.03), trimMat);
    seam.position.set(sx * (wid * 0.5 + 0.005), groundClear + hgt * 0.36, cabinZ - 0.12);
    bodyPivot.add(seam);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.032, 0.15), intTrim);
    handle.position.set(sx * (wid * 0.49), winY - 0.24, cabinZ + 0.02);
    bodyPivot.add(handle);
    // exhaust tip
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.15, 10), rimMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(sx * (spec.id === 'apex' ? 0.3 : 0.36), groundClear + 0.12, -hl + 0.05);
    bodyPivot.add(ex);
  }
  // rear license plate
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.13, 0.025), new THREE.MeshStandardMaterial({ envMapIntensity: 0.4, color: 0xf1f1ea, roughness: 0.62 }));
  plate.position.set(0, groundClear + 0.30, -hl - 0.035);
  bodyPivot.add(plate);
  // roof antenna
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.26, 6), trimMat);
  ant.position.set(-wid * 0.26, hgt + 0.11, cabinZ - 0.3);
  bodyPivot.add(ant);
  // full interior visible through the glass: seats, dashboard, steering wheel, center console
  for (const sx of [-1, 1]) {
    const seatB = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.21, 0.10, 0.46), intMat);
    seatB.position.set(sx * wid * 0.17, winY - 0.20, cabinZ + 0.16);
    bodyPivot.add(seatB);
    const seatBk = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.21, 0.42, 0.09), intMat);
    seatBk.position.set(sx * wid * 0.17, winY + 0.04, cabinZ + 0.40);
    bodyPivot.add(seatBk);
    const headRest = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.14, 0.09, 0.08), intMat);
    headRest.position.set(sx * wid * 0.17, winY + 0.28, cabinZ + 0.40);
    bodyPivot.add(headRest);
  }
  const dash = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.78, 0.13, 0.22), intMat);
  dash.position.set(0, winY - 0.04, cabinZ + winL * 0.5 - 0.20);
  bodyPivot.add(dash);
  const console1 = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.14, 0.16, 0.5), intTrim);
  console1.position.set(0, winY - 0.18, cabinZ + 0.15);
  bodyPivot.add(console1);
  const swheel = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.02, 6, 16), intTrim);
  swheel.position.set(-wid * 0.17, winY + 0.03, cabinZ + winL * 0.5 - 0.38);
  swheel.rotation.x = 1.15;
  bodyPivot.add(swheel);

  // Real dynamic headlight beam (SpotLight activated at dusk/night or manually with [L])
  let headSpot = null;
  if (withSpotLight) {
    headSpot = new THREE.SpotLight(custom.headlightColor ?? 0xfff0d0, 0, 52, 0.55, 0.48, 1.3);
    headSpot.position.set(0, groundClear + 0.55, hl - 0.1);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, -1.2, hl + 26);
    bodyPivot.add(headSpot, spotTarget);
    headSpot.target = spotTarget;
  }

  // 4 Articulated Wheels (front pair steers, all spin!)
  const wheelPivots = [], wheelSpins = [];
  const wzF = hl - 0.85, wzR = -hl + 0.88;
  const wx = wid * 0.48;
  for (const [x, z, isFront] of [[-wx, wzF, true], [wx, wzF, true], [-wx, wzR, false], [wx, wzR, false]]) {
    const steerG = new THREE.Group();
    steerG.position.set(x, wheelR, z);
    const spinG = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 20), tireMat);
    tire.rotation.z = Math.PI / 2; tire.castShadow = true; spinG.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.65, wheelR * 0.65, wheelW + 0.02, 12), rimMat);
    rim.rotation.z = Math.PI / 2; spinG.add(rim);
    // 5 alloy spokes
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(wheelW + 0.04, 0.055, wheelR * 1.18), rimMat);
      sp.rotation.x = (s / 5) * Math.PI; spinG.add(sp);
    }
    steerG.add(spinG);
    root.add(steerG);
    wheelPivots.push({ g: steerG, front: isFront });
    wheelSpins.push(spinG);
  }

  // Contact shadow disc
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(wid + 0.7, len + 0.6),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
  );
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03;
  root.add(sh);

  return {
    root, bodyPivot, paintMat, rimMat, headMat, brakeMat, indLMat, indRMat,
    headSpot, wheelPivots, wheelSpins,
  };
}

export function createVehicleInstance(texBank, specId, custom = {}) {
  const spec = VEHICLE_SPECS[specId] || VEHICLE_SPECS.strider;
  const parts = createVehicleMesh(texBank, spec, custom);
  const v = {
    id: spec.id,
    spec,
    ...parts,
    pos: new THREE.Vector3(spec.spawn.x, terrainHeight(spec.spawn.x, spec.spawn.z), spec.spawn.z),
    yaw: spec.spawn.yaw,
    speed: 0,
    steer: 0,
    pitch: 0,
    roll: 0,
    gear: 1,
    rpm: 0.15,
    fuel: 100,
    damage: 0, // 0..100
    headlightsOn: false,
    indicator: 0, // -1 left, 0 off, 1 right
    custom: { color: custom.color ?? spec.color, rimColor: custom.rimColor ?? 0xb8c0cc, headlightColor: custom.headlightColor ?? 0xfff5dc },
    drifting: false,
  };
  v.root.position.copy(v.pos);
  v.root.rotation.y = v.yaw;
  return v;
}

/* Physics step for active player-driven vehicle */
export function stepVehiclePhysics(v, dt, input, collideFn, nightFactor, rainWet = 0, groundFn = terrainHeight) {
  const { throttle, brake, steerIn, handbrake } = input;
  const sp = v.spec;

  // Engine force & reverse / aerodynamic drag
  const dmgFactor = 1.0 - (v.damage / 100) * 0.38;
  const fuelFactor = v.fuel > 0 ? 1.0 : 0.28;
  const maxSpd = sp.maxSpeed * dmgFactor * fuelFactor;

  if (throttle > 0) {
    v.speed += sp.accel * dmgFactor * fuelFactor * dt;
    v.fuel = Math.max(0, v.fuel - dt * 0.22);
  } else if (brake > 0) {
    if (v.speed > 0.6) v.speed -= sp.brake * dt;
    else v.speed -= sp.accel * 0.58 * dt; // reverse
  } else {
    // Natural rolling resistance
    v.speed *= Math.max(0, 1 - dt * 0.9);
  }
  if (handbrake) v.speed *= Math.max(0, 1 - dt * 3.8);
  v.speed = clamp(v.speed, -10, maxSpd);

  // Speed-sensitive steering & wet/handbrake drift slip
  const gripMult = (handbrake ? 0.52 : 1.0) * (1.0 - rainWet * 0.22);
  const targetSteer = steerIn * 0.52 * (1.0 - Math.min(0.45, Math.abs(v.speed) / (sp.maxSpeed * 1.4)));
  v.steer = lerp(v.steer, targetSteer, Math.min(1, dt * 8.5));
  const turnSpeed = sp.steerRate * gripMult * Math.min(1, Math.abs(v.speed) / 4.2) * Math.sign(v.speed || 1);
  v.yaw += v.steer * turnSpeed * dt;
  v.drifting = (handbrake || rainWet > 0.5) && Math.abs(v.speed) > 9 && Math.abs(steerIn) > 0.2;

  // Translate & collide (skipping self, colliding solidly with rocks, trees, buildings, other vehicles & traffic!)
  const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
  const nx = v.pos.x + fx * v.speed * dt;
  const nz = v.pos.z + fz * v.speed * dt;
  const [cx, cz] = collideFn(nx, nz, Math.max(sp.wid, sp.len * 0.52) * 0.72, { skipVehicle: v, y: v.pos.y });
  const hitWall = Math.hypot(cx - nx, cz - nz) > 0.08;
  if (hitWall) {
    if (Math.abs(v.speed) > 7) {
      v.damage = clamp(v.damage + Math.abs(v.speed) * 0.6, 0, 100);
    }
    v.speed *= -0.25;
  }

  // Keep vehicle from diving deep into the river
  if (isInWater(cx, cz) && groundFn(cx, cz) < WATER_Y - 0.8) {
    v.speed *= 0.82;
  }

  v.pos.x = cx; v.pos.z = cz;
  const hC = groundFn(cx, cz);
  const hF = groundFn(cx + fx * 1.6, cz + fz * 1.6);
  const hR = groundFn(cx + fz * 0.9, cz - fx * 0.9);
  v.pos.y = hC;

  // Suspension pitch (squat on accel, dive on brake + terrain slope) & roll on cornering
  const slopePitch = -Math.atan2(hF - hC, 1.6);
  const slopeRoll = Math.atan2(hR - hC, 0.9);
  const dynPitch = (throttle > 0 ? -0.045 : brake > 0 && v.speed > 1 ? 0.065 : 0);
  const dynRoll = -v.steer * Math.min(1, Math.abs(v.speed) / 14) * 0.09;
  v.pitch = lerp(v.pitch, slopePitch + dynPitch, Math.min(1, dt * 8));
  v.roll = lerp(v.roll, slopeRoll + dynRoll, Math.min(1, dt * 8));

  v.root.position.copy(v.pos);
  v.root.rotation.y = v.yaw;
  v.bodyPivot.rotation.set(v.pitch, 0, v.roll);

  // Spin wheels & steer front wheels
  const spinDelta = (v.speed / sp.wheelR) * dt;
  for (let i = 0; i < v.wheelPivots.length; i++) {
    v.wheelSpins[i].rotation.x += spinDelta;
    if (v.wheelPivots[i].front) v.wheelPivots[i].g.rotation.y = v.steer * 0.9;
  }

  // Realistic 6-speed automatic gearbox + RPM curve
  const kmh = Math.abs(v.speed) * 3.6;
  if (v.speed < -0.5) { v.gear = -1; v.rpm = clamp(kmh / 35, 0.25, 0.95); }
  else if (kmh < 2) { v.gear = 0; v.rpm = 0.14; }
  else {
    const g = Math.min(6, Math.max(1, Math.ceil(kmh / 24)));
    v.gear = g;
    const band = (kmh - (g - 1) * 24) / 24;
    v.rpm = clamp(0.28 + band * 0.68, 0.25, 0.98);
  }

  // Lights: headlights auto at night or manual override, brake glow, blinking amber indicators
  const hlOn = v.headlightsOn || nightFactor > 0.35;
  if (v.headSpot) v.headSpot.intensity = hlOn ? 2.6 : 0;
  v.headMat.color.setHex(hlOn ? v.custom.headlightColor : 0x565a62);
  v.brakeMat.color.setHex((brake > 0 || handbrake) ? 0xff1e2f : 0x520b12);
  const blink = (performance.now() % 650) < 340;
  v.indLMat.color.setHex(v.indicator === -1 && blink ? 0xffaa1a : 0x3b2a08);
  v.indRMat.color.setHex(v.indicator === 1 && blink ? 0xffaa1a : 0x3b2a08);
}

/* Traffic vehicle lightweight visual builder */
export function makeTrafficCar(texBank, idx) {
  const palette = [0x3d4856, 0x73322c, 0x2d4a46, 0xc8ccd2, 0x252a32, 0x5a5042, 0x304c74];
  const isSUV = idx % 3 === 0;
  const spec = {
    id: isSUV ? 'atlas' : 'strider',
    len: isSUV ? 4.6 : 4.4, wid: 1.88, hgt: isSUV ? 1.72 : 1.38,
    wheelR: isSUV ? 0.40 : 0.34, wheelW: 0.24, groundClear: isSUV ? 0.28 : 0.19,
  };
  return createVehicleMesh(texBank, spec, { color: palette[idx % palette.length] }, false);
}
