// Convert existing JSON rumble scores to small, browser-ready preset assets.
// Usage: bun scripts/compact-score.ts input.json src/scores/output.json
import { parseRumbleScore } from "../src/rumble-music";

const paths = Bun.argv.slice(2);
if (!paths.length || paths.length % 2) throw new Error("Usage: bun scripts/compact-score.ts input.json output.json [...]");
for (let i = 0; i < paths.length; i += 2) {
  const input = paths[i]!;
  const output = paths[i + 1]!;
  const score = parseRumbleScore(await Bun.file(input).json());
  const rounded = score.segments.map((segment) => {
    const start = Number(segment.start.toFixed(6));
    const end = Number((segment.start + segment.duration).toFixed(6));
    return {
      start,
      duration: Number((end - start).toFixed(6)),
      leftFrequency: Number(segment.leftFrequency.toFixed(4)),
      rightFrequency: Number(segment.rightFrequency.toFixed(4)),
    };
  }).filter((segment) => segment.duration > 0);
  // Validate again after rounding so generated assets obey the same constraints.
  parseRumbleScore(rounded);
  await Bun.write(output, JSON.stringify(rounded) + "\n");
  console.log(`${output}: ${rounded.length} segments`);
}
