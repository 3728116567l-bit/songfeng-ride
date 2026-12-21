const length = 2400;
const stages = [
  {
    name: '晨光林道',
    start: 0,
    end: 300,
    icon: 'sprout',
    detail: '从林间起步，在 240 米处的斑马线前减速礼让行人。',
    color: '#69efc8',
  },
  {
    name: '松溪会车',
    start: 300,
    end: 610,
    icon: 'car',
    detail: '两辆车将先后驶来，入弯前放慢车速。',
    color: '#ffca76',
  },
  {
    name: '湖畔追风',
    start: 610,
    end: 1000,
    icon: 'bike',
    detail: '沿湖岸追上蓝衣骑手，保持速度完成超越。',
    color: '#5fcefa',
  },
  {
    name: '云杉长坡',
    start: 1000,
    end: 1410,
    icon: 'mountain',
    detail: '爬上连续坡道，配合自动换挡稳住踏频。',
    color: '#b3ed75',
  },
  {
    name: '山脊回旋',
    start: 1410,
    end: 1860,
    icon: 'heart',
    detail: '借下坡回落心率，入弯前控制滑行速度。',
    color: '#ff8496',
  },
  {
    name: '飞渡终点',
    start: 1860,
    end: length,
    icon: 'flag',
    detail: '穿过湖上长桥，在最后一程赶上终点计时。',
    color: '#ffb562',
  },
];

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, value) => {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const range = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
const stageAt = (s) => stages.findIndex((st, i) => s < st.end || i === stages.length - 1);
const bridge = (s) => range(1880, 1920, 2140, 2180, s);
const lake = (s) => Math.max(range(480, 625, 935, 1060, s), range(1670, 1810, 2210, 2310, s));
const clearing = (s) =>
  Math.max(
    range(-22, 2, 62, 130, s),
    range(215, 239, 277, 326, s),
    range(800, 860, 905, 950, s),
    range(1310, 1390, 1560, 1620, s),
    range(2210, 2260, 2460, 2490, s),
  );

const bends = [
  [-90, 9],
  [-22, 0],
  [5, 0],
  [55, -26],
  [108, -33],
  [189, 16],
  [247, 23],
  [299, 4],
  [338, 8],
  [397, -23],
  [451, -5],
  [522, 15],
  [596, -12],
  [650, -22],
  [710, -10],
  [790, 8],
  [868, 27],
  [946, 21],
  [999, 0],
  [1058, -12],
  [1150, -27],
  [1209, 12],
  [1278, 28],
  [1338, 11],
  [1390, -8],
  [1450, -34],
  [1510, -26],
  [1595, 21],
  [1658, 34],
  [1745, 5],
  [1815, -24],
  [1900, -10],
  [2153, -10],
  [2245, 21],
  [2320, 8],
  [2350, 2],
  [2480, 2],
  [2600, 6],
];
const grades = [
  [-90, 0.5],
  [0, 0.35],
  [40, -0.65],
  [94, -1.45],
  [167, 2.35],
  [225, 0],
  [300, 0.7],
  [349, -1.6],
  [400, 0.45],
  [460, 0.2],
  [548, -0.8],
  [623, 0],
  [714, 0.55],
  [815, -0.65],
  [905, 0.4],
  [948, 1.15],
  [978, 2.9],
  [1025, 7.5],
  [1095, 9.2],
  [1158, 4.8],
  [1194, 6.6],
  [1250, 10.8],
  [1305, 9.1],
  [1350, 6.8],
  [1384, 4.5],
  [1410, 0],
  [1443, -6.7],
  [1484, -9.3],
  [1540, -6.8],
  [1600, -8.6],
  [1638, -10.4],
  [1687, -6.4],
  [1725, -4.8],
  [1791, -8.5],
  [1835, -4.5],
  [1860, -1.9],
  [1910, 0],
  [2150, 0],
  [2210, 1.15],
  [2290, -0.5],
  [2355, 0],
  [2600, 0],
];

function interpolate(keys, s) {
  for (let i = 1; i < keys.length; i++) {
    const [b, y] = keys[i];
    if (s <= b) {
      const [a, x] = keys[i - 1];
      return mix(x, y, smooth(a, b, s));
    }
  }
  return keys[keys.length - 1][1];
}

// Integrate the heading and gradient along the same centreline used by the map and the bike.
const samples = [];
const first = -80;
let px = 0,
  py = 0,
  pz = 0;
for (let s = first; s <= length + 190; s++) {
  const angle = (interpolate(bends, s) * Math.PI) / 180;
  const grade = interpolate(grades, s);
  samples.push({ x: px, y: py, z: pz, angle, grade });
  const step = 1 / Math.sqrt(1 + (grade / 100) ** 2);
  const heading = (interpolate(bends, s + 0.5) * Math.PI) / 180;
  px += step * Math.sin(heading);
  pz -= step * Math.cos(heading);
  py += (step * grade) / 100;
}

function route(s, side = 0, height = 0) {
  const key = clamp(s - first, 0, samples.length - 1.001);
  const i = Math.floor(key),
    t = key - i;
  const a = samples[i],
    b = samples[i + 1];
  const angle = mix(a.angle, b.angle, t);
  return {
    x: mix(a.x, b.x, t) + side * Math.cos(angle),
    y: mix(a.y, b.y, t) + height,
    z: mix(a.z, b.z, t) + side * Math.sin(angle),
    angle,
    grade: mix(a.grade, b.grade, t),
  };
}
function gradient(s) {
  const k = clamp(s - first, 0, samples.length - 1.001),
    i = Math.floor(k);
  return mix(samples[i].grade, samples[i + 1].grade, k - i);
}
function bend(s) {
  return (route(s + 10).angle - route(s - 2).angle) / 12;
}

function groundHeight(s, offset) {
  const w = Math.max(0, Math.abs(offset) - 4.15);
  const rising = Math.sin(s * 0.055 + offset * 0.12) + 0.56 * Math.sin(s * 0.13 - offset * 0.23);
  let h = 0.1 * w + 0.054 * w * rising + 0.16 * Math.sin(s * 0.205 + offset * 0.69) * smooth(0, 4, w);
  h += Math.min(w * 0.22, 7) * (0.6 + 0.5 * Math.sin(s * 0.032 + offset * 0.04)) * (1 - clearing(s));
  h += 0.42 * w * range(980, 1040, 1290, 1410, s) * (offset < 0 ? 1 : 0.1);
  if (offset > 0) h = mix(h, -Math.min(5, w * 0.48), lake(s));
  if (offset < 0) h = mix(h, -Math.min(4, w * 0.33), range(1320, 1440, 1560, 1660, s));
  h = mix(h, -Math.min(7, w * 3 + 1.2), bridge(s));
  return h - 0.05;
}
const terrain = (s, offset) => route(s, offset, groundHeight(s, offset));

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function clock(seconds) {
  seconds = Math.max(0, Math.floor(seconds));
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return parts.map((n) => String(n).padStart(2, '0')).join(':');
}
const distanceText = (m) => (m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.ceil(m) + ' m');
const twoDigits = (n) => String(n).padStart(2, '0');

export {
  length,
  stages,
  clamp,
  mix,
  smooth,
  range,
  stageAt,
  bridge,
  lake,
  clearing,
  route,
  gradient,
  bend,
  groundHeight,
  terrain,
  randomSequence,
  clock,
  distanceText,
  twoDigits,
};
