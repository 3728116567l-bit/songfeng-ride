import * as T from 'three';
import {
  ball,
  basic,
  box,
  group,
  hoop,
  line,
  loft,
  paint,
  tube,
  canvasMap,
  bake,
  glow,
  vec,
} from './shapes.js';
import { clamp, route } from './route.js';

const carbon = paint(0x182131, 38),
  black = paint(0x10151f, 11),
  navy = paint(0x182238, 8);
const seam = paint(0x33405b, 10),
  rubber = paint(0x151c27, 6),
  metal = paint(0x8ea0af, 84);
const ice = paint(0xf5fbff, 24),
  silver = paint(0xc7d2da, 64),
  cloth = paint(0xf4f5f2, 8);
const skin = paint(0xd69065, 8),
  shade = paint(0xbd714e, 8);
const main = 0xff4b21;
const tau = Math.PI * 2;
const sidePair = [-1, 1];

function jersey(color) {
  const logo = canvasMap(1024, 640, (ctx, w, h) => {
    ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, w, h);
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, 'rgba(255,231,127,.18)');
    gradient.addColorStop(0.6, 'rgba(45,8,7,0)');
    gradient.addColorStop(1, 'rgba(43,6,16,.35)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    const shape = (points, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
    };
    for (let i = 0; i < 500; i += 15) {
      shape(
        [
          [i - 80, 640],
          [i - 74, 640],
          [i + 200, 0],
          [i + 198, 0],
        ],
        'rgba(255,255,255,.065)'
      );
    }
    shape(
      [
        [170, 640],
        [170, 425],
        [795, 310],
        [865, 640],
      ],
      '#12203a'
    );
    shape(
      [
        [180, 414],
        [800, 301],
        [800, 286],
        [180, 393],
      ],
      '#fff6df'
    );
    shape(
      [
        [190, 372],
        [820, 265],
        [820, 260],
        [190, 364],
      ],
      '#fbefa6'
    );
    for (const x of [343, 453, 569, 680]) {
      ctx.fillStyle = '#485267';
      ctx.fillRect(x, 430, 3, 204);
    }
    ctx.fillStyle = '#364461';
    ctx.fillRect(329, 425, 356, 6);
    ctx.fillStyle = '#f4e3bf';
    ctx.fillRect(486, 558, 52, 11);
    ctx.fillStyle = '#f6ffff';
    shape(
      [
        [407, 244],
        [487, 131],
        [518, 180],
        [503, 200],
        [486, 173],
        [438, 244],
      ],
      '#fff'
    );
    shape(
      [
        [470, 244],
        [556, 123],
        [633, 244],
        [602, 244],
        [555, 170],
        [501, 244],
      ],
      '#fff'
    );
    shape(
      [
        [529, 244],
        [555, 206],
        [577, 244],
      ],
      '#fff'
    );
    ctx.fillRect(487, 51, 50, 8);
    ctx.fillRect(496, 67, 32, 4);
  });
  return new T.MeshPhongMaterial({ map: logo, shininess: 9, specular: 0x101010 });
}

function buildWheel(parent, z, detail) {
  const wheel = group(parent, [0, 0.346, z]);
  hoop(wheel, [0, 0, 0], 0.329, 0.017, rubber, 52);
  hoop(wheel, [0, 0, 0], 0.306, 0.014, carbon, 52);
  for (const d of sidePair) hoop(wheel, [d * 0.012, 0, 0], 0.311, 0.0022, silver, 48);
  const count = detail ? 22 : 14;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * tau,
      b = a + 0.55 * (i % 2 ? 1 : -1);
    line(
      wheel,
      [(i % 2 ? 1 : -1) * 0.029, Math.sin(b) * 0.023, Math.cos(b) * 0.023],
      [0, Math.sin(a) * 0.305, Math.cos(a) * 0.305],
      0.0015,
      metal,
      0.0015,
      4
    );
  }
  line(wheel, [-0.064, 0, 0], [0.064, 0, 0], 0.022, carbon);
  hoop(wheel, [-0.04, 0, 0], 0.07, 0.007, silver, 26);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * tau;
    line(wheel, [-0.04, 0, 0], [-0.04, Math.cos(a) * 0.069, Math.sin(a) * 0.069], 0.005, metal);
  }
  return bake(wheel);
}

function frame(parent, accent) {
  const g = group(parent);
  const rear = [0, 0.346, 0.505],
    front = [0, 0.346, -0.51],
    bb = [0, 0.282, 0.095],
    seat = [0, 0.794, 0.24],
    head = [0, 0.799, -0.377];
  const color = paint(accent, 66);
  line(g, bb, seat, 0.025, color, 0.019);
  line(g, seat, head, 0.021, color, 0.024);
  line(g, bb, [0, 0.69, -0.405], 0.031, color, 0.037);
  line(g, [0, 0.655, -0.413], head, 0.036, carbon, 0.032);
  line(g, [0, 0.68, -0.405], [0, 0.768, -0.386], 0.037, color, 0.035);
  line(g, seat, [0, 0.954, 0.275], 0.017, carbon, 0.016);
  for (const d of sidePair) {
    const rearAxle = [0.06 * d, rear[1], rear[2]],
      frontAxle = [0.055 * d, front[1], front[2]];
    line(g, bb, rearAxle, 0.017, color, 0.011);
    line(g, rearAxle, [0.012 * d, 0.725, 0.219], 0.009, color, 0.013);
    line(g, rearAxle, [0.042 * d, 0.5, 0.394], 0.011, carbon, 0.011);
    tube(
      g,
      [frontAxle, [0.046 * d, 0.405, -0.479], [0.034 * d, 0.601, -0.421], [0.021 * d, 0.677, -0.412]],
      0.016,
      color
    );
    line(g, [d * 0.024, 0.939, 0.215], [d * 0.051, 0.966, 0.332], 0.006, silver);
  }
  ball(g, [0, 0.967, 0.281], [0.091, 0.027, 0.117], black);
  ball(g, [0, 0.963, 0.185], [0.041, 0.021, 0.105], black);
  line(g, [0, 0.52, 0.159], [0, 0.704, 0.2], 0.036, ice);
  line(g, [0, 0.702, 0.199], [0, 0.73, 0.203], 0.028, black);
  line(g, [0, 0.561, 0.168], [0, 0.604, 0.18], 0.037, accent);
  line(g, [0, 0.506, 0.129], [0, 0.65, 0.157], 0.01, carbon);
  line(g, [-0.083, 0.282, 0.095], [0.083, 0.282, 0.095], 0.025, metal);
  hoop(g, [0.08, 0.282, 0.095], 0.094, 0.009, black, 36);
  hoop(g, [0.074, 0.282, 0.095], 0.071, 0.007, metal, 32);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * tau;
    line(
      g,
      [0.08, 0.282, 0.095],
      [0.08, 0.282 + 0.093 * Math.cos(a), 0.095 + 0.093 * Math.sin(a)],
      0.012,
      black
    );
  }
  for (let i = 0; i < 5; i++) hoop(g, [0.044 + 0.004 * i, 0.346, 0.505], 0.058 - 0.007 * i, 0.005, metal, 22);
  line(g, [0.084, 0.378, 0.08], [0.062, 0.398, 0.51], 0.0045, metal);
  line(g, [0.08, 0.19, 0.09], [0.068, 0.238, 0.544], 0.0042, metal);
  line(g, [0.066, 0.346, 0.505], [0.071, 0.24, 0.548], 0.012, carbon);
  hoop(g, [0.066, 0.23, 0.544], 0.017, 0.006, black, 14);
  line(g, [0, 0.79, -0.377], [0, 0.872, -0.357], 0.022, carbon);
  line(g, [0, 0.86, -0.357], [0, 0.885, -0.454], 0.021, carbon);
  line(g, [-0.206, 0.887, -0.454], [0.206, 0.887, -0.454], 0.018, carbon);
  for (const d of sidePair) {
    tube(
      g,
      [
        [d * 0.16, 0.886, -0.454],
        [d * 0.207, 0.885, -0.469],
        [d * 0.214, 0.897, -0.54],
        [d * 0.218, 0.84, -0.554],
        [d * 0.216, 0.77, -0.517],
        [d * 0.216, 0.767, -0.426],
      ],
      0.017,
      rubber
    );
    line(g, [d * 0.214, 0.862, -0.534], [d * 0.207, 0.944, -0.579], 0.024, carbon, 0.018);
    tube(
      g,
      [
        [d * 0.21, 0.87, -0.556],
        [d * 0.208, 0.834, -0.574],
        [d * 0.216, 0.77, -0.551],
      ],
      0.008,
      metal
    );
    tube(
      g,
      [
        [d * 0.193, 0.875, -0.509],
        [d * 0.13, 0.844, -0.482],
        [0, 0.732, -0.401],
      ],
      0.003,
      black
    );
  }
  box(g, [0, 0.9, -0.491], [0.065, 0.018, 0.09], carbon);
  box(g, [0, 0.828, 0.288], [0.05, 0.075, 0.045], carbon).rotation.x = 0.18;
  box(g, [0, 0.829, 0.314], [0.037, 0.05, 0.01], basic(0xff3332));
  box(g, [0, 0.834, 0.321], [0.028, 0.019, 0.006], basic(0xffc891));
  bake(g);
}

function upperBody(parent, color) {
  const body = group(parent);
  const fabric = paint(color, 8);
  loft(
    body,
    [
      [0, 1.002, 0.245, 0.117, 0.069],
      [0, 1.046, 0.192, 0.147, 0.102],
      [0, 1.096, 0.122, 0.142, 0.107],
      [0, 1.15, 0.033, 0.139, 0.111],
      [0, 1.203, -0.045, 0.156, 0.119],
      [0, 1.257, -0.125, 0.178, 0.128],
      [0, 1.302, -0.192, 0.198, 0.116],
      [0, 1.334, -0.23, 0.17, 0.092],
      [0, 1.354, -0.258, 0.084, 0.073],
      [0, 1.365, -0.275, 0.066, 0.06],
    ],
    jersey(color),
    36
  );
  ball(body, [0, 1.023, 0.225], [0.162, 0.112, 0.135], navy, 24);
  line(body, [0, 1.33, -0.228], [0, 1.394, -0.305], 0.079, navy, 0.064, 20);
  line(body, [0, 1.354, -0.254], [0, 1.447, -0.337], 0.063, skin, 0.069, 20);
  for (const d of sidePair) {
    const shoulder = [d * 0.176, 1.284, -0.198],
      elbow = [d * 0.273, 1.048, -0.302],
      hand = [d * 0.21, 0.917, -0.526];
    const upperEnd = [d * 0.241, 1.122, -0.27];
    ball(body, shoulder, [0.078, 0.076, 0.082], fabric, 20);
    loft(
      body,
      [
        [d * 0.163, 1.318, -0.184, 0.062, 0.052],
        [d * 0.183, 1.282, -0.2, 0.078, 0.076],
        [d * 0.21, 1.215, -0.225, 0.067, 0.068],
        [d * 0.236, 1.145, -0.26, 0.057, 0.057],
        [...upperEnd, 0.053, 0.054],
      ],
      fabric
    );
    line(body, [d * 0.235, 1.151, -0.256], upperEnd, 0.059, navy, 0.055, 18);
    line(body, [d * 0.233, 1.157, -0.254], [d * 0.236, 1.146, -0.259], 0.059, cloth, 0.059, 18);
    line(body, upperEnd, elbow, 0.049, skin, 0.046, 18);
    ball(body, elbow, [0.045, 0.047, 0.049], skin);
    loft(
      body,
      [
        [...elbow, 0.043, 0.042],
        [d * 0.268, 1.026, -0.34, 0.049, 0.05],
        [d * 0.246, 0.97, -0.429, 0.04, 0.039],
        [d * 0.221, 0.935, -0.498, 0.03, 0.032],
        [...hand, 0.029, 0.029],
      ],
      skin
    );
    line(body, [d * 0.225, 0.944, -0.479], hand, 0.035, black, 0.032, 14);
    ball(body, hand, [0.04, 0.034, 0.06], navy);
    ball(body, [d * 0.212, 0.913, -0.536], [0.036, 0.03, 0.057], cloth).rotation.x = 0.24;
    ball(body, [d * 0.196, 0.901, -0.548], [0.028, 0.022, 0.039], rubber);
    ball(body, [d * 0.094, 1.45, -0.357], [0.019, 0.033, 0.021], skin);
  }

  // Head, dark hairline and a vented road helmet.
  ball(body, [0, 1.468, -0.368], [0.101, 0.123, 0.112], skin, 24).rotation.x = -0.19;
  ball(body, [0, 1.504, -0.346], [0.108, 0.111, 0.12], 0x30201c, 24);
  ball(body, [0, 1.486, -0.433], [0.109, 0.04, 0.053], paint(0x19476a, 68), 20);
  for (const d of sidePair) {
    tube(
      body,
      [
        [d * 0.103, 1.512, -0.308],
        [d * 0.098, 1.416, -0.35],
        [d * 0.07, 1.371, -0.405],
      ],
      0.006,
      black
    );
    line(body, [d * 0.102, 1.509, -0.419], [d * 0.101, 1.432, -0.348], 0.005, black);
  }
  const lid = group(body, [0, 1.554, -0.357]);
  lid.rotation.x = 0.18;
  ball(lid, [0, -0.01, 0.009], [0.123, 0.097, 0.169], carbon, 30);
  ball(lid, [0, 0.008, 0.009], [0.128, 0.099, 0.174], ice, 32);
  // Curved vent strips follow the shell.
  for (const i of [-2, -1, 0, 1, 2]) {
    const x = i * 0.043;
    const contour = Math.sqrt(1 - (x / 0.128) ** 2);
    const points = [];
    for (let k = 0; k <= 14; k++) {
      const a = -1.15 + (k / 14) * (i === 0 ? 2.88 : 2.66);
      points.push([
        x * (1 + Math.cos(a) * 0.06),
        0.009 + 0.094 * contour * Math.cos(a),
        0.01 + 0.168 * contour * Math.sin(a),
      ]);
    }
    tube(lid, points, i === 0 ? 0.01 : 0.0115, carbon, 18);
  }
  ball(lid, [0, -0.027, 0.134], [0.087, 0.034, 0.041], carbon, 20);
  for (const d of sidePair) {
    ball(lid, [d * 0.038, -0.023, 0.163], [0.018, 0.015, 0.017], black);
    line(lid, [d * 0.032, -0.038, 0.145], [d * 0.068, -0.043, 0.117], 0.004, fabric);
  }
  box(lid, [0, -0.019, 0.175], [0.018, 0.011, 0.007], fabric);
  return bake(body);
}

function createLeg(parent, d, color) {
  const thigh = group(parent),
    shin = group(parent),
    foot = group(parent),
    crank = group(parent);
  // Lengths are normalised. The two rigid sections rotate about an IK knee.
  loft(
    thigh,
    [
      [0, -0.04, 0, 0.077, 0.077],
      [0, 0.015, 0, 0.096, 0.105],
      [0, 0.18, 0, 0.095, 0.106],
      [0, 0.39, 0, 0.085, 0.09],
      [0, 0.59, 0, 0.074, 0.081],
      [0, 0.72, 0, 0.069, 0.072],
    ],
    navy
  );
  line(thigh, [0, 0.649, 0], [0, 0.69, 0], 0.078, seam, 0.075, 16);
  line(thigh, [0, 0.685, 0], [0, 0.708, 0], 0.075, color, 0.074, 16);
  loft(
    thigh,
    [
      [0, 0.7, 0, 0.068, 0.072],
      [0, 0.79, -0.004, 0.067, 0.068],
      [0, 0.92, 0, 0.054, 0.06],
      [0, 1, 0, 0.05, 0.05],
    ],
    skin
  );
  ball(thigh, [0, 1, 0], [0.052, 0.123, 0.055], skin);
  tube(
    thigh,
    [
      [d * 0.05, 0.09, -0.092],
      [d * 0.052, 0.33, -0.078],
      [d * 0.043, 0.57, -0.069],
      [d * 0.042, 0.64, -0.06],
    ],
    0.0024,
    seam
  );
  loft(
    shin,
    [
      [0, 0, 0, 0.047, 0.05],
      [0, 0.14, 0.003, 0.05, 0.054],
      [0, 0.29, 0.009, 0.056, 0.06],
      [0, 0.42, 0.007, 0.051, 0.055],
      [0, 0.63, 0.003, 0.037, 0.04],
      [0, 1, 0, 0.028, 0.028],
    ],
    skin
  );
  loft(
    shin,
    [
      [0, 0.49, 0.006, 0.049, 0.053],
      [0, 0.56, 0.004, 0.045, 0.048],
      [0, 0.76, 0.003, 0.035, 0.037],
      [0, 0.94, 0, 0.031, 0.032],
      [0, 1.09, 0, 0.033, 0.034],
    ],
    cloth
  );
  line(shin, [0, 0.51, 0.004], [0, 0.529, 0.004], 0.051, navy, 0.05, 16);
  line(shin, [0, 0.548, 0.004], [0, 0.564, 0.004], 0.049, color, 0.048, 16);
  const shoe = ball(foot, [0, 0.043, -0.021], [0.05, 0.046, 0.132], ice, 18);
  shoe.rotation.x = -0.065;
  ball(foot, [0, 0.018, -0.019], [0.051, 0.017, 0.134], carbon, 18);
  ball(foot, [0, 0.064, 0.059], [0.043, 0.045, 0.058], cloth);
  for (const z of [-0.067, -0.024]) line(foot, [-0.039, 0.076, z], [0.039, 0.076, z], 0.008, seam, 0.008, 8);
  ball(foot, [0, 0.046, 0.105], [0.032, 0.027, 0.013], navy);
  line(foot, [d * -0.046, 0, 0], [d * 0.036, 0, 0], 0.017, carbon);
  line(crank, [d * 0.083, 0, 0], [d * 0.108, 0.171, 0], 0.017, carbon, 0.014);
  line(crank, [d * 0.104, 0.171, 0], [d * 0.17, 0.171, 0], 0.009, metal);
  crank.position.set(0, 0.282, 0.095);

  for (const g of [thigh, shin, foot, crank]) bake(g);
  return { d, thigh, shin, foot, crank };
}

const up = new T.Vector3(0, 1, 0);
function pointLimb(segment, a, b) {
  const v = b.clone().sub(a);
  segment.position.copy(a);
  segment.scale.y = v.length();
  segment.quaternion.setFromUnitVectors(up, v.normalize());
}
function pedal(leg, phase, sway) {
  const { d, foot, thigh, shin, crank } = leg;
  const a = phase + (d < 0 ? Math.PI : 0);
  crank.rotation.x = -a;
  foot.position.set(0.144 * d, 0.282 + 0.171 * Math.cos(a), 0.095 - 0.171 * Math.sin(a));
  foot.rotation.x = 0.14 * Math.cos(a) + 0.04;
  const ankle = vec([0.138 * d, foot.position.y + 0.086, foot.position.z + 0.065]);
  const hip = vec([0.092 * d + sway, 1.042, 0.218]);
  const axis = ankle.clone().sub(hip);
  const span = axis.length();
  axis.normalize();
  const mid = (span * span + 0.45 ** 2 - 0.437 ** 2) / (2 * span);
  const height = Math.sqrt(Math.max(0.0001, 0.45 ** 2 - mid * mid));
  const forward = vec([d * 0.08, 0, -1]);
  forward.addScaledVector(axis, -axis.dot(forward)).normalize();
  const knee = hip.clone().addScaledVector(axis, mid).addScaledVector(forward, height);
  pointLimb(thigh, hip, knee);
  pointLimb(shin, knee, ankle);
}

export function cyclist(sprite, other = false) {
  const root = new T.Group(),
    bike = group(root);
  const color = other ? 0x168eea : main;
  const wheels = [buildWheel(bike, 0.505, !other), buildWheel(bike, -0.51, !other)];
  frame(bike, other ? 0xfdd42a : 0x10d5c2);
  const body = upperBody(bike, color);
  const legs = sidePair.map((d) => createLeg(bike, d, color));
  const lamp = glow(bike, sprite, [0, 0.833, 0.345], 0xff2f11, 0.215, 0.89);
  function pose(phase, distance, speed, lean, seconds) {
    const action = clamp(speed / 12, 0, 1);
    const swing = Math.sin(phase) * 0.014 * action;
    body.position.x = swing;
    body.position.y = 0.005 * Math.sin(phase * 2) * action;
    body.rotation.z = -swing * 0.32;
    bike.rotation.z = lean + swing * 0.76;
    for (const wheel of wheels) wheel.rotation.x = -distance / 0.346;
    for (const leg of legs) pedal(leg, phase, swing * 0.5);
    lamp.material.opacity = 0.64 + 0.27 * Math.sin(seconds * 6.2);
  }
  pose(1.05, 0, 0, 0, 0);
  return { root, pose };
}

// A separate close camera keeps glove and handlebar proportions stable on narrow screens.
export function cockpit() {
  const g = new T.Group();
  const tape = paint(0x202b3a, 12);
  line(g, [-0.287, -0.112, -0.44], [0.287, -0.112, -0.44], 0.022, carbon, 0.022, 28);
  for (const d of sidePair) {
    const bend = [
      [d * 0.158, -0.112, -0.44],
      [d * 0.268, -0.112, -0.44],
      [d * 0.301, -0.092, -0.481],
      [d * 0.292, -0.055, -0.562],
      [d * 0.297, -0.086, -0.597],
      [d * 0.306, -0.153, -0.593],
      [d * 0.311, -0.193, -0.548],
      [d * 0.307, -0.192, -0.481],
    ];
    tube(g, bend, 0.022, tape, 42, 16);
    for (let i = 0; i < 11; i++) {
      const a = d * (0.145 + i * 0.011);
      line(g, [a, -0.112, -0.44], [a + d * 0.0018, -0.112, -0.44], 0.0224, rubber, 0.0224, 20);
    }
    const hood = ball(g, [d * 0.292, -0.032, -0.566], [0.033, 0.075, 0.045], rubber, 22);
    hood.rotation.x = -0.28;
    ball(g, [d * 0.292, 0.018, -0.58], [0.03, 0.027, 0.033], tape);
    tube(
      g,
      [
        [d * 0.294, -0.067, -0.598],
        [d * 0.301, -0.118, -0.626],
        [d * 0.304, -0.174, -0.601],
      ],
      0.009,
      metal,
      14
    );
    tube(
      g,
      [
        [d * 0.2, -0.124, -0.45],
        [d * 0.092, -0.161, -0.464],
        [d * 0.037, -0.224, -0.451],
        [0, -0.266, -0.386],
      ],
      0.004,
      black
    );
    // Bent forearms, open finger gloves and a reflective wrist stripe.
    const wrist = [d * 0.343, -0.123, -0.396];
    line(g, [d * 0.431, -0.256, -0.193], wrist, 0.072, skin, 0.043, 24);
    line(g, [d * 0.423, -0.245, -0.218], [d * 0.382, -0.187, -0.311], 0.075, navy, 0.061, 24);
    line(g, [d * 0.387, -0.192, -0.301], [d * 0.381, -0.184, -0.314], 0.063, main, 0.061, 24);
    line(g, [d * 0.353, -0.138, -0.379], [d * 0.332, -0.108, -0.429], 0.049, carbon, 0.05, 24);
    line(g, [d * 0.35, -0.134, -0.385], [d * 0.348, -0.131, -0.391], 0.05, metal, 0.05, 24);
    const mitt = ball(g, [d * 0.327, -0.081, -0.477], [0.059, 0.048, 0.103], navy, 26);
    mitt.rotation.x = 0.39;
    mitt.rotation.y = -0.23 * d;
    const panel = ball(g, [d * 0.335, -0.054, -0.483], [0.051, 0.025, 0.083], cloth, 24);
    panel.rotation.x = 0.38;
    panel.rotation.y = -0.23 * d;
    for (let i = 0; i < 3; i++) {
      const x = (0.342 - 0.012 * i) * d;
      tube(
        g,
        [
          [x, -0.042, -0.461],
          [x - 0.017 * d, -0.027, -0.495],
          [x - 0.011 * d, -0.026, -0.526],
        ],
        0.0022,
        carbon,
        8
      );
    }
    ball(g, [d * 0.288, -0.082, -0.476], [0.025, 0.024, 0.06], black).rotation.x = -0.25;
    ball(g, [d * 0.272, -0.083, -0.463], [0.017, 0.023, 0.034], skin);
    for (let i = 0; i < 3; i++) {
      const p = [d * (0.313 + i * 0.009), -0.055 - i * 0.014, -0.56 + i * 0.006];
      ball(g, p, [0.026, 0.015, 0.029], i === 0 ? tape : rubber);
    }
  }
  line(g, [0, -0.23, -0.264], [0, -0.112, -0.44], 0.031, carbon, 0.028, 20);
  line(g, [-0.047, -0.112, -0.44], [0.047, -0.112, -0.44], 0.029, carbon, 0.029, 24);
  for (const d of sidePair) {
    line(g, [d * 0.038, -0.112, -0.44], [d * 0.046, -0.112, -0.44], 0.031, metal, 0.031, 24);
    for (const y of [-0.09, -0.131]) ball(g, [d * 0.032, y, -0.423], [0.005, 0.005, 0.005], silver);
  }
  box(g, [0, -0.083, -0.493], [0.097, 0.026, 0.129], black).rotation.x = 0.59;
  const screen = canvasMap(192, 256, () => {});
  const ctx = screen.image.getContext('2d');
  let last = -100;
  g.userData.updateScreen = (ride) => {
    const s = ride.s;
    if (Math.abs(s - last) < 0.55) return;
    last = s;
    const p = route(s);
    ctx.fillStyle = '#162e39';
    ctx.fillRect(0, 0, 192, 256);
    ctx.strokeStyle = '#2c5058';
    ctx.lineWidth = 2;
    for (let i = -1; i < 9; i++) {
      const y = i * 38 + ((s * 2.5) % 38);
      ctx.beginPath();
      ctx.moveTo(i * 38, 0);
      ctx.lineTo(i * 38 - 53, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(192, y + 32);
      ctx.stroke();
    }
    const pathAt = (ahead, side = 0) => {
      const q = route(s + ahead, side);
      const lateral = (q.x - p.x) * Math.cos(p.angle) + (q.z - p.z) * Math.sin(p.angle);
      return [96 + Math.tanh(lateral * 0.1) * 74, 168 - ahead * 2.5];
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let distance = -40; distance < 74; distance += 2) ctx.lineTo(...pathAt(distance));
    ctx.strokeStyle = '#0e1c29';
    ctx.lineWidth = 34;
    ctx.stroke();
    ctx.strokeStyle = '#50ebc0';
    ctx.lineWidth = 13;
    ctx.stroke();
    const target = ride.target();
    if (target && target.s - s < 63) {
      ctx.fillStyle = target.icon === 'car' ? '#ffa559' : '#60cdff';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(...pathAt(target.s - s, target.side), 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#0f323e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(96, 121);
    ctx.lineTo(69, 188);
    ctx.lineTo(96, 176);
    ctx.lineTo(123, 188);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    screen.needsUpdate = true;
  };
  const display = new T.Mesh(new T.PlaneGeometry(0.081, 0.107), new T.MeshBasicMaterial({ map: screen }));
  display.position.set(0, -0.0695, -0.4839);
  display.rotation.x = -Math.PI / 2 + 0.59;
  g.add(display);
  return bake(g, false);
}
