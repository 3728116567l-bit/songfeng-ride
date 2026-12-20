import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const vec = (p) => new T.Vector3(...p);
const yAxis = new T.Vector3(0, 1, 0);
const pigment = new Map();
export function paint(color, gloss = 16) {
  if (color?.isMaterial) return color;
  const key = color + ':' + gloss;
  if (!pigment.has(key))
    pigment.set(
      key,
      new T.MeshPhongMaterial({
        color,
        shininess: gloss,
        specular: gloss < 10 ? 0x090b0c : gloss > 48 ? 0x565b66 : 0x222733,
      })
    );
  return pigment.get(key);
}
export function basic(color) {
  const key = 'b' + color;
  if (!pigment.has(key)) pigment.set(key, new T.MeshBasicMaterial({ color }));
  return pigment.get(key);
}
export function mesh(parent, geo, material, position = [0, 0, 0]) {
  const m = new T.Mesh(geo, paint(material));
  m.position.set(...position);
  parent.add(m);
  return m;
}
export function group(parent, position = [0, 0, 0]) {
  const g = new T.Group();
  g.position.set(...position);
  parent.add(g);
  return g;
}
export function ball(parent, position, scale, material, rings = 14) {
  const m = mesh(
    parent,
    new T.SphereGeometry(1, rings, Math.max(7, Math.ceil(rings * 0.65))),
    material,
    position
  );
  m.scale.set(...scale);
  return m;
}
export function box(parent, pos, dims, material) {
  return mesh(parent, new T.BoxGeometry(...dims), material, pos);
}
export function line(parent, start, end, r, material, topR = r, steps = 10) {
  const a = vec(start),
    b = vec(end);
  const m = mesh(parent, new T.CylinderGeometry(topR, r, a.distanceTo(b), steps), material);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(yAxis, b.sub(a).normalize());
  return m;
}
export function tube(parent, points, r, material, steps = 16, radial = 8) {
  const path = new T.CatmullRomCurve3(points.map(vec), false, 'centripetal');
  return mesh(parent, new T.TubeGeometry(path, steps, r, radial, false), material);
}
export function hoop(parent, pos, r, width, material, segments = 40) {
  const m = mesh(parent, new T.TorusGeometry(r, width, 8, segments), material, pos);
  m.rotation.y = Math.PI / 2;
  return m;
}

// A sequence of elliptical sections along a sloping axis, with the first radius across the bike.
export function loft(parent, sections, material, steps = 20) {
  const pos = [],
    uv = [],
    index = [];
  const n = sections.length;
  for (let j = 0; j < n; j++) {
    const [x, y, z, rx, ry] = sections[j];
    const prev = sections[Math.max(0, j - 1)],
      next = sections[Math.min(n - 1, j + 1)];
    const axis = vec(next.slice(0, 3))
      .sub(vec(prev.slice(0, 3)))
      .normalize();
    const back = new T.Vector3().crossVectors(new T.Vector3(1, 0, 0), axis).normalize();
    const right = new T.Vector3().crossVectors(axis, back).normalize();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps - 0.5) * Math.PI * 2;
      const w = rx * Math.sin(a),
        b = (ry ?? rx) * Math.cos(a);
      pos.push(x + right.x * w + back.x * b, y + right.y * w + back.y * b, z + right.z * w + back.z * b);
      uv.push(i / steps, j / (n - 1));
      if (j < n - 1 && i < steps) {
        const k = j * (steps + 1) + i;
        index.push(k, k + 1, k + steps + 1, k + 1, k + steps + 2, k + steps + 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return mesh(parent, geo, material);
}

export function canvasMap(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Bake static parts into shared vertex-colour batches. Moving joints keep their own local transforms.
const batchMaterial = new Map();
export function bake(root, cast = true) {
  root.updateWorldMatrix(true, true);
  const inv = new T.Matrix4().copy(root.matrixWorld).invert();
  const parts = new Map(),
    keep = [];
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const mat = obj.material;
    const transform = new T.Matrix4().multiplyMatrices(inv, obj.matrixWorld);
    if (mat.map || mat.transparent || mat.isShaderMaterial) {
      const m = new T.Mesh(obj.geometry, mat);
      transform.decompose(m.position, m.quaternion, m.scale);
      keep.push(m);
      return;
    }
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    g.applyMatrix4(transform);
    if (g.attributes.uv) g.deleteAttribute('uv');
    const color = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let j = 0; j < color.count; j++) color.setXYZ(j, mat.color.r, mat.color.g, mat.color.b);
    g.setAttribute('color', color);
    const kind = mat.isMeshBasicMaterial
      ? 'unlit'
      : mat.shininess > 46
        ? 'metal'
        : mat.shininess <= 10
          ? 'cloth'
          : 'satin';
    if (!parts.has(kind)) parts.set(kind, []);
    parts.get(kind).push(g);
  });
  root.clear();
  for (const [kind, geos] of parts) {
    if (!batchMaterial.has(kind))
      batchMaterial.set(
        kind,
        kind === 'unlit'
          ? new T.MeshBasicMaterial({ vertexColors: true })
          : new T.MeshPhongMaterial({
              vertexColors: true,
              shininess: kind === 'metal' ? 64 : kind === 'cloth' ? 8 : 18,
              specular: kind === 'metal' ? 0x565e67 : kind === 'cloth' ? 0x080a0c : 0x1d2231,
            })
      );
    const merged = mergeGeometries(geos);
    const obj = new T.Mesh(merged, batchMaterial.get(kind));
    obj.castShadow = cast && kind !== 'unlit';
    root.add(obj);
    for (const g of geos) g.dispose();
  }
  for (const obj of keep) {
    obj.castShadow = cast && !obj.material.transparent;
    root.add(obj);
  }
  return root;
}

export function glowTexture() {
  return canvasMap(128, 128, (ctx) => {
    const c = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    c.addColorStop(0, '#fff');
    c.addColorStop(0.18, 'rgba(255,255,255,.72)');
    c.addColorStop(0.48, 'rgba(255,255,255,.22)');
    c.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 128, 128);
  });
}
export function glow(parent, map, point, color, size, opacity = 0.6) {
  const obj = new T.Sprite(
    new T.SpriteMaterial({
      map,
      color,
      opacity,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    })
  );
  obj.position.set(...point);
  obj.scale.set(size, size, 1);
  parent.add(obj);
  return obj;
}
