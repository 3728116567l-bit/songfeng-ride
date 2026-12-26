import * as T from 'three';
import { length, route, bend, clamp, mix, smooth, clearing, lake, randomSequence } from './route.js';
import { maxSpeed } from './ride.js';
import { createCrossing } from './crossing-scene.js';
import { createLens } from './lens.js';
import { materials } from './textures.js';
import { buildChunk, disposeChunk, span } from './landscape.js';
import { roadside, place, vehicle } from './props.js';
import { cyclist } from './cyclist.js';
import { cockpit } from './cockpit.js';
import { glowTexture } from './shapes.js';

function pollen(sprite) {
  const rand = randomSequence(346);
  const count = 195;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    data[i * 3] = (rand() - 0.5) * 52;
    data[i * 3 + 1] = rand() * 9 - 1;
    data[i * 3 + 2] = rand() * 54 - 52;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(data, 3));
  const material = new T.PointsMaterial({
    map: sprite,
    size: 0.037,
    color: 0xfff1a2,
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.45,
  });
  const dust = new T.Points(g, material);
  dust.frustumCulled = false;
  return dust;
}

export class Scene {
  constructor(canvas, images, options = {}) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
      ...options,
    });
    const renderer = this.renderer;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.autoClear = false;
    renderer.outputColorSpace = T.SRGBColorSpace;
    this.scale = 1;
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.filtered = {};
    this.world = new T.Scene();
    this.world.background = new T.Color(0x9ed8ed);
    this.world.fog = new T.FogExp2(0x99c5e2, 0.012);
    this.mat = materials(images);
    this.updateCrossing = createCrossing(this.world, this.mat.uniforms);
    this.world.add(this.mat.skyDome);
    this.camera = new T.PerspectiveCamera(50, 1, 0.055, 267);
    this.world.add(this.camera);
    this.lens = this.coarse ? null : createLens(this.camera);
    this.sun = new T.DirectionalLight(0xffe1ac, 2.45);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -6.9, right: 6.9, top: 7, bottom: -7, near: 0.1, far: 62 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.00027;
    this.sun.shadow.normalBias = 0.011;
    this.world.add(this.sun, this.sun.target, new T.HemisphereLight(0xe8f3ff, 0xaca691, 1.85));
    const rim = new T.DirectionalLight(0xd8ebff, 0.85);
    rim.position.set(2.5, 2, 4);
    this.world.add(rim);
    this.glow = glowTexture();
    this.player = cyclist(this.glow);
    this.rival = cyclist(this.glow, true);
    this.cars = [vehicle(0, this.glow)];
    this.pollen = pollen(this.glow);
    this.world.add(this.player.root, this.rival.root, ...this.cars, this.pollen);
    this.handsScene = new T.Scene();
    this.handsCamera = new T.PerspectiveCamera(55, 1, 0.018, 4);
    this.bar = cockpit();
    this.gripLight = new T.DirectionalLight(0xffdfae, 2.35);
    this.gripLight.position.set(-2.4, 3, -0.7);
    const bounce = new T.DirectionalLight(0xd7eaff, 0.84);
    bounce.position.set(2.8, 1.8, 1.1);
    this.handsScene.add(this.bar, this.gripLight, bounce, new T.HemisphereLight(0xeff6ff, 0xa8a391, 1.6));
    this.blocks = new Map();
    this.lastBlock = null;
    this.sight = this.coarse ? 130 : 175;
    this.mat.uniforms.uSight.value = this.sight;
    this.resize();
  }
  reduceQuality() {
    this.lens?.dispose();
    this.lens = null;
    this.renderer.shadowMap.autoUpdate = false;
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight;
    this.aspect = w / h;
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio || 1, this.coarse ? 1.45 : 1.5, Math.sqrt(1950000 / (w * h))) * this.scale
    );
    this.renderer.setSize(w, h, false);
    this.lens?.resize(this.canvas.width, this.canvas.height);
    this.camera.aspect = this.aspect;
    this.handsCamera.aspect = this.aspect;
    this.handsCamera.fov = Math.max(58, (2 * Math.atan(0.74 / this.aspect) * 180) / Math.PI);
    this.handsCamera.zoom = 0.72;
    const shift = this.aspect < 1 ? 74 : h < 480 ? 83 : 108;
    this.handsCamera.setViewOffset(1000 * this.aspect, 1000, 0, -shift, 1000 * this.aspect, 1000);
    this.camera.updateProjectionMatrix();
  }
  chunks(s) {
    this.position = s;
    const block = Math.floor(s / span);
    const offset = s - block * span;
    if (this.lastBlock === block + 1 && offset >= 22) return;
    this.loadBlock(block);
    if (offset < 26 || this.pending || block >= Math.floor(length / span)) return;
    this.pending = true;
    const warm = () => {
      this.pending = false;
      if (this.lastBlock === block && this.position - block * span >= 22) this.loadBlock(block + 1);
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 780 });
    else setTimeout(warm, 14);
  }
  loadBlock(block) {
    if (this.lastBlock === block) return;
    this.lastBlock = block;
    const low = Math.max(-1, block - 1),
      high = Math.min(Math.floor(length / span) + 5, block + Math.ceil(this.sight / span) + 1);
    for (const [id, obj] of this.blocks) {
      if (id < low || id > high) {
        disposeChunk(obj);
        this.blocks.delete(id);
      }
    }
    for (let id = low; id <= high; id++) {
      if (this.blocks.has(id)) continue;
      const start = id * span;
      const land = buildChunk(start, this.mat, this.coarse ? 0.67 : 1);
      land.add(roadside(start, span));
      this.world.add(land);
      this.blocks.set(id, land);
    }
  }
  screenPoint(s, side, height) {
    const p = route(s, side, height);
    const screen = new T.Vector3(p.x, p.y, p.z).project(this.camera);
    if (screen.z > 1 || screen.z < 0) return null;
    return {
      x: ((screen.x + 1) * this.canvas.clientWidth) / 2,
      y: ((1 - screen.y) * this.canvas.clientHeight) / 2,
    };
  }
  render(ride, view, t = 0) {
    const first = view === 1;
    const { s, speed, offset, seconds, crank } = ride;
    this.chunks(s);
    this.updateCrossing(ride);
    const cut = ride !== this.lastRide || view !== this.lastView || seconds < this.lastTime;
    if (cut) this.filtered = {};
    const step = cut ? 0 : clamp(seconds - this.lastTime, 0, 0.25);
    this.lastRide = ride;
    this.lastView = view;
    this.lastTime = seconds;
    const damp = (name, value, tau) => {
      const prev = this.filtered[name] ?? value;
      return (this.filtered[name] = mix(prev, value, -Math.expm1(-step / tau)));
    };
    if (!this.renderer.shadowMap.autoUpdate && (cut || seconds - (this.shadowTime || 0) >= 0.03)) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowTime = seconds;
    }

    const narrow = clamp((1.21 - this.aspect) * 1.72, 0, 1);
    const pace = this.still ? 0.33 : damp('pace', speed / maxSpeed, 0.42);
    const sway = this.still ? 0 : ride.sway;
    const bob = this.still ? 0 : ride.bob;
    const bank = damp('bank', clamp(-bend(s) * speed * 0.51 - ride.lean * 0.095, -0.23, 0.23), 0.1);
    const here = route(s, offset);
    const behind = first ? -0.21 : 4.12 + 0.5 * pace + 0.59 * narrow;
    const cameraSide = first ? offset : mix(offset, 0.64, 0.73 - 0.36 * narrow);
    const p = route(s - behind, cameraSide, first ? 1.41 : 1.46 + narrow * 0.1);
    const heading = route(s + (first ? 3.8 : 1.2)).angle;
    const pitch = Math.atan((route(s + 6).y - route(s - 3).y) / 9);
    const yaw = first ? heading + ride.lean * 0.022 : mix(p.angle, heading, 0.73) + 0.06 - narrow * 0.025;
    this.camera.position.set(p.x, p.y + 0.005 * bob, p.z);
    this.camera.rotation.set(
      damp('pitch', pitch * (0.88 - 0.26 * smooth(0.02, 0.11, Math.abs(pitch))), 0.18) - (first ? 0.105 : 0.099 + narrow * 0.021),
      -damp('yaw', yaw, 0.06),
      this.still ? 0 : bank * (first ? 0.19 : 0.065) + sway * (first ? 0.0048 : 0.0014),
      'YXZ'
    );
    this.camera.fov = (first ? 65 : 54) + narrow * (first ? 12 : 10) + pace * (first ? 17 : 16);
    this.camera.updateProjectionMatrix();
    const light = damp('sun', this.mat.sunlight(s, offset, Math.max(clearing(s), lake(s))), 0.17);
    this.sun.position.set(here.x - 13, here.y + 17, here.z - 10);
    this.sun.target.position.set(here.x, here.y + 0.56, here.z - 1.8);
    this.sun.intensity = 0.64 + 2.65 * light;
    this.gripLight.intensity = 0.55 + 2.8 * light;
    this.mat.shadow.opacity = 0.2 + 0.35 * light;
    this.player.root.visible = !first;
    if (!first) {
      place(this.player.root, s, offset, 0.008);
      this.player.pose(crank, ride.distance, speed, bank, seconds, ride.rpm, ride.grade, sway);
    }
    this.rival.root.visible = Boolean(ride.rival);
    if (ride.rival) {
      const other = ride.rival;
      place(this.rival.root, other.s, other.side, 0.009);
      this.rival.pose(other.crank, other.s, other.speed, -bend(other.s) * 8, seconds);
    }
    for (const car of this.cars) car.visible = false;
    for (const info of ride.cars) {
      const car = this.cars[info.index];
      car.visible = true;
      place(car, info.s, -1.83, 0.014);
    }
    this.pollen.position.set(
      here.x + Math.sin(t * 0.28),
      here.y + 1.3 + 0.45 * Math.sin(t * 0.65),
      here.z + Math.cos(t * 0.49)
    );
    this.mat.uniforms.uBike.value.set(offset, s);
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uMist.value = 1.31 - 0.37 * clearing(s) - 0.53 * lake(s);
    if (this.lens) {
      this.lens.render(this.renderer, this.world, this.still ? 0 : smooth(25, maxSpeed, speed));
    } else {
      this.renderer.clear();
      this.renderer.render(this.world, this.camera);
    }
    if (first) {
      this.bar.userData.update(ride, damp('brake', ride.braking ? 1 : 0, 0.08));
      this.renderer.clearDepth();
      const scale = Math.tan((this.handsCamera.fov * Math.PI) / 360);
      this.bar.position.set(0.0067 * sway, -scale * (0.041 + narrow * 0.1) - 0.003 * bob, 0);
      this.bar.rotation.z = bank * 0.36 + 0.017 * sway;
      this.bar.rotation.y = damp('steer', bend(s) * 1.4 + ride.steer * 0.035, 0.13);
      this.handsCamera.position.y = 0.005;
      this.renderer.render(this.handsScene, this.handsCamera);
    }
  }
}
