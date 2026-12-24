import { arcadeOutput } from "../shared/sound";
import { BEAT, LEAD_IN, LOOP_BEATS } from "./engine";
import track from "./twist.wav?url";

const LOOP = BEAT * LOOP_BEATS;

// Estimate the sample reaching the listener, rather than the next render quantum.
function audibleTime(ctx: AudioContext, now: number) {
  const stamp = ctx.getOutputTimestamp?.();
  if (stamp?.contextTime && stamp.performanceTime && Math.abs(now - stamp.performanceTime) < 250)
    return Math.min(ctx.currentTime, stamp.contextTime + (now - stamp.performanceTime) / 1000);
  return ctx.currentTime - (ctx.baseLatency || 0) - (ctx.outputLatency || 0);
}

export class SongClock {
  private anchor = 0;
  private position = 0;
  private active = false;
  paused = false;
  private output?: GainNode | undefined;
  private source?: AudioBufferSourceNode | undefined;
  private mix?: GainNode | undefined;
  private buffer: AudioBuffer | undefined;
  private decoding = false;
  private bytes?: Promise<ArrayBuffer | null>;

  preload() {
    if (typeof window.fetch !== "function") return;
    this.bytes ??= fetch(track)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  }

  start() {
    this.stop();
    this.active = true;
    this.position = 0;
    this.paused = false;
    this.anchor = performance.now() / 1000;
    this.read();
  }

  read() {
    if (!this.active || this.paused) return this.position;
    const now = performance.now();
    const bus = arcadeOutput();
    const ctx = bus?.context as AudioContext | undefined;
    const time = ctx ? audibleTime(ctx, now) : now / 1000;
    // Keep chart time continuous if audio becomes available partway through a round.
    if (bus !== this.output) {
      this.disconnect();
      this.anchor = time - this.position;
      this.output = bus;
    }
    this.position = Math.max(this.position, time - this.anchor);
    if (ctx && bus && !this.source) {
      if (this.buffer) this.schedule(ctx, bus, this.buffer);
      else if (this.bytes && !this.decoding) {
        this.decoding = true;
        void this.bytes
          .then((data) => (data ? ctx.decodeAudioData(data) : null))
          .then((buffer) => {
            if (buffer) this.buffer = buffer;
          })
          .catch(() => {
            /* Keep the silent chart playable if decoding is unavailable. */
          });
      }
    }
    return this.position;
  }

  private schedule(ctx: AudioContext, bus: GainNode, buffer: AudioBuffer) {
    const first = this.anchor + LEAD_IN;
    const when = Math.max(ctx.currentTime + 0.025, first);
    try {
      const source = (this.source = ctx.createBufferSource());
      const mix = (this.mix = ctx.createGain());
      source.buffer = buffer;
      source.loop = true;
      source.loopEnd = LOOP;
      mix.gain.setValueAtTime(0, when);
      mix.gain.linearRampToValueAtTime(0.62, when + 0.008);
      source.connect(mix);
      mix.connect(bus);
      // A late decode or a resumed round joins the same beat, even after many loops.
      source.start(when, (when - first) % LOOP);
    } catch {
      this.disconnect();
      this.buffer = undefined;
    }
  }

  pause() {
    if (!this.active || this.paused) return;
    this.read();
    this.disconnect();
    this.paused = true;
  }
  resume() {
    if (!this.paused) return;
    this.anchor = performance.now() / 1000 - this.position;
    this.paused = false;
    this.read();
  }
  stop() {
    this.active = false;
    this.paused = false;
    this.disconnect();
  }
  private disconnect() {
    try {
      this.source?.stop();
    } catch {
      /* A source may have failed before start. */
    }
    this.source?.disconnect();
    this.mix?.disconnect();
    this.source = undefined;
    this.mix = undefined;
    this.output = undefined;
  }
}
