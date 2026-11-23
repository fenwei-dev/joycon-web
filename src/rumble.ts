// Nintendo HD Rumble encoding. See dekuNukem's rumble_data_table.md.
export interface RumbleTone {
  frequency: number;
  amplitude: number;
}

export const DEFAULT_TONE_AMPLITUDE = 0.35;
export const NEUTRAL_RUMBLE = [0x00, 0x01, 0x40, 0x40] as const;

const QUIET_AMPLITUDES = [
  0, 0.007843, 0.011823, 0.014061, 0.016720, 0.019885, 0.023648, 0.028123,
  0.033442, 0.039771, 0.047296, 0.056246, 0.066886, 0.079542, 0.094592, 0.112491,
];

function finiteClamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) throw new RangeError("Rumble values must be finite numbers.");
  return Math.max(min, Math.min(max, value));
}

function amplitudeIndex(amplitude: number): number {
  const amp = finiteClamp(amplitude, 0, 1);
  if (amp <= 0.112491) {
    let nearest = 0;
    for (let i = 1; i < QUIET_AMPLITUDES.length; i++) {
      if (Math.abs(QUIET_AMPLITUDES[i]! - amp) < Math.abs(QUIET_AMPLITUDES[nearest]! - amp)) nearest = i;
    }
    return nearest;
  }
  const index = amp < 0.23
    ? Math.round(16 * Math.log2(17 * amp))
    : Math.round(32 * Math.log2(8.7 * amp));
  // 0xC8 (index 100) is the documented safe maximum, NOT 0xFE.
  return Math.max(0, Math.min(100, index));
}

/** Encode one actuator's low + high bands, including intermediate low amplitudes. */
export function encodeRumble(lowFreq: number, lowAmp: number, highFreq: number, highAmp: number): Uint8Array {
  const low = Math.round(32 * Math.log2(finiteClamp(lowFreq, 41, 626) / 10)) - 0x40;
  const high = (Math.round(32 * Math.log2(finiteClamp(highFreq, 82, 1252) / 10)) - 0x60) * 4;
  const la = amplitudeIndex(lowAmp);
  const ha = amplitudeIndex(highAmp);
  return Uint8Array.of(
    high & 0xff,
    (high >> 8) | (ha * 2),
    low | ((la & 1) << 7),
    0x40 + (la >> 1),
  );
}

/** A musical pitch uses only one band, avoiding a second, unwanted pitch. */
export function encodeTone(tone: RumbleTone | null): Uint8Array {
  if (!tone) return Uint8Array.from(NEUTRAL_RUMBLE);
  const { frequency, amplitude } = tone;
  if (!Number.isFinite(frequency) || frequency < 41 || frequency > 1252) {
    throw new RangeError("Pitch must be between 41 and 1252 Hz.");
  }
  return frequency < 82
    ? encodeRumble(frequency, amplitude, 320, 0)
    : encodeRumble(160, 0, frequency, amplitude);
}
