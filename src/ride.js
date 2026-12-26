import { length, stages, stageAt, gradient, clamp, mix, smooth, sprintAt } from './route.js';
import { crossing, yieldToWalker } from './crossing.js';

export const maxSpeed = 40;
const encounters = [
  { distance: 154, speed: 31, limit: 18, name: '橙色旅行车', key: 'carA' },
];
const cues = [
  ['warm', '起步巡航'], ['walk', '行人过街'], ['carA', '松溪会车'],
  ['pass', '湖畔超车'], ['climb', '稳频爬坡'], ['recover', '下坡放松'],
  ['energy', '桥上巡航'], ['sprint', '终点冲刺'],
];
const groups = [['warm', 'walk'], ['carA'], ['pass'], ['climb'], ['recover'], ['energy', 'sprint']];

class Ride {
  constructor(pick = null) {
    this.mode = 'ready';
    this.practice = pick;
    this.from = pick === null ? 0 : stages[pick].start;
    this.to = pick === null ? length : stages[pick].end;
    this.s = this.from;
    this.stage = pick ?? 0;
    this.seconds = 0;
    this.stageTime = 0;
    this.speed = 0;
    this.braking = false;
    this.impulse = 0;
    this.rpm = 0;
    this.bpm = 74;
    this.kcal = 0;
    this.grade = gradient(this.s);
    this.maxSpeed = 0;
    this.cadenceIntegral = 0;
    this.heartIntegral = 0;
    this.history = [];
    this.nextSample = 1;
    this.crank = 1.05;
    this.balancePhase = this.crank;
    this.sway = 0;
    this.bob = 0;
    this.walk = this.s > crossing.exit ? 1 : 0;
    this.overLimit = false;
    this.offset = 1.52;
    this.steer = 0;
    this.lean = 0;
    this.events = [];
    this.timeline = [];
    this.task = null;
    this.assisted = false;
    this.drive = 0;
    this.lastSteer = 0;
    this.done = {};
    this.hold = {};
    this.cars = [];
    this.rival = null;
    this.sprintStart = null;
    this.bridgeCalories = 0;
    this.enterStage();
    this.record();
  }
  record() {
    this.history.push({
      time: this.seconds,
      s: this.s,
      speed: this.speed,
      cadence: this.rpm,
      heart: this.bpm,
      energy: this.kcal,
      task: this.task || groups[this.stage][0],
      grade: gradient(this.s),
      assist: this.assisted,
    });
  }
  get distance() {
    return this.s - this.from;
  }
  get fraction() {
    return this.distance / (this.to - this.from);
  }
  get avgSpeed() {
    return this.seconds ? (this.distance * 3.6) / this.seconds : 0;
  }
  get avgHeart() {
    return this.seconds ? this.heartIntegral / this.seconds : 0;
  }
  get avgCadence() {
    return this.seconds ? this.cadenceIntegral / this.seconds : 0;
  }
  get currentCues() {
    const selected = this.practice === null ? groups.flat() : groups[this.practice];
    return cues.filter(([key]) => selected.includes(key));
  }
  get successes() {
    return this.currentCues.filter(([key]) => this.done[key]).length;
  }
  log(event, detail = '', task = this.task) {
    this.timeline.push({ event, detail, task, time: this.seconds, s: this.s,
      speed: this.speed, cadence: this.rpm, heart: this.bpm, energy: this.kcal, grade: gradient(this.s) });
  }
  prompt(id) {
    this.events.push({ type: 'prompt', id });
    this.log('语音触发', id);
  }
  beginTask(key) {
    this.closeTask();
    this.task = key;
    this.log('任务开始');
    this.prompt(key === 'pass' && this.practice === 2 ? 'passPractice' : key);
  }
  closeTask() {
    if (this.task && this.done[this.task] === undefined) this.fire(this.task, false, '本段结束');
  }
  enterStage() {
    this.stageTime = 0;
    if (this.stage === 1) this.spawnCar(0);
    if (this.stage === 2) this.rival = { s: this.s + 32, speed: 20, crank: 0.75, side: 2.48 };
    if (this.stage === 5) this.bridgeCalories = this.kcal;
    if (this.mode === 'riding') this.startStageTask();
  }
  startStageTask() {
    this.beginTask(groups[this.stage][0]);
    if (this.stage === 4) {
      const recent = this.history.filter((r) => r.time > this.seconds - 5);
      this.entryHeart = recent.length ? recent.reduce((sum, r) => sum + r.heart, 0) / recent.length : this.bpm;
      this.recoveryGoal = Math.max(80, this.entryHeart - 5);
      this.entrySpeed = this.speed;
      this.reducedEffort = false;
      this.log('恢复目标', this.recoveryGoal.toFixed(1));
    }
  }
  spawnCar(index) {
    const info = encounters[index];
    this.cars.push({ ...info, index, s: this.s + info.distance, passed: false });
  }
  start() {
    if (this.mode === 'ready') {
      this.grade = gradient(this.s);
      if (this.stage === 4) {
        this.bpm = 151;
        this.history[0].heart = this.bpm;
      }
      this.startStageTask();
    }
    if (this.mode === 'paused') this.log('继续骑行');
    if (this.mode !== 'finished') this.mode = 'riding';
  }
  pause() {
    if (this.mode === 'riding') {
      this.log('暂停');
      this.mode = 'paused';
    }
    this.impulse = 0;
  }
  // Brief taps between frames and wheel steps work like short key holds.
  adjust(amount) {
    if (this.mode !== 'riding') return;
    this.impulse = clamp(amount * 0.16, -0.32, 0.32);
  }
  pedal(dt, input) {
    const drive = input.drive || Math.sign(this.impulse);
    this.impulse = input.drive ? 0 : drive * Math.max(0, Math.abs(this.impulse) - dt);
    let effort = clamp(drive, 0, 1);
    const steer = input.steer || 0;
    if (drive !== this.drive || steer !== this.lastSteer) {
      this.drive = drive;
      this.lastSteer = steer;
      this.log('输入变化', '踩踏 ' + drive + ' / 转向 ' + steer);
    }
    this.braking = drive < 0;
    this.grade = gradient(this.s);
    const up = Math.max(this.grade, 0);
    const down = Math.max(-this.grade, 0);

    // Rates are km/h per second. Gravity can soften rolling resistance but
    // even on the steepest descent a freewheeling rider always slows down.
    const rolling = 1 / (1 + 0.19 * down);
    const air = 0.0012 * this.speed ** 2;
    const resistance = rolling + air + 0.285 * up;
    const thrust = effort * (6.6 - 0.065 * this.speed + 0.055 * down);
    const acceleration = thrust - resistance - (this.braking ? 5.9 : 0);
    const nextSpeed = clamp(this.speed + acceleration * dt, 0, maxSpeed);
    const previousAssist = this.assisted;
    this.assisted = false;
    this.speed = yieldToWalker(this, nextSpeed, dt);
    if (this.assisted !== previousAssist) this.log(this.assisted ? '辅助刹车开始' : '辅助刹车结束');
    if (this.braking) effort = 0;

    // A freewheel decouples crank motion from the rotating wheels.
    const gear = 47 + 1.15 * this.speed + 0.33 * up - 0.35 * down;
    const cadence = effort * gear * smooth(0, 9, this.speed);
    this.rpm = mix(this.rpm, cadence, 1 - Math.exp(-dt * (effort ? 4.5 : 6)));
    if (!this.speed || this.rpm < 0.1) this.rpm = 0;
    this.crank = (this.crank + (this.rpm / 60) * dt * Math.PI * 2) % (2 * Math.PI);

    // A freewheel can stop the cranks, but the bike is still balancing. Blend
    // its phase back into the pedal stroke without snapping on a new effort.
    const moving = smooth(0, 8, this.speed);
    const pull = smooth(0, 65, this.rpm);
    const rollingHz = 0.64 + 0.25 * this.speed / maxSpeed;
    const hz = mix(rollingHz, this.rpm / 60, pull);
    const align = Math.sin(this.crank - this.balancePhase) * pull * 2.2;
    this.balancePhase = (this.balancePhase + (2 * Math.PI * hz + align) * dt * moving) % (Math.PI * 2);
    const strength = moving * (0.39 + 0.61 * pull);
    this.sway = strength ? Math.sin(this.balancePhase) * strength : 0;
    this.bob = strength ? Math.sin(this.balancePhase * 2 - 0.35) * strength : 0;

    const demand = effort * (51 + this.speed * 1.27 + up * 1.75 - down * 2.3);
    const pulse =
      74 + clamp(demand, 0, 112) + Math.sin(this.seconds * 0.81) * 1.35 + Math.sin(this.seconds * 0.27) * 1.15;
    this.bpm = mix(this.bpm, pulse, 1 - Math.exp(-dt / (pulse > this.bpm ? 10 : 13)));
    // Estimated mechanical power in W, using an effective 52 kg load for the game.
    const power = 52 * (effort ? thrust / 3.6 : 0) * (this.speed / 3.6);
    this.kcal += (power / 980 + 0.012 * smooth(0, 5, this.speed)) * dt;
  }
  fire(key, success, label) {
    if (this.done[key] !== undefined) return;
    this.done[key] = success;
    this.log(success ? '任务达成' : '任务未达成', label, key);
    this.events.push({ type: success ? 'success' : 'notice', label, key });
  }
  sustain(key, valid, dt, goal, label) {
    if (this.done[key]) return;
    this.hold[key] = valid ? (this.hold[key] || 0) + dt : 0;
    if (this.hold[key] + 1e-9 >= goal) this.fire(key, true, label);
  }
  tick(dt, input = {}) {
    if (this.mode !== 'riding') return;
    // Starting a practice section should not let oncoming cars pass before the first stroke.
    if (!this.seconds && !this.speed && !(input.drive > 0 || this.impulse > 0)) return;
    const previousSpeed = this.speed;
    this.pedal(dt, input);
    this.seconds += dt;
    this.stageTime += dt;
    this.maxSpeed = Math.max(this.maxSpeed, this.speed);
    this.cadenceIntegral += this.rpm * dt;
    this.heartIntegral += this.bpm * dt;
    const previous = this.s;
    const metresPerSecond = (previousSpeed + this.speed) / 2 / 3.6;
    this.s = Math.min(this.to, this.s + metresPerSecond * dt);
    if (previous <= crossing.stop && this.walk < 1) this.s = Math.min(this.s, crossing.stop);
    this.grade = gradient(this.s);
    const nextStage = stageAt(this.s);
    if (this.stage !== nextStage && this.s < this.to) {
      this.stage = nextStage;
      this.enterStage();
      this.events.push({ type: 'stage', label: stages[this.stage].name });
    }
    this.updateEncounters(dt, previous);
    this.updatePosition(dt, input.steer || 0);
    if (this.seconds >= this.nextSample && this.s < this.to) {
      this.record();
      this.nextSample++;
    }
    if (this.s >= this.to) {
      this.closeTask();
      this.mode = 'finished';
      this.record();
      this.events.push({ type: 'finish', label: '抵达终点' });
    }
  }
  updateEncounters(dt, previous) {
    const speed = Number(this.speed.toFixed(1));
    if (this.stage === 0) {
      if (this.s < crossing.firstSight) {
        this.sustain('warm', speed >= 18 && speed <= 25, dt, 4, '稳定巡航 4 秒');
      } else if (this.task === 'warm') this.beginTask('walk');
      if (previous < crossing.exit && this.s >= crossing.exit) {
        const passed = !this.overLimit && this.walk === 1;
        this.fire('walk', passed, passed ? '安全礼让行人' : '过街前未及时减速');
      }
    }
    for (const car of this.cars) {
      car.s -= (dt * car.speed) / 3.6;
      if (!car.passed && car.s <= this.s) {
        car.passed = true;
        this.fire(car.key, speed < car.limit, '会车时速 ' + speed);
      }
    }
    this.cars = this.cars.filter((car) => car.s > this.s - 32);
    if (this.rival) {
      const rider = this.rival;
      const gap = rider.s - this.s;
      const pace = 20 * (1 - smooth(38, 58, gap)) * (1 - smooth(604, 634, rider.s));
      rider.speed = mix(rider.speed, pace, 1 - Math.exp(-dt));
      rider.s += (rider.speed * dt) / 3.6;
      rider.crank = (rider.crank + dt * rider.speed * 0.36) % (2 * Math.PI);
      if (this.stage === 2 && this.s - rider.s >= 3 && speed >= 23 && this.speed > rider.speed)
        this.fire('pass', true, '已领先至少 3 米');
      if ((this.done.pass && gap < -38) || this.s >= stages[2].end) this.rival = null;
    }
    if (this.stage === 3)
      this.sustain('climb', Math.round(this.rpm) >= 35, dt, 10, '踏频稳定 10 秒');
    if (this.stage === 4) {
      // A grade change alone must not pass the task while the rider holds full power.
      if (this.drive <= 0 && this.speed >= 6 &&
          (this.entrySpeed < 8 || this.speed <= this.entrySpeed - 2)) this.reducedEffort = true;
      const relaxed = this.reducedEffort && this.speed >= 6 && this.bpm <= this.recoveryGoal;
      this.sustain('recover', relaxed, dt, 5, '心率达到恢复目标并稳定 5 秒');
      if (!this.done.recover && !this.reminded && this.stageTime >= 16 && this.s < 1125) {
        this.reminded = true;
        this.prompt('breathe');
      }
    }
    if (this.stage === 5) {
      if (previous < sprintAt && this.kcal - this.bridgeCalories >= 3)
        this.fire('energy', true, '过桥增加 3 千卡');
      if (this.s >= sprintAt && this.sprintStart === null) {
        this.sprintStart = this.seconds;
        this.beginTask('sprint');
      }
      if (this.s >= length) {
        const elapsed = this.seconds - this.sprintStart;
        this.fire('sprint', elapsed <= 25, '最后 150 米用时 ' + elapsed.toFixed(1) + ' 秒');
      }
    }
  }
  updatePosition(dt, steer) {
    this.steer = mix(this.steer, steer, 1 - Math.exp(-dt * 4));
    const gap = this.rival ? this.rival.s - this.s : Infinity;
    const passing = smooth(-12, -3, gap) * (1 - smooth(10, 24, gap));
    const meeting = Math.max(
      0,
      ...this.cars.map((car) => smooth(-16, 1, car.s - this.s) * (1 - smooth(44, 96, car.s - this.s))),
    );
    const aim = clamp(
      1.52 + 0.58 * meeting - 0.69 * passing + this.steer * 0.93,
      0.58,
      passing > 0.45 ? 1.4 : 2.85,
    );
    const delta = aim - this.offset;
    this.lean = mix(this.lean, delta, 1 - Math.exp(-dt * 5));
    this.offset += delta * (1 - Math.exp(-dt * 2.4)) * smooth(0, 4, this.speed);
  }
  get atCrossing() {
    return this.stage === 0 && this.s >= crossing.firstSight && this.s < crossing.exit;
  }
}

export { encounters, cues, groups, Ride };
