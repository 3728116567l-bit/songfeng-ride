import { clamp, clock, stages, twoDigits, distanceText } from './route.js';
import { maxSpeed } from './ride.js';
import { icon, applyIcons } from './icons.js';

const el = (id) => document.getElementById(id);
const setText = (id, value) => {
  const node = el(id);
  if (node.textContent !== String(value)) node.textContent = value;
};

function speedDial(speed) {
  const c = el('dial').getContext('2d');
  const rad = (v) => ((146 + (v / maxSpeed) * 248) * Math.PI) / 180;
  const progress = clamp(speed, 0, maxSpeed);
  c.clearRect(0, 0, 540, 490);
  function ring(end, color, width) {
    c.beginPath();
    c.arc(270, 260, 222, rad(0), rad(end));
    c.lineCap = 'round';
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  ring(maxSpeed, 'rgba(226,249,255,.46)', 6);
  if (progress > 0.02) ring(progress, '#78f2d5', 8);
  for (let i = 0; i <= maxSpeed; i += 5) {
    const a = rad(i),
      x = Math.cos(a),
      y = Math.sin(a),
      major = i % 10 === 0;
    const radius = major ? 188 : 197;
    c.beginPath();
    c.moveTo(270 + x * radius, 260 + y * radius);
    c.lineTo(270 + x * 205, 260 + y * 205);
    c.lineWidth = major ? 4 : 3;
    c.lineCap = 'round';
    c.strokeStyle = major ? '#ebf8f8' : '#c8e3e995';
    c.stroke();
  }
}

class Hud {
  constructor() {
    applyIcons();
    this.lastDial = '';
    this.ride = null;
    this.toastId = 0;
    this.track = [];
  }
  reset(ride) {
    this.ride = ride;
    this.track = [];
    el('progress-track').replaceChildren();
    for (const stage of stages) {
      if (stage.end <= ride.from || stage.start >= ride.to) continue;
      const node = document.createElement('div');
      node.className = 'segment';
      node.style.flex = stage.end - stage.start;
      const fill = document.createElement('div');
      fill.style.position = 'relative';
      node.append(fill);
      el('progress-track').append(node);
      this.track.push({ stage, fill });
    }
    this.dot = document.createElement('span');
    this.dot.id = 'progress-head';
    setText('stage-total', ride.practice === null ? '/ 06' : '分段');
    el('start').querySelector('span').textContent = ride.practice === null ? '开始骑行' : '开始体验';
    this.lastDial = '';
    this.paint(ride);
  }
  setView(view) {
    el('game').dataset.camera = view;
  }
  toggleSound(enabled) {
    this.soundOn = enabled;
  }
  toast(message, kind = 'check', duration = 2200) {
    const box = el('toast');
    clearTimeout(this.toastId);
    box.innerHTML = icon(kind);
    box.append(document.createTextNode(message));
    box.classList.add('visible');
    this.toastId = setTimeout(() => box.classList.remove('visible'), duration);
  }
  clearToast() {
    clearTimeout(this.toastId);
    el('toast').classList.remove('visible');
  }
  paint(ride) {
    const ready = ride.mode === 'ready';
    if (el('game').dataset.state !== ride.mode) el('game').dataset.state = ride.mode;
    el('launch').hidden = !ready;
    setText('stage-number', twoDigits(ride.stage + 1));
    setText('stage-name', stages[ride.stage].name);
    const pc = Math.floor(ride.fraction * 100);
    setText('percent', pc + '%');
    el('progress-track').setAttribute('aria-valuenow', pc);
    setText('end-distance', '距终点 ' + distanceText(ride.to - ride.s));
    for (const { stage, fill } of this.track) {
      const fraction = clamp((ride.s - stage.start) / (stage.end - stage.start), 0, 1);
      fill.style.width = 100 * fraction + '%';
      if (stages[ride.stage] === stage && this.dot.parentElement !== fill) fill.append(this.dot);
    }
    setText('speed-value', ride.speed.toFixed(1));
    setText('time', clock(ride.seconds));
    el('time').classList.toggle('long-time', ride.seconds >= 3600);
    setText('distance', (ride.distance / 1000).toFixed(2));
    setText('cadence', Math.round(ride.rpm));
    setText('heart', Math.round(ride.bpm));
    setText('calories', ride.kcal.toFixed(1));
    const slope = Number(ride.grade.toFixed(1));
    setText('slope', (slope > 0 ? '+' : '') + slope.toFixed(1) + '%');
    const dialKey = Math.round(ride.speed * 5);
    if (this.lastDial !== dialKey) {
      speedDial(ride.speed);
      this.lastDial = dialKey;
    }
  }
}

export { el, Hud };
