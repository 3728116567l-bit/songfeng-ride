import { clamp } from './route.js';
import { maxSpeed } from './ride.js';

class RideAudio {
  constructor() {
    this.enabled = false;
    this.cuesEnabled = true;
  }
  unlock() {
    if (!this.enabled && !this.cuesEnabled) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new Audio();
        this.mix = null;
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {}
  }
  completed() {
    if (!this.cuesEnabled) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + 0.012,
      tone = ctx.createOscillator(),
      gain = ctx.createGain();
    tone.frequency.setValueAtTime(659.255, t);
    tone.frequency.setValueAtTime(987.767, t + 0.121);
    gain.gain.setValueAtTime(0.0001, t);
    for (const [v, dt] of [
      [0.128, 0.012],
      [0.0001, 0.118],
      [0.117, 0.136],
      [0.0001, 0.545],
    ])
      gain.gain.exponentialRampToValueAtTime(v, t + dt);
    tone.connect(gain);
    gain.connect(ctx.destination);
    tone.onended = () => {
      tone.disconnect();
      gain.disconnect();
    };
    tone.start(t);
    tone.stop(t + 0.56);
  }
  init() {
    if (this.mix) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    this.mix = ctx.createGain();
    this.mix.gain.value = 0.46;
    this.mix.connect(ctx.destination);
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const air = (frequency, type) => {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        level = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = 0.6;
      source.connect(filter);
      filter.connect(level);
      level.connect(this.mix);
      level.gain.value = 0;
      source.start();
      return { source, filter, level };
    };
    this.wind = air(420, 'lowpass');
    this.tyres = air(2650, 'bandpass');
    this.passing = air(200, 'bandpass');
  }
  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      try {
        this.init();
      } catch {
        this.enabled = false;
      }
    }
    if (!this.mix) return (this.enabled = false);
    this.mix.gain.setTargetAtTime(this.enabled ? 0.46 : 0, this.ctx.currentTime, 0.02);
    if (this.enabled) this.ding('start');
    return this.enabled;
  }
  ding(type) {
    if (!this.enabled) return;
    const notes = {
      start: [493.88, 739.99],
      success: [783.99, 987.77, 1174.66],
      stage: [659.26, 880],
      finish: [523.25, 659.26, 783.99, 1046.5],
      notice: [392],
      shift: [310],
    }[type] || [740];
    const ctx = this.ctx;
    notes.forEach((hz, i) => {
      const t = ctx.currentTime + i * 0.092,
        osc = ctx.createOscillator(),
        gain = ctx.createGain();
      const volume = type === 'shift' ? 0.05 : 0.16;
      osc.type = 'sine';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (type === 'shift' ? 0.07 : 0.55));
      osc.connect(gain);
      gain.connect(this.mix);
      osc.start(t);
      osc.stop(t + 0.59);
    });
  }
  update(ride) {
    if (!this.enabled) return;
    const t = this.ctx.currentTime;
    const moving = ride.mode === 'riding';
    const fast = moving ? clamp(ride.speed / maxSpeed, 0, 1) : 0;
    this.wind.level.gain.setTargetAtTime(Math.pow(fast, 0.8) * 0.72, t, 0.18);
    this.wind.filter.frequency.setTargetAtTime(195 + fast * 690 + 34 * Math.sin(t * 0.95), t, 0.14);
    this.tyres.level.gain.setTargetAtTime(fast * 0.052 * (1 + 0.12 * Math.sin(ride.distance * 1.8)), t, 0.08);
    this.tyres.source.playbackRate.setTargetAtTime(0.5 + fast, t, 0.15);
    const gap = ride.cars.length ? ride.cars[0].s - ride.s : 240;
    const near = moving ? Math.exp(-Math.abs(gap) / 7) : 0;
    this.passing.filter.frequency.setTargetAtTime(gap > 0 ? 322 : 178, t, 0.11);
    this.passing.level.gain.setTargetAtTime(near * 1.7, t, 0.12);
  }
}

export { RideAudio };
