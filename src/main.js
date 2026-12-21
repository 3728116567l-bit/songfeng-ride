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

class Game {
  constructor(scene, hud) {
    this.scene = scene;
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
    if (buttons[action]) this.audio.ding('shift');
    this.pressed.set(id, { action, sampled: false });
  }
  release(id) {
    if (id === undefined) this.pressed.clear();
    else {
      const key = this.pressed.get(id);
      if (key && !key.sampled && buttons[key.action]) this.ride.adjust(key.action === 'plus' ? 1 : -1.4);
      this.pressed.delete(id);
    }
  }
  held() {
    let drive = 0;
    let steer = 0;
    for (const key of this.pressed.values()) {
      key.sampled = true;
      if (key.action === 'minus') drive = -1;
      if (key.action === 'plus' && !drive) drive = 1;
      if (key.action === 'left') steer--;
      if (key.action === 'right') steer++;
    }
    return { drive, steer: clamp(steer, -1, 1) };
  }
  async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else this.hud.toast('当前浏览器不支持全屏显示', 'full');
    } catch {
      this.hud.toast('暂时无法切换全屏', 'full');
    }
  }
  inputs() {
    el('start').onclick = () => this.start();
    el('mapButton').onclick = () => !this.finishing && this.panels.show('map');
    // Only the map, the progress header and the start control are clickable UI on the road.
    const surface = el('game'),
      course = el('course');
    course.setAttribute('aria-label', '骑行进度与暂停');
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
      // Browsers can throttle a visible window to 1 fps. Keep time and distance
      // in sync there, but limit catch-up after a suspended machine wakes.
      const simulated = Math.min(raw, 2);
      const input = this.held();
      const steps = Math.max(1, Math.ceil(simulated * 100));
      for (let i = 0; i < steps; i++) this.ride.tick(simulated / steps, input);
      if (this.ride.events.length) this.notifications();
      this.clock += simulated;
      if (now - this.lastPaint >= 58 || this.refresh || this.ride.atCrossing !== this.lastCrossing) {
        this.lastCrossing = this.ride.atCrossing;
        this.hud.paint(this.ride);
        this.audio.update(this.ride);
        this.lastPaint = now;
      }
      if (raw > 0 && raw < 0.5) {
        this.meanFrame = (this.meanFrame || 0.016) * 0.95 + raw * 0.05;
      }
      if (this.meanFrame > 0.026) this.slowFrames++;
      else this.slowFrames = Math.max(0, this.slowFrames - 2);
      if (this.slowFrames > 33 && this.scene.scale > 0.62) {
        this.scene.scale = Math.max(0.62, this.scene.scale * 0.86);
        this.scene.reduceQuality?.();
        this.scene.resize();
        this.slowFrames = 0;
        this.meanFrame = 0.017;
      }
    }
    const idle = this.ride.mode === 'ready' && !this.panels.current;
    if (idle) this.clock += Math.min(raw, 0.1);
    if (this.refresh || riding || (idle && now - this.lastRender > 100)) {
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
