import { el } from './hud.js';
import { RouteMap, elevation } from './map.js';
import { stages, clock, twoDigits } from './route.js';
import { icon } from './icons.js';
import { comparison, RideReview } from './review.js';

const button = (action, label, symbol = '', css = 'secondary') =>
  '<button type="button" class="' +
  css +
  '" data-action="' +
  action +
  '">' +
  (symbol ? icon(symbol) : '') +
  label +
  '</button>';
const head = (title, symbol, canClose = true) =>
  '<div class="dialog-heading"><div class="dialog-symbol">' +
  icon(symbol) +
  '</div><h2 id="dialog-title">' +
  title +
  '</h2>' +
  (canClose
    ? '<button class="close" data-action="close" aria-label="关闭">' + icon('close') + '</button>'
    : '') +
  '</div>';
const helpRows = [
  ['↑', 'W', '加速', '轻点提速，长按持续加速。'],
  ['↓', 'S', '减速', '轻点减速，长按可停车。停车后需重新起步。'],
  ['← →', 'A D', '微调位置', '沿公路自动转向，左右键可在车道内微调。'],
  ['V', '', '切换视角', '在车手后方和车把视角间切换。'],
  ['空格', '', '开始或暂停', '骑行中按下空格，再按一次继续。'],
  ['M', '', '路线总览', '查看地图、海拔和各个路段。'],
  ['B', '', '音效', '打开或关闭骑行音效。'],
  ['F', '', '全屏', '在浏览器中切换全屏。'],
];

function instructions(audio) {
  return (
    head('操作说明', 'help') +
    '<div class="tip">按住 W 或 ↑ 踩踏，松开后滑行减速。上坡自动换轻挡，下坡能滑得更远。想稳住速度，可交替轻踩和滑行。</div>' +
    '<div class="key-list">' +
    helpRows
      .map(
        ([key, alias, label, detail]) =>
          '<div><span class="keys"><kbd>' +
          key +
          '</kbd>' +
          (alias ? '<kbd>' + alias + '</kbd>' : '') +
          '</span><strong>' +
          label +
          '</strong><span>' +
          detail +
          '</span></div>',
      )
      .join('') +
    '</div><p class="note">触屏上滑后按住加速，下滑刹车，松手滑行，双击路面切换视角，点顶部进度暂停。心率为游戏模拟值，热量由模拟功率估算。</p>' +
    '<div class="dialog-actions">' +
    button(
      'chime',
      audio.cuesEnabled ? '任务音效 · 开' : '任务音效 · 关',
      audio.cuesEnabled ? 'volume' : 'mute',
    ) +
    button('close', '知道了', 'check', 'primary') +
    '</div>'
  );
}
function pauseView(ride) {
  return (
    head('骑行已暂停', 'pause') +
    '<div class="pause-stats"><b>' +
    stages[ride.stage].name +
    '</b><div>' +
    icon('route') +
    (ride.distance / 1000).toFixed(2) +
    ' km</div><div>' +
    icon('time') +
    clock(ride.seconds) +
    '</div></div>' +
    '<div class="pause-actions">' +
    button('close', '继续骑行', 'play', 'primary') +
    button('map', '路线总览', 'map') +
    button('help', '操作说明', 'help') +
    button('restart', '重新出发', 'restart') +
    '</div>'
  );
}
function routeView(ride, selected) {
  const st = selected !== null ? stages[selected] : null;
  const description = st ? st.detail : '从林道出发，经过湖岸、山脊和长桥，骑完全程。';
  return (
    head('路线总览', 'map') +
    '<div class="map-layout"><div class="profile-panel"><div class="chart-label"><b>云杉湖山道</b><span>全长 2.40 km</span></div>' +
    '<canvas id="bigmap" aria-label="全程线路图"></canvas>' +
    '<div class="chart-label"><b>海拔起伏</b><span>最高坡度 +10.8%</span></div><canvas id="heightmap" aria-label="全程海拔变化"></canvas>' +
    '<div class="ends"><span>起点</span><span>1.20 km</span><span>2.40 km</span></div></div>' +
    '<div class="stages-select">' +
    '<button class="stage-row all-ride ' +
    (selected === null ? 'selected' : '') +
    '" data-select="all" aria-pressed="' +
    (selected === null) +
    '">' +
    icon('route') +
    '<b>完整路线</b><span>2.40 km</span></button>' +
    stages
      .map(
        (s, i) =>
          '<button class="stage-row ' +
          (selected === i ? 'selected' : '') +
          '" data-select="' +
          i +
          '" aria-pressed="' +
          (selected === i) +
          '"><em>' +
          twoDigits(i + 1) +
          '</em><b>' +
          s.name +
          '</b><span>' +
          (s.end - s.start) +
          ' m</span></button>',
      )
      .join('') +
    '</div></div><div class="selection-info">' +
    icon(st ? st.icon : 'mountain') +
    '<span>' +
    description +
    '</span></div>' +
    '<div class="dialog-actions">' +
    button('close', ride.mode === 'finished' ? '返回成绩' : '返回') +
    button('chosen', st ? '体验此段' : '骑完全程', 'play', 'primary') +
    '</div>'
  );
}

function confirmView() {
  return (
    head('重新出发', 'restart') +
    '<p class="confirm-text">开始新一程会清空本次骑行的进度和数据。确定重新出发吗？</p>' +
    '<div class="dialog-actions">' +
    button('close', '返回') +
    button('confirm', '重新出发', 'restart', 'primary') +
    '</div>'
  );
}

function report(ride) {
  const items = [
    ['time', '骑行时间', clock(ride.seconds), ''],
    ['route', '骑行距离', (ride.distance / 1000).toFixed(2), 'km'],
    ['speed', '平均速度', ride.avgSpeed.toFixed(1), 'km/h'],
    ['cadence', '平均踏频', Math.round(ride.avgCadence), 'rpm'],
    ['heart', '平均心率', Math.round(ride.avgHeart), 'bpm'],
    ['fire', '估算热量', ride.kcal.toFixed(1), 'kcal'],
  ];
  const stat = items
    .map(
      ([symbol, label, n, u]) =>
        '<div><div class="label">' +
        icon(symbol) +
        ' ' +
        label +
        '</div><div class="numeric"><b>' +
        n +
        '</b><span>' +
        u +
        '</span></div></div>',
    )
    .join('');
  const marks = ride.currentCues
    .map(([key, label]) => {
      const ok = Boolean(ride.done[key]);
      return '<span class="' + (ok ? 'met' : '') + '">' + icon(ok ? 'check' : 'target') + label + '</span>';
    })
    .join('');
  return (
    head(ride.practice === null ? '抵达终点' : '路段完成', 'flag', false) +
    '<div class="score-name">' +
    (ride.practice === null ? '云杉湖山道 · 完整路线' : stages[ride.practice].name + ' · 分段体验') +
    '</div>' +
    '<div class="results">' +
    stat +
    '</div>' +
    comparison(ride) +
    '<div class="chart-label"><b>沿途表现</b><span>达成 ' +
    ride.successes +
    ' / ' +
    ride.currentCues.length +
    '</span></div>' +
    '<div class="marks">' +
    marks +
    '</div><p class="note">心率为模拟值，热量按游戏内骑行功率估算。</p>' +
    '<div class="dialog-actions">' +
    button('map', '选择路线', 'map') +
    button('again', '再骑一次', 'restart', 'primary') +
    '</div>'
  );
}
class Panels {
  constructor(app) {
    this.app = app;
    this.overlay = el('overlay');
    this.dialog = el('dialog');
    this.history = [];
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) {
        this.close();
        return;
      }
      const target = e.target.closest('button');
      if (!target) return;
      if (target.dataset.select !== undefined) {
        this.selected = target.dataset.select === 'all' ? null : Number(target.dataset.select);
        const scroll = this.dialog.scrollTop;
        this.show('map', false);
        this.dialog.scrollTop = scroll;
        this.dialog
          .querySelector('[data-select="' + target.dataset.select + '"]')
          .focus({ preventScroll: true });
      } else this.act(target.dataset.action);
    });
  }
  get current() {
    return this.history.at(-1);
  }
  show(name, append = true) {
    const ride = this.app.ride;
    if (!this.current) {
      this.restoreFocus = document.activeElement;
      this.wasRiding = ride.mode === 'riding';
      if (this.wasRiding) {
        ride.pause();
        this.app.hud.paint(ride);
      }
      this.app.release();
      this.app.audio.update(ride);
      this.app.hud.clearToast();
      for (const id of ['top', 'coach', 'bottom']) el(id).inert = true;
    }
    if (name === 'map' && append) this.selected = ride.practice;
    if (append) this.history.push(name);
    this.overlay.hidden = false;
    this.dialog.className = 'panel-' + name;
    const renderers = {
      map: () => routeView(ride, this.selected),
      help: () => instructions(this.app.audio),
      pause: () => pauseView(ride),
      confirm: confirmView,
      report: () => report(ride),
    };
    this.dialog.innerHTML = renderers[name]();
    this.dialog.scrollTop = 0;
    this.dialog.focus({ preventScroll: true });
    this.redraw();
  }
  redraw() {
    if (this.current === 'map') {
      new RouteMap(el('bigmap'), true).draw(this.app.ride, this.selected, true);
      elevation(el('heightmap'), this.app.ride, this.selected);
    }
    if (this.current === 'report') {
      if (this.review?.canvas === el('summary-chart')) this.review.draw();
      else this.review = new RideReview(this.app.ride);
    }
  }
  dismiss() {
    this.history = [];
    this.overlay.hidden = true;
    this.dialog.replaceChildren();
    this.review = null;
    for (const id of ['top', 'coach', 'bottom']) el(id).inert = false;
    if (this.restoreFocus?.isConnected && this.restoreFocus.tagName === 'BUTTON')
      this.restoreFocus.focus({ preventScroll: true });
  }
  close() {
    if (this.current === 'report') return;
    this.history.pop();
    if (this.current) {
      this.show(this.current, false);
      return;
    }
    this.dismiss();
    if (this.wasRiding) this.app.resume();
  }
  act(action) {
    if (action === 'chime') {
      const audio = this.app.audio;
      audio.cuesEnabled = !audio.cuesEnabled;
      audio.unlock();
      const b = this.dialog.querySelector('[data-action="chime"]');
      b.setAttribute('aria-pressed', String(audio.cuesEnabled));
      b.innerHTML =
        icon(audio.cuesEnabled ? 'volume' : 'mute') + (audio.cuesEnabled ? '任务音效 · 开' : '任务音效 · 关');
      return;
    }
    const ride = this.app.ride;
    if (action === 'close') return this.close();
    if (action === 'help' || action === 'map') return this.show(action);
    if (action === 'restart' || action === 'chosen' || action === 'again') {
      this.pending = action === 'chosen' ? this.selected : ride.practice;
      if (ride.mode === 'paused' && ride.seconds > 0) return this.show('confirm');
    }
    if (['confirm', 'again', 'restart', 'chosen'].includes(action)) {
      this.dismiss();
      this.app.reset(this.pending);
      this.app.start();
    }
  }
  key(e) {
    if (e.code === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    if ((e.code === 'Space' || e.code === 'KeyP') && this.current === 'pause') {
      e.preventDefault();
      this.close();
      return;
    }
    if ((e.code === 'KeyM' && this.current === 'map') || (e.code === 'KeyH' && this.current === 'help'))
      this.close();
    if (e.code === 'Tab') {
      const focusable = Array.from(this.dialog.querySelectorAll('button:not([disabled]),[tabindex="0"]'));
      const focus = focusable.indexOf(document.activeElement);
      if (e.shiftKey && focus <= 0) {
        e.preventDefault();
        focusable.at(-1)?.focus();
      }
      if (!e.shiftKey && focus === focusable.length - 1) {
        e.preventDefault();
        focusable[0]?.focus();
      }
    }
  }
}

export { Panels };
