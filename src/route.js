const length = 1500;
const sprintAt = 1350;
const bridgeTowers = [1230, 1275, 1320];
const waterLevel = (s) => route(s < 900 ? 490 : 1275).y - 2.5;
const stages = [
  { name: '晨光林道', start: 0, end: 200, icon: 'sprout', color: '#69efc8',
    detail: '起步后以 18～25 km/h 巡航 4 秒。在 160 米处的斑马线前减速礼让行人。' },
  { name: '松溪会车', start: 200, end: 380, icon: 'car', color: '#ffca76',
    detail: '与橙色旅行车会车时，保持车速低于 18 km/h。' },
  { name: '湖畔追风', start: 380, end: 640, icon: 'bike', color: '#5fcefa',
    detail: '在湖畔以至少 23 km/h 超越蓝衣骑手，领先 3 米。' },
  { name: '云杉长坡', start: 640, end: 900, icon: 'mountain', color: '#b3ed75',
    detail: '沿云杉林爬坡，保持至少 35 rpm 的踏频，持续 10 秒。' },
  { name: '下坡放松', start: 900, end: 1200, icon: 'heart', color: '#ff8496',
    detail: '下坡时适当减速，慢慢深呼吸，观察心率逐渐下降。' },
  { name: '飞渡终点', start: 1200, end: length, icon: 'flag', color: '#ffb562',
    detail: '过桥时再消耗 3 千卡，在 25 秒内骑完最后 150 米。' },
];

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, value) => {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const range = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
const stageAt = (s) => stages.findIndex((st, i) => s < st.end || i === stages.length - 1);
const bridge = (s) => range(1180, 1200, 1350, 1370, s);
const lake = (s) => Math.max(range(320, 390, 596, 660, s), range(1080, 1160, 1380, 1450, s));
const clearing = (s) => Math.max(
  range(-22, 2, 62, 100, s), range(126, 145, 178, 209, s),
  range(490, 540, 562, 602, s), range(834, 885, 972, 1020, s),
  range(1380, 1430, 1560, 1600, s),
);

// Keep the sightline clear through the crossing and the bridge straight.
const bends = [
  [-90, 9], [-22, 0], [5, 0], [55, -26], [82, -29], [138, 5], [184, 5],
  [236, -16], [288, -7], [340, 18], [399, -11], [460, -21], [528, 7],
  [577, 24], [640, 0], [718, -26], [788, 12], [830, 24], [897, -8],
  [965, -21], [1055, 12], [1120, 5], [1180, -9], [1370, -9], [1430, 17],
  [1480, 2], [1580, 2], [1760, 6],
];
const grades = [
  [-90, 0.5], [0, 0.35], [40, -0.65], [78, -1.45], [111, 1.6], [139, 0], [181, 0],
  [210, 0.7], [244, -1.6], [290, 0.45], [354, -0.8], [393, 0], [448, 0.55],
  [520, -0.65], [595, 0.4], [630, 1.6], [652, 5.4], [694, 11], [736, 8.5],
  [770, 10.5], [802, 13], [843, 10], [870, 7.4], [900, 0],
  [939, -8.5], [972, -11.2], [1012, -8.1], [1054, -12.5], [1090, -9],
  [1132, -6.6], [1176, -2.5], [1200, 0], [1360, 0], [1406, 1.15],
  [1450, -0.5], [1485, 0], [1760, 0],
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
for (let s = first; s <= length + 280; s++) {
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
  h += 0.42 * w * range(626, 670, 814, 900, s) * (offset < 0 ? 1 : 0.1);
  if (offset > 0) h = mix(h, -Math.min(5, w * 0.48), lake(s));
  if (offset < 0) h = mix(h, -Math.min(4, w * 0.33), range(838, 915, 997, 1070, s));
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
  sprintAt, bridgeTowers, waterLevel,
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
