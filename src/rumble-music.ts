import type { JoyConSide } from "./joycon";
import { DEFAULT_TONE_AMPLITUDE, type RumbleTone } from "./rumble";

export interface RumbleSegment {
  start: number;
  duration: number;
  leftFrequency: number;
  rightFrequency: number;
}

export interface RumbleScore {
  name: string;
  segments: RumbleSegment[];
}

export interface RumbleTarget {
  side: JoyConSide;
  rumbleTones(left: RumbleTone | null, right: RumbleTone | null): Promise<void>;
  rumbleStop(): Promise<void>;
}

export function scoreDuration(score: RumbleScore): number {
  const last = score.segments.at(-1);
  return last ? last.start + last.duration : 0;
}

/** JSON scores use seconds and Hz; a zero frequency represents a rest. */
export function parseRumbleScore(value: unknown, name = "Imported tune"): RumbleScore {
  const object = value && typeof value === "object" ? value as Record<string, unknown> : null;
  const raw = Array.isArray(value) ? value : object?.segments;
  if (!Array.isArray(raw) || !raw.length || raw.length > 20_000) {
    throw new Error("A score needs between 1 and 20,000 segments.");
  }
  let previousEnd = 0;
  const pitch = (v: unknown): v is number => typeof v === "number" &&
    Number.isFinite(v) && (v === 0 || (v >= 41 && v <= 1252));
  const segments = raw.map((item: unknown, index): RumbleSegment => {
    if (!item || typeof item !== "object") throw new Error(`Invalid segment ${index + 1}.`);
    const segment = item as Record<string, unknown>;
    const { start, duration } = segment;
    const leftFrequency = segment.leftFrequency ?? segment.frequency;
    const rightFrequency = segment.rightFrequency ?? segment.frequency;
    if (typeof start !== "number" || !Number.isFinite(start) || start < 0 ||
        typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0 ||
        start + duration > 600 || start < previousEnd - 0.000001 ||
        !pitch(leftFrequency) || !pitch(rightFrequency)) {
      throw new Error(`Invalid segment ${index + 1}: use non-overlapping times (up to 600 s) and pitches of 0 or 41–1252 Hz.`);
    }
    previousEnd = start + duration;
    return { start, duration, leftFrequency, rightFrequency };
  });
  const title = typeof object?.name === "string" ? object.name.trim().slice(0, 120) : name;
  return { name: title || name, segments };
}

export interface PlaybackClock {
  now(): number;
  wait(milliseconds: number, signal: AbortSignal): Promise<void>;
}

const clock: PlaybackClock = {
  now: () => performance.now(),
  wait: (ms, signal) => new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish, { once: true });
  }),
};

export interface PlaybackOptions {
  amplitude?: number;
  speed?: number;
  onProgress?: (fraction: number) => void;
}

/** One player owns all rumble output for a controller or linked L/R pair. */
export class RumblePlayer {
  private generation = 0;
  private active: { abort: AbortController; done: Promise<void> } | null = null;

  constructor(private targets: readonly RumbleTarget[], private time: PlaybackClock = clock) {}

  async play(input: RumbleScore, options: PlaybackOptions = {}): Promise<void> {
    const score = parseRumbleScore(input);
    const amplitude = options.amplitude ?? DEFAULT_TONE_AMPLITUDE;
    const speed = options.speed ?? 1;
    if (!this.targets.length) throw new Error("Connect a controller first.");
    if (!Number.isFinite(amplitude) || amplitude < 0 || amplitude > 0.6 ||
        !Number.isFinite(speed) || speed < 0.5 || speed > 2) {
      throw new RangeError("Use strength 0–60% and speed 0.5–2×.");
    }
    const generation = ++this.generation;
    const previous = this.active;
    previous?.abort.abort();
    await previous?.done.catch(() => {});
    if (generation !== this.generation) return;
    const active = { abort: new AbortController(), done: Promise.resolve() };
    this.active = active;
    active.done = this.run(score, amplitude, speed, active.abort.signal, options.onProgress)
      .finally(() => { if (this.active === active) this.active = null; });
    await active.done;
  }

  async stop(): Promise<void> {
    ++this.generation;
    const active = this.active;
    if (active) {
      active.abort.abort();
      await active.done;
    } else {
      await this.silence();
    }
  }

  private async silence() {
    const results = await Promise.allSettled(this.targets.map((target) => target.rumbleStop()));
    const failed = results.find((result) => result.status === "rejected");
    if (failed?.status === "rejected") throw failed.reason;
  }

  private async run(score: RumbleScore, amplitude: number, speed: number, signal: AbortSignal,
                    onProgress?: (fraction: number) => void) {
    const origin = this.time.now();
    const duration = scoreDuration(score);
    let index = 0;
    try {
      onProgress?.(0);
      while (!signal.aborted) {
        const elapsed = (this.time.now() - origin) / 1000 * speed;
        // Skip expired notes after Bluetooth stalls instead of bursting them out.
        while (index < score.segments.length &&
               score.segments[index]!.start + score.segments[index]!.duration <= elapsed) index++;
        const segment = score.segments[index];
        if (!segment) { onProgress?.(1); break; }
        const resting = elapsed < segment.start;
        const end = resting ? segment.start : segment.start + segment.duration;
        const tone = (frequency: number): RumbleTone | null =>
          frequency === 0 || resting ? null : { frequency, amplitude };
        const left = tone(segment.leftFrequency);
        const right = tone(segment.rightFrequency);
        await Promise.all(this.targets.map((target) => {
          // A lone Joy-Con plays the melody, regardless of its physical side.
          if (this.targets.length === 1 && target.side !== "pro") {
            return target.rumbleTones(target.side === "left" ? right : null,
                                      target.side === "right" ? right : null);
          }
          return target.rumbleTones(left, right);
        }));
        if (signal.aborted) break;
        onProgress?.(Math.min(1, elapsed / duration));
        const deadline = origin + end * 1000 / speed;
        await this.time.wait(Math.max(0, Math.min(25, deadline - this.time.now())), signal);
      }
    } finally {
      await this.silence();
    }
  }
}
