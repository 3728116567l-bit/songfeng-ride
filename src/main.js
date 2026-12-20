import { loadLandscape } from './textures.js';
import { Scene } from './scene.js';
import { CanvasScene } from './canvas-scene.js';
import { Ride } from './ride.js';
import { Hud, el } from './hud.js';
import { Panels } from './panels.js';
import { RideAudio } from './audio.js';
import { clamp } from './route.js';
import { icon } from './icons.js';

const keys = {
  ArrowUp: 'plus',
  KeyW: 'plus',
  ArrowDown: 'minus',
  KeyS: 'minus',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};
const buttons = { plus: 'accelerate', minus: 'brake' };

function tuneScene(scene) {
  if (!scene || scene.roadTuned) return;
  scene.roadTuned = true;
  const webgl = !!scene.renderer && !!scene.world;
  // Limit supersampling on high-density screens, leaving the original materials and geometry intact.
  const w = scene.canvas.clientWidth || innerWidth,
    h = scene.canvas.clientHeight || innerHeight;
  const nativePixels = w * h * Math.min(devicePixelRatio || 1, 1.5) ** 2;
  if (webgl) {
    scene.scale = Math.min(1, Math.sqrt(1950000 / Math.min(3100000, nativePixels)));
    scene.resize();
  }
  if (!webgl) return;
  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let state = {},
    lastRide = null,
    lastView = 0,
    step = 0,
    phase = 0,
    roll = 0,
    view = 3,
    track = 0;
  const filter = (key, x, tau) => {
    const prev = state[key];
    return (state[key] = prev === undefined ? x : prev + (x - prev) * -Math.expm1(-step / tau));
  };
  const draw = scene.renderer.render.bind(scene.renderer);
  const focus = scene.render.bind(scene);
  scene.renderer.render = function (world, cam) {
    if (world === scene.world && cam === scene.camera) {
      const first = view === 1,
        r = cam.rotation;
      const sway = still ? 0 : roll,
        tilt = first ? 0.08 : 0.108 + clamp((1.21 - scene.aspect) * 1.72, 0, 1) * 0.026;
      const pitch = (r.x + tilt - 0.0015 * track * Math.sin(phase * 2)) * (first ? 0.83 : 0.87) - tilt;
      r.set(
        filter('pitch', pitch, 0.13),
        filter('yaw', r.y, 0.064),
        filter('bank', r.z * 0.84, 0.15) + sway * (first ? 0.0016 : 0.00055),
        'YXZ',
      );
      cam.position.y -= 0.007 * track * Math.sin(phase * 2);
      if (!still) cam.position.y += 0.0026 * track * Math.sin(2 * phase - 0.35);
      cam.fov = filter('lens', cam.fov, 0.32);
      cam.updateProjectionMatrix();
    } else if (world === scene.handsScene && scene.bar) {
      scene.bar.position.x = still ? 0 : 0.0042 * roll;
      scene.bar.rotation.z =
        filter('bar', scene.bar.rotation.z - 0.008 * track * Math.sin(phase), 0.105) +
        (still ? 0 : 0.0036 * roll);
      scene.bar.position.y +=
        0.003 * track * Math.sin(2 * phase) - (still ? 0 : 0.0017 * track * Math.sin(phase * 2 - 0.28));
    }
    return draw(world, cam);
  };
  const pose = scene.player.pose.bind(scene.player);
  scene.player.pose = function (phase, distance, speed, bank, sec) {
    pose(phase, distance, speed, filter('bike', bank, 0.087), sec);
  };
  // Stream the next 48-metre strip before it reaches the moving camera.
  const updateChunks = scene.chunks.bind(scene);
  let pending = false,
    lastS = 0;
  scene.chunks = function (s) {
    lastS = s;
    const index = Math.floor(s / 48),
      offset = s - index * 48;
    const prefetched = scene.lastBlock === index + 1 && offset >= 22;
    if (!prefetched && scene.lastBlock !== index) updateChunks(s);
    if (!pending && offset >= 26 && index < 50 && scene.lastBlock === index) {
      pending = true;
      const warm = () => {
        pending = false;
        if (lastS - index * 48 < 22 || Math.floor(lastS / 48) !== index || scene.lastBlock !== index) return;
        updateChunks((index + 1) * 48 + 0.001);
      };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 780 });
      else setTimeout(warm, 14);
    }
  };
  let when = 0;
  scene.render = function (ride, which, t) {
    const instant = lastRide !== ride || lastView !== which || ride.seconds < when;
    if (instant) state = {};
    step = instant ? 1 / 60 : clamp(ride.seconds - when, 0, 0.09);
    lastRide = ride;
    lastView = view = which;
    when = ride.seconds;
    phase = ride.crank;
    track = clamp(ride.speed / 16, 0, 1);
    roll = track * (0.86 * Math.sin(phase - 0.27) + 0.14 * Math.sin(phase * 2 - 0.56));
    if (scene.reduceShadows && scene.renderer.shadowMap) {
      scene.renderer.shadowMap.autoUpdate = false;
      if (instant || ride.seconds - (scene.shadowTime || 0) >= 0.03) {
        scene.renderer.shadowMap.needsUpdate = true;
        scene.shadowTime = ride.seconds;
      }
    }
    focus(ride, which, t);
  };
}

class Game {
  constructor(scene, hud) {
    this.scene = scene;
    tuneScene(scene);
    this.hud = hud;
    this.audio = new RideAudio();
    this.panels = new Panels(this);
    this.pressed = new Map();
    this.clock = 0;
    this.view = 3;
    this.previous = 0;
    this.lastPaint = 0;
    this.lastRender = 0;
    this.refresh = true;
    this.slowFrames = 0;
    this.tick = this.tick.bind(this);
    this.hud.setView(this.view);
    this.reset();
    this.inputs();
  }
  reset(selected = null) {
    this.release();
    this.ride = new Ride(selected);
    this.confirmed = new Set();
    this.finishing = false;
    clearTimeout(this.endTimer);
    this.clock = 0;
    this.previous = 0;
    this.refresh = true;
    this.hud.clearToast();
    this.hud.reset(this.ride);
  }
  start() {
    if (this.panels.current || this.ride.mode !== 'ready') return;
    document.activeElement?.blur();
    this.audio.unlock();
    this.ride.start();
    this.audio.ding('start');
    this.hud.paint(this.ride);
    this.previous = performance.now();
    this.refresh = true;
  }
  resume() {
    this.audio.unlock();
    this.ride.start();
    this.previous = performance.now();
    this.hud.paint(this.ride);
    this.refresh = true;
  }
  pause() {
    if (this.panels.current) return;
    if (this.ride.mode === 'riding') this.panels.show('pause');
    else if (this.ride.mode === 'ready') this.start();
  }
  camera() {
    this.view = this.view === 3 ? 1 : 3;
    this.hud.setView(this.view);
    this.refresh = true;
    if (innerWidth <= 840 || innerWidth < innerHeight)
      this.hud.toast(this.view === 1 ? '第一人称' : '第三人称', 'camera', 900);
  }
  press(action, id) {
    if (this.panels.current || this.pressed.has(id)) return;
    if (this.ride.mode === 'ready' && buttons[action]) this.start();
    if (this.ride.mode !== 'riding') return;
    if (buttons[action]) {
      this.ride.adjust(action === 'plus' ? 2 : -2);
      this.audio.ding('shift');
    }
    this.pressed.set(id, { action, time: performance.now() });
  }
  release(id) {
    if (id === undefined) this.pressed.clear();
    else this.pressed.delete(id);
  }
  held(now) {
    let drive = 0,
      steer = 0;
    for (const { action, time } of this.pressed.values()) {
      if (now - time > 0.25 * 1000) {
        if (action === 'plus') drive++;
        if (action === 'minus') drive--;
      }
      if (action === 'left') steer--;
      if (action === 'right') steer++;
    }
    return { drive: clamp(drive, -1, 1), steer: clamp(steer, -1, 1) };
  }
  async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else this.hud.toast('当前浏览器可用 F11 切换全屏', 'full');
    } catch {
      this.hud.toast('可按 F11 切换浏览器全屏', 'full');
    }
  }
  inputs() {
    el('start').onclick = () => this.start();
    el('mapButton').onclick = () => !this.finishing && this.panels.show('map');
    // Only the map, the progress header and the start control are clickable UI on the road.
    const surface = el('game'),
      course = el('course');
    course.setAttribute('aria-label', '骑行进度，点按暂停');
    course.addEventListener('click', () => {
      if (!this.panels.current && this.ride.mode === 'riding') this.pause();
    });
    let gesture = null,
      lastTap = -1000;
    const blocked = (e) => this.panels.current || e.target.closest('button,#course,#overlay,#coach');
    surface.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || blocked(e) || !e.isPrimary) return;
      gesture = { x: e.clientX, y: e.clientY, id: e.pointerId, action: '', start: performance.now() };
      surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove', (e) => {
      const g = gesture;
      if (!g || g.id !== e.pointerId) return;
      const dy = g.y - e.clientY;
      if (Math.abs(dy) < 15 || Math.abs(e.clientX - g.x) > Math.abs(dy)) return;
      const act = dy > 0 ? 'plus' : 'minus';
      if (g.action !== act) {
        this.release(g.id);
        g.action = act;
        this.press(act, g.id);
      }
    });
    const end = (e) => {
      const g = gesture;
      if (!g || g.id !== e.pointerId) return;
      this.release(g.id);
      gesture = null;
      if (e.type === 'pointerup' && !g.action && performance.now() - g.start < 280 && !this.panels.current) {
        const now = performance.now();
        if (now - lastTap < 320) {
          this.camera();
          lastTap = -1000;
        } else lastTap = now;
      }
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => surface.addEventListener(n, end));
    surface.addEventListener('dblclick', (e) => {
      if (
        !blocked(e) &&
        (!e.sourceCapabilities || !e.sourceCapabilities.firesTouchEvents) &&
        e.pointerType !== 'touch' &&
        performance.now() - lastTap > 360
      )
        this.camera();
    });
    let wheelTime = -300;
    surface.addEventListener(
      'wheel',
      (e) => {
        if (this.ride.mode !== 'riding' || blocked(e) || e.ctrlKey || Math.abs(e.deltaY) < 0.2) return;
        e.preventDefault();
        if (performance.now() - wheelTime < 95) return;
        wheelTime = performance.now();
        this.ride.adjust(e.deltaY < 0 ? 2 : -2);
      },
      { passive: false },
    );

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || this.finishing) return;
      if (this.panels.current) {
        if (!e.repeat) this.panels.key(e);
        else if (e.code === 'Space') e.preventDefault();
        return;
      }
      const code = e.code;
      if (keys[code]) {
        e.preventDefault();
        if (!e.repeat) this.press(keys[code], code);
        return;
      }
      if (!['Space', 'KeyV', 'KeyC', 'KeyH', 'KeyM', 'KeyF', 'Escape', 'KeyP', 'KeyB'].includes(code)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (code === 'Space' || code === 'KeyP') this.pause();
      if (code === 'Escape' && this.ride.mode === 'riding' && !document.fullscreenElement) this.pause();
      if (code === 'KeyV' || code === 'KeyC') this.camera();
      if (code === 'KeyH') this.panels.show('help');
      if (code === 'KeyM') this.panels.show('map');
      if (code === 'KeyF') this.fullscreen();
      if (code === 'KeyB') {
        const on = this.audio.toggle();
        this.hud.toggleSound(on);
        this.hud.toast(on ? '骑行音效已开启' : '骑行音效已关闭', on ? 'volume' : 'mute', 1200);
      }
    });
    window.addEventListener('keyup', (e) => this.release(e.code));
    window.addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.ride.mode === 'riding') this.pause();
      this.previous = performance.now();
      this.refresh = true;
    });
    window.addEventListener('resize', () => {
      this.scene.resize();
      this.panels.redraw();
      this.hud.map.draw(this.ride, this.ride.practice, true);
      this.refresh = true;
    });
  }
  notifications() {
    const ride = this.ride;
    for (const event of ride.events.splice(0)) {
      if (event.type === 'success' || event.type === 'notice') {
        if (this.confirmed.has(event.key)) continue;
        this.confirmed.add(event.key);
        if (event.type === 'success') this.audio.completed();
        this.hud.result(ride, event);
        this.hud.paint(ride);
      } else if (event.type === 'finish') {
        this.audio.update(ride);
        this.finishing = true;
        const show = () => {
          this.finishing = false;
          this.hud.feedback = null;
          this.hud.paint(ride);
          this.panels.show('report');
        };
        if (this.hud.feedback) this.endTimer = setTimeout(show, 2150);
        else show();
      } else this.audio.ding(event.type);
    }
  }
  tick(now) {
    const raw = Math.max(0, (now - (this.previous || now)) / 1000);
    this.previous = now;
    const riding = this.ride.mode === 'riding';
    if (riding) {
      const dt = Math.min(raw, 0.24);
      const ceiling = Math.max(0.042, Math.min(0.105, (this.meanFrame || 0.016) * 1.65));
      this.debt = Math.min(0.24, (this.debt || 0) + Math.max(0, dt - ceiling));
      const pay = Math.min(this.debt, Math.max(0, ceiling - dt), dt * 0.15);
      const simulated = Math.min(dt, ceiling) + pay;
      this.debt -= pay;
      const input = this.held(now);
      const steps = Math.max(1, Math.ceil(simulated * 100));
      for (let i = 0; i < steps; i++) this.ride.tick(simulated / steps, input);
      if (this.ride.events.length) this.notifications();
      this.clock += simulated;
      if (now - this.lastPaint >= 58 || this.refresh) {
        this.hud.paint(this.ride);
        this.audio.update(this.ride);
        this.lastPaint = now;
      }
      if (raw > 0 && raw < 0.2) this.meanFrame = (this.meanFrame || 0.016) * 0.95 + raw * 0.05;
      if (this.meanFrame > 0.026) this.slowFrames++;
      else this.slowFrames = Math.max(0, this.slowFrames - 2);
      if (this.slowFrames > 33 && this.scene.scale > 0.62) {
        this.scene.scale = Math.max(0.62, this.scene.scale * 0.86);
        this.scene.reduceShadows = true;
        this.scene.resize();
        this.slowFrames = 0;
        this.meanFrame = 0.017;
      }
    } else {
      this.debt = 0;
    }
    const idle = this.ride.mode === 'ready' && !this.panels.current;
    if (idle) this.clock += Math.min(raw, 0.1);
    if (this.refresh || riding || (idle && now - this.lastRender > 100)) {
      tuneScene(this.scene);
      this.scene.render(this.ride, this.view, this.clock);
      this.hud.marker(this.ride, this.scene);
      this.lastRender = now;
      this.refresh = false;
    }
    requestAnimationFrame(this.tick);
  }
}

async function boot() {
  const hud = new Hud();
  const [images] = await Promise.all([loadLandscape(), document.fonts.ready]);
  let canvas = el('road');
  const backup = async () => {
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas = replacement;
    return CanvasScene.create(canvas, images);
  };
  let scene;
  try {
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    scene = gl ? new Scene(canvas, images, { context: gl }) : await backup();
    scene.render(new Ride(), 3, 0);
  } catch {
    scene = await backup();
  }
  const game = new Game(scene, hud);
  if (scene instanceof Scene) {
    canvas.addEventListener(
      'webglcontextlost',
      async (e) => {
        e.preventDefault();
        if (game.ride.mode === 'riding') game.pause();
        game.scene = await backup();
        game.refresh = true;
      },
      { once: true },
    );
  }
  game.scene.render(game.ride, 3, 0);
  requestAnimationFrame(game.tick);
  el('loader').classList.add('fade');
  setTimeout(() => (el('loader').hidden = true), 360);
}
boot().catch((error) => {
  console.error(error);
  el('loading-text').textContent = '场景加载遇到问题，请在浏览器中重新打开完整网页文件。';
});

export { Game };
