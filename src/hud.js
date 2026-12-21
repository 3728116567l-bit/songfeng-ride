import { clamp, clock, stages, twoDigits, distanceText } from './route.js';
import { maxSpeed } from './ride.js';
import { crossing } from './crossing.js';
import { icon, applyIcons } from './icons.js';
import { RouteMap } from './map.js';

const el = (id) => document.getElementById(id);
const setText = (id, value) => {
  const node = el(id);
  if (node.textContent !== String(value)) node.textContent = value;
};

// A hint belongs to a short stretch of road. Keep the road clear between events.
function cueWindow(r) {
  const s = r.s, t = r.seconds;
  if (r.mode === 'ready') return true;
  if (r.mode !== 'riding') return false;
  if (r.speed === 0) return true;
  let key = '',
    showFor = 5.4,
    remindAfter = 0;
  const other = r.rival ? r.rival.s - s : Infinity;
  switch (r.stage) {
    case 0:
      if (r.atCrossing) {
        // The two signposts cue short reminders, then keep the crossing in
        // view until both the pedestrian and the rear wheel are clear.
        return s <= crossing.warning + 3 ||
          (s >= crossing.secondSight && s <= crossing.limitSign + 3) ||
          s >= crossing.startWalk - 20;
      }
      if (s >= 252) {
        key = 'approach';
        showFor = 4.7;
      } else if (!r.done.warm) {
        key = 'warm';
        showFor = 8.5;
        remindAfter = 22;
      }
      break;
    case 1: {
      const car = r.cars.find((c) => !c.passed);
      if (car) {
        const distance = car.s - s;
        key = car.key + (distance < 42 && Number(r.speed.toFixed(1)) >= car.limit ? '-near' : '');
        showFor = distance < 42 ? 3 : 5.4;
      } else if (s > 402 && s < 430) {
        key = 'nextbend';
        showFor = 3.2;
      }
      break;
    }
    case 2:
      if (!r.done.pass && r.rival) {
        key = other <= 0 ? 'ahead' : other <= 9 ? 'alongside' : 'chase';
        showFor = other <= 9 ? 3.8 : 6.4;
        remindAfter = 21;
      }
      break;
    case 3:
      if (!r.done.climb) {
        key = 'climb';
        showFor = 7.2;
        remindAfter = 20;
      } else if (s > 1235 && s < 1380 && r.bpm >= 151) {
        key = 'breathe';
        showFor = 4.4;
      }
      break;
    case 4:
      if (s < 1650 && !r.done.recover) {
        key = 'recover';
        showFor = 5.8;
        remindAfter = 18;
      }
      if (s >= 1650 && !r.done.turn) {
        key = 'turn';
        showFor = 6.5;
        remindAfter = 17;
      }
      break;
    case 5:
      if (s < 2140 && !r.done.energy) {
        key = 'bridge';
        showFor = 6;
        remindAfter = 23;
      } else if (s >= 2140 && s < 2180) {
        key = 'sprint-approach';
        showFor = 2.8;
      } else if (r.sprintStart != null) {
        const elapsed = t - r.sprintStart;
        if (elapsed < 6.2) key = 'sprint';
        else if (elapsed >= 20 && elapsed < 30 && s < 2400) {
          key = 'last';
          showFor = 4.6;
        }
      }
      break;
  }
  if (!key) return false;
  const now = r.cuesShown || (r.cuesShown = Object.create(null));
  if (now[key] === undefined) now[key] = t;
  const spent = t - now[key];
  const visible = spent < showFor || (remindAfter > 0 && spent >= remindAfter && spent < remindAfter + 4.1);
  return visible;
}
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

function highlighted(text) {
  const fragment = document.createDocumentFragment();
  text.split('**').forEach((piece, i) => {
    if (i % 2 === 0) fragment.append(document.createTextNode(piece));
    else {
      const strong = document.createElement('strong');
      strong.textContent = piece;
      fragment.append(strong);
    }
  });
  return fragment;
}
class Hud {
  constructor() {
    applyIcons();
    this.map = new RouteMap(el('miniMap'));
    this.lastDial = '';
    this.text = '';
    this.hint = '';
    this.ride = null;
    this.toastId = 0;
    this.metric = '';
    this.track = [];
  }
  reset(ride) {
    this.feedback = null;
    this.successEffect?.cancel();
    this.shown = null;
    el('cue-title').setAttribute('aria-live', 'polite');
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
    setText('mapLength', ((ride.to - ride.from) / 1000).toFixed(2) + ' km');
    el('start').querySelector('span').textContent = ride.practice === null ? '开始骑行' : '开始体验';
    this.lastDial = '';
    this.hint = '';
    this.text = '';
    this.map.draw(ride, ride.practice, true);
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
  marker(ride, scene) {
    const node = el('target');
    const target = ride.target();
    const distance = target ? target.s - ride.s : 0;
    if (!target || distance < 1.2 || distance > 56 || ride.mode === 'finished') {
      node.hidden = true;
      return;
    }
    const p = scene.screenPoint(target.s, target.side, target.height);
    const show =
      p && p.x > 36 && p.x < innerWidth - 36 && p.y > innerHeight * 0.24 && p.y < innerHeight * 0.72;
    node.hidden = !show;
    if (!show) return;
    if (node.className !== target.icon) {
      node.className = target.icon;
      node.firstElementChild.innerHTML = icon(target.icon);
    }
    const label = distanceText(distance);
    if (node.lastElementChild.textContent !== label) node.lastElementChild.textContent = label;
    node.style.opacity = clamp(Math.min((distance - 1.2) * 0.51, (56 - distance) * 0.2), 0, 1);
    node.style.transform =
      'translate3d(' + p.x.toFixed(1) + 'px,' + (p.y - 9).toFixed(1) + 'px,0) translate(-50%,-100%)';
  }
  result(ride, event) {
    const ok = event.type === 'success';
    const name = ride.currentCues.find(([key]) => key === event.key)?.[1] || '本段骑行';
    this.clearToast();
    this.successEffect?.cancel();
    if (ok && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const panel = el('coach');
      const glow = '0 0 0 2px #a0ffe4cc, 0 0 22px #55ffbf94, inset 0 0 30px #63ffbf54';
      this.successEffect = panel.animate([
        { offset: 0, transform: 'translateX(0)' },
        { offset: 0.12, transform: 'translateX(-4px)', boxShadow: glow },
        { offset: 0.23, transform: 'translateX(4px)', boxShadow: 'none' },
        { offset: 0.34, transform: 'translateX(-3px)' },
        { offset: 0.45, transform: 'translateX(2px)', boxShadow: glow },
        { offset: 0.58, transform: 'translateX(0)' },
        { offset: 1, transform: 'translateX(0)', boxShadow: 'none' },
      ], { duration: 820, easing: 'ease-out' });
    }
    this.feedback = {
      ok,
      until: ride.seconds + (ok ? 2.8 : 2.45),
      message: {
        icon: ok ? 'check' : 'bell',
        title: name + (ok ? ' · 已完成' : ' · 未达成'),
        text: event.label,
        footer: '本程达成 ' + ride.successes + ' / ' + ride.currentCues.length,
        metric: '',
        value: ok ? 1 : 0,
      },
    };
  }
  paint(ride) {
    const ready = ride.mode === 'ready';
    if (el('game').dataset.state !== ride.mode) el('game').dataset.state = ride.mode;
    el('start').hidden = !ready;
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
    this.map.draw(ride);
    setText('speed-value', ride.speed.toFixed(1));
    setText('time', clock(ride.seconds));
    el('time').classList.toggle('long-time', ride.seconds >= 3600);
    setText('distance', (ride.distance / 1000).toFixed(2));
    setText('cadence', Math.round(ride.rpm));
    setText('heart', Math.round(ride.bpm));
    setText('calories', ride.kcal.toFixed(1));
    const slope = Number(ride.grade.toFixed(1));
    setText('slope', (slope > 0 ? '+' : '') + slope.toFixed(1) + '%');
    if (this.feedback && ride.seconds >= this.feedback.until) this.feedback = null;
    const g = this.feedback?.message || ride.guide();
    const show = !!this.feedback || cueWindow(ride);
    const crossingCue = !this.feedback && ride.atCrossing;
    el('coach').classList.toggle('crossing', crossingCue);
    el('coach').classList.toggle('over-limit', crossingCue && Number(ride.speed.toFixed(1)) > crossing.limit);
    const state = this.feedback ? (this.feedback.ok ? 'success' : 'notice') : '';
    if (el('coach').dataset.result !== state) el('coach').dataset.result = state;
    if (this.shown !== show) {
      this.shown = show;
      el('coach').classList.toggle('is-hidden', !show);
      el('coach').setAttribute('aria-hidden', String(!show));
    }
    if (g.title !== this.hint) {
      this.hint = g.title;
      setText('cue-title', g.title);
      el('cue-icon').innerHTML = icon(g.icon);
    }
    if (this.text !== g.text) {
      this.text = g.text;
      el('cue-text').replaceChildren(highlighted(g.text));
    }
    const metric = show ? g.metric : '';
    if (this.metric !== metric) {
      this.metric = metric;
      for (const node of document.querySelectorAll('[data-metric]'))
        node.classList.toggle('active', node.dataset.metric === metric);
    }
    el('cue-status').hidden = ready || !g.footer;
    setText('cue-value', g.footer);
    el('cue-fill').style.width = clamp(g.value, 0, 1) * 100 + '%';
    const dialKey = Math.round(ride.speed * 5);
    if (this.lastDial !== dialKey) {
      speedDial(ride.speed);
      this.lastDial = dialKey;
    }
  }
}

export { el, Hud };
