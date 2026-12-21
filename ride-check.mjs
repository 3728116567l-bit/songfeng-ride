import assert from 'node:assert/strict';
import { Ride, maxSpeed } from './src/ride.js';
import { stages, gradient } from './src/route.js';

function tickFor(ride, seconds, input = {}) {
  for (let i = 0; i < seconds * 60; i++) ride.tick(1 / 60, input);
}
function ideal(ride) {
  switch (ride.stage) {
    case 0:
      return ride.s < 215 ? 22 : 16;
    case 1:
      return ride.s < 356 ? 16 : ride.s < 506 ? 14 : 22;
    case 2:
      return ride.done.pass ? 23 : 30;
    case 3:
      return maxSpeed;
    case 4:
      return ride.s < 1650 ? 16 : 10;
    case 5:
      return ride.s > 2115 ? 32 : 24;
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
  assert.equal(ride.successes, ride.currentCues.length);
  assert.equal(ride.events.filter((e) => e.type === 'success').length, ride.successes);
  if (index !== null) {
    assert.equal(ride.distance, stages[index].end - stages[index].start);
    assert.equal(ride.stage, index);
  }
  const quick = new Ride(index);
  rideToEnd(quick, () => maxSpeed, 1 / 40);
  if ([0, 1, 4].includes(index)) assert.equal(quick.successes, 0);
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
assert.ok(gradient(1230) > 5);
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
  const flat = stopTime(1950, 0, fps);
  const brake = stopTime(1950, -1, fps);
  assert.ok(flat > 18 && flat < 25);
  assert.ok(brake > 3 && brake < 5);
  assert.ok(stopTime(1150, 0, fps) < flat && stopTime(1490, 0, fps) > flat);
  const bike = new Ride();
  bike.start();
  for (let i = 0; i < 3 * fps; i++) bike.tick(1 / fps, { drive: 1 });
  assert.ok(bike.speed > 14 && bike.speed < 16);
  for (let i = 0; i < 3 * fps; i++) bike.tick(1 / fps, { drive: 1 });
  assert.ok(bike.speed > 24 && bike.speed < 27);
}
console.log('Coasting, braking, starting, pausing and late overtaking passed.');
