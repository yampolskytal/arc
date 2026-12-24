import { useSyncExternalStore } from "react";

// Start/end Hz, duration and minimum interval (ms), peak level, timbre.
// Each voice is a single non-looping sweep or a filtered noise transient.
type Patch = [number, number, number, number, number, OscillatorType | "noise"];
const patches = {
  menu: [500, 680, 65, 65, 0.09, "triangle"],
  start: [170, 850, 210, 200, 0.12, "triangle"],
  tick: [410, 310, 45, 65, 0.04, "square"],
  rotate: [330, 540, 80, 65, 0.06, "square"],
  lock: [200, 70, 95, 60, 0.13, "triangle"],
  jump: [190, 760, 155, 90, 0.075, "square"],
  climb: [220, 310, 60, 165, 0.08, "triangle"],
  collect: [790, 1210, 110, 60, 0.095, "triangle"],
  pellet: [360, 590, 70, 72, 0.065, "triangle"],
  ghost: [920, 130, 180, 85, 0.09, "square"],
  hit: [135, 46, 168, 115, 0.1, "sawtooth"],
  miss: [158, 89, 95, 100, 0.07, "square"],
  shoot: [940, 110, 92, 115, 0.055, "square"],
  blast: [2000, 110, 165, 90, 0.18, "noise"],
  power: [275, 1250, 280, 160, 0.12, "triangle"],
  award: [220, 1260, 460, 340, 0.115, "triangle"],
  boss: [65, 210, 390, 300, 0.08, "sawtooth"],
  rev: [60, 172, 270, 240, 0.075, "sawtooth"],
  paddle: [275, 410, 84, 55, 0.07, "square"],
  brick: [570, 240, 92, 52, 0.065, "square"],
  check: [330, 170, 165, 120, 0.075, "square"],
  draw: [320, 290, 320, 250, 0.1, "triangle"],
  loss: [260, 42, 480, 350, 0.1, "sawtooth"],
  win: [255, 1330, 1050, 600, 0.15, "triangle"],
  clear: [1150, 260, 350, 180, 0.085, "square"],
  beat: [155, 48, 85, 110, 0.07, "sine"],
} satisfies Record<string, Patch>;
export type Sound = keyof typeof patches;
const defaults = { enabled: true, volume: 40 };
const key = "pavel-arcade:sound";
const listeners = new Set<() => void>();
let settings = defaults;
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useSound() {
  return useSyncExternalStore(
    subscribe,
    () => settings,
    () => defaults,
  );
}
let context: AudioContext | undefined, master: GainNode | undefined, noise: AudioBuffer | undefined;
let alternate = false;
let resumeAt = -Infinity;
const recent = new Map<Sound, number>();
type Voice = { stop: () => void; priority: number };
const voices = new Set<Voice>();
function safely(run: () => void) {
  try {
    run();
  } catch {
    /* A disabled or interrupted audio device must never interrupt play. */
  }
}
export function silence() {
  for (const v of voices) v.stop();
  recent.clear();
  alternate = false;
}
// App gain only attenuates the signal. Browser and device volume apply downstream.
function appGain() {
  return settings.enabled ? settings.volume / 100 : 0;
}
export function configure(enabled: boolean, volume: number) {
  settings = {
    enabled,
    volume: Number.isFinite(volume) ? Math.round(Math.max(0, Math.min(100, volume))) : 40,
  };
  if (!enabled || !settings.volume) silence();
  safely(() => {
    if (master) master.gain.value = appGain();
  });
  safely(() => localStorage.setItem(key, JSON.stringify(settings)));
  listeners.forEach((fn) => fn());
}
export function toggleSound() {
  configure(!settings.enabled, settings.volume);
  if (settings.enabled) {
    unlock();
    playSound("menu");
  }
}
export function unlock() {
  if (!settings.enabled || document.hidden) return;
  safely(() => {
    if (!context || context.state === "closed") {
      const Ctor =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      const gain = ctx.createGain();
      gain.gain.value = appGain();
      gain.connect(ctx.destination);
      context = ctx;
      master = gain;
      noise = undefined;
    }
    if (context.state !== "running") {
      const ctx = context;
      // A blocked resume can stay pending until the next real gesture.
      // Discard any queued effects from a previous attempt.
      if (performance.now() - resumeAt > 200) silence();
      resumeAt = performance.now();
      void ctx.resume().catch(() => {
        if (ctx === context) silence();
      });
    }
  });
}
export function installAudio() {
  safely(() => {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null");
    if (typeof raw?.enabled === "boolean" && typeof raw.volume === "number")
      configure(raw.enabled, raw.volume);
  });
  const gesture = (e: Event) => {
    if (!(e instanceof KeyboardEvent && e.repeat)) unlock();
  };
  const hide = () => {
    if (document.hidden) silence();
    else if (context?.state === "suspended") unlock();
  };
  const events = ["pointerdown", "keydown", "touchend", "click"];
  for (const type of events) window.addEventListener(type, gesture, true);
  document.addEventListener("visibilitychange", hide);
  window.addEventListener("pagehide", silence);
  return () => {
    for (const type of events) window.removeEventListener(type, gesture, true);
    document.removeEventListener("visibilitychange", hide);
    window.removeEventListener("pagehide", silence);
    silence();
    const ctx = context;
    context = undefined;
    noise = undefined;
    safely(() => master?.disconnect());
    master = undefined;
    safely(() => {
      void ctx?.close().catch(() => {});
    });
  };
}
function priority(id: Sound) {
  if (["win", "loss", "draw"].includes(id)) return 3;
  if (["award", "power", "clear", "boss", "hit", "check"].includes(id)) return 2;
  return ["tick", "shoot", "beat", "climb", "pellet", "menu"].includes(id) ? 0 : 1;
}
export function playSound(id: Sound, level = 1) {
  const ctx = context,
    bus = master;
  if (
    !ctx ||
    !bus ||
    !settings.enabled ||
    !settings.volume ||
    document.hidden ||
    ctx.state === "closed" ||
    (ctx.state !== "running" && performance.now() - resumeAt > 200)
  )
    return;
  const [from, to, ms, interval, peak, type] = patches[id];
  const volume = peak * Math.min(1, Math.max(0, level));
  const time = performance.now(),
    rank = priority(id);
  if (time - (recent.get(id) ?? -Infinity) < interval) return;
  if (rank === 3) silence();
  else if ([...voices].some((v) => v.priority === 3)) return;
  if (voices.size >= 4) {
    const victim = [...voices].sort((a, b) => a.priority - b.priority)[0];
    if (!victim || victim.priority >= rank) return;
    victim.stop();
  }
  recent.set(id, time);
  const nodes: AudioNode[] = [];
  let source: AudioScheduledSourceNode | undefined;
  const voice: Voice = {
    priority: rank,
    stop() {
      voices.delete(voice);
      if (source) {
        source.onended = null;
        safely(() => source?.stop());
      }
      nodes.forEach((node) => safely(() => node.disconnect()));
    },
  };
  try {
    const t = ctx.currentTime,
      end = t + ms / 1000;
    const gain = ctx.createGain();
    nodes.push(gain);
    gain.connect(bus);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.005);
    // Give the sweep time to travel before the release, especially on longer cues.
    gain.gain.linearRampToValueAtTime(volume * 0.6, t + ms * 0.00048);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    let pitch: AudioParam;
    if (type === "noise") {
      if (!noise) {
        noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.18), ctx.sampleRate);
        const data = noise.getChannelData(0);
        // Keep sound generation independent of gameplay randomness.
        let seed = 127;
        for (let i = 0; i < data.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          data[i] = seed / 2147483648 - 1;
        }
      }
      const src = ctx.createBufferSource();
      source = src;
      nodes.push(src);
      src.buffer = noise;
      const filter = ctx.createBiquadFilter();
      nodes.push(filter);
      filter.type = "lowpass";
      src.connect(filter);
      filter.connect(gain);
      pitch = filter.frequency;
    } else {
      const osc = ctx.createOscillator();
      source = osc;
      nodes.push(osc);
      osc.type = type;
      osc.connect(gain);
      pitch = osc.frequency;
    }
    pitch.setValueAtTime(id === "pellet" && alternate ? 560 : from, t);
    if (id === "pellet") alternate = !alternate;
    pitch.exponentialRampToValueAtTime(to, t + ms * 0.0007);
    source.onended = voice.stop;
    voices.add(voice);
    source.start(t);
    source.stop(end);
  } catch {
    voice.stop();
  }
}

// A game-owned track can share the unlocked context and the arcade volume.
// The game owns its source nodes and stops them when its round ends.
export function arcadeOutput() {
  return context?.state === "running" ? master : undefined;
}
