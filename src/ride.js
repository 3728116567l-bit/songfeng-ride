import { length, stages, stageAt, gradient, clamp, mix, smooth, distanceText, clock } from './route.js';
import { crossing, yieldToWalker } from './crossing.js';

export const maxSpeed = 40;
const encounters = [
  { start: 300, distance: 128, speed: 31, limit: 18, name: '橙色旅行车', key: 'carA' },
  { start: 444, distance: 142, speed: 37, limit: 16, name: '蓝色小巴', key: 'carB' },
];
const cues = [
  ['warm', '林道巡航'],
  ['walk', '行人过街'],
  ['carA', '林间会车'],
  ['carB', '窄弯慢行'],
  ['pass', '湖畔超车'],
  ['climb', '稳频爬坡'],
  ['recover', '滑行恢复'],
  ['turn', '弯前减速'],
  ['energy', '桥上巡航'],
  ['sprint', '终点冲刺'],
];
const groups = [['warm', 'walk'], ['carA', 'carB'], ['pass'], ['climb'], ['recover', 'turn'], ['energy', 'sprint']];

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
    if (this.stage === 2) this.rival = { s: this.s + 25, speed: 20, crank: 0.75, side: 2.48 };
    if (this.stage === 5) this.bridgeCalories = this.kcal;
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
    }
    if (this.mode !== 'finished') this.mode = 'riding';
  }
  pause() {
    if (this.mode === 'riding') this.mode = 'paused';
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
    this.speed = yieldToWalker(this, nextSpeed, dt);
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
    this.events.push({ type: success ? 'success' : 'notice', label, key });
  }
  sustain(key, valid, dt, goal, label) {
    if (this.done[key]) return;
    this.hold[key] = valid ? (this.hold[key] || 0) + dt : 0;
    if (this.hold[key] >= goal) this.fire(key, true, label);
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
    if (this.stage === 0) {
      if (this.s < crossing.firstSight)
        this.sustain('warm', this.speed > 0, dt, 6, '已连续骑行 6 秒，留意前方路况。');
      if (previous < crossing.exit && this.s >= crossing.exit) {
        const passed = !this.overLimit && this.walk === 1;
        this.fire('walk', passed, passed ? '已减速礼让，安全通过斑马线。' : '过街时车速偏高，下次请提前减速。');
      }
    }
    if (previous < encounters[1].start && this.s >= encounters[1].start && this.stage === 1) this.spawnCar(1);
    for (const car of this.cars) {
      car.s -= (dt * car.speed) / 3.6;
      if (!car.passed && car.s <= this.s) {
        car.passed = true;
        const ok = Number(this.speed.toFixed(1)) < car.limit;
        const passed = car.index === 0 ? '第一辆车已通过，留意下个弯口' : '会车顺利，恢复巡航速度';
        this.fire(car.key, ok, ok ? passed : '来车已通过，下个弯提前减速');
      }
    }
    this.cars = this.cars.filter((car) => car.s > this.s - 32);
    if (this.rival) {
      const rider = this.rival;
      const gap = rider.s - this.s;
      const pace = 20 * (1 - smooth(38, 58, gap)) * (1 - smooth(963, 993, rider.s));
      rider.speed = mix(rider.speed, pace, 1 - Math.exp(-dt));
      rider.s += (rider.speed * dt) / 3.6;
      rider.crank = (rider.crank + dt * rider.speed * 0.36) % (2 * Math.PI);
      if (this.stage === 2 && this.s - rider.s >= 3 && this.speed > rider.speed)
        this.fire('pass', true, '已超过蓝衣骑手，前方道路畅通。');
      if ((this.done.pass && gap < -38) || this.s >= 1000) this.rival = null;
    }
    if (this.stage === 3)
      this.sustain('climb', this.rpm >= 35, dt, 10, '踏频很稳，保持节奏就能登顶');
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
  get atCrossing() {
    return this.stage === 0 && this.s >= crossing.firstSight && this.s < crossing.exit;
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
    if (this.atCrossing) {
      const remaining = crossing.center - this.s;
      const limit = '限速 **' + crossing.limit + ' km/h**。';
      let hint = '前方有行人，' + limit;
      if (this.walk === 1) hint = '行人已通过，' + limit;
      else if (this.walk > 0) hint = this.speed > 0 ? '请礼让行人，' + limit : '请稍候，等行人通过。';
      return msg(
        'walk',
        '行人过街',
        hint,
        'speed',
        this.s < crossing.stripeStart ? '距斑马线 ' + distanceText(remaining) : '正在通过斑马线',
        (this.s - crossing.firstSight) / (crossing.exit - crossing.firstSight),
      );
    }
    if (this.speed === 0 && this.mode === 'riding')
      return msg('speed', this.distance ? '继续骑行' : '准备起步', '轻踩踏板，沿公路向前骑行。', 'speed');
    switch (this.stage) {
      case 0:
        if (ahead <= 48)
          return msg(
            'car',
            '前方进入窄弯',
            '**' + distanceText(ahead) + '** 后会车，提前减速至 **18 km/h** 以下。',
            'speed',
            '即将进入松溪弯道',
            1 - ahead / 48,
          );
        if (this.done.warm) return cruise('林道巡航', '沿着青色箭头通过弯道，下一段会有车辆迎面驶来。');
        return msg(
          'speed',
          '林间热身',
          '沿林道连续骑行 **6 秒**，让双腿热起来。',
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
            '一辆' + car.name + '正迎面驶来，靠右减速至 **' + car.limit + ' km/h** 以下。',
            'speed',
            '相距 ' + distanceText(car.s - this.s),
            1 - (car.s - this.s) / car.distance,
          );
        if (this.s < 444)
          return msg(
            'car',
            '注意下一个弯口',
            '前方还有一处窄弯，请减速至 **16 km/h** 以下。',
            'speed',
            '距弯口 ' + distanceText(444 - this.s),
            1 - (444 - this.s) / 144,
          );
        return cruise('会车路段已通过', '视野开阔了，沿湖岸继续前进。');
      }
      case 2: {
        if (this.done.pass) return cruise('顺着湖岸巡航', '你已经超过了蓝衣骑手。前方即将爬坡，留些体力。');
        const gap = (this.rival?.s ?? this.s - 40) - this.s;
        if (gap <= 0)
          return msg(
            'bike',
            '拉开车距',
            '继续向前，和骑友拉开 **3 米** 车距。',
            'speed',
            '领先 ' + distanceText(-gap),
            clamp(-gap / 3, 0, 1),
          );
        return msg(
          'bike',
          '追上蓝衣骑手',
          this.rival.speed >= 0.5
            ? '前方骑友的速度是 **' + Math.round(this.rival.speed) + ' km/h**，加速从左侧超过他。'
            : '前方骑友正在等你，加速从左侧超过他。',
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
          '坡度正在增加，保持连续踩踏 **10 秒**，别让踏频掉下来。',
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
            '还有 **' + distanceText(2180 - this.s) + '** 进入计时段，提前加速，准备冲线。',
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
