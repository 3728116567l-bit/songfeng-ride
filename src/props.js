import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, line, hoop, bake, group, paint, basic, ball, canvasMap, glow, loft, mesh } from './shapes.js';
import { length, bridgeTowers, waterLevel, route, terrain, bridge, lake, bend, randomSequence } from './route.js';

const black = paint(0x162533),
  dark = paint(0x26434a),
  wood = paint(0x89573b),
  lightWood = paint(0xbd8960);
const steel = paint(0xa2b0b6, 50),
  white = paint(0xf8f7ef),
  yellow = paint(0xfbc137),
  red = paint(0xce3d27);
const mint = basic(0x46ffd7),
  orange = basic(0xff8b28);
const paintCache = new Map();
const sides = [-1, 1];

export function place(obj, s, offset = 0, height = 0, tilt = true) {
  const p = route(s, offset, height);
  obj.position.set(p.x, p.y, p.z);
  obj.rotation.set(tilt ? Math.atan(p.grade / 100) : 0, -p.angle, 0, 'YXZ');
  return obj;
}
const point = (s, offset, y) => {
  const p = route(s, offset, y);
  return [p.x, p.y, p.z];
};
function boardText(key, fn, w = 512, h = 256) {
  if (!paintCache.has(key)) paintCache.set(key, new T.MeshBasicMaterial({ map: canvasMap(w, h, fn) }));
  return paintCache.get(key);
}
function sign(parent, s, offset, text, subText, icon = 'mountain') {
  const g = place(group(parent), s, offset, 0, false);
  g.rotation.y -= Math.sign(offset) * 0.19;
  line(g, [0, -0.2, -0.085], [0, 2.44, -0.085], 0.053, steel);
  const panel = boardText('sg' + text, (c, w, h) => {
    c.fillStyle = '#0a625e';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#edf7e8';
    c.lineWidth = 7;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#f5fff8';
    c.font = 'bold 76px "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.fillText(text, 307, 119, 320);
    c.font = 'bold 46px Arial, "Microsoft YaHei", sans-serif';
    c.fillText(subText, 307, 195, 309);
    c.beginPath();
    if (icon === 'mountain') {
      c.moveTo(32, 161);
      c.lineTo(74, 85);
      c.lineTo(109, 128);
      c.lineTo(125, 111);
      c.lineTo(161, 161);
      c.fill();
      c.beginPath();
      c.arc(128, 80, 13, 0, Math.PI * 2);
      c.fill();
    } else {
      c.lineWidth = 14;
      c.lineCap = 'round';
      c.moveTo(54, 129);
      c.lineTo(113, 129);
      c.moveTo(93, 99);
      c.lineTo(124, 129);
      c.lineTo(93, 159);
      c.stroke();
    }
  });
  box(g, [0, 2.01, 0], [1.86, 0.947, 0.075], dark);
  mesh(g, new T.PlaneGeometry(1.84, 0.92), panel, [0, 2.01, 0.041]);
}

function chevron(parent, s, d) {
  const g = place(group(parent), s, d * 4.47, 0, false);
  g.rotation.y -= d * 0.28;
  line(g, [0, -0.26, 0], [0, 1.29, 0], 0.037, steel);
  box(g, [0, 1.33, 0], [0.77, 0.7, 0.058], black);
  box(g, [0, 1.33, 0.036], [0.72, 0.65, 0.022], yellow);
  for (const dir of sides)
    box(g, [0, 1.33 + dir * 0.123, 0.056], [0.17, 0.408, 0.021], black).rotation.z = -dir * d * 0.73;
}

function lodge(parent, s, offset, scale = 1) {
  const p = terrain(s, offset);
  const g = group(parent, [p.x, p.y - 0.28, p.z]);
  g.rotation.y = -p.angle - Math.sign(offset) * 0.81;
  g.scale.setScalar(scale);
  box(g, [0, 1.29, 0], [5.7, 3.7, 4.1], wood);
  for (let i = 0; i < 11; i++) box(g, [0, 0.2 + i * 0.262, 2.061], [5.66, 0.023, 0.03], 0x5b3b2d);
  for (const d of sides) {
    box(g, [d * 1.53, 3.91, 0], [3.83, 0.22, 5.32], 0x294957).rotation.z = -d * 0.52;
    box(g, [d * 1.53, 3.86, 2.7], [3.91, 0.17, 0.1], lightWood).rotation.z = -d * 0.52;
    box(g, [d * 1.62, 1.84, 2.11], [1.14, 1.22, 0.16], lightWood);
    box(g, [d * 1.62, 1.84, 2.208], [0.99, 1.07, 0.05], 0x386676);
    box(g, [d * 1.62, 1.84, 2.25], [0.054, 1.07, 0.06], lightWood);
    box(g, [d * 1.62, 1.84, 2.25], [1, 0.054, 0.06], lightWood);
    box(g, [d * 2.65, 1.53, 2.49], [0.14, 3.4, 0.14], wood);
  }
  for (let i = 0; i < 8; i++) box(g, [0, 3.12 + i * 0.21, 0], [5.65 - i * 0.69, 0.222, 4.13], wood);
  box(g, [0, 1.46, 2.11], [1.16, 2.25, 0.12], 0x3f352c);
  box(g, [0, 0.32, 2.35], [6.04, 0.28, 1.66], lightWood);
  box(g, [1.58, 4.26, -0.71], [0.62, 2.2, 0.63], 0x797a7d);
}
function sail(parent, s, offset, scale) {
  const p = route(s, offset);
  const g = group(parent, [p.x, waterLevel(s) + 0.05, p.z]);
  g.rotation.y = 0.53;
  g.scale.setScalar(scale);
  ball(g, [0, 0, 0], [2.1, 0.4, 0.68], white);
  line(g, [0, 0, 0], [0, 5.4, 0], 0.038, steel);
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0.09, 0.54, 0, 1.95, 0.66, 0, 0.09, 5.28, 0, -0.08, 0.67, 0, -0.08, 4.9, 0, -1.37, 0.85, 0],
      3
    )
  );
  geo.computeVertexNormals();
  const m = new T.MeshPhongMaterial({ color: 0xffefd8, side: T.DoubleSide });
  mesh(g, geo, m);
}
function bridgeTower(parent, s) {
  const root = place(group(parent), s, 0, 0, false);
  for (const d of sides) {
    line(root, [d * 4.34, -3.3, 0], [d * 4.34, 10, 0], 0.45, white, 0.26, 8);
    line(root, [d * 4.34, 9.7, 0], [d * 4.34, 10.4, 0], 0.28, orange, 0.24, 8);
    for (const dir of sides)
      for (let i = 1; i <= 6; i++)
        line(
          root,
          [d * 4.34, 9.5 - i * 0.6, 0],
          [d * 4.34, 0.59, dir * (2 + i * 4.3)],
          0.026,
          white,
          0.035,
          6
        );
  }
  box(root, [0, 8.1, 0], [9.06, 0.49, 0.68], white);
  box(root, [0, 7.78, 0], [8.65, 0.11, 0.53], dark);
}
function finishArch(parent, s) {
  const g = place(group(parent), s, 0, 0, false);
  const map = boardText(
    'finish',
    (c, w, h) => {
      c.fillStyle = '#082e3a';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++)
          for (const dir of [-1, 1]) {
            c.fillStyle = (i + j) % 2 === 0 ? '#ffffff' : '#123849';
            c.fillRect(((dir > 0 ? i : 19 - i) * w) / 20, (j * h) / 4, w / 20 + 0.6, h / 4 + 0.6);
          }
      c.fillStyle = '#f5fff8';
      c.font = '900 italic 145px "Microsoft YaHei",sans-serif';
      c.textAlign = 'center';
      c.fillText('终  点', w / 2, 171);
    },
    1280,
    240
  );
  box(g, [0, 4.71, 0], [9.26, 1.64, 0.64], dark);
  mesh(g, new T.PlaneGeometry(9, 1.55), map, [0, 4.71, 0.33]);
  box(g, [0, 3.91, 0.04], [9.1, 0.076, 0.69], mint);
  for (const d of sides) {
    box(g, [d * 4.26, 2.14, 0], [0.76, 4.44, 0.64], dark);
    box(g, [d * 4.15, 2.14, 0.33], [0.094, 4.24, 0.04], mint);
    box(g, [d * 4.22, 0.28, 0], [1.1, 0.56, 1.16], black);
    for (let k = 0; k < 3; k++)
      box(g, [d * 4.38, 1.56 + 0.47 * k, 0.349], [0.32, 0.12, 0.057], white).rotation.z = d * 0.54;
  }
}

export function roadside(start, span) {
  const root = new T.Group(),
    rand = randomSequence(start * 1231 + 201);
  const within = (s) => s >= start && s < start + span;
  for (let s = start; s < start + span; s += 4) {
    for (const d of sides) {
      const bridgeDeck = bridge(s + 2) > 0.04;
      const fence =
        bridgeDeck ||
        (d > 0 && lake(s + 2) > 0.54) ||
        (d < 0 && s >= 858 && s <= 1060) ||
        (d < 0 && s >= 4 && s < 76) ||
        (d > 0 && s >= 174 && s < 292);
      if (fence) {
        const x = d * 4.14;
        const material = bridgeDeck ? steel : wood;
        const top = bridgeDeck ? 1.05 : 0.76;
        const post = place(group(root), s, x, 0, false);
        box(post, [0, 0.39, 0], [0.134, top + 0.38, 0.152], material);
        box(post, [0, top - 0.07, 0.086], [0.113, 0.094, 0.026], bridgeDeck ? orange : white);
        for (const height of [top - 0.36, top - 0.047])
          line(
            root,
            point(s, x, height),
            point(s + 4, x, height),
            bridgeDeck ? 0.054 : 0.069,
            bridgeDeck ? white : lightWood,
            0.06,
            6
          );
        if (bridgeDeck) box(post, [0, 0.08, 0], [0.32, 0.22, 4.25], steel).position.z = -2;
      } else if ((s + 4 * d) % 24 === 0 && s >= 0) {
        const post = place(group(root), s, 4.08 * d, 0, false);
        box(post, [0, 0.41, 0], [0.126, 0.86, 0.136], white);
        box(post, [0, 0.663, 0], [0.13, 0.231, 0.14], black);
        box(post, [0, 0.667, 0.076], [0.082, 0.116, 0.02], d > 0 ? orange : iceBlue);
      }
      if (s > 1374 && s <= length && s % 12 === 0) {
        const flag = place(group(root), s, 4.6 * d, 0, false);
        line(flag, [0, 0, 0], [0, 3.3, 0], 0.024, steel);
        box(flag, [d * 0.29, 2.45, 0], [0.58, 1.71, 0.023], (s / 12) % 2 ? mint : orange);
        box(flag, [d * 0.29, 2.47, 0.015], [0.58, 0.084, 0.025], white).rotation.z = 0.39 * d;
      }
    }
    if (Math.abs(bend(s)) > 0.0095 && s % 12 === 0 && s > 57) chevron(root, s, bend(s) < 0 ? 1 : -1);
  }
  for (const [s, x, text, km] of [
    [10.6, 4.94, '云杉湖', '1.5 km'],
    [186, 4.86, '松溪弯道', '慢 行'],
    [350, 4.77, '环湖公路', '沿 湖'],
    [614, 4.85, '云杉坡', '坡长 260 m'],
    [880, 4.86, '下坡放松', '下 坡'],
    [1160, 4.89, '云杉湖桥', '直 行'],
    [1350, 4.79, '终点', '150 m'],
  ])
    if (within(s)) sign(root, s, x, text, km);
  for (const [s, x, size] of [
    [34, -15, 0.9],
    [161, 12, 1.24],
    [178, 16, 0.78],
    [341, -12, 1],
    [463, -16, 0.9],
    [630, -19, 1.45],
    [869, 14, 1],
    [1154, -13, 1.5],
    [1462, 12, 1.12],
  ])
    if (within(s)) lodge(root, s, x, size);
  for (const s of bridgeTowers) if (within(s)) bridgeTower(root, s);
  for (const [s, x] of [
    [421, 35],
    [466, 63],
    [541, 31],
    [592, 43],
    [1192, 34],
    [1244, -51],
    [1296, 46],
    [1334, -32],
  ])
    if (within(s)) sail(root, s, x, 0.86 + rand() * 0.59);
  if (within(length)) finishArch(root, length);
  return bake(root, false);
}
const iceBlue = basic(0xcfeafc);

function windscreen() {
  return boardText('windscreen', (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#142434');
    sky.addColorStop(0.18, '#243b4c');
    sky.addColorStop(0.64, '#407291');
    sky.addColorStop(1, '#102334');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const random = randomSequence(41);
    for (let i = 0; i < 38; i++) {
      const x = random() * w,
        ht = random() * 0.68 * h;
      c.fillStyle = 'rgba(5,27,38,.21)';
      c.beginPath();
      c.moveTo(x - 22, h);
      c.lineTo(x, h - ht);
      c.lineTo(x + 22, h);
      c.fill();
    }
    c.fillStyle = '#d6fcff22';
    c.beginPath();
    c.moveTo(0.52 * w, 0);
    c.lineTo(0.66 * w, 0);
    c.lineTo(0.4 * w, h);
    c.lineTo(0.32 * w, h);
    c.fill();
    c.beginPath();
    c.moveTo(0.68 * w, 0);
    c.lineTo(0.72 * w, 0);
    c.lineTo(0.45 * w, h);
    c.lineTo(0.42 * w, h);
    c.fill();
    c.strokeStyle = '#142433';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(w * 0.11, h * 0.97);
    c.lineTo(w * 0.41, h * 0.86);
    c.moveTo(w * 0.54, h * 0.97);
    c.lineTo(w * 0.88, h * 0.86);
    c.stroke();
    c.fillStyle = '#0b1e2b';
    c.fillRect(w * 0.43, 0, w * 0.14, h * 0.135);
  });
}

function rounded(parent, pos, dims, r, mat) {
  return mesh(parent, new RoundedBoxGeometry(...dims, 2, r), mat, pos);
}

function carShadow(sprite) {
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.35, 6.8),
    new T.MeshBasicMaterial({
      map: sprite,
      color: 0x06121f,
      transparent: true,
      depthWrite: false,
      opacity: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  shadow.position.y = 0.02;
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}
export function vehicle(index, sprite) {
  const car = new T.Group(),
    shell = group(car);
  const enamel = paint(index === 0 ? 0xff7327 : 0x389ae3, 64);
  const glass = paint(0x182f40, 8),
    tire = paint(0x151d25, 6);
  const height = index === 0 ? 1.57 : 2.02;
  const bodyEnd = index === 0 ? 2.07 : 2.22;
  const windTop = index === 0 ? 0.55 : 1.44;
  const windBottom = index === 0 ? 1.33 : 1.99;
  const windMid = (windTop + windBottom) * 0.5;
  const upper = height - 0.95;
  const back = -bodyEnd + 0.2;
  rounded(shell, [0, 0.63, 0], [1.805, 0.78, bodyEnd * 2], 0.18, enamel);
  rounded(shell, [0, 0.327, 0], [1.79, 0.19, bodyEnd * 2 - 0.05], 0.091, black);
  rounded(shell, [0, 0.795, 0], [1.79, 0.36, bodyEnd * 2 + 0.017], 0.153, enamel);
  rounded(shell, [0, 0.931, -0.06], [1.73, 0.226, bodyEnd * 2 - 0.28], 0.11, enamel);
  rounded(shell, [0, 0.95 + upper * 0.5, (windTop + back) * 0.5], [1.601, upper, windTop - back], 0.1, glass);
  const paneH = Math.hypot(upper, windBottom - windTop);
  const pane = mesh(shell, new T.PlaneGeometry(1.49, paneH), windscreen(), [
    0,
    0.95 + upper / 2,
    windMid + 0.016,
  ]);
  pane.rotation.x = -Math.atan((windBottom - windTop) / upper);
  rounded(
    shell,
    [0, height + 0.003, (windTop + back) * 0.5],
    [1.634, 0.136, windTop - back + 0.235],
    0.062,
    index === 0 ? enamel : white
  );
  rounded(shell, [0, 0.677, bodyEnd - 0.012], [1.31, 0.299, 0.142], 0.06, black);
  for (let i = 0; i < 3; i++) box(shell, [0, 0.58 + 0.08 * i, bodyEnd + 0.063], [1.002, 0.014, 0.016], steel);
  ball(shell, [0, 0.699, bodyEnd + 0.082], [0.082, 0.067, 0.023], steel);
  rounded(shell, [0, 0.403, bodyEnd + 0.005], [0.473, 0.136, 0.057], 0.014, iceBlue);
  const plate = boardText(
    'plate',
    (c, w, h) => {
      c.fillStyle = '#215b82';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = 'bold 51px Arial';
      c.fillText('PINE 26', w * 0.5, h * 0.75);
    },
    224,
    64
  );
  mesh(shell, new T.PlaneGeometry(0.445, 0.112), plate, [0, 0.404, bodyEnd + 0.037]);
  for (const d of sides) {
    line(shell, [d * 0.792, 0.964, windBottom], [d * 0.746, height, windTop], 0.059, enamel, 0.057);
    for (const z of [back + 0.02, -0.226, windTop - 0.027])
      box(shell, [d * 0.798, 0.95 + upper / 2, z], [0.077, upper, 0.125], enamel);
    const sideWindow = new T.BufferGeometry();
    sideWindow.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [
          d * 0.78,
          0.96,
          windBottom,
          d * 0.75,
          height - 0.01,
          windTop,
          d * 0.8,
          0.96,
          windTop - 0.03,
          d * 0.78,
          0.96,
          windBottom,
          d * 0.8,
          0.96,
          windTop - 0.03,
          d * 0.75,
          height - 0.01,
          windTop,
        ],
        3
      )
    );
    sideWindow.computeVertexNormals();
    mesh(shell, sideWindow, glass);
    rounded(shell, [d * 0.634, 0.761, bodyEnd + 0.018], [0.408, 0.224, 0.086], 0.039, black);
    rounded(shell, [d * 0.642, 0.803, bodyEnd + 0.06], [0.355, 0.089, 0.043], 0.023, basic(0xfff3c8));
    rounded(shell, [d * 0.779, 0.741, bodyEnd + 0.069], [0.082, 0.057, 0.018], 0.008, orange);
    rounded(shell, [d * 0.682, 0.455, bodyEnd + 0.019], [0.181, 0.058, 0.048], 0.024, white);
    line(shell, [d * 0.741, 1.032, windBottom - 0.155], [d * 0.995, 1.145, windBottom - 0.133], 0.034, black);
    rounded(shell, [d * 0.99, 1.138, windBottom - 0.16], [0.212, 0.151, 0.179], 0.063, enamel);
    line(
      shell,
      [d * 0.6, height + 0.098, back + 0.22],
      [d * 0.6, height + 0.098, windTop - 0.16],
      0.028,
      black
    );
    for (const z of [-0.42, 0.87]) rounded(shell, [d * 0.905, 0.832, z], [0.044, 0.043, 0.193], 0.013, steel);
    for (const z of [-1.31, 1.32]) {
      line(shell, [d * 0.77, 0.335, z], [d * 0.951, 0.335, z], 0.33, tire, 0.33, 24);
      line(shell, [d * 0.94, 0.335, z], [d * 0.956, 0.335, z], 0.214, steel, 0.214, 20);
      hoop(shell, [d * 0.963, 0.335, z], 0.136, 0.035, black);
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        line(
          shell,
          [d * 0.966, 0.335, z],
          [d * 0.967, 0.335 + 0.17 * Math.cos(a), z + 0.17 * Math.sin(a)],
          0.015,
          steel
        );
      }
    }
    glow(car, sprite, [d * 0.643, 0.819, bodyEnd + 0.096], 0xfff4be, 0.46, 0.56);
  }
  bake(shell);
  car.add(carShadow(sprite));
  return car;
}
