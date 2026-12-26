import assert from 'node:assert/strict';
import { Ride, maxSpeed, encounters, cues } from './src/ride.js';
import { crossing, signs, pedestrianPose } from './src/crossing.js';
import { stages, gradient, route, length, bridgeTowers, sprintAt } from './src/route.js';

function tickFor(ride, seconds, input = {}) {
  for (let i = 0; i < seconds * 60; i++) ride.tick(1 / 60, input);
}
function ideal(ride) {
  switch (ride.stage) {
    case 0:
      return ride.s < crossing.firstSight ? 22 : ride.s < crossing.exit ? 13.5 : 16;
    case 1:
      return ride.done.carA ? 22 : 16;
    case 2:
      return ride.done.pass ? 23 : 30;
    case 3:
      return maxSpeed;
    case 4:
      return 16;
    case 5:
      return ride.s > 1325 ? 32 : 24;
  }
}
function rideToEnd(ride, target, dt) {
  ride.start();
  let previous = ride.s;
  let fuel = 0;
  let drive = 1;
  while (ride.mode === 'riding' && ride.seconds < 900) {
    const delta = target(ride) - ride.speed;
    if (delta > 1) drive = 1;
    else if (delta < -4) drive = -1;
    else if (delta < -1) drive = 0;
    ride.tick(dt, { drive });
    if (ride.walk < 1) assert.ok(ride.s <= crossing.stop, 'The rider must wait for the pedestrian');
    assert.ok(ride.s >= previous && ride.s <= ride.to);
    assert.ok(ride.kcal >= fuel && ride.kcal < 1500);
    assert.ok(ride.speed >= 0 && ride.speed <= maxSpeed);
    assert.ok(ride.fraction >= 0 && ride.fraction <= 1);
    assert.ok(ride.bpm >= 60 && ride.bpm <= 190);
    previous = ride.s;
    fuel = ride.kcal;
  }
  assert.equal(ride.mode, 'finished');
  assert.equal(ride.history.at(-1).s, ride.to);
  assert.equal(ride.fraction, 1);
  assert.ok(Math.abs((ride.avgSpeed * ride.seconds) / 3.6 - ride.distance) < 0.001);
  const finish = ride.seconds;
  ride.tick(0.5, { drive: 1 });
  assert.equal(ride.seconds, finish);
}
for (const index of [0, 1, 2, 3, 4, 5, null]) {
  const ride = new Ride(index);
  assert.equal(ride.mode, 'ready');
  rideToEnd(ride, ideal, 1 / 60);
  assert.equal(ride.successes, ride.currentCues.length, JSON.stringify(ride.done));
  assert.equal(ride.events.filter((e) => e.type === 'success').length, ride.successes);
  if (index !== null) {
    assert.equal(ride.distance, stages[index].end - stages[index].start);
    assert.equal(ride.stage, index);
  }
  const quick = new Ride(index);
  rideToEnd(quick, () => maxSpeed, 1 / 40);
  if (index === 0 || index === null) {
    assert.equal(ride.done.walk, true);
    assert.equal(quick.done.walk, false);
    assert.equal(quick.maxSpeed, 40);
  }
  if ([1, 4].includes(index)) assert.equal(quick.successes, 0);
  console.log(
    index === null ? '完整路线' : stages[index].name,
    ride.successes,
    '/',
    ride.currentCues.length,
    '秒',
    Math.round(ride.seconds),
  );
}

const pause = new Ride(1);
pause.start();
tickFor(pause, 20);
assert.equal(pause.seconds, 0);
assert.equal(pause.cars[0].passed, false);
assert.equal(pause.successes, 0);
tickFor(pause, 4, { drive: 1 });
pause.pause();
const snapshot = JSON.stringify(pause);
tickFor(pause, 20, { drive: 1, steer: -1 });
assert.equal(JSON.stringify(pause), snapshot);
pause.start();
tickFor(pause, 2);
assert.ok(pause.seconds > 5.9);
const stopped = new Ride(3);
stopped.start();
tickFor(stopped, 12, { drive: 1 });
tickFor(stopped, 7, { drive: -1 });
assert.equal(stopped.speed, 0);
const hold = stopped.s;
tickFor(stopped, 2);
assert.equal(stopped.s, hold);
stopped.adjust(2);
tickFor(stopped, 0.2);
assert.ok(stopped.s > hold);
const fallBehind = new Ride(2);
fallBehind.start();
tickFor(fallBehind, 1, { drive: 1 });
tickFor(fallBehind, 100);
assert.ok(fallBehind.rival.s - fallBehind.s < 61);
tickFor(fallBehind, 24, { drive: 1 });
assert.equal(fallBehind.done.pass, true);
assert.ok(gradient(740) > 5);
function stopTime(position, drive, fps) {
  const ride = new Ride();
  ride.start();
  ride.s = position;
  ride.speed = 25;
  ride.rpm = 80;
  while (ride.speed > 0) {
    const before = ride.speed;
    ride.tick(1 / fps, { drive });
    assert.ok(ride.speed < before);
    if (ride.seconds > 1) assert.ok(ride.rpm < 1);
  }
  const elapsed = ride.seconds;
  const end = ride.s;
  tickFor(ride, 12);
  assert.equal(ride.s, end);
  return elapsed;
}

for (const fps of [30, 60, 120]) {
  const flat = stopTime(1220, 0, fps);
  const brake = stopTime(1220, -1, fps);
  assert.ok(flat > 18 && flat < 25);
  assert.ok(brake > 3 && brake < 5);
  assert.ok(stopTime(704, 0, fps) < flat && stopTime(939, 0, fps) > flat);
  const bike = new Ride();
  bike.start();
  for (let i = 0; i < 3 * fps; i++) bike.tick(1 / fps, { drive: 1 });
  assert.ok(bike.speed > 14 && bike.speed < 16);
  for (let i = 0; i < 3 * fps; i++) bike.tick(1 / fps, { drive: 1 });
  assert.ok(bike.speed > 24 && bike.speed < 27);
}
assert.equal(maxSpeed, 40);
assert.equal(crossing.center - signs[0].s, 66);
assert.equal(crossing.center - signs[1].s, 40);
assert.ok(signs[2].s >= crossing.stripeStart && signs[2].s <= crossing.stripeEnd);
assert.ok(pedestrianPose(0).side < -4.18);
assert.equal(pedestrianPose(0.5).side, 0);
assert.ok(pedestrianPose(1).side > 4.18);
for (const fps of [30, 60, 120]) {
  const moving = new Ride(5);
  moving.start();
  for (const [drive, seconds, expected] of [[1, 10, 1], [0, 3, 0.39], [-1, 2, 0.39]]) {
    let low = 1, high = -1;
    for (let i = 0; i < seconds * fps; i++) {
      const previous = moving.sway;
      moving.tick(1 / fps, { drive });
      assert.ok(Math.abs(moving.sway - previous) <= 13 / fps);
      // Braking follows a fully settled coast. Sample both seconds to include a full sway cycle.
      if (drive !== -1 && i < fps) continue;
      low = Math.min(low, moving.sway);
      high = Math.max(high, moving.sway);
    }
    assert.ok(high > 0.9 * expected && high <= expected + 0.001);
    assert.ok(low < -0.9 * expected && low >= -expected - 0.001);
    if (drive <= 0) assert.equal(moving.rpm, 0);
  }
  tickFor(moving, 4, { drive: -1 });
  assert.equal(moving.sway, 0);
  assert.equal(moving.bob, 0);

  const fast = new Ride(0);
  fast.start();
  while (fast.s < signs[0].reveal && fast.seconds < 25) {
    assert.equal(fast.atCrossing, false);
    fast.tick(1 / fps, { drive: 1 });
  }
  assert.ok(fast.atCrossing && fast.task === 'walk');
  while (fast.speed > 0 && fast.seconds < 60) fast.tick(1 / fps, { drive: 1 });
  assert.ok(fast.s <= crossing.stop && fast.s > crossing.stop - 0.1);
  assert.ok(fast.walk > 0 && fast.walk < 1);
  assert.ok(fast.assisted);
  fast.pause();
  const saved = JSON.stringify(fast);
  tickFor(fast, 10, { drive: 1 });
  assert.equal(JSON.stringify(fast), saved);
  fast.start();
  tickFor(fast, 13, { drive: 1 });
  assert.equal(fast.done.walk, false);
  assert.equal(fast.events.filter((e) => e.key === 'walk').length, 1);
  assert.equal(fast.events.find((e) => e.key === 'walk').type, 'notice');
}

const pass = new Ride(2);
pass.start();
pass.speed = 22;
pass.rival.s = pass.s - 4;
pass.tick(1 / 60, { drive: 1 });
assert.equal(pass.done.pass, undefined);
tickFor(pass, 1, { drive: 1 });
assert.equal(pass.done.pass, true);
assert.equal(pass.events.filter((e) => e.key === 'pass').length, 1);
console.log('Coasting, sway, braking, pausing, overtaking and pedestrian checks passed.');

import { csv } from './src/recorder.js';
assert.equal(length, 1500);
assert.equal(crossing.center, 160);
assert.equal(encounters.length, 1);
assert.deepEqual(stages.map(st => st.start), [0, 200, 380, 640, 900, 1200]);
assert.deepEqual(stages.map(st => st.end), [200, 380, 640, 900, 1200, 1500]);
assert.equal(stages[4].name, '下坡放松');
assert.equal(length - sprintAt, 150);
assert.equal(cues.length, 8);
const grades = Array.from({length: length + 1}, (_, s) => gradient(s));
assert.equal(Math.max(...grades), 13);
assert.equal(Math.min(...grades), -12.5);
for (const s of bridgeTowers) assert.equal(gradient(s), 0);
for (let s = 1; s <= length; s++) {
  const a = route(s - 1), b = route(s);
  assert.ok(Math.abs(a.grade - b.grade) < 0.5);
  assert.ok(Math.abs(Math.hypot(b.x-a.x, b.y-a.y, b.z-a.z)-1) < 1e-8);
}
for (const fps of [30, 60, 100, 120]) {
  const r = new Ride();
  rideToEnd(r, ideal, 1 / fps);
  assert.equal(r.successes, 8);
  assert.deepEqual(r.timeline.filter(x => x.event === '任务开始').map(x => Math.floor(x.s)),
    [0,70,200,380,640,900,1200,1350]);
  assert.equal(r.timeline.filter(x => x.event === '任务达成').length, 8);
  assert.equal(r.timeline.filter(x => x.event === '语音触发' && x.detail === 'carA').length, 1);
  assert.equal(r.timeline.filter(x => x.event === '语音触发' && x.detail === 'walk').length, 1);
  assert.ok(r.entryHeart > 85 && r.recoveryGoal === r.entryHeart - 5);
  const recovery = r.timeline.find(e => e.event === '任务达成' && e.task === 'recover');
  assert.ok(recovery.heart <= r.recoveryGoal && recovery.s >= 900 && recovery.s < 1200);
  const data = csv(r);
  assert.ok(data.startsWith('\ufeff'));
  assert.ok(data.includes('下坡放松') && data.includes('深呼吸') && data.includes('1500.00'));
  assert.equal(data.split('\r\n').length, r.history.length + r.timeline.length + 1);
  const rush = new Ride();
  rideToEnd(rush, () => maxSpeed, 1 / fps);
  assert.equal(rush.done.walk, false);
  assert.equal(rush.done.recover, false);
  assert.equal(rush.done.carA, false);
  assert.equal(rush.done.warm, false);
  assert.ok(rush.timeline.some(row => row.event === '辅助刹车开始'));
  assert.ok(rush.timeline.some(row => row.event === '辅助刹车结束'));
  assert.ok(rush.seconds < 180);
  console.log(fps, 'fps · 8/8', r.seconds.toFixed(1), 's · full effort', rush.seconds.toFixed(1), 's');
}
