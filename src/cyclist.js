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
import { smooth } from './route.js';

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
    // Three stitched jersey pockets with a reflective centre tab.
    for (const x of [343, 456, 569]) {
      const pocket = ctx.createLinearGradient(x, 412, x + 106, 412);
      pocket.addColorStop(0, '#1a263d');
      pocket.addColorStop(0.5, '#2b3d55');
      pocket.addColorStop(1, '#19263d');
      ctx.fillStyle = pocket;
      ctx.fillRect(x, 416, 106, 164);
      ctx.fillStyle = '#526075';
      ctx.fillRect(x, 413, 106, 6);
      ctx.fillStyle = '#ec6940';
      ctx.fillRect(x, 579, 15, 6);
    }
    ctx.fillStyle = '#ebecde';
    ctx.fillRect(489, 512, 46, 12);
    ctx.fillStyle = '#e86e43';
    ctx.fillRect(260, 597, 500, 11);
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
  for (const d of sidePair) {
    hoop(wheel, [d * 0.012, 0, 0], 0.311, 0.0022, silver, 48);
    hoop(wheel, [d * 0.015, 0, 0], 0.325, 0.0032, 0xbc9169, 52);
    for (let i = 0; i < 3; i++) {
      const a = i * tau / 3;
      const edge = (angle) => [d * 0.014, Math.cos(angle) * 0.303, Math.sin(angle) * 0.303];
      tube(wheel, [edge(a), edge(a + 0.08), edge(a + 0.16)], 0.0035, cloth, 5, 4);
    }
  }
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
      [0, 1.018, 0.221, 0.123, 0.079],
      [0, 1.06, 0.184, 0.15, 0.109],
      [0, 1.112, 0.118, 0.145, 0.113],
      [0, 1.163, 0.035, 0.14, 0.111],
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
  loft(body, [
    [0, 0.967, 0.221, 0.069, 0.071],
    [0, 0.985, 0.226, 0.121, 0.105],
    [0, 1.018, 0.226, 0.146, 0.117],
    [0, 1.066, 0.222, 0.15, 0.112],
    [0, 1.1, 0.211, 0.137, 0.101],
    [0, 1.135, 0.19, 0.127, 0.081],
  ], navy, 32);
  line(body, [0, 1.33, -0.228], [0, 1.394, -0.305], 0.079, navy, 0.064, 20);
  line(body, [0, 1.354, -0.254], [0, 1.447, -0.337], 0.063, skin, 0.069, 20);
  for (const d of sidePair) {
    tube(body, [
      [d * 0.078, 0.991, 0.314],
      [d * 0.087, 1.038, 0.321],
      [d * 0.105, 1.072, 0.301],
      [d * 0.094, 1.094, 0.287],
    ], 0.0023, seam);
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
  lid.rotation.x = 0.11;
  lid.scale.set(0.96, 0.96, 1.01);
  ball(lid, [0, -0.01, 0.009], [0.123, 0.097, 0.169], carbon, 30);
  ball(lid, [0, 0.008, 0.009], [0.128, 0.099, 0.174], ice, 32);
  // Curved vent strips follow the shell.
  for (const i of [-2, -1, 0, 1, 2]) {
    const x = i * 0.042;
    const contour = Math.sqrt(1 - (x / 0.128) ** 2);
    const points = [];
    for (let k = 0; k <= 14; k++) {
      const a = -1.15 + (k / 14) * (i === 0 ? 2.88 : 2.66);
      points.push([
        x * (1 + Math.cos(a) * 0.09 - Math.sin(a) * 0.12),
        0.009 + 0.094 * contour * Math.cos(a),
        0.01 + 0.168 * contour * Math.sin(a),
      ]);
    }
    tube(lid, points, i === 0 ? 0.007 : 0.009, carbon, 18);
  }
  ball(lid, [0, -0.027, 0.134], [0.087, 0.034, 0.041], carbon, 20);
  for (const d of sidePair) {
    ball(lid, [d * 0.038, -0.023, 0.163], [0.018, 0.015, 0.017], black);
    line(lid, [d * 0.032, -0.038, 0.145], [d * 0.068, -0.043, 0.117], 0.004, fabric);
  }
  box(lid, [0, -0.019, 0.175], [0.018, 0.011, 0.007], fabric);
  return bake(body);
}

function createArm(parent, d, color) {
  const upper = group(parent);
  const forearm = group(parent);
  const glove = group(parent, [d * 0.211, 0.916, -0.531]);
  const fabric = paint(color, 8);
  const shoulder = vec([d * 0.18, 1.288, -0.194]);
  ball(upper, [0, 0.052, 0], [0.073, 0.26, 0.073], fabric, 20);
  loft(upper, [
    [0, 0, 0, 0.07, 0.07],
    [0, 0.16, 0, 0.072, 0.073],
    [0, 0.34, 0, 0.066, 0.067],
    [0, 0.48, 0, 0.059, 0.062],
    [0, 0.67, 0, 0.055, 0.055],
  ], fabric);
  line(upper, [0, 0.57, 0], [0, 0.68, 0], 0.059, navy, 0.056, 20);
  line(upper, [0, 0.54, 0], [0, 0.57, 0], 0.06, cloth, 0.059, 20);
  loft(upper, [
    [0, 0.66, 0, 0.053, 0.054],
    [0, 0.77, 0, 0.051, 0.052],
    [0, 0.94, 0, 0.042, 0.044],
    [0, 1, 0, 0.041, 0.043],
  ], skin);
  ball(upper, [0, 1, 0], [0.042, 0.155, 0.044], skin);
  loft(forearm, [
    [0, 0, 0, 0.041, 0.043],
    [0, 0.19, 0, 0.047, 0.049],
    [0, 0.33, 0, 0.046, 0.046],
    [0, 0.61, 0, 0.036, 0.037],
    [0, 0.87, 0, 0.029, 0.03],
    [0, 1, 0, 0.028, 0.029],
  ], skin);
  line(forearm, [0, 0.8, 0], [0, 0.99, 0], 0.034, black, 0.031, 18);
  line(forearm, [0, 0.82, 0], [0, 0.84, 0], 0.0345, cloth, 0.0345, 18);
  ball(glove, [0, 0, 0], [0.039, 0.036, 0.059], navy);
  ball(glove, [d * 0.006, 0.013, 0], [0.034, 0.027, 0.052], cloth).rotation.x = 0.26;
  ball(glove, [-d * 0.022, -0.015, -0.017], [0.019, 0.021, 0.037], rubber);
  for (const part of [upper, forearm, glove]) bake(part);
  return { d, upper, forearm, glove, shoulder };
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
      [0, -0.11, 0, 0.047, 0.046],
      [0, 0.015, 0, 0.076, 0.088],
      [0, 0.18, 0, 0.081, 0.093],
      [0, 0.39, 0, 0.078, 0.087],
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
      [d * 0.05, 0.09, -0.073],
      [d * 0.052, 0.33, -0.068],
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
  line(foot, [-0.022, 0.053, 0.117], [0.022, 0.053, 0.117], 0.004, silver);
  for (const z of [-0.057, -0.018]) ball(foot, [d * 0.04, 0.064, z], [0.009, 0.011, 0.013], carbon);
  line(foot, [d * -0.046, 0, 0], [d * 0.036, 0, 0], 0.017, carbon);
  line(crank, [d * 0.083, 0, 0], [d * 0.108, 0.171, 0], 0.017, carbon, 0.014);
  line(crank, [d * 0.104, 0.171, 0], [d * 0.141, 0.171, 0], 0.009, metal);
  crank.position.set(0, 0.282, 0.095);

  for (const g of [thigh, shin, foot, crank]) bake(g);
  return { d, thigh, shin, foot, crank };
}

// Keep the lateral axis stable as the ankle passes below the knee.
const basis = new T.Matrix4();
function pointLimb(segment, a, b) {
  const axis = b.clone().sub(a);
  segment.position.copy(a);
  segment.scale.y = axis.length();
  axis.normalize();
  const back = new T.Vector3(0, -axis.z, axis.y).normalize();
  const right = new T.Vector3().crossVectors(axis, back);
  segment.quaternion.setFromRotationMatrix(basis.makeBasis(right, axis, back));
}

function bendJoint(from, to, upper, lower, reach, length, direction) {
  const axis = to.clone().sub(from);
  const span = axis.length();
  axis.normalize();
  const mid = (span * span + reach ** 2 - length ** 2) / (2 * span);
  const height = Math.sqrt(Math.max(0, reach ** 2 - mid * mid));
  direction.addScaledVector(axis, -axis.dot(direction)).normalize();
  const joint = from.clone().addScaledVector(axis, mid).addScaledVector(direction, height);
  pointLimb(upper, from, joint);
  pointLimb(lower, joint, to);
}

function pedal(leg, phase, hip) {
  const { d, foot, thigh, shin, crank } = leg;
  const a = phase + (d < 0 ? Math.PI : 0);
  crank.rotation.x = -a;
  foot.position.set(0.117 * d, 0.282 + 0.171 * Math.cos(a), 0.095 - 0.171 * Math.sin(a));
  foot.rotation.x = 0.125 * Math.cos(a) + 0.04;
  const ankle = vec([-0.006 * d, 0.086, 0.065]).applyQuaternion(foot.quaternion).add(foot.position);
  const socket = hip.clone();
  socket.x += 0.08 * d;
  bendJoint(socket, ankle, thigh, shin, 0.45, 0.437, vec([d * 0.046, 0, -1]));
}

export function cyclist(sprite, other = false) {
  const root = new T.Group(),
    bike = group(root);
  const color = other ? 0x168eea : main;
  const wheels = [buildWheel(bike, 0.505, !other), buildWheel(bike, -0.51, !other)];
  frame(bike, other ? 0xfdd42a : 0x10d5c2);
  const body = upperBody(bike, color);
  const arms = sidePair.map((d) => createArm(bike, d, color));
  const saddle = vec([0, 1.042, 0.218]);
  const legs = sidePair.map((d) => createLeg(bike, d, color));
  const lamp = glow(bike, sprite, [0, 0.833, 0.345], 0xff2f11, 0.215, 0.89);
  function pose(phase, distance, speed, lean, seconds, rpm = speed * 3.7, grade = 0, sway = null) {
    const effort = smooth(0, 65, rpm);
    const sprint = smooth(25, 40, speed);
    const climb = smooth(2, 9, grade) * effort;
    const swing = (sway ?? Math.sin(phase) * effort) * (0.025 + 0.005 * climb + 0.004 * sprint);
    const hip = saddle.clone();
    hip.x += swing * 0.21;
    hip.y += 0.003 * Math.sin(phase * 2) * effort;
    body.rotation.set(-0.055 + climb * 0.055 - sprint * 0.13, 0, -swing * 1.06);
    body.position.copy(hip).sub(saddle.clone().applyQuaternion(body.quaternion));
    body.updateMatrix();
    for (const arm of arms) {
      const shoulder = arm.shoulder.clone().applyMatrix4(body.matrix);
      const elbow = vec([arm.d * 0.56, -0.8, 1]);
      bendJoint(shoulder, arm.glove.position, arm.upper, arm.forearm, 0.28, 0.275, elbow);
    }
    bike.rotation.z = lean + swing * (1.32 + climb * 0.32);
    for (const wheel of wheels) wheel.rotation.x = -distance / 0.346;
    for (const leg of legs) pedal(leg, phase, hip);
    lamp.material.opacity = 0.45 + 0.18 * Math.sin(seconds * 6.2);
  }
  pose(1.05, 0, 0, 0, 0);
  return { root, pose };
}
