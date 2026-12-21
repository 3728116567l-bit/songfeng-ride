import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ball, basic, group, line, loft, paint, tube, canvasMap, bake, mesh } from './shapes.js';
import { route } from './route.js';

const carbon = paint(0x29323b, 55);
const rim = paint(0x53616b, 64);
const rubber = paint(0x171d25, 8);
const glove = paint(0x222c39, 8);
const leather = paint(0x344254, 16);
const alloy = paint(0xa0abb6, 80);
const skin = paint(0xd99b75, 14);
const nail = paint(0xe5ad88, 14);
const orange = paint(0xfa5226, 8);

function gloveMaterial(side) {
  const map = canvasMap(768, 512, (ctx, w, h) => {
    ctx.fillStyle = '#17212d';
    ctx.fillRect(0, 0, w, h);
    if (side < 0) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    // A shaped mesh panel cut around the knuckles, with a stitched leather border.
    ctx.beginPath();
    ctx.moveTo(244, -8);
    ctx.lineTo(555, -8);
    ctx.lineTo(549, 184);
    ctx.quadraticCurveTo(541, 284, 467, 351);
    ctx.lineTo(351, 391);
    ctx.quadraticCurveTo(305, 393, 292, 320);
    ctx.lineTo(276, 207);
    ctx.closePath();
    ctx.strokeStyle = '#485469';
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.fillStyle = '#eae9dd';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#5c667488';
    for (let y = 0; y < 400; y += 12) {
      for (let x = 234 + (y % 24) / 2; x < 550; x += 12) {
        ctx.beginPath();
        ctx.ellipse(x, y, 2.3, 3.6, 0.3, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    ctx.lineCap = 'round';
    for (const x of [306, 362, 417, 474]) {
      ctx.beginPath();
      ctx.moveTo(x, -6);
      ctx.lineTo(x + 5, 82);
      ctx.quadraticCurveTo(x + 5, 116, x - 12, 152);
      ctx.strokeStyle = '#b5b8b4';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#fffef2';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const x of [353, 395]) {
      ctx.beginPath();
      ctx.moveTo(x - 16, 300);
      ctx.lineTo(x + 9, 232);
      ctx.lineTo(x + 42, 270);
      ctx.lineWidth = 14;
      ctx.strokeStyle = x === 353 ? '#172736' : '#f15b31';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(176, 261);
    ctx.lineTo(267, 327);
    ctx.quadraticCurveTo(302, 433, 366, 413);
    ctx.lineTo(593, 318);
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = '#8590a1';
    ctx.stroke();
    ctx.fillStyle = '#394555';
    ctx.fillRect(0, 457, w, 4);
  });
  return new T.MeshPhongMaterial({ map, shininess: 9, specular: 0x181a1c });
}

function wrappedTape() {
  const map = canvasMap(128, 512, (ctx, w, h) => {
    const relief = ctx.createLinearGradient(0, 0, w, 0);
    relief.addColorStop(0, '#151c24');
    relief.addColorStop(0.08, '#424f5b');
    relief.addColorStop(0.46, '#303d48');
    relief.addColorStop(0.96, '#212b37');
    relief.addColorStop(1, '#151c24');
    ctx.fillStyle = relief;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0e141b';
    for (let y = 0; y < h; y += 32) {
      for (let x = 20 + (y % 64) / 2; x < w; x += 40) {
        ctx.beginPath();
        ctx.ellipse(x, y, 7, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.matrixAutoUpdate = false;
  map.matrix.set(28, 1, 0, 0, 1, 0, 0, 0, 1);
  return new T.MeshPhongMaterial({ map, shininess: 14, specular: 0x212a34 });
}

function hand(g, d) {
  loft(g, [
    [d * 0.438, -0.27, -0.167, 0.074, 0.065],
    [d * 0.405, -0.214, -0.252, 0.066, 0.061],
    [d * 0.376, -0.171, -0.314, 0.055, 0.05],
    [d * 0.353, -0.131, -0.379, 0.043, 0.039],
    [d * 0.344, -0.108, -0.415, 0.041, 0.036],
  ], skin, 32);
  // The glove tapers from the wrist into the metacarpals and curves down at the knuckles.
  loft(g, [
    [d * 0.356, -0.137, -0.37, 0.044, 0.04],
    [d * 0.348, -0.118, -0.401, 0.044, 0.039],
    [d * 0.338, -0.097, -0.432, 0.05, 0.039],
    [d * 0.325, -0.076, -0.463, 0.055, 0.039],
    [d * 0.319, -0.061, -0.494, 0.053, 0.039],
    [d * 0.316, -0.05, -0.519, 0.049, 0.036],
    [d * 0.315, -0.047, -0.538, 0.044, 0.032],
    [d * 0.314, -0.05, -0.551, 0.037, 0.027],
    [d * 0.312, -0.056, -0.564, 0.021, 0.018],
    [d * 0.31, -0.062, -0.569, 0.008, 0.003],
  ], gloveMaterial(d), 40);
  // Fitted cuff and reflective piping.
  line(g, [d * 0.358, -0.141, -0.365], [d * 0.344, -0.11, -0.412], 0.0475, glove, 0.045, 32);
  line(g, [d * 0.357, -0.139, -0.368], [d * 0.356, -0.136, -0.373], 0.048, orange, 0.0479, 32);
  line(g, [d * 0.354, -0.131, -0.38], [d * 0.353, -0.13, -0.382], 0.0478, alloy, 0.0475, 32);

  // The thumb wraps around the inside of the shifter.
  loft(g, [
    [d * 0.338, -0.098, -0.431, 0.01, 0.014],
    [d * 0.321, -0.096, -0.436, 0.024, 0.018],
    [d * 0.309, -0.093, -0.444, 0.032, 0.023],
    [d * 0.298, -0.086, -0.454, 0.031, 0.028],
    [d * 0.286, -0.081, -0.461, 0.027, 0.025],
    [d * 0.271, -0.078, -0.476, 0.021, 0.022],
    [d * 0.26, -0.077, -0.486, 0.019, 0.018],
  ], glove, 24);
  tube(g, [
    [d * 0.315, -0.07, -0.433],
    [d * 0.294, -0.064, -0.446],
    [d * 0.278, -0.06, -0.458],
    [d * 0.266, -0.061, -0.473],
  ], 0.0011, leather, 16, 6);
  line(g, [d * 0.27, -0.079, -0.475], [d * 0.26, -0.077, -0.486], 0.022, leather, 0.02, 22);
  tube(g, [
    [d * 0.264, -0.078, -0.482],
    [d * 0.251, -0.073, -0.501],
    [d * 0.247, -0.082, -0.526],
    [d * 0.257, -0.098, -0.542],
  ], 0.016, skin, 18, 14);
  ball(g, [d * 0.257, -0.098, -0.542], [0.016, 0.015, 0.016], skin, 18);
  ball(g, [d * 0.241, -0.078, -0.531], [0.005, 0.008, 0.012], nail, 14).rotation.x = -0.49;
  for (let i = 0; i < 2; i++) {
    const z = -0.519 + i * 0.03;
    tube(g, [
      [d * 0.343, -0.048 - i * 0.012, z],
      [d * 0.345, -0.071 - i * 0.012, z],
      [d * 0.334, -0.095 - i * 0.012, z],
    ], 0.016, glove);
    tube(g, [
      [d * 0.335, -0.092 - i * 0.012, z],
      [d * 0.317, -0.116 - i * 0.011, z],
      [d * 0.284, -0.116 - i * 0.012, z],
    ], 0.012, skin);
  }
}

function dropBar(g, d, tape) {
  tube(g, [
    [d * 0.108, -0.112, -0.44],
    [d * 0.252, -0.112, -0.443],
    [d * 0.292, -0.095, -0.473],
    [d * 0.292, -0.067, -0.544],
    [d * 0.297, -0.09, -0.584],
    [d * 0.306, -0.159, -0.574],
    [d * 0.314, -0.2, -0.523],
    [d * 0.316, -0.205, -0.454],
  ], 0.021, tape, 56, 24);
  line(g, [d * 0.101, -0.112, -0.44], [d * 0.116, -0.112, -0.44], 0.0215, rubber, 0.022, 32);
  line(g, [d * 0.104, -0.112, -0.44], [d * 0.106, -0.112, -0.44], 0.0218, alloy, 0.0218, 32);
  loft(g, [
    [d * 0.293, -0.112, -0.566, 0.018, 0.021],
    [d * 0.293, -0.073, -0.551, 0.031, 0.057],
    [d * 0.291, -0.041, -0.559, 0.033, 0.054],
    [d * 0.289, -0.017, -0.577, 0.03, 0.042],
    [d * 0.287, 0.01, -0.591, 0.029, 0.038],
    [d * 0.286, 0.022, -0.594, 0.027, 0.033],
    [d * 0.286, 0.029, -0.594, 0.022, 0.024],
    [d * 0.286, 0.032, -0.594, 0.012, 0.015],
    [d * 0.286, 0.033, -0.594, 0.001, 0.001],
  ], paint(0x262d36, 18), 32);
  ball(g, [d * 0.286, 0.027, -0.593], [0.022, 0.0071, 0.024], carbon, 24);
  for (let i = 0; i < 4; i++) {
    const y = -0.005 + i * 0.005;
    tube(g, [
      [d * 0.262, y, -0.573],
      [d * 0.288, y + 0.002, -0.541 - i * 0.0022],
      [d * 0.312, y, -0.568],
    ], 0.0011, leather, 10, 6);
  }
  line(g, [d * 0.257, -0.023, -0.58], [d * 0.322, -0.023, -0.58], 0.009, rim, 0.009, 18);
  line(g, [d * 0.256, -0.023, -0.58], [d * 0.259, -0.023, -0.58], 0.005, rubber, 0.005, 6);
  tube(g, [
    [d * 0.187, -0.124, -0.45],
    [d * 0.115, -0.152, -0.459],
    [d * 0.06, -0.209, -0.454],
    [0, -0.238, -0.391],
  ], 0.003, rubber);
}

function brakeLever(d) {
  const lever = new T.Group();
  lever.position.set(d * 0.292, -0.035, -0.594);
  loft(lever, [
    [0, 0.021, 0, 0.021, 0.017],
    [d * 0.003, -0.005, -0.023, 0.018, 0.012],
    [d * 0.009, -0.041, -0.035, 0.012, 0.009],
    [d * 0.007, -0.102, -0.043, 0.013, 0.008],
    [d * 0.005, -0.141, -0.034, 0.013, 0.007],
    [d * 0.006, -0.149, -0.027, 0.007, 0.004],
  ], rim);
  tube(lever, [
    [-d * 0.014, -0.033, -0.034],
    [-d * 0.019, -0.069, -0.038],
    [-d * 0.012, -0.119, -0.032],
    [-d * 0.006, -0.137, -0.028],
  ], 0.004, alloy, 16);
  for (let i = 0; i < 2; i++) {
    const y = -0.007 - i * 0.024;
    tube(lever, [
      [d * 0.037, y + 0.003, 0.059],
      [d * 0.042, y, 0.032],
      [d * 0.04, y - 0.001, 0.01],
    ], 0.0155, glove);
    tube(lever, [
      [d * 0.04, y, 0.013],
      [d * 0.038, y, -0.018],
      [d * 0.029, y - 0.012, -0.039],
      [d * 0.008, y - 0.025, -0.047],
      [-d * 0.012, y - 0.029, -0.041],
    ], 0.012, skin, 16, 14);
    ball(lever, [-d * 0.012, y - 0.029, -0.041], [0.012, 0.012, 0.011], skin);
  }
  return bake(lever, false);
}

function computer(g) {
  const unit = group(g, [0, -0.058, -0.522]);
  unit.rotation.x = 0.55;
  mesh(unit, new RoundedBoxGeometry(0.104, 0.028, 0.143, 4, 0.011), rubber);
  mesh(unit, new RoundedBoxGeometry(0.103, 0.006, 0.141, 4, 0.003), rim, [0, 0.01, 0]);
  mesh(unit, new RoundedBoxGeometry(0.1, 0.008, 0.139, 4, 0.004), carbon, [0, 0.012, 0]);
  for (const d of [-1, 1]) {
    for (const z of [-0.027, 0.018]) {
      mesh(unit, new RoundedBoxGeometry(0.007, 0.012, 0.024, 2, 0.003), rim, [d * 0.051, 0, z]);
    }
  }
  line(unit, [-0.009, 0.016, 0.061], [0.009, 0.016, 0.061], 0.0014, basic(0x68e9bb));
  const screen = canvasMap(192, 256, () => {});
  const ctx = screen.image.getContext('2d');
  let last = -100;
  const update = (ride) => {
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
    const glare = ctx.createLinearGradient(0, 0, 142, 240);
    glare.addColorStop(0, 'rgba(206,234,255,.32)');
    glare.addColorStop(0.44, 'rgba(206,234,255,.07)');
    glare.addColorStop(0.45, 'rgba(206,234,255,0)');
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, 192, 256);
    screen.needsUpdate = true;
  };
  const display = mesh(unit, new T.PlaneGeometry(0.083, 0.109), new T.MeshBasicMaterial({ map: screen }), [0, 0.0165, -0.003]);
  display.rotation.x = -Math.PI / 2;
  return update;
}

// A separate close camera keeps the grip and wrist proportions stable on narrow screens.
export function cockpit() {
  const g = new T.Group();
  const tape = wrappedTape();
  line(g, [-0.117, -0.112, -0.44], [0.117, -0.112, -0.44], 0.02, carbon, 0.02, 36);
  line(g, [0, -0.23, -0.264], [0, -0.112, -0.44], 0.031, carbon, 0.028, 32);
  line(g, [-0.047, -0.112, -0.44], [0.047, -0.112, -0.44], 0.029, rubber, 0.029, 32);
  mesh(g, new RoundedBoxGeometry(0.085, 0.052, 0.025, 4, 0.009), carbon, [0, -0.112, -0.424]);
  for (const d of [-1, 1]) {
    line(g, [d * 0.038, -0.112, -0.44], [d * 0.044, -0.112, -0.44], 0.03, rim, 0.03, 32);
    for (const y of [-0.097, -0.127]) {
      line(g, [d * 0.03, y, -0.416], [d * 0.03, y, -0.409], 0.0063, alloy, 0.0057, 20);
      line(g, [d * 0.03, y, -0.41], [d * 0.03, y, -0.408], 0.0033, rubber, 0.0033, 6);
    }
    dropBar(g, d, tape);
    hand(g, d);
  }
  line(g, [0, -0.114, -0.441], [0, -0.073, -0.512], 0.014, rim, 0.017);
  const updateScreen = computer(g);
  bake(g, false);
  const levers = [brakeLever(-1), brakeLever(1)];
  g.add(...levers);
  g.userData.update = (ride, brake) => {
    updateScreen(ride);
    for (const lever of levers) lever.rotation.x = -brake * 0.24;
  };
  return g;
}
