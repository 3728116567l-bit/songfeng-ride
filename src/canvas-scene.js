import {
  route,
  terrain,
  groundHeight,
  clamp,
  mix,
  bend,
  lake,
  bridge,
  clearing,
  randomSequence,
} from './route.js';
import { maxSpeed } from './ride.js';
import { crossing, pedestrianPose, signs } from './crossing.js';
import { signFace } from './street-signs.js';
import { bushRects, treeRects } from './textures.js';
import riderURL from '../assets/cyclist.webp';
import rivalURL from '../assets/rival.webp';
import barsURL from '../assets/cockpit.webp';
import carURL from '../assets/orange.webp';
import vanURL from '../assets/blue.webp';

const marks = [
  [11, '云杉湖'],
  [274, '松溪弯道'],
  [576, '环湖公路'],
  [978, '云杉坡'],
  [1395, '山脊弯道'],
  [1830, '云杉湖桥'],
  [2175, '终点 220 m'],
];
function asphaltPattern(ctx) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const painter = canvas.getContext('2d');
  const pixels = painter.createImageData(256, 256);
  const random = randomSequence(5801);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const light = random() > 0.5 ? 255 : 0;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = light;
    pixels.data[i + 3] = random() * 20;
  }
  painter.putImageData(pixels, 0, 0);
  return ctx.createPattern(canvas, 'repeat');
}

function poly(c, color, ...xy) {
  c.beginPath();
  c.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function segment(c, color, size, a, b) {
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.lineWidth = size;
  c.strokeStyle = color;
  c.stroke();
}
function ellipse(c, x, y, rx, ry, color) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}
function piece(s) {
  const random = randomSequence((s + 182) * 1743);
  const lakeSide = lake(s) > 0.56,
    overWater = bridge(s) > 0.1;
  const flora = [];
  for (const sign of [-1, 1]) {
    if (overWater || (sign > 0 && lakeSide)) continue;
    if (random() > 0.12 + clearing(s) * 0.18) {
      const x = sign * (6.5 + random() ** 1.3 * 22);
      const nr = Math.floor(random() * 3);
      flora.push({ x, h: 12 + random() * 15, rect: treeRects[nr], kind: 'trees', y: groundHeight(s, x) });
    }
    for (let i = 0; i < 4; i++) {
      const x = sign * (4.33 + random() ** 1.62 * 4.6);
      flora.push({
        x,
        h: 0.28 + random() * 0.72,
        rect: bushRects[Math.floor(random() * 6)],
        kind: 'plants',
        y: groundHeight(s, x),
      });
    }
  }
  return flora;
}
async function readSprite(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

// Perspective scan strips follow the same centreline and physics on devices without WebGL 2.
export class CanvasScene {
  static async create(canvas, images) {
    const items = await Promise.all([riderURL, rivalURL, barsURL, carURL, vanURL].map(readSprite));
    return new CanvasScene(canvas, images, items);
  }
  constructor(canvas, images, items) {
    this.canvas = canvas;
    this.images = images;
    [this.rider, this.rival, this.bars, this.orange, this.blue] = items;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.grain = asphaltPattern(this.ctx);
    this.signs = signs.map((sign) => ({ ...sign, face: signFace(sign.type) }));
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.scale = 1;
    this.vegetation = new Map();
    this.resize();
  }
  resize() {
    const ratio = Math.min(1.4, devicePixelRatio) * this.scale;
    this.w = this.canvas.width = Math.round(this.canvas.clientWidth * ratio);
    this.h = this.canvas.height = Math.round(this.canvas.clientHeight * ratio);
    this.aspect = this.w / this.h;
    this.narrow = clamp((1.21 - this.aspect) * 1.72, 0, 1);
  }
  project(s, offset = 0, height = 0) {
    const p = route(s, offset, height);
    const dx = p.x - this.cam.x,
      dz = p.z - this.cam.z;
    const depth = Math.max(0.18, this.sin * dx - this.cos * dz);
    const scale = this.f / depth;
    return {
      x: this.w * 0.5 + (dx * this.cos + dz * this.sin) * scale,
      y: this.horizon + (this.cam.y - p.y) * scale,
      scale,
      depth,
    };
  }
  screenPoint(s, side, height) {
    const p = this.project(s, side, height);
    return { x: (p.x * this.canvas.clientWidth) / this.w, y: (p.y * this.canvas.clientHeight) / this.h };
  }
  strip(s) {
    const p = this.project(s);
    const c = this.ctx;
    const k = p.scale;
    const left = this.project(s, -4.15),
      right = this.project(s, 4.15);
    const x = (right.x - left.x) / 8.3;
    const bottom = p.y;
    const center = p.x;
    const pass = s >= 610 && s < 988;
    return { s, center, x, bottom, left, right, p, pass };
  }
  drawStrip(a, b) {
    const c = this.ctx;
    const s = a.s;
    const side = lake(s) > 0.45,
      onBridge = bridge(s) > 0.05;
    const h = b.bottom - a.bottom;
    const draw = (x1, x2, color) => {
      poly(
        c,
        color,
        a.center + a.x * x1,
        a.bottom - 0.8,
        a.center + a.x * x2,
        a.bottom - 0.8,
        b.center + b.x * x2,
        b.bottom + 0.8,
        b.center + b.x * x1,
        b.bottom + 0.8
      );
    };
    if (h > -0.5) {
      const shade = clamp(Math.round(3.6 + 2.5 * Math.sin(s * 0.35) + 1.5 * Math.sin(s * 1.56)), 0, 7);
      const grass = ['#426e42', '#436f43', '#4b7542', '#4e7843', '#52813f', '#548542', '#5d8a3d', '#649140'][
        shade
      ];
      const water = ['#42acbc', '#44aebc', '#4ab3c2', '#4cb2c2', '#4fb9c7', '#53bac2', '#4eb4c4', '#59bccc'][
        shade
      ];
      draw(-140, -4.06, onBridge ? water : grass);
      draw(4.06, 140, side || onBridge ? water : grass);
      draw(-4.17, -4.02, '#776e5e');
      draw(4.02, 4.17, '#776e5e');
      draw(-4.05, 4.05, '#30445d');
      draw(-3.77, -3.64, '#d6e4e2');
      draw(3.64, 3.77, '#d6e4e2');
      const away = Math.abs(s - crossing.center);
      if (away > 3) {
        draw(-0.178, -0.069, '#ffcf4d');
        if (!a.pass || s % 6 < 3.5) draw(0.069, 0.178, '#ffcf4d');
      }
      if (away > 12 && (s + 60) % 72 <= 6 && Math.floor((s + 60) % 72) % 2 === 1) {
        const m = this.project(s, 1.61);
        const a1 = this.project(s - 0.98, 0.78),
          a2 = this.project(s - 0.98, 2.44);
        segment(c, '#4bfae9', Math.max(1, 0.113 * m.scale), m, a1);
        segment(c, '#4bfae9', Math.max(1, 0.113 * m.scale), m, a2);
      }
    }
  }
  crosswalk() {
    const mark = (from, to, left, right) => {
      const a = this.project(to, left), b = this.project(to, right);
      if (Math.max(a.depth, b.depth) < 0.23) return;
      const c = this.project(from, right), d = this.project(from, left);
      poly(this.ctx, '#edf2ef', a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
    };
    for (let i = -5; i <= 5; i++)
      mark(crossing.stripeStart, crossing.stripeEnd, i * 0.68 - 0.215, i * 0.68 + 0.215);
    mark(crossing.center - 4.26, crossing.center - 3.94, 0.23, 3.59);
  }
  crossingObjects(s, ride) {
    const c = this.ctx;
    for (const sign of this.signs) {
      if (s !== Math.round(sign.s) || ride.s < sign.reveal) continue;
      const p = this.project(sign.s, sign.side), k = p.scale;
      if (p.depth < 0.4) continue;
      c.fillStyle = '#a6b7bf';
      c.fillRect(p.x - k * 0.055, p.y - (sign.base + sign.height - 0.14) * k, k * 0.11,
        (sign.base + sign.height) * k);
      c.drawImage(sign.face, p.x - sign.width * k / 2, p.y - (sign.base + sign.height) * k,
        sign.width * k, sign.height * k);
    }
    if (s !== crossing.center || ride.s < crossing.center - 82) return;
    const { side, stride, hip, legs } = pedestrianPose(ride.walk);
    const p = this.project(s, side);
    if (p.depth < 0.4) return;
    c.save();
    c.translate(p.x, p.y);
    c.scale(p.scale, -p.scale);
    c.lineCap = 'round';
    const stroke = (x, y, u, v, width, color) => segment(c, color, width, {x, y}, {x: u, y: v});
    ellipse(c, 0.12, 0, 0.46, 0.078, '#10213269');
    for (const leg of legs) {
      stroke(0, hip, leg.kneeX, leg.kneeY, 0.16, '#25364d');
      stroke(leg.kneeX, leg.kneeY, leg.forward, leg.foot, 0.122, '#395270');
      stroke(leg.forward - 0.026, leg.foot, leg.forward + 0.143, leg.foot - 0.024, 0.108, '#fff3d5');
    }
    c.translate(0, hip);
    stroke(0, 0.052, 0.03, 0.42, 0.31, '#f05723');
    ellipse(c, -0.147, 0.27, 0.114, 0.217, '#173249');
    stroke(-0.224, 0.24, -0.114, 0.24, 0.025, '#ffb91b');
    ellipse(c, 0.059, 0.70, 0.118, 0.151, '#d99360');
    ellipse(c, 0.056, 0.807, 0.126, 0.086, '#ffbf25');
    stroke(0, 0.78, 0.242, 0.78, 0.024, '#ffbf25');
    const elbow = -stride * 0.13;
    stroke(0.035, 0.42, elbow, 0.141, 0.135, '#c93a19');
    stroke(elbow, 0.141, elbow * 2 + 0.084, -0.105, 0.105, '#d7401d');
    ellipse(c, elbow * 2 + 0.09, -0.144, 0.05, 0.07, '#d99360');
    c.restore();
  }
  roadTexture(strips, ride) {
    const c = this.ctx;
    c.save();
    c.beginPath();
    for (const strip of strips) c.lineTo(strip.left.x, strip.bottom);
    for (let i = strips.length - 1; i >= 0; i--) c.lineTo(strips[i].right.x, strips[i].bottom);
    c.closePath();
    c.clip();
    c.save();
    c.translate(0, (ride.s * 25) % 256);
    c.fillStyle = this.grain;
    c.fillRect(0, -256, this.w, this.h + 256);
    c.restore();
    for (const strip of strips) {
      if (strip.s % 8 !== 0 || strip.p.depth > 68 || bridge(strip.s) > 0.15) continue;
      const size = strip.x;
      const point = strip.p;
      const far = Math.sin(strip.s * 3.1) * size * 2;
      c.save();
      c.translate(point.x + far, point.y);
      c.rotate(-0.13 - 0.009 * Math.cos(strip.s));
      c.scale(size * 5.8, Math.min(size * 0.78, ((strip.x * strip.x) / this.f) * 2.8));
      const shade = c.createRadialGradient(0, 0, 0.08, 0, 0, 1);
      shade.addColorStop(0, '#09182968');
      shade.addColorStop(1, '#0a162d00');
      c.fillStyle = shade;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    const mist = c.createLinearGradient(0, this.horizon, 0, this.horizon + this.h * 0.27);
    mist.addColorStop(0, '#80c8ed53');
    mist.addColorStop(1, '#a1d2ec00');
    c.fillStyle = mist;
    c.fillRect(0, 0, this.w, this.h);
    c.restore();
  }
  post(s, dir) {
    const c = this.ctx;
    const rail = bridge(s) > 0.06 || (dir > 0 && lake(s) > 0.47) || (dir < 0 && s < 82);
    const p = this.project(s, dir * 4.12),
      u = p.scale;
    if (p.x < -0.2 * this.w || p.x > 1.2 * this.w) return;
    if (rail && s % 4 === 0) {
      const wood = bridge(s) > 0.06 ? '#e0ebe9' : '#946443';
      c.fillStyle = wood;
      c.fillRect(p.x - 0.058 * u, p.y - 0.9 * u, 0.12 * u, 0.92 * u);
      for (const h of [0.34, 0.79])
        segment(
          c,
          wood,
          Math.max(1, 0.069 * u),
          this.project(s, dir * 4.12, h),
          this.project(s + 4, dir * 4.12, h)
        );
    } else if (!rail && s % 24 === 4) {
      c.fillStyle = '#efefea';
      c.fillRect(p.x - 0.063 * u, p.y - 0.83 * u, 0.126 * u, 0.83 * u);
      c.fillStyle = '#1f3142';
      c.fillRect(p.x - 0.064 * u, p.y - 0.73 * u, 0.13 * u, 0.24 * u);
      c.fillStyle = '#ff9022';
      c.fillRect(p.x - 0.04 * u, p.y - 0.68 * u, 0.08 * u, 0.14 * u);
    }
  }
  landmark(s) {
    const c = this.ctx;
    const isFinish = s === 2400;
    const isTower = [1955, 2030, 2105].includes(s);
    if (isFinish || isTower) {
      const p = this.project(s),
        k = p.scale,
        y = p.y;
      const h = isFinish ? 4.85 : 8.27;
      for (const dir of [-1, 1]) {
        const x = p.x + 4.2 * k * dir;
        c.fillStyle = isFinish ? '#123d48' : '#ebf4f4';
        c.fillRect(x - 0.26 * k, y - h * k, 0.52 * k, h * k);
        if (isTower)
          for (let i = 1; i < 6; i++)
            segment(
              c,
              '#f4f7fb',
              k * 0.029,
              { x, y: y - k * (h - i * 0.52) },
              this.project(s + i * 4, dir * 4, 0.67)
            );
        else {
          c.fillStyle = '#37fad6';
          c.fillRect(x - 0.076 * k, y - h * k, 0.152 * k, h * k);
        }
      }
      c.fillStyle = isFinish ? '#113743' : '#f4f7f9';
      c.fillRect(p.x - 4.45 * k, y - h * k, 8.9 * k, k * (isFinish ? 1.14 : 0.36));
      if (isFinish && k > 5) {
        c.fillStyle = '#f7fcfe';
        c.textAlign = 'center';
        c.font = 'bold ' + 0.72 * k + 'px sans-serif';
        c.fillText('终  点', p.x, y - (h - 0.83) * k);
      }
    }
    const item = marks.find(([at]) => s === at);
    if (!item) return;
    const p = this.project(s, 4.92),
      k = p.scale;
    c.fillStyle = '#b9c5c4';
    c.fillRect(p.x - 0.05 * k, p.y - 1.87 * k, 0.1 * k, 1.89 * k);
    c.fillStyle = '#f2f4ec';
    c.fillRect(p.x - 0.93 * k, p.y - 2.36 * k, 1.86 * k, 0.86 * k);
    c.fillStyle = '#0b6259';
    c.fillRect(p.x - 0.89 * k, p.y - 2.32 * k, 1.78 * k, 0.78 * k);
    c.fillStyle = 'white';
    c.textAlign = 'center';
    c.font = 'bold ' + 0.31 * k + 'px sans-serif';
    c.fillText(item[1], p.x, p.y - 1.82 * k, 1.7 * k);
  }
  flora(s) {
    const c = this.ctx;
    if (!this.vegetation.has(s)) this.vegetation.set(s, piece(s));
    for (const obj of this.vegetation.get(s)) {
      const p = this.project(s, obj.x, obj.y - 0.06);
      if (p.depth < 1 || p.depth > 130) continue;
      const r = obj.rect,
        h = obj.h * p.scale,
        w = (h * r[2]) / r[3];
      if (p.x + w * 0.5 < 0 || p.x - w * 0.5 > this.w || h < 3) continue;
      c.globalAlpha = clamp(1 - (p.depth - 14) * 0.009, 0.03, 1);
      c.drawImage(this.images[obj.kind], ...r, p.x - w * 0.5, p.y - h, w, h);
    }
    c.globalAlpha = 1;
  }
  person(p, atlas, crank, height, lean) {
    const frame = ((Math.floor((crank * 20) / (2 * Math.PI)) % 20) + 20) % 20;
    const w = atlas.width / 5,
      h = atlas.height / 4;
    const c = this.ctx;
    c.save();
    c.translate(p.x, p.y);
    ellipse(c, height * 0.096, -height * 0.016, height * 0.19, height * 0.053, '#06182a66');
    c.rotate(lean);
    c.drawImage(
      atlas,
      (frame % 5) * w,
      Math.floor(frame / 5) * h,
      w,
      h,
      -height * 0.284,
      -height * 0.99,
      height * 0.5,
      height
    );
    c.restore();
  }
  render(ride, view, t) {
    const c = this.ctx,
      s = ride.s,
      w = this.w,
      h = this.h;
    const first = view === 1;
    const sway = this.still ? 0 : ride.sway, bob = this.still ? 0 : ride.bob;
    const pace = ride.speed / maxSpeed;
    const behind = first ? -0.19 : 4.35 + pace * 0.45 + this.narrow * 0.8;
    this.cam = route(s - behind, first ? ride.offset : mix(ride.offset, 0.57, 0.72), first ? 1.41 : 1.5);
    const fov = (first ? 65 : 54) + this.narrow * 10 + pace * 16;
    this.f = (h * 0.5) / Math.tan((fov * Math.PI) / 360);
    const a = route(s + 2).angle + (first ? 0 : 0.034);
    this.sin = Math.sin(a);
    this.cos = Math.cos(a);
    this.horizon = h * (first ? 0.432 : 0.39) + ride.grade * 0.01 * this.f;
    const vw = Math.max(3.22 * h, 1.35 * w);
    const vh = vw / 3;
    const left = clamp(w * 0.5 - vw * (0.53 + a * 0.37), w - vw, 0);
    const top = this.horizon - vh * 0.82;
    c.fillStyle = '#4caddb';
    c.fillRect(0, 0, w, h);
    c.drawImage(this.images.sky, left, top, vw, vh);
    c.fillStyle = lake(s) > 0.38 ? '#66bcd1' : '#498150';
    c.fillRect(0, this.horizon + vh * 0.178, w, h);
    const far = Math.ceil(s) + 134;
    const near = Math.floor(s - behind + 1);
    let previous = this.strip(far);
    const strips = [previous];
    for (let z = far - 1; z >= near; z--) {
      const current = this.strip(z);
      this.drawStrip(previous, current);
      previous = current;
      strips.push(current);
    }
    this.roadTexture(strips, ride);
    const inSight = s >= crossing.firstSight && s < crossing.exit + 8;
    if (inSight && s >= crossing.center - 82) this.crosswalk();
    for (let z = far - 1; z >= near; z--) {
      this.flora(z);
      if (z % 4 === 0) {
        this.post(z, -1);
        this.post(z, 1);
      }
      this.landmark(z);
      if (inSight) this.crossingObjects(z, ride);
      for (const car of ride.cars) {
        if (Math.round(car.s) !== z) continue;
        const p = this.project(car.s, -1.85);
        const img = car.index === 0 ? this.orange : this.blue;
        const width = 2.99 * p.scale,
          height = (width * img.height) / img.width;
        c.drawImage(img, p.x - width * 0.5, p.y - height * 0.87, width, height);
      }
      if (ride.rival && Math.round(ride.rival.s) === z) {
        const p = this.project(ride.rival.s, ride.rival.side);
        this.person(p, this.rival, ride.rival.crank, p.scale * 2.01, bend(ride.rival.s) * 6);
      }
    }
    const bank = bend(s) * ride.speed * 0.37 + ride.lean * 0.095;
    if (first) {
      const width = Math.min(w * (1.21 + 0.25 * this.narrow), h * 1.82),
        height = (width * 9) / 16;
      c.save();
      c.translate(w / 2 + h * 0.009 * sway, h * (0.99 - 0.158 * this.narrow));
      c.rotate(bank * 0.25 - 0.017 * sway);
      c.drawImage(this.bars, -width * 0.5, -height - 0.004 * h * bob, width, height);
      c.restore();
    } else {
      const p = this.project(s, ride.offset);
      this.person(p, this.rider, ride.crank, p.scale * 1.88, bank - 0.024 * sway);
    }
    for (const z of this.vegetation.keys()) if (z < near - 4 || z > far + 4) this.vegetation.delete(z);
  }
}
