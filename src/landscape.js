import * as T from 'three';
import {
  route,
  terrain,
  bridge,
  lake,
  clearing,
  groundHeight,
  randomSequence,
  mix,
  clamp,
  smooth,
  range,
} from './route.js';
import { crossing, signs } from './crossing.js';
import { treeRects, bushRects } from './textures.js';

export const span = 48;
const offsets = [4.02, 4.35, 4.9, 5.45, 6, 6.6, 7.2, 7.9, 8.6, 9.3, 10, 10.8, 12, 13, 16, 20, 26, 33, 43, 56];
const rockTemplate = new T.IcosahedronGeometry(1, 1).attributes.position;
const dLight = new T.Vector3(-0.63, 0.86, -0.39).normalize();
const hash = (x, y, z) => Math.sin(x * 7.973 + y * 13.11 + z * 67.17);
class Surface {
  constructor() {
    this.xyz = [];
    this.uv = [];
    this.tint = [];
    this.indices = [];
  }
  vertex(x, y, z, u, v, r, g, b) {
    this.xyz.push(x, y, z);
    this.uv.push(u, v);
    this.tint.push(r, g, b);
  }
  row(a, n) {
    this.indices.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
  }
  build(material, parent) {
    if (this.xyz.length === 0) return null;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('tint', new T.Float32BufferAttribute(this.tint, 3));
    if (this.indices.length) geo.setIndex(this.indices);
    geo.computeBoundingSphere();
    const mesh = new T.Mesh(geo, material);
    parent.add(mesh);
    return mesh;
  }
}

// Bake soft ground contact into the verge instead of adding a shadow draw per tree.
function shadeGround(meadow, s, x, radius) {
  const { uv, tint } = meadow.geometry.attributes;
  const row = (s - uv.getY(0)) / 0.75;
  const first = Math.max(0, Math.floor(row - radius / 0.75)) * offsets.length;
  const end = Math.min(uv.count, Math.ceil(row + radius / 0.75) * offsets.length);
  for (let i = first; i < end; i++) {
    const distance2 = (uv.getX(i) - x) ** 2 + (uv.getY(i) - s) ** 2;
    const shade = 1 - 0.61 * (1 - smooth(0, radius ** 2, distance2));
    tint.setX(i, Math.min(tint.getX(i), shade));
  }
}

function strip(parent, mat, start, side, kind) {
  const surface = new Surface();
  const cross = kind === 'road' ? [-4.18, 0, 4.18] : kind === 'water' ? [4.13, 9, 24, 50, 92, 170] : offsets;
  const step = kind === 'water' ? 4 : 0.75;
  const count = span / step;
  for (let i = 0; i <= count; i++) {
    const s = start + i * step;
    const clear = Math.max(clearing(s), lake(s) * 0.8);
    for (let j = 0; j < cross.length; j++) {
      const x = side * cross[j];
      let h = kind === 'road' ? 0 : groundHeight(s, x);
      if (kind === 'water') h = 0;
      const pos = route(s, x, h);
      if (kind === 'water') {
        pos.y = route(s < 1200 ? 710 : 1980).y - 2.5;
        if (Math.abs(x) > 8) {
          const straight = route(s, side * 8);
          pos.x = straight.x + side * (Math.abs(x) - 8);
          pos.z = straight.z;
        }
      }
      const shade = 1 - 0.08 * Math.sin(s * 0.17 + x * 1.07);
      surface.vertex(pos.x, pos.y, pos.z, x, s, shade, clear, bridge(s));
      if (i < count && j < cross.length - 1) surface.row(i * cross.length + j, cross.length);
    }
  }
  const m = surface.build(mat[kind], parent);
  if (kind === 'road') {
    m.geometry.computeVertexNormals();
    const shade = new T.Mesh(m.geometry, mat.shadow);
    shade.receiveShadow = true;
    shade.renderOrder = 2;
    parent.add(shade);
  }
  return m;
}

function plant(surface, pos, angle, h, rect, color, isTree = false, tilt = 0, widthScale = 1) {
  const [x, y, w, height] = rect;
  const u = x / 1536,
    u2 = (x + w) / 1536,
    v = 1 - (y + height) / 1024,
    v2 = 1 - y / 1024;
  const width = ((h * w) / height) * 0.5 * widthScale;
  const dx = Math.cos(angle) * width,
    dz = Math.sin(angle) * width;
  const i = surface.xyz.length / 3;
  const low = isTree ? 0.69 : 0.52;
  const [r, g, b] = color;
  surface.vertex(pos.x - dx, pos.y, pos.z - dz, u, v, r * low, g * low, b * low);
  surface.vertex(pos.x + dx, pos.y, pos.z + dz, u2, v, r * low, g * low, b * low);
  surface.vertex(pos.x - dx + tilt, pos.y + h, pos.z - dz, u, v2, r, g, b);
  surface.vertex(pos.x + dx + tilt, pos.y + h, pos.z + dz, u2, v2, r, g, b);
  surface.row(i, 2);
}
function forest(surfaces, meadow, s, x, h, variant, rand) {
  // Leave a sight line under the boughs for each roadside sign.
  if (x > 0 && x < 12 && signs.some((sign) => s > sign.s - 18 && s < sign.s + 4)) x += 4.8;
  const p = terrain(s, x);
  p.y -= h * 0.052;
  shadeGround(meadow, s, x, h * 0.095);
  const angle = p.angle + Math.sign(x) * (0.27 + rand() * 0.57) + 0.08 * Math.sin(s);
  const warm = rand();
  const light = 0.8 + rand() * 0.37;
  const color = [light * (0.78 + 0.28 * warm), light * (1.04 - 0.05 * warm), light * (1.19 - 0.22 * warm)];
  const tilt = (rand() - 0.5) * h * 0.085;
  const wide = 0.8 + rand() * 0.28;
  plant(surfaces.trees, p, angle, h, treeRects[variant], color, true, tilt, wide);
  if (Math.abs(x) < 11 && variant !== 1) {
    plant(surfaces.trees, p, angle + 1.41, h * 0.98, treeRects[variant], color, true, tilt, wide * 0.87);
  }
}

function boulder(batch, p, size, rand) {
  const height = size * (0.41 + rand() * 0.7),
    width = size * (0.65 + rand() * 0.85);
  const a = rand() * Math.PI * 2;
  const points = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const axis = new T.Vector3(),
    other = new T.Vector3();
  const hue = rand();
  for (let i = 0; i < rockTemplate.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const v = points[j].fromBufferAttribute(rockTemplate, i + j);
      const scale = 1 + 0.17 * hash(v.x, v.y, v.z + a);
      v.multiplyScalar(scale);
      const x = v.x,
        z = v.z;
      v.set(
        (x * Math.cos(a) + z * Math.sin(a)) * width,
        v.y * height,
        (z * Math.cos(a) - x * Math.sin(a)) * size
      );
    }
    axis.subVectors(points[1], points[0]);
    other.subVectors(points[2], points[0]);
    axis.cross(other).normalize();
    const value = 0.23 + 0.56 * clamp(axis.dot(dLight), 0, 1) + 0.1 * hue;
    const moss = clamp((axis.y - 0.46) * 1.4, 0, 1) * hue;
    const r = value * (0.83 - 0.2 * moss),
      g = value * (0.91 + 0.13 * moss),
      b = value * (0.99 - 0.45 * moss);
    for (const v of points) batch.vertex(v.x + p.x, p.y + v.y, p.z + v.z, 0, 0, r, g, b);
  }
}

function wildflowers(surface, s, x, type, h, rand) {
  const p = terrain(s, x);
  p.y -= 0.02;
  const sun = rand() * 0.48 + 0.57;
  const shade = rand() * 0.3;
  const tint = [sun * (0.94 - shade), sun * 0.94, sun * (0.71 + shade)];
  const a = p.angle + Math.sign(x) * rand() * 0.72;
  plant(surface, p, a, h, bushRects[type], tint, false, (rand() - 0.5) * h * 0.34, 1 + rand() * 0.31);
  if (h > 0.74) plant(surface, p, a + 1.45, h * 0.94, bushRects[type], tint, false, 0, 1.12);
}

function grass(surface, s, x, rand) {
  const p = terrain(s, x);
  const h = 0.065 + 0.22 * rand() ** 1.7;
  const sun = clamp(0.66 + 0.24 * Math.sin(s * 0.4 + x * 0.67) + 0.29 * rand(), 0.25, 1);
  const color = rand();
  const w = 0.009 + rand() * 0.016;
  for (let i = -1; i <= 1; i++) {
    const dx = rand() * 0.14 - 0.07,
      dz = rand() * 0.12 - 0.06;
    const a = p.x + dx,
      b = p.y - 0.03,
      c = p.z + dz;
    surface.vertex(a - w, b, c - 0.02, 0, 0, 0.09, 0.25, 0.12);
    surface.vertex(a + w, b, c + 0.02, 0, 0, 0.12, 0.29, 0.14);
    surface.vertex(
      a + i * 0.12,
      b + h * (0.62 + rand() * 0.66),
      c + dx,
      0,
      0,
      (0.42 + 0.36 * color) * sun,
      (0.69 + 0.19 * color) * sun,
      0.16 + 0.11 * sun
    );
  }
}

// Bake scattered needles and leaves into one road-space mesh per strip.
function roadLitter(surface, start) {
  const rand = randomSequence((start + 387) * 3191);
  for (let i = 0; i < 48; i++) {
    const s = start + rand() * span;
    if (bridge(s) > 0.05 || s > 2380) continue;
    const side = rand() < 0.5 ? -1 : 1;
    const x = side * (3.99 - 3.66 * rand() ** 3);
    const count = 2 + Math.floor(rand() * 9);
    for (let j = 0; j < count; j++) {
      const u = clamp(x + (rand() - 0.5) * 0.94, -4.1, 4.1);
      const v = s + (rand() - 0.5) * 1.42;
      const angle = rand() * Math.PI;
      const length = 0.028 + rand() * 0.062;
      const width = length * (rand() < 0.63 ? 0.072 : 0.32);
      const hue = rand();
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const index = surface.xyz.length / 3;
      for (const [along, across] of [[-length, 0], [0, width], [0, -width], [length, 0]]) {
        const a = u + dx * along - dy * across;
        const b = v + dy * along + dx * across;
        const p = route(b, a, 0.005);
        const value = across < 0 ? 0.7 : 1;
        surface.vertex(p.x, p.y, p.z, a, b, (0.43 + hue * 0.46) * value, (0.26 + hue * 0.32) * value, 0.13);
      }
      surface.row(index, 2);
    }
  }
}

export function buildChunk(start, mat, quality = 1) {
  const parent = new T.Group();
  const rand = randomSequence((start + 240) * 79341 + 737);
  const surfaces = {
    trees: new Surface(),
    plants: new Surface(),
    detail: new Surface(),
    rock: new Surface(),
    litter: new Surface(),
  };
  strip(parent, mat, start, 1, 'road');
  roadLitter(surfaces.litter, start);
  const verges = {};
  for (const dir of [-1, 1]) {
    const meadow = strip(parent, mat, start, dir, 'meadow');
    verges[dir] = meadow;
    if (
      (dir > 0 && ((start > 432 && start < 1104) || (start > 1550 && start < 2360))) ||
      (dir < 0 && start >= 1776 && start < 2240)
    )
      strip(parent, mat, start, dir, 'water');
    for (let i = 0; i < 109; i++) {
      const s = start + rand() * span;
      let w = 5.6 + Math.pow(rand(), 1.15) * 41;
      const variant = Math.floor(rand() * 3);
      const open = clearing(s);
      if (bridge(s) > 0.06 || (dir > 0 && lake(s) > 0.48)) continue;
      if (dir < 0 && range(1290, 1420, 1530, 1650, s) > 0.55) continue;
      if (s < 77 && s > -5 && w < 13 && Math.abs(s - 30) < 28) continue;
      if (s > 2295 && s < 2425 && w < 11) continue;
      if (w < 10 && Math.abs(s - crossing.center) < 6) continue;
      if (rand() < open * 0.74) continue;
      if (w < 8 && variant === 2) w += 1.55;
      const height = (14 + rand() * 19) * (1 - 0.26 * open);
      forest(surfaces, meadow, s, dir * w, height, variant, rand);
    }
    for (let i = 0; i < 41; i++) {
      const s = start + rand() * span;
      if (bridge(s) > 0.05 || (dir > 0 && lake(s) > 0.75)) continue;
      const w = 5.53 + rand() ** 1.3 * 18;
      const size = Math.min(
        (w - 4.7) * 0.51,
        (0.32 + rand() ** 2 * 2.55) * (1 + range(920, 1000, 1400, 1480, s))
      );
      const p = terrain(s, dir * w);
      p.y -= size * 0.32;
      shadeGround(meadow, s, dir * w, 1.65 * size);
      boulder(surfaces.rock, p, size, rand);
    }
    for (let i = 0; i < 335 * quality; i++) {
      const s = start + rand() * span;
      if (bridge(s) > 0.12) continue;
      const w = 4.41 + rand() ** 1.48 * 10;
      if (w < 6 && Math.abs(s - crossing.center) < 3) continue;
      if (Math.sin(s * 0.53 + dir * w) + 0.48 * Math.cos(s * 0.21) < -0.6) continue;
      if (dir > 0 && lake(s) > 0.57 && w > 6.4) continue;
      const type =
        rand() < 0.46
          ? rand() < 0.5
            ? 0
            : 4
          : rand() < 0.32
            ? rand() < 0.5
              ? 2
              : 5
            : rand() < 0.45
              ? 1
              : 3;
      const h = Math.min((w - 3.9) * 0.55, 0.26 + rand() ** 2 * (type === 3 ? 1.2 : 0.54));
      wildflowers(surfaces.plants, s, dir * w, type, h, rand);
    }
    for (let i = 0; i < 1570 * quality; i++) {
      const s = start + rand() * span;
      if (bridge(s) > 0.03) continue;
      grass(surfaces.detail, s, dir * (4.13 + rand() ** 1.65 * 3.6), rand);
    }
  }
  const curated = [
    [1, -6.1, 18, 0],
    [5.5, 6.5, 22, 0],
    [8.8, -7.8, 23, 1],
    [13, 8, 24, 1],
    [17.5, -7.1, 21, 2],
    [23, 9.6, 20, 2],
    [27, -10.5, 25, 1],
    [34, 6.6, 18, 0],
    [39, -9, 22, 0],
    [44, 11.2, 24, 1],
    [52, -7, 18, 1],
    [56, 7.1, 21, 0],
    [72, -6.8, 17, 0],
  ];
  for (const [s, x, h, k] of curated) {
    if (s >= start && s < start + span) forest(surfaces, verges[Math.sign(x)], s, x, h, k, rand);
  }
  for (const [name, surface] of Object.entries(surfaces)) surface.build(mat[name], parent);
  return parent;
}

export function disposeChunk(chunk) {
  const geos = new Set();
  chunk.traverse((obj) => {
    if (obj.geometry) geos.add(obj.geometry);
  });
  for (const g of geos) g.dispose();
  chunk.removeFromParent();
}
