import { describe, expect, test } from "bun:test";
import { parseRumbleScore, RumblePlayer, scoreDuration, type PlaybackClock, type RumbleScore, type RumbleTarget } from "./rumble-music";
import { RUMBLE_TUNES } from "./rumble-tunes";
import type { RumbleTone } from "./rumble";

const score: RumbleScore = { name: "Duet", segments: [
  { start: 0, duration: 0.05, leftFrequency: 220, rightFrequency: 440 },
  { start: 0.075, duration: 0.025, leftFrequency: 0, rightFrequency: 660 },
] };

function fakeClock(): PlaybackClock & { milliseconds: number } {
  return {
    milliseconds: 0,
    now() { return this.milliseconds; },
    async wait(ms) { this.milliseconds += Math.max(0.001, ms); },
  };
}

function target(side: RumbleTarget["side"] = "pro") {
  const frames: [RumbleTone | null, RumbleTone | null][] = [];
  let stops = 0;
  return {
    side, frames,
    get stops() { return stops; },
    async rumbleTones(left: RumbleTone | null, right: RumbleTone | null) { frames.push([left, right]); },
    async rumbleStop() { stops++; },
  };
}

describe("score validation", () => {
  test("accepts mono and stereo JSON with seconds and Hz", () => {
    expect(parseRumbleScore([{ start: 0, duration: 1, frequency: 440 }], "Mono")).toEqual({
      name: "Mono", segments: [{ start: 0, duration: 1, leftFrequency: 440, rightFrequency: 440 }],
    });
    expect(parseRumbleScore(score)).toEqual(score);
    expect(scoreDuration(score)).toBeCloseTo(0.1);
  });

  test("rejects malformed, overlapping, non-finite, oversized, or out-of-range scores", () => {
    for (const value of [null, {}, [], [null], [{ start: 0, duration: 1 }],
      [{ start: 0, duration: 1, frequency: 0.1 }],
      [{ start: 0, duration: -1, frequency: 440 }],
      [{ start: -1, duration: 1, frequency: 440 }],
      [{ start: 0, duration: Infinity, frequency: 440 }],
      [{ start: NaN, duration: 1, frequency: 440 }],
      [{ start: 0, duration: 601, frequency: 440 }],
      [{ start: 0, duration: 1, frequency: 440 }, { start: 0.5, duration: 1, frequency: 440 }],
      Array(20_001).fill({ start: 0, duration: 1, frequency: 440 }),
    ]) expect(() => parseRumbleScore(value)).toThrow();
  });

  test("all bundled tunes validate, and two-voice presets have independent voices", () => {
    expect(RUMBLE_TUNES).toHaveLength(9);
    for (const tune of RUMBLE_TUNES) {
      expect(parseRumbleScore(tune.score)).toEqual(tune.score);
      expect(scoreDuration(tune.score)).toBeGreaterThan(4);
      if (tune.id.startsWith("invention") || tune.id === "air" || tune.id === "ah-vous-dirai-je") {
        expect(tune.score.segments.some((s) => s.leftFrequency > 0 && s.rightFrequency > 0 && s.leftFrequency !== s.rightFrequency)).toBe(true);
      }
    }
  });

  test("Mozart Ah vous dirai-je, maman includes Theme and Variations I–II in two voices", () => {
    const tune = RUMBLE_TUNES.find((item) => item.id === "ah-vous-dirai-je");
    expect(tune).toBeDefined();
    const { segments } = tune!.score;
    expect(scoreDuration(tune!.score)).toBeCloseTo(73, 1);
    // Theme opens on C2 (left) + C4 (right) after down-octave transposition.
    expect(segments[0]?.leftFrequency).toBeCloseTo(65.4064, 2);
    expect(segments[0]?.rightFrequency).toBeCloseTo(261.6256, 2);
    // Variation I (24.5–48.5 s) has fast right-hand 16th runs against slower left-hand bass.
    const var1 = segments.filter((s) => s.start >= 24.5 && s.start < 48.5);
    const var1RightChanges = var1.filter((s, i) => i > 0 && s.rightFrequency > 0 && s.rightFrequency !== var1[i - 1]!.rightFrequency).length;
    const var1LeftChanges = var1.filter((s, i) => i > 0 && s.leftFrequency > 0 && s.leftFrequency !== var1[i - 1]!.leftFrequency).length;
    expect(var1RightChanges).toBeGreaterThan(var1LeftChanges * 2);
    // Variation II (49–73 s) swaps the fast 16th-note runs into the left hand.
    const var2 = segments.filter((s) => s.start >= 49 && s.start < 73);
    const var2RightChanges = var2.filter((s, i) => i > 0 && s.rightFrequency > 0 && s.rightFrequency !== var2[i - 1]!.rightFrequency).length;
    const var2LeftChanges = var2.filter((s, i) => i > 0 && s.leftFrequency > 0 && s.leftFrequency !== var2[i - 1]!.leftFrequency).length;
    expect(var2LeftChanges).toBeGreaterThan(var2RightChanges * 2);
  });
});

describe("rumble music playback", () => {
  test("routes independent pitches, refreshes sustained notes, plays gaps, and stops", async () => {
    const device = target();
    const time = fakeClock();
    const progress: number[] = [];
    await new RumblePlayer([device], time).play(score, { onProgress: (value) => progress.push(value) });
    expect(device.frames[0]).toEqual([{ frequency: 220, amplitude: 0.35 }, { frequency: 440, amplitude: 0.35 }]);
    expect(device.frames.filter((frame) => frame[0]?.frequency === 220).length).toBeGreaterThanOrEqual(2);
    expect(device.frames).toContainEqual([null, null]);
    expect(device.frames.at(-1)?.[1]?.frequency).toBe(660);
    expect(device.stops).toBe(1);
    expect(time.milliseconds).toBeCloseTo(100);
    expect(progress.at(-1)).toBe(1);
  });

  test("linked Joy-Cons receive the same two-voice timeline", async () => {
    const left = target("left");
    const right = target("right");
    await new RumblePlayer([left, right], fakeClock()).play(score);
    expect(left.frames).toEqual(right.frames);
    expect(left.frames[0]?.[0]?.frequency).toBe(220);
    expect(right.frames[0]?.[1]?.frequency).toBe(440);
    expect(left.stops).toBe(1);
    expect(right.stops).toBe(1);
  });

  test("a single left or right Joy-Con plays the melody on its physical actuator", async () => {
    for (const side of ["left", "right"] as const) {
      const device = target(side);
      await new RumblePlayer([device], fakeClock()).play(score);
      expect(device.frames[0]?.[side === "left" ? 0 : 1]?.frequency).toBe(440);
      expect(device.frames[0]?.[side === "left" ? 1 : 0]).toBeNull();
    }
  });

  test("tempo scales duration, not pitch", async () => {
    const device = target();
    const time = fakeClock();
    await new RumblePlayer([device], time).play(score, { speed: 2, amplitude: 0.2 });
    expect(time.milliseconds).toBeCloseTo(50);
    expect(device.frames[0]?.[1]).toEqual({ frequency: 440, amplitude: 0.2 });
  });

  test("a delayed Bluetooth write skips expired notes rather than extending the tune", async () => {
    const device = target();
    const time = fakeClock();
    device.rumbleTones = async (left, right) => {
      device.frames.push([left, right]);
      time.milliseconds += 150;
    };
    await new RumblePlayer([device], time).play(score);
    expect(device.frames).toHaveLength(1);
    expect(device.stops).toBe(1);
  });

  test("Stop aborts the timer and sends neutral only after an in-flight note completes", async () => {
    const device = target();
    const time = fakeClock();
    let release!: () => void;
    let sent!: () => void;
    const started = new Promise<void>((resolve) => { sent = resolve; });
    device.rumbleTones = async (left, right) => {
      device.frames.push([left, right]);
      sent();
      await new Promise<void>((resolve) => { release = resolve; });
    };
    const player = new RumblePlayer([device], time);
    const playback = player.play(score);
    await started;
    const stopped = player.stop();
    expect(device.stops).toBe(0);
    release();
    await stopped;
    await playback;
    expect(device.frames).toHaveLength(1);
    expect(device.stops).toBe(1);
  });

  test("replacement playback waits for the previous run to stop", async () => {
    const device = target();
    const time = fakeClock();
    let signalWaiting!: () => void;
    const waiting = new Promise<void>((resolve) => { signalWaiting = resolve; });
    let first = true;
    time.wait = async (ms, signal) => {
      if (first) {
        first = false;
        signalWaiting();
        await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
      } else time.milliseconds += Math.max(0.001, ms);
    };
    const player = new RumblePlayer([device], time);
    const a = player.play(score);
    await waiting;
    const b = player.play(score);
    await Promise.all([a, b]);
    expect(device.stops).toBe(2);
    expect(device.frames.filter((frame) => frame[1]?.frequency === 440).length).toBeGreaterThanOrEqual(2);
  });

  test("an immediate Stop cancels playback before its first note", async () => {
    const device = target();
    const player = new RumblePlayer([device], fakeClock());
    const playback = player.play(score);
    await player.stop();
    await playback;
    expect(device.frames).toHaveLength(0);
    expect(device.stops).toBe(1);
  });

  test("errors silence every connected actuator, including when one Stop fails", async () => {
    const left = target("left");
    const right = target("right");
    left.rumbleTones = async () => { throw new Error("Disconnected"); };
    left.rumbleStop = async () => { throw new Error("Cannot stop disconnected controller"); };
    await expect(new RumblePlayer([left, right], fakeClock()).play(score)).rejects.toThrow();
    expect(right.stops).toBe(1);
  });

  test("rejects unsafe settings and empty targets before sending anything", async () => {
    const device = target();
    const player = new RumblePlayer([device], fakeClock());
    for (const options of [{ amplitude: 0.61 }, { amplitude: NaN }, { speed: Infinity }, { speed: 0.1 }]) {
      await expect(player.play(score, options)).rejects.toThrow();
    }
    await expect(new RumblePlayer([], fakeClock()).play(score)).rejects.toThrow();
    expect(device.frames).toHaveLength(0);
  });
});
