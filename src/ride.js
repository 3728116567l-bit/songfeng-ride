import { length, stages, stageAt, gradient, clamp, mix, smooth, distanceText, clock } from './route.js';

const encounters = [
  { start: 300, distance: 128, speed: 31, limit: 18, name: '橙色旅行车', key: 'carA' },
  { start: 444, distance: 142, speed: 37, limit: 16, name: '蓝色小巴', key: 'carB' },
];
const cues = [
  ['warm', '林道巡航'],
  ['carA', '林间会车'],
  ['carB', '窄弯慢行'],
  ['pass', '湖畔超车'],
  ['climb', '稳频爬坡'],
  ['recover', '滑行恢复'],
  ['turn', '弯前减速'],
  ['energy', '桥上巡航'],
  ['sprint', '终点冲刺'],
];
const groups = [['warm'], ['carA', 'carB'], ['pass'], ['climb'], ['recover', 'turn'], ['energy', 'sprint']];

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
    this.drive = 0;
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
    this.offset = 1.52;
    this.steer = 0;
    this.lean = 0;
    this.events = [];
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
  enterStage() {
    this.stageTime = 0;
    if (this.stage === 1) this.spawnCar(0);
    if (this.stage === 2) this.rival = { s: this.s + 25, speed: 19, crank: 0.75, side: 2.48 };
    if (this.stage === 5) this.bridgeCalories = this.kcal;
  }
  spawnCar(index) {
    const info = encounters[index];
    this.cars.push({ ...info, index, s: this.s + info.distance, passed: false });
  }
  start() {
    if (this.mode === 'ready') {
      this.drive = 22;
      this.speed = 0;
      this.autoAt = 0;
      this.brakeUntil = 0;
      this.parked = false;
      this.grade = gradient(this.s);
      if (this.stage === 4) {
        this.bpm = 151;
        this.history[0].heart = this.bpm;
      }
    }
    if (this.mode !== 'finished') this.mode = 'riding';
  }
  pause() {
    if (this.mode === 'riding') this.mode = 'paused';
  }
  adjust(amount) {
    if (this.mode !== 'riding' || !amount) return;
    if (this.parked && amount < 0) return;
    if (amount > 0 && this.parked) this.drive = 17;
    this.drive = clamp(this.drive + amount, 0, 40);
    if (this.drive < 0.08) this.drive = 0;
    this.parked = this.drive === 0;
    if (amount < 0) {
      this.brakeUntil = this.seconds + 0.84;
    } else {
      this.brakeUntil = 0;
    }
    this.autoAt = this.seconds + (this.drive < 22 ? 5.2 : 7.5);
    if (this.drive > 22 && this.s >= 590 && this.s < 1000 && !this.done.pass) this.autoAt = this.seconds + 17;
    if (this.drive > 22 && this.s >= 2100) this.autoAt = this.seconds + 42;
  }
  pedal(dt, input) {
    if (input.drive) this.adjust(input.drive * dt * 7.3);
    const grade = (this.grade = gradient(this.s));
    const meeting = this.s >= 212 && this.s < 610 && this.done.carB === undefined;
    const bendAhead = this.s >= 1600 && this.s < 1860 && !this.done.turn;
    const held = this.drive < 22 && (meeting || bendAhead);
    if (!this.parked && !input.drive && this.seconds > this.autoAt) {
      // A deliberate slowdown persists around traffic. Once clear, return to a normal effort.
      const target = held ? Math.max(this.drive, meeting ? 13.5 : 10) : 22;
      const recovery = 1 - Math.exp(-dt / 2.6);
      this.drive += clamp((target - this.drive) * recovery, -1.18 * dt, 1.65 * dt);
      if (Math.abs(target - this.drive) < 0.012) this.drive = target;
    }
    const effort = this.drive,
      up = Math.max(0, grade),
      down = Math.max(0, -grade);
    // The same effort is slower up a hill and is helped by gravity downhill.
    const incline = Math.min(effort * 0.56, up * (0.85 + 0.025 * Math.max(0, 22 - effort)));
    const glide = down * 1.18 * smooth(0, 10, effort);
    const target = this.parked ? 0 : clamp(effort + glide - incline, 0, 40);
    const braking = input.drive < 0 || this.seconds < this.brakeUntil || this.parked;
    const loss = braking ? 8.4 : 3.65;
    const limit = 4.55 - 0.036 * this.speed + 0.075 * down;
    const response = braking ? 2.18 : 1.12;
    this.speed = clamp(
      this.speed + clamp((target - this.speed) * (1 - Math.exp(-dt * response)), -loss * dt, limit * dt),
      0,
      40,
    );
    if (this.speed < 0.04 && this.parked) this.speed = 0;
    const moving = clamp(this.speed / Math.max(5, target), 0, 1);
    const idealCadence = clamp(effort * 3.24 + up * 1.05 - down * 0.4, 0, 134) * Math.sqrt(moving);
    this.rpm = mix(this.rpm, idealCadence, 1 - Math.exp(-dt * 2.85));
    if (this.speed === 0 && this.parked && this.rpm < 1) this.rpm = 0;
    this.crank = (this.crank + (this.rpm / 60) * dt * Math.PI * 2) % (2 * Math.PI);
    return moving;
  }
  fire(key, success, label) {
    if (this.done[key] !== undefined) return;
    this.done[key] = success;
    this.events.push({ type: success ? 'success' : 'notice', label, key });
  }
  sustain(key, valid, dt, goal, label) {
    if (this.done[key]) return;
    this.hold[key] = valid ? (this.hold[key] || 0) + dt : 0;
    if (this.hold[key] >= goal) this.fire(key, true, label);
  }
  tick(dt, input = {}) {
    if (this.mode !== 'riding') return;
    const moving = this.pedal(dt, input),
      grade = this.grade;
    // Starting in a downhill section at high effort must not count as recovery while speed builds.
    const demand = this.drive * 2.35 + Math.max(grade, 0) * 3.08 + Math.min(grade, 0) * 1.2;
    const exertion = clamp(demand, 0, 112) * smooth(0, 4, this.drive);
    const pulse = 74 + exertion + Math.sin(this.seconds * 0.81) * 1.35 + Math.sin(this.seconds * 0.27) * 1.15;
    this.bpm = mix(this.bpm, pulse, 1 - Math.exp(-dt / (pulse > this.bpm ? 10 : 13)));
    const power =
      Math.max(0, 0.0115 * this.drive ** 3 + 1.78 * this.drive + Math.max(0, grade) * this.speed * 1.64) *
      moving;
    this.kcal += (power / 980 + 0.012 * moving) * dt;
    this.seconds += dt;
    this.stageTime += dt;
    this.maxSpeed = Math.max(this.maxSpeed, this.speed);
    this.cadenceIntegral += this.rpm * dt;
    this.heartIntegral += this.bpm * dt;
    const previous = this.s;
    this.s = Math.min(this.to, this.s + (this.speed / 3.6) * dt);
    if (this.seconds >= this.nextSample && this.s < this.to) {
      this.record();
      this.nextSample++;
    }
    const nextStage = stageAt(this.s);
    if (this.stage !== nextStage && this.s < this.to) {
      this.stage = nextStage;
      this.enterStage();
      this.events.push({ type: 'stage', label: stages[this.stage].name });
    }
    this.updateEncounters(dt, previous);
    this.updatePosition(dt, input.steer || 0);
    if (this.s >= this.to) {
      this.mode = 'finished';
      this.record();
      this.events.push({ type: 'finish', label: '抵达终点' });
    }
  }
  updateEncounters(dt, previous) {
    if (this.stage === 0)
      this.sustain('warm', this.speed >= 19.95 && this.speed < 24.05, dt, 6, '节奏稳住了，继续沿林道前行');
    if (previous < encounters[1].start && this.s >= encounters[1].start && this.stage === 1) this.spawnCar(1);
    for (const car of this.cars) {
      car.s -= (dt * car.speed) / 3.6;
      if (!car.passed && car.s <= this.s) {
        car.passed = true;
        const ok = this.speed < car.limit + 0.05;
        const passed = car.index === 0 ? '第一辆车已通过，留意下个弯口' : '会车顺利，恢复巡航速度';
        this.fire(car.key, ok, ok ? passed : '来车已通过，下个弯提前减速');
      }
    }
    this.cars = this.cars.filter((car) => car.s > this.s - 32);
    if (this.rival) {
      const rider = this.rival;
      const gap = rider.s - this.s;
      const pace = 19 * (1 - smooth(38, 58, gap)) * (1 - smooth(963, 993, rider.s));
      rider.speed = mix(rider.speed, pace, 1 - Math.exp(-dt));
      rider.s += (rider.speed * dt) / 3.6;
      rider.crank = (rider.crank + dt * rider.speed * 0.36) % (2 * Math.PI);
      if (this.stage === 2 && gap <= -3 && this.speed >= 25.95)
        this.fire('pass', true, '已拉开车距，回到巡航线');
      if ((this.done.pass && gap < -38) || this.s >= 1000) this.rival = null;
    }
    if (this.stage === 3)
      this.sustain('climb', this.rpm >= 75.5 && this.rpm < 88.5, dt, 10, '踏频很稳，保持节奏就能登顶');
    if (this.stage === 4) {
      if (this.s < 1650)
        this.sustain('recover', this.bpm <= 140.49 && this.speed >= 6, dt, 5, '心率已回落，留意前方弯道');
      else this.sustain('turn', this.speed <= 22.05 && this.speed >= 6, dt, 6, '弯道已过，准备进入湖区');
    }
    if (this.stage === 5) {
      if (this.s < 2140 && this.kcal - this.bridgeCalories >= 6)
        this.fire('energy', true, '桥上巡航达标，准备最后一程');
      if (this.s >= 2180 && this.sprintStart === null) {
        this.sprintStart = this.seconds;
        this.events.push({ type: 'stage', label: '最后 220 米' });
      }
      if (this.s >= length) {
        this.fire(
          'sprint',
          this.seconds - this.sprintStart <= 30,
          '最后 220 米用时 ' + (this.seconds - this.sprintStart).toFixed(1) + ' 秒',
        );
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
  target() {
    const car = this.cars.find((item) => !item.passed);
    if (car) return { icon: 'car', s: car.s, side: -1.83, height: car.index ? 2.22 : 1.86 };
    if (this.rival && !this.done.pass && this.rival.s > this.s) {
      return { icon: 'bike', s: this.rival.s, side: this.rival.side, height: 1.88 };
    }
    return null;
  }
  speedRange() {
    if (this.stage === 0) {
      if (this.s >= 215) return [0, 18];
      if (!this.done.warm) return [20, 24];
    }
    if (this.stage === 1) {
      const car = this.cars.find((item) => !item.passed);
      if (car) return [0, car.limit];
      if (this.s < 444) return [0, 16];
    }
    if (this.stage === 2 && !this.done.pass) return [26, 40];
    if (this.stage === 4 && this.s >= 1650 && !this.done.turn) return [6, 22];
    if (this.stage === 5 && this.s >= 2140 && this.s < 2180) return [28, 40];
    return [0, 0];
  }
  guide() {
    const ahead = stages[this.stage].end - this.s;
    const progress = (key, seconds) => clamp((this.hold[key] || 0) / seconds, 0, 1);
    const held = (key, seconds) =>
      Math.min(seconds, Math.floor(this.hold[key] || 0)) + ' / ' + seconds + ' 秒';
    const msg = (icon, title, text, metric, footer = '', value = 0, good = false) => ({
      icon,
      title,
      text,
      metric,
      footer,
      value,
      good,
    });
    const cruise = (title, detail) =>
      msg(
        'route',
        title,
        detail,
        'distance',
        '距路段终点 ' + distanceText(ahead),
        1 - ahead / (stages[this.stage].end - stages[this.stage].start),
        true,
      );
    if (this.speed === 0 && this.drive === 0 && this.mode === 'riding')
      return msg('speed', '停下歇一会儿', '重新踩踏，沿公路继续前进。', 'speed');
    switch (this.stage) {
      case 0:
        if (ahead <= 85)
          return msg(
            'car',
            '前方进入窄弯',
            '**' + distanceText(ahead) + '** 后会车，提前降至 **18 km/h** 以内。',
            'speed',
            '即将进入松溪弯道',
            1 - ahead / 85,
          );
        if (this.done.warm) return cruise('林道巡航', '沿着青色箭头通过弯道，下一段会有车辆迎面驶来。');
        return msg(
          'speed',
          '林间热身',
          '沿青色箭头骑行，以 **20–24 km/h** 巡航 **6 秒**。',
          'speed',
          held('warm', 6),
          progress('warm', 6),
        );
      case 1: {
        const car = this.cars.find((c) => !c.passed);
        if (car)
          return msg(
            'car',
            '前方来车',
            '一辆' + car.name + '正驶来。靠右骑行，把速度降到 **' + car.limit + ' km/h** 以内。',
            'speed',
            '相距 ' + distanceText(car.s - this.s),
            1 - (car.s - this.s) / car.distance,
          );
        if (this.s < 444)
          return msg(
            'car',
            '注意下一个弯口',
            '前方还有一处窄弯，保持在 **16 km/h** 以内通过。',
            'speed',
            '距弯口 ' + distanceText(444 - this.s),
            1 - (444 - this.s) / 144,
          );
        return cruise('会车路段已通过', '视野开阔了，恢复到 **22 km/h** 左右，准备追上湖边的骑友。');
      }
      case 2: {
        if (this.done.pass) return cruise('顺着湖岸巡航', '你已经超过了蓝衣骑手。前方即将爬坡，留些体力。');
        const gap = (this.rival?.s ?? this.s - 40) - this.s;
        if (gap <= -3)
          return msg(
            'bike',
            '拉开车距',
            '已经领先，提速至 **26 km/h** 以上，巩固优势。',
            'speed',
            '领先 ' + distanceText(-gap),
            clamp(this.speed / 26, 0, 1),
          );
        if (gap <= 0)
          return msg(
            'bike',
            '拉开车距',
            '从左侧通过，保持 **26 km/h** 以上，直到领先 **3 米**。',
            'speed',
            '领先 ' + distanceText(-gap),
            clamp(-gap / 3, 0, 1),
          );
        return msg(
          'bike',
          '追上蓝衣骑手',
          '提速至 **26 km/h** 以上，从左侧超过骑友。',
          'speed',
          '相距 ' + distanceText(gap),
          clamp(1 - gap / 28, 0, 1),
        );
      }
      case 3:
        if (this.done.climb && Math.round(this.bpm) > 150)
          return msg(
            'heart',
            '调整呼吸',
            '坡顶就在前面，稍微松一点，让心率回落到 **150 bpm** 以内。',
            'heart',
            '距坡顶 ' + distanceText(ahead),
            1 - ahead / 410,
          );
        if (this.done.climb)
          return cruise(
            '稳稳登顶',
            '保持均匀踩踏。距离山脊还有 **' + distanceText(ahead) + '**，下坡后放松双腿。',
          );
        return msg(
          'cadence',
          '稳住踏频',
          '上坡已自动换轻挡。把踏频稳在 **76–88 rpm**，保持 **10 秒**。',
          'cadence',
          held('climb', 10),
          progress('climb', 10),
        );
      case 4:
        if (this.s < 1650 && !this.done.recover)
          return msg(
            'heart',
            '下坡放松',
            '借着下坡放轻踩踏，让心率回到 **140 bpm** 以内，保持 **5 秒**。',
            'heart',
            held('recover', 5),
            progress('recover', 5),
          );
        if (this.s < 1650)
          return msg(
            'wind',
            '顺坡滑行',
            '呼吸平稳了。距下个急弯还有 **' + distanceText(1650 - this.s) + '**，准备减速。',
            'distance',
            '前方连续弯道',
            1 - (1650 - this.s) / 240,
          );
        if (!this.done.turn)
          return msg(
            'turn',
            '前方急弯',
            '弯心就在前方，减速至 **22 km/h** 以内，平稳骑过 **6 秒**。',
            'speed',
            held('turn', 6),
            progress('turn', 6),
          );
        return cruise('沿山脊下行', '远处就是跨湖大桥，直道上再提速。');
      default: {
        if (this.s < 2140 && !this.done.energy) {
          const gain = this.kcal - this.bridgeCalories;
          return msg(
            'fire',
            '迎风过桥',
            '顶着湖风持续踩踏，在离开长桥前再消耗 **6 kcal**。',
            'calories',
            '本段 +' + gain.toFixed(1) + ' / 6 kcal',
            gain / 6,
          );
        }
        if (this.s < 2180)
          return msg(
            'flag',
            '准备冲线',
            '还有 **' + distanceText(2180 - this.s) + '** 进入计时段，提前加速到 **28 km/h** 以上。',
            'speed',
            '终点拱门就在前方',
            clamp(1 - (2180 - this.s) / 320, 0, 1),
          );
        const remaining = 30 - (this.seconds - this.sprintStart);
        if (remaining <= 0)
          return cruise('穿过终点拱门', '保持自己的节奏，最后 **' + distanceText(ahead) + '** 就到终点。');
        return msg(
          'flag',
          '最后的直道',
          '还剩 **' + distanceText(ahead) + '**，倒计时结束前穿过终点拱门。',
          'time',
          '剩余 ' + clock(Math.ceil(remaining)),
          remaining / 30,
        );
      }
    }
  }
}

export { encounters, cues, Ride };
