// The bundle carries all clips, so file:// needs neither a server nor an installed voice.
import scripts from './prompts.json';
const clips = __VOICE_ASSETS__;

export class CoachVoice {
  constructor(audio, warn) {
    this.audio = audio;
    this.warn = warn;
    this.buffers = new Map();
  }
  stop() {
    this.pending = null;
    const current = this.current;
    this.current = null;
    if (!current) return;
    current.source.onended = null;
    current.source.stop();
    current.source.disconnect();
    current.ride.log('语音中断', current.id, current.task);
  }
  pause() {
    this.interrupted = this.current?.id || this.pending?.id;
    this.stop();
  }
  resume(ride) {
    if (this.interrupted) this.play(ride, this.interrupted);
    this.interrupted = null;
  }
  reset() {
    this.stop();
    this.interrupted = null;
    this.last = null;
  }
  async play(ride, id, feedback = false) {
    if (!id || !scripts[id]) return;
    if (!feedback && id !== 'breathe') this.last = id;
    if (!this.audio.cuesEnabled) return;
    // Never cut a spoken instruction short for a confirmation.
    if (feedback && (this.current || this.pending)) return;
    this.stop();
    const job = { id, task: ride.task, ride };
    this.pending = job;
    try {
      this.audio.unlock();
      const ctx = this.audio.ctx;
      if (!ctx) throw new Error('Web Audio unavailable');
      if (!this.buffers.has(id)) {
        const bytes = Uint8Array.from(atob(clips[id]), c => c.charCodeAt(0));
        this.buffers.set(id, ctx.decodeAudioData(bytes.buffer));
      }
      const buffer = await this.buffers.get(id);
      if (this.pending !== job) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => {
        if (this.current !== job) return;
        source.disconnect();
        this.current = null;
        ride.log('语音结束', id, job.task);
      };
      source.start();
      this.pending = null;
      job.source = source;
      this.current = job;
      ride.log('语音开始', id, job.task);
    } catch {
      if (this.pending !== job) return;
      this.buffers.delete(id);
      this.pending = null;
      ride.log('语音播放失败', id, job.task);
      this.warn('无法播放语音，请检查浏览器声音设置');
    }
  }
}

