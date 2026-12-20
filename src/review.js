import { clock, stages, stageAt, clamp } from './route.js';
import { el } from './hud.js';

const measures = [
  { key: 'speed', name: '速度', unit: 'km/h', digits: 1, color: '#54f3ce' },
  { key: 'cadence', name: '踏频', unit: 'rpm', digits: 0, color: '#6dd9ff' },
  { key: 'heart', name: '心率', unit: 'bpm', digits: 0, color: '#ff8294' },
  { key: 'energy', name: '热量', unit: 'kcal', digits: 1, color: '#ffb765' },
];

function comparison(ride) {
  const choices = measures
    .map(
      ({ name }, i) =>
        '<button data-chart="' + i + '" aria-pressed="' + (i === 0) + '">' + name + '</button>',
    )
    .join('');
  return (
    '<div class="chart-label review-label"><div class="graph-metrics" role="group" aria-label="切换运动曲线">' +
    choices +
    '</div><span id="peak"></span></div>' +
    '<figure class="chart-holder"><canvas id="summary-chart" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="' +
    (ride.history.length - 1) +
    '" aria-valuenow="0" aria-label="骑行曲线，左右键查看各时刻的读数"></canvas><div id="graph-tip" hidden></div></figure>' +
    '<div class="ends"><span>00:00</span><small>沿曲线滑动查看路段读数</small><span>' +
    clock(ride.seconds) +
    '</span></div>'
  );
}
class RideReview {
  constructor(ride) {
    this.ride = ride;
    this.samples = ride.history;
    this.canvas = el('summary-chart');
    this.tip = el('graph-tip');
    this.active = 0;
    this.at = null;
    const pick = (e) => {
      const bounds = this.canvas.getBoundingClientRect();
      const ratio = clamp((e.clientX - bounds.left) / bounds.width, 0, 1);
      this.highlight(Math.round(ratio * (this.samples.length - 1)));
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      pick(e);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' || e.buttons) pick(e);
    });
    this.canvas.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && !e.buttons) this.highlight(null);
    });
    this.canvas.addEventListener('keydown', (e) => {
      const n = this.samples.length - 1;
      const options = { ArrowRight: (this.at ?? 0) + 1, ArrowLeft: (this.at ?? n) - 1, Home: 0, End: n };
      if (!(e.code in options)) return;
      e.preventDefault();
      this.highlight(clamp(options[e.code], 0, n));
    });
    this.canvas.addEventListener('blur', () => this.highlight(null));
    this.tabs = Array.from(document.querySelectorAll('[data-chart]'));
    this.tabs.forEach((tab, i) =>
      tab.addEventListener('click', () => {
        this.active = i;
        this.draw();
      }),
    );
    this.draw();
  }
  draw() {
    const canvas = this.canvas,
      samples = this.samples;
    const w = (canvas.width = canvas.clientWidth * 2),
      h = (canvas.height = canvas.clientHeight * 2);
    const m = measures[this.active];
    this.measure = m;
    for (const [i, b] of this.tabs.entries()) {
      b.setAttribute('aria-pressed', i === this.active);
      b.style.setProperty('--plot', m.color);
    }
    const c = canvas.getContext('2d');
    let max = 0,
      min = Infinity;
    for (const row of samples) {
      max = Math.max(max, row[m.key]);
      min = Math.min(min, row[m.key]);
    }
    if (m.key === 'speed') max = this.ride.maxSpeed;
    const low = m.key === 'heart' ? Math.max(0, min - 6) : 0;
    el('peak').textContent = (m.key === 'energy' ? '累计 ' : '最高 ') + max.toFixed(m.digits) + ' ' + m.unit;
    this.x = (row) => (row.time / this.ride.seconds) * w;
    this.y = (row) => h - 6 - ((row[m.key] - low) / Math.max(1, max - low)) * (h - 21);
    c.strokeStyle = '#cfeef22b';
    c.lineWidth = 1;
    c.setLineDash([6, 6]);
    for (let y = 1; y <= 3; y++) {
      c.beginPath();
      c.moveTo(0, (h * y) / 4);
      c.lineTo(w, (h * y) / 4);
      c.stroke();
    }
    let section = this.ride.practice ?? 0;
    for (const point of samples) {
      if (section >= 5 || point.s >= this.ride.to || point.s < stages[section].end) continue;
      section++;
      const x = this.x(point);
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }
    c.setLineDash([]);
    c.beginPath();
    const step = Math.max(1, Math.floor(samples.length / (w * 2)));
    for (let i = 0; i < samples.length; i += step) {
      const row = samples[i];
      c.lineTo(this.x(row), this.y(row));
    }
    c.lineTo(w, this.y(samples.at(-1)));
    c.strokeStyle = m.color;
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.stroke();
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    const gradient = c.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, m.color + '65');
    gradient.addColorStop(1, m.color + '00');
    c.fillStyle = gradient;
    c.fill();
    this.base = document.createElement('canvas');
    this.base.width = w;
    this.base.height = h;
    this.base.getContext('2d').drawImage(canvas, 0, 0);
    this.highlight(this.at);
  }
  highlight(index) {
    const c = this.canvas.getContext('2d'),
      w = this.canvas.width,
      h = this.canvas.height;
    c.clearRect(0, 0, w, h);
    c.drawImage(this.base, 0, 0);
    this.at = index;
    this.tip.hidden = index === null;
    if (index === null) {
      this.canvas.removeAttribute('aria-valuetext');
      this.canvas.setAttribute('aria-valuenow', '0');
      return;
    }
    const row = this.samples[index],
      m = this.measure,
      x = this.x(row),
      y = this.y(row);
    c.fillStyle = '#f0fff5aa';
    c.fillRect(x - 1, 0, 2, h);
    c.beginPath();
    c.arc(x, y, 7, 0, 2 * Math.PI);
    c.fillStyle = '#fff';
    c.fill();
    c.strokeStyle = m.color;
    c.lineWidth = 3;
    c.stroke();
    const stage = stages[this.ride.practice ?? stageAt(row.s)].name;
    const meta = clock(row.time) + ' · ' + ((row.s - this.ride.from) / 1000).toFixed(2) + ' km';
    this.tip.innerHTML =
      '<b>' + stage + '　' + row[m.key].toFixed(m.digits) + ' ' + m.unit + '</b><span>' + meta + '</span>';
    this.tip.style.setProperty('--plot', m.color);
    this.tip.style.left =
      clamp(x / 2 + (x > w * 0.55 ? -this.tip.offsetWidth - 11 : 11), 0, w / 2 - this.tip.offsetWidth) + 'px';
    this.canvas.setAttribute('aria-valuenow', index);
    this.canvas.setAttribute('aria-valuetext', this.tip.textContent);
  }
}

export { comparison, RideReview };
