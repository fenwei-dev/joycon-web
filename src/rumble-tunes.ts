import air from "./scores/air.json";
import rondo from "./scores/rondo.json";
import invention01 from "./scores/invention-01.json";
import invention04 from "./scores/invention-04.json";
import invention06 from "./scores/invention-06.json";
import invention08 from "./scores/invention-08.json";
import invention13 from "./scores/invention-13.json";
import invention14 from "./scores/invention-14.json";
import { parseRumbleScore, type RumbleScore, type RumbleSegment } from "./rumble-music";

export interface RumbleTune {
  id: string;
  score: RumbleScore;
  credit?: string;
  source?: string;
  license?: string;
}

function invention(number: string, key: string, segments: unknown, maintainer = "Allen Garvin"): RumbleTune {
  const bwv = 771 + Number(number);
  return {
    id: `invention-${number}`,
    score: parseRumbleScore(segments, `Bach · Invention No. ${Number(number)} in ${key}`),
    credit: `Mutopia · ${maintainer}`,
    source: `https://www.mutopiaproject.org/ftp/BachJS/BWV${bwv}/bach-invention-${number}/`,
    license: maintainer === "jeff covey" ? "CC BY-SA 3.0" : "Public domain",
  };
}

const twinkle: RumbleSegment[] = [];
let start = 0;
for (const [note, beats] of [
  [60, 1], [60, 1], [67, 1], [67, 1], [69, 1], [69, 1], [67, 2],
  [65, 1], [65, 1], [64, 1], [64, 1], [62, 1], [62, 1], [60, 2],
] as const) {
  const frequency = 440 * 2 ** ((note - 69) / 12);
  twinkle.push({ start, duration: beats * 0.32 * 0.8, leftFrequency: frequency, rightFrequency: frequency });
  start += beats * 0.32;
}

export const RUMBLE_TUNES: readonly RumbleTune[] = [
  {
    id: "air",
    score: parseRumbleScore(air, "Bach · Air on the G String"),
    credit: "Mutopia · Mike Blackstock (flute/guitar arrangement)",
    source: "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1534",
    license: "Public domain",
  },
  invention("01", "C major", invention01, "jeff covey"),
  invention("04", "D minor", invention04),
  invention("06", "E major", invention06, "jeff covey"),
  invention("08", "F major", invention08),
  invention("13", "A minor", invention13),
  invention("14", "B-flat major", invention14),
  {
    id: "rondo",
    score: parseRumbleScore(rondo, "Mozart · Rondo alla Turca"),
    credit: "Mutopia · Rune Zedeler and Chris Sawer",
    source: "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=108",
    license: "Public domain",
  },
  { id: "twinkle", score: { name: "Twinkle, Twinkle, Little Star", segments: twinkle } },
];
