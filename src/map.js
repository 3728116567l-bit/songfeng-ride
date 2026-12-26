import { route, stages, length, randomSequence } from './route.js';

const samples = Array.from({ length: length / 5 + 1 }, (_, i) => route(i * 5));
const west = Math.min(...samples.map((p) => p.x));
const east = Math.max(...samples.map((p) => p.x));
const originZ = samples[0].z;
const extent = originZ - samples.at(-1).z;
const yProjection = (p) => ((p.x - west) / (east - west)) * 0.53 - ((originZ - p.z) / extent) * 0.22;
const minY = Math.min(...samples.map(yProjection));
const maxY = Math.max(...samples.map(yProjection));

function coords(s, w, h, isLarge = false) {
  const p = route(s);
  const t = (originZ - p.z) / extent;
  const x = (isLarge ? 0.058 : 0.088) + t * (isLarge ? 0.884 : 0.824);
  const y = (yProjection(p) - minY) / (maxY - minY);
  return { x: w * x, y: h * (isLarge ? 0.195 + y * 0.62 : 0.354 + y * 0.338) };
}

// The small map shares its elevation samples with the 3D route.
const profile = samples.map((p) => p.y);
const lowPoint = Math.min(...profile),
  highPoint = Math.max(...profile);
function drawProfile(c, w, h, ride) {
  const left = 0.073 * w,
    right = 0.927 * w,
    base = h * 0.942;
  const getX = (i) => left + ((right - left) * i) / (profile.length - 1);
  const getY = (i) => base - h * (0.018 + (0.151 * (profile[i] - lowPoint)) / (highPoint - lowPoint));
  c.save();
  const path = new Path2D();
  path.moveTo(left, getY(0));
  for (let i = 1; i < profile.length; i += 2) path.lineTo(getX(i), getY(i));
  path.lineTo(right, getY(profile.length - 1));
  c.lineWidth = Math.max(1.2, w * 0.004);
  c.lineJoin = 'round';
  c.strokeStyle = '#cde9ecb8';
  c.stroke(path);
  const x = left + (right - left) * clamp01(ride.s / length);
  c.save();
  c.beginPath();
  c.rect(left, 0, Math.max(0, x - left), h);
  c.clip();
  c.strokeStyle = '#54f5cc';
  c.stroke(path);
  c.restore();
  path.lineTo(right, base);
  path.lineTo(left, base);
  path.closePath();
  c.fillStyle = '#78e6d038';
  c.fill(path);
  c.beginPath();
  c.arc(x, getY(Math.min(profile.length - 1, Math.round(ride.s / 5))), w * 0.008, 0, Math.PI * 2);
  c.fillStyle = '#dafff3';
  c.fill();
  c.restore();
}
function clamp01(t) {
  return Math.min(1, Math.max(0, t));
}

function river(c, w, h) {
  c.save();
  c.scale(w, h);
  c.beginPath();
  c.moveTo(0.33, 1.1);
  c.bezierCurveTo(0.44, 0.69, 0.51, 1.02, 0.57, 0.78);
  c.bezierCurveTo(0.61, 0.59, 0.72, 0.73, 0.765, 0.584);
  c.bezierCurveTo(0.81, 0.437, 0.94, 0.49, 1.1, 0.17);
  c.lineTo(1.12, 1.24);
  c.lineTo(0.28, 1.19);
  const water = c.createLinearGradient(0.76, 0.49, 0.89, 1);
  water.addColorStop(0, '#1b606f');
  water.addColorStop(1, '#103b54');
  c.fillStyle = water;
  c.fill();
  c.strokeStyle = 'rgba(129,233,255,.32)';
  c.lineWidth = 0.005;
  c.stroke();
  c.clip();
  c.strokeStyle = 'rgba(97,201,230,.2)';
  c.lineWidth = 0.0028;
  for (let i = 0; i < 8; i++) {
    c.translate(0.012, 0.019);
    c.stroke();
  }
  c.restore();
}
function baseLayer(w, h, large, selected) {
  const base = document.createElement('canvas');
  base.width = w;
  base.height = h;
  const c = base.getContext('2d');
  const gradient = c.createLinearGradient(0, h, w, 0);
  gradient.addColorStop(0, '#102b30');
  gradient.addColorStop(0.52, '#1a4142');
  gradient.addColorStop(1, '#112e34');
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, h);
  const ink = c.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x / w) * 6.8,
        v = (y / h) * 3.8;
      const f =
        3.5 * Math.sin(u + v * 0.7) +
        1.8 * Math.cos(2.6 * v - 0.66 * u) +
        1.6 * Math.cos(u * 2 + Math.sin(v * 3)) +
        0.64 * Math.sin(u * 3.5 - v * 2);
      const band = Math.abs(f - Math.round(f));
      const shade = band < (large ? 0.043 : 0.075) ? 18 : Math.round(f) * 1.52;
      const k = (y * w + x) * 4;
      ink.data[k] += shade * 0.63;
      ink.data[k + 1] += shade;
      ink.data[k + 2] += shade * 0.72;
    }
  }
  c.putImageData(ink, 0, 0);
  c.lineWidth = w * 0.0037;
  c.strokeStyle = 'rgba(156,210,198,.19)';
  const road = (d) => {
    c.beginPath();
    c.moveTo(-w * 0.1, h * (0.09 + d));
    c.bezierCurveTo(w * 0.19, h * (0.74 + d), w * 0.15, h * (0.25 + d), w * 0.4, h * (0.22 + d));
    c.bezierCurveTo(w * 0.58, h * (0.18 + d), w * 0.69, h * (0.9 + d), w * 1.1, h * (0.24 + d));
    c.stroke();
  };
  road(0);
  road(-0.41);
  road(0.46);
  river(c, w, h);
  const rand = randomSequence(1010);
  c.fillStyle = '#8dc8af44';
  for (let i = 0; i < 80; i++) {
    const x = rand() * w,
      y = rand() * h;
    if (x / w > 0.57 && y / h > 0.57) continue;
    const r = w * (0.003 + rand() * 0.0035);
    c.beginPath();
    c.moveTo(x, y - 1.6 * r);
    c.lineTo(x + r, y + r);
    c.lineTo(x - r, y + r);
    c.fill();
  }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const path = new Path2D();
  for (let s = 0; s <= length; s += 5) {
    const { x, y } = coords(s, w, h, large);
    path.lineTo(x, y);
  }
  c.strokeStyle = 'rgba(0,13,17,.7)';
  c.lineWidth = w * (large ? 0.014 : 0.023);
  c.stroke(path);
  c.strokeStyle = selected === null ? '#eaf7f1' : '#99b7b5';
  c.lineWidth = w * (large ? 0.0068 : 0.0105);
  c.stroke(path);
  if (selected !== null) {
    const seg = stages[selected];
    c.beginPath();
    for (let s = seg.start; s <= seg.end; s += 5) {
      const p = coords(s, w, h, large);
      c.lineTo(p.x, p.y);
    }
    c.strokeStyle = '#54f6d0';
    c.lineWidth = w * (large ? 0.0105 : 0.0165);
    c.stroke();
  }
  for (const [index, st] of stages.entries()) {
    const p = coords(st.start, w, h, large);
    c.beginPath();
    c.arc(p.x, p.y, w * (large ? 0.009 : 0.013), 0, Math.PI * 2);
    c.fillStyle = '#18373e';
    c.fill();
    c.strokeStyle = '#effffa';
    c.lineWidth = w * (large ? 0.003 : 0.005);
    c.stroke();
    if (large) {
      c.font = '600 ' + w * 0.027 + 'px Barlow,Arial';
      c.textAlign = 'center';
      c.fillStyle = '#effff8';
      const py = p.y + (p.y < h * 0.3 ? h * 0.177 : -h * 0.105);
      c.fillText(String(index + 1).padStart(2, '0'), p.x, py);
    }
  }
  const finish = coords(length, w, h, large);
  const q = w * (large ? 0.0097 : 0.014);
  c.save();
  c.translate(finish.x, finish.y);
  c.strokeStyle = '#fff';
  c.lineWidth = q * 0.51;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, 1);
  c.lineTo(0, -q * 5.5);
  c.stroke();
  for (let x = 0; x < 4; x++)
    for (let y = 0; y < 3; y++) {
      c.fillStyle = (x + y) % 2 === 0 ? '#fff' : '#0b1a23';
      c.fillRect(x * q, -5.5 * q + y * q, q + 0.35, q + 0.35);
    }
  c.beginPath();
  c.arc(0, 0, q * 1.1, 0, Math.PI * 2);
  c.fillStyle = '#fff';
  c.fill();
  c.restore();
  return base;
}

class RouteMap {
  constructor(canvas, large = false) {
    this.canvas = canvas;
    this.large = large;
    this.last = -100;
  }
  draw(ride, focus = ride.practice, force = false) {
    const scale = 2;
    const width = Math.floor(this.canvas.clientWidth * scale);
    const height = Math.floor(this.canvas.clientHeight * scale);
    if (!width || !height) return;
    const large = this.large;
    const redraw =
      !this.base || this.canvas.width !== width || this.canvas.height !== height || this.selection !== focus;
    if (!force && !redraw && Math.abs(this.last - ride.s) < 1.25) return;
    if (redraw) {
      this.selection = focus;
      this.canvas.width = width;
      this.canvas.height = height;
      this.base = baseLayer(width, height, large, focus);
    }
    this.last = ride.s;
    const c = this.canvas.getContext('2d');
    c.drawImage(this.base, 0, 0);
    if (!large) drawProfile(c, width, height, ride);
    const p = coords(ride.s, width, height, large);
    c.lineWidth = width * (large ? 0.008 : 0.012);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = '#53f9d8';
    c.shadowColor = '#3effd2';
    c.shadowBlur = 5;
    c.beginPath();
    for (let s = ride.from; s < ride.s; s += 4) {
      const point = coords(s, width, height, large);
      c.lineTo(point.x, point.y);
    }
    c.lineTo(p.x, p.y);
    c.stroke();
    c.shadowBlur = 0;
    const radius = width * (large ? 0.0165 : 0.034);
    c.save();
    c.translate(p.x, p.y);
    c.beginPath();
    c.arc(0, 0, radius * 1.61, 0, Math.PI * 2);
    c.fillStyle = '#50f2d333';
    c.fill();
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.fillStyle = '#49f7cf';
    c.fill();
    c.strokeStyle = '#edfff9';
    c.lineWidth = radius * 0.18;
    c.stroke();
    const next = coords(ride.s + 15, width, height, large);
    c.rotate(Math.atan2(next.y - p.y, next.x - p.x));
    c.beginPath();
    c.moveTo(radius * 0.66, 0);
    c.lineTo(-radius * 0.46, radius * 0.52);
    c.lineTo(-radius * 0.25, 0);
    c.lineTo(-radius * 0.46, -radius * 0.52);
    c.closePath();
    c.fillStyle = '#07312f';
    c.fill();
    c.restore();
  }
}

function elevation(canvas, ride, selected) {
  const w = (canvas.width = canvas.clientWidth * 2),
    h = (canvas.height = canvas.clientHeight * 2);
  const c = canvas.getContext('2d');
  const heights = samples.map((p) => p.y);
  const lo = Math.min(...heights),
    hi = Math.max(...heights);
  const y = (s) => h * 0.9 - ((route(s).y - lo) / (hi - lo)) * h * 0.74;
  const path = new Path2D();
  path.moveTo(0, y(0));
  for (let s = 5; s <= length; s += 5) path.lineTo((s / length) * w, y(s));
  c.strokeStyle = '#73ebce';
  c.lineWidth = 3;
  c.stroke(path);
  path.lineTo(w, h);
  path.lineTo(0, h);
  const fill = c.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, '#3eeecb81');
  fill.addColorStop(1, '#3eeecb08');
  c.fillStyle = fill;
  c.fill(path);
  for (const st of stages) {
    const x = (st.start / length) * w;
    c.fillStyle = 'rgba(215,245,255,.18)';
    c.fillRect(x, 0, 1.6, h);
  }
  if (selected !== null) {
    const st = stages[selected];
    c.fillStyle = '#6ef4dd20';
    c.fillRect((st.start / length) * w, 0, ((st.end - st.start) / length) * w, h);
  }
  const pos = (ride.s / length) * w;
  c.fillStyle = '#fff';
  c.fillRect(pos, 0, 2, h);
  c.beginPath();
  c.arc(pos, y(ride.s), 6, 0, Math.PI * 2);
  c.fill();
}

export { RouteMap, elevation };
