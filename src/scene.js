import * as T from 'three';
import { route, bend, clamp, mix, clearing, lake, randomSequence } from './route.js';
import { materials } from './textures.js';
import { buildChunk, disposeChunk, span } from './landscape.js';
import { roadside, place, vehicle } from './props.js';
import { cyclist, cockpit } from './cyclist.js';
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
    size: 0.081,
    color: 0xfff1a2,
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.83,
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
    this.world = new T.Scene();
    this.world.background = new T.Color(0x9ed8ed);
    this.world.fog = new T.FogExp2(0x95cde6, 0.009);
    this.mat = materials(images);
    this.world.add(this.mat.skyDome);
    this.camera = new T.PerspectiveCamera(50, 1, 0.055, 267);
    this.world.add(this.camera);
    this.sun = new T.DirectionalLight(0xffe0b3, 2.26);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -6.9, right: 6.9, top: 7, bottom: -7, near: 0.1, far: 62 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.00027;
    this.sun.shadow.normalBias = 0.011;
    this.world.add(this.sun, this.sun.target, new T.HemisphereLight(0xfffaff, 0xa9c1dd, 1.9));
    const rim = new T.DirectionalLight(0xafffff, 1.01);
    rim.position.set(3, 2, -4);
    this.world.add(rim);
    this.glow = glowTexture();
    this.player = cyclist(this.glow);
    this.rival = cyclist(this.glow, true);
    this.cars = [vehicle(0, this.glow), vehicle(1, this.glow)];
    this.pollen = pollen(this.glow);
    this.world.add(this.player.root, this.rival.root, ...this.cars, this.pollen);
    this.handsScene = new T.Scene();
    this.handsCamera = new T.PerspectiveCamera(55, 1, 0.018, 4);
    this.bar = cockpit();
    const smallSun = new T.DirectionalLight(0xffebca, 2.35);
    smallSun.position.set(-2.4, 3, 0.45);
    this.handsScene.add(this.bar, smallSun, new T.HemisphereLight(0xfffaff, 0x9bb1db, 1.91));
    this.blocks = new Map();
    this.lastBlock = null;
    this.sight = this.coarse ? 130 : 175;
    this.mat.uniforms.uSight.value = this.sight;
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight;
    this.aspect = w / h;
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio || 1, this.coarse ? 1.45 : 1.5, Math.sqrt(3100000 / (w * h))) * this.scale
    );
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.aspect;
    this.handsCamera.aspect = this.aspect;
    this.handsCamera.fov = Math.max(58, (2 * Math.atan(0.74 / this.aspect) * 180) / Math.PI);
    this.handsCamera.zoom=.72;this.handsCamera.setViewOffset(1000*this.aspect,1000,0,-(this.aspect<1?74:innerHeight<480?83:108),1000*this.aspect,1000);
    this.camera.updateProjectionMatrix();
  }
  chunks(s) {
    const block = Math.floor(s / span);
    if (this.lastBlock === block) return;
    this.lastBlock = block;
    const low = Math.max(-1, block - 1),
      high = Math.min(52, block + Math.ceil(this.sight / span) + 1);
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
    const motion = clamp(speed / 16, 0, 1);
    const bank = clamp(-bend(s) * speed * 0.51, -0.21, 0.21) - ride.lean * 0.095;
    const here = route(s, offset);
    const gentle = motion * Math.sin(crank * 2);
    const narrow = clamp((1.21 - this.aspect) * 1.72, 0, 1);
    const behind = first
      ? -0.19
      : 4.73 + narrow * 0.93 + (this.aspect < 1 && this.canvas.clientHeight < 620 ? 0.34 : 0);
    const cameraSide = first ? offset : mix(offset, 0.43, 0.81 - 0.23 * narrow) + narrow * 0.28;
    const p = route(s - behind, cameraSide, first ? 1.54 : 1.64 + narrow * 0.15);
    const heading = route(s + (first ? 3.8 : 1.2)).angle;
    const pitch = Math.atan((route(s + 6).y - route(s - 3).y) / 9);
    this.camera.position.set(p.x, p.y + 0.007 * gentle, p.z);
    const yaw =
      (first ? heading : mix(p.angle, heading, 0.73)) + (first ? ride.lean * 0.022 : 0.039 - narrow * 0.023);
    this.camera.rotation.set(
      pitch - (first ? 0.08 : 0.108 + narrow * 0.026) + 0.0015 * gentle,
      -yaw,
      bank * (first ? 0.25 : 0.081),
      'YXZ'
    );
    this.camera.fov = (first ? 60 : 50) + narrow * (first ? 13 : 10) + clamp((speed - 21) / 18, 0, 1) * 3.8;
    this.camera.updateProjectionMatrix();
    this.sun.position.set(here.x - 12, here.y + 17, here.z + 6);
    this.sun.target.position.set(here.x, here.y + 0.56, here.z - 1.8);
    this.player.root.visible = !first;
    if (!first) {
      place(this.player.root, s, offset, 0.008);
      this.player.pose(crank, ride.distance, speed, bank, seconds);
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
      here.z + (ride.distance % 12) * 0.5
    );
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uMist.value = 1.31 - 0.37 * clearing(s) - 0.53 * lake(s);
    this.renderer.clear();
    this.renderer.render(this.world, this.camera);
    if (first) {
      this.bar.userData.updateScreen(ride);
      this.renderer.clearDepth();
      const scale = Math.tan((this.handsCamera.fov * Math.PI) / 360);
      this.bar.position.set(
        Math.sin(crank) * 0.009 * motion,
        -scale * (0.065 + narrow * 0.1) - 0.003 * gentle,
        0
      );
      this.bar.rotation.z = bank * 0.41 + Math.sin(crank) * 0.008 * motion;
      this.handsCamera.position.y = 0.005;
      this.renderer.render(this.handsScene, this.handsCamera);
    }
  }
}
