import { describe, expect, test } from "bun:test";
import { JoyCon } from "./joycon";
import { encodeRumble, encodeTone, NEUTRAL_RUMBLE } from "./rumble";

describe("HD Rumble encoding", () => {
  test("zero amplitude reproduces Nintendo's exact neutral bytes", () => {
    expect([...encodeRumble(160, 0, 320, 0)]).toEqual([...NEUTRAL_RUMBLE]);
    expect([...encodeTone(null)]).toEqual([...NEUTRAL_RUMBLE]);
  });

  test("matches known frequency/amplitude table entries", () => {
    expect([...encodeTone({ frequency: 320, amplitude: 0.354566 })]).toEqual([0, 0x69, 0x40, 0x40]);
    expect([...encodeTone({ frequency: 160, amplitude: 0.354566 })]).toEqual([0x80, 0x68, 0x40, 0x40]);
    expect([...encodeTone({ frequency: 80, amplitude: 0.354566 })]).toEqual([0, 1, 0x20, 0x5a]);
    expect([...encodeRumble(341.484924, 0.189185, 794.789001, 0.501433)])
      .toEqual([0xa8, 0x89, 0xe3, 0x4d]);
  });

  test("encodes quiet amplitudes and intermediate low-band amplitudes", () => {
    expect([...encodeRumble(160, 0.007843, 320, 0.007843)]).toEqual([0, 3, 0xc0, 0x40]);
    expect([...encodeRumble(160, 0.094592, 320, 0.094592)]).toEqual([0, 0x1d, 0x40, 0x47]);
  });

  test("quantized pitches stay within half a frequency step", () => {
    for (let frequency = 41; frequency <= 1252; frequency += 7) {
      const bytes = encodeTone({ frequency, amplitude: 0.35 });
      const encoded = frequency < 82
        ? (bytes[2]! & 0x7f) + 0x40
        : ((bytes[0]! | ((bytes[1]! & 1) << 8)) / 4) + 0x60;
      const actual = 10 * 2 ** (encoded / 32);
      expect(Math.abs(1200 * Math.log2(actual / frequency))).toBeLessThanOrEqual(18.751);
    }
  });

  test("never exceeds safe amplitudes, even for out-of-range input", () => {
    let previous = 0;
    for (let amplitude = 0; amplitude <= 1.01; amplitude += 0.001) {
      const bytes = encodeRumble(160, amplitude, 320, amplitude);
      const highAmplitude = bytes[1]! & 0xfe;
      expect(highAmplitude).toBeGreaterThanOrEqual(previous);
      expect(highAmplitude).toBeLessThanOrEqual(0xc8);
      expect(bytes[3]!).toBeLessThanOrEqual(0x72);
      previous = highAmplitude;
    }
    expect([...encodeRumble(160, -5, 320, -5)]).toEqual([...NEUTRAL_RUMBLE]);
    expect([...encodeRumble(0, 0, 9999, 0)]).toEqual([...encodeRumble(41, 0, 1252, 0)]);
  });

  test("rejects non-finite values and unplayable pitches", () => {
    for (const frequency of [NaN, Infinity, -Infinity, 0, 40, 1253]) {
      expect(() => encodeTone({ frequency, amplitude: 0.35 })).toThrow();
    }
    expect(() => encodeTone({ frequency: 440, amplitude: NaN })).toThrow();
    expect(() => encodeRumble(NaN, 0, 320, 0)).toThrow();
  });
});

function device(onSend: (id: number, bytes: Uint8Array) => Promise<void> | void): HIDDevice {
  return {
    productId: 0x2009,
    collections: [{ outputReports: [
      { reportId: 0x10, items: [{ reportSize: 8, reportCount: 48 }] },
      { reportId: 0x01, items: [{ reportSize: 8, reportCount: 48 }] },
    ] }],
    sendReport: (id: number, data: ArrayBuffer) => Promise.resolve(onSend(id, new Uint8Array(data))),
  } as unknown as HIDDevice;
}

describe("stereo HID output", () => {
  test("sends independent handle pitches without duplicating the report ID", async () => {
    const sent: Uint8Array[] = [];
    const jc = new JoyCon(device((id, bytes) => { expect(id).toBe(0x10); sent.push(bytes); }));
    await jc.rumbleTones({ frequency: 160, amplitude: 0.354566 }, { frequency: 320, amplitude: 0.354566 });
    expect(sent[0]!.length).toBe(48);
    expect([...sent[0]!.slice(0, 9)]).toEqual([0, 0x80, 0x68, 0x40, 0x40, 0, 0x69, 0x40, 0x40]);
    expect([...sent[0]!.slice(9)]).toEqual(Array(39).fill(0));
    await jc.rumbleStop();
    expect([...sent[1]!.slice(0, 9)]).toEqual([1, ...NEUTRAL_RUMBLE, ...NEUTRAL_RUMBLE]);
  });

  test("serializes Stop behind an in-flight write, and recovers from failures", async () => {
    const sent: Uint8Array[] = [];
    let release!: () => void;
    const jc = new JoyCon(device(async (_id, bytes) => {
      sent.push(bytes);
      if (sent.length === 1) await new Promise<void>((resolve) => { release = resolve; });
      if (sent.length === 2) throw new Error("Bluetooth failure");
    }));
    const note = jc.rumbleTones({ frequency: 440, amplitude: 0.35 });
    const stop = jc.rumbleStop();
    await Promise.resolve();
    expect(sent).toHaveLength(1);
    release();
    await note;
    await expect(stop).rejects.toThrow("Bluetooth failure");
    await jc.rumbleStop();
    expect(sent).toHaveLength(3);
    expect([...sent[2]!.slice(1, 9)]).toEqual([...NEUTRAL_RUMBLE, ...NEUTRAL_RUMBLE]);
  });

  test("LED subcommands preserve currently playing rumble", async () => {
    const sent: Uint8Array[] = [];
    let jc: JoyCon;
    jc = new JoyCon(device((id, bytes) => {
      sent.push(bytes);
      if (id === 0x01) {
        const reply = new Uint8Array(14);
        reply[12] = 0x80;
        reply[13] = bytes[9]!;
        queueMicrotask(() => (jc as any).handleSubcommandReply(new DataView(reply.buffer)));
      }
    }));
    // The driver schedules reply timeouts using window, also in existing tests.
    const global = globalThis as any;
    global.window ??= { setTimeout, clearTimeout };
    await jc.rumbleTones({ frequency: 220, amplitude: 0.35 }, null);
    await jc.setPlayerLights(1);
    expect([...sent[1]!.slice(1, 9)]).toEqual([...sent[0]!.slice(1, 9)]);
  });
});
