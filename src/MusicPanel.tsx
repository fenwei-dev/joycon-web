import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import type { JoyCon } from "./joycon";
import { DEFAULT_TONE_AMPLITUDE } from "./rumble";
import { parseRumbleScore, RumblePlayer, scoreDuration, type RumbleScore } from "./rumble-music";
import { RUMBLE_TUNES } from "./rumble-tunes";

export function MusicPanel({ controllers }: { controllers: readonly JoyCon[] }) {
  const id = useId();
  const left = controllers.find((controller) => controller.side === "left");
  const right = controllers.find((controller) => controller.side === "right");
  const pro = controllers.find((controller) => controller.side === "pro");
  const player = useMemo(() => new RumblePlayer([left, right, pro].filter((c): c is JoyCon => !!c)), [left, right, pro]);
  const solo = !pro && !(left && right);
  const [selected, setSelected] = useState(RUMBLE_TUNES[0]!.id);
  const [imported, setImported] = useState<RumbleScore | null>(null);
  const [amplitude, setAmplitude] = useState(DEFAULT_TONE_AMPLITUDE);
  const [speed, setSpeed] = useState(1);
  const [leftPitch, setLeftPitch] = useState(261.63);
  const [rightPitch, setRightPitch] = useState(329.63);
  const [playing, setPlaying] = useState(false);
  const [playingName, setPlayingName] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const preset = RUMBLE_TUNES.find((tune) => tune.id === selected);
  const score = selected === "imported" ? imported : preset?.score;

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
    const stop = () => {
      const token = ++request.current;
      void player.stop().catch(() => {}).finally(() => {
        if (request.current === token) { setPlaying(false); setProgress(0); }
      });
    };
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", stop);
    return () => {
      ++request.current;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", stop);
      void player.stop().catch(() => {});
    };
  }, [player]);

  const play = async (next: RumbleScore, tempo = speed) => {
    const token = ++request.current;
    setError(null);
    setPlaying(true);
    setPlayingName(next.name);
    setProgress(0);
    try {
      await player.play(next, {
        amplitude, speed: tempo,
        onProgress: (value) => { if (request.current === token) setProgress(value); },
      });
    } catch (e) {
      if (request.current === token) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (request.current === token) setPlaying(false);
    }
  };

  const stop = async () => {
    const token = ++request.current;
    try { await player.stop(); }
    catch (e) { if (request.current === token) setError(e instanceof Error ? e.message : String(e)); }
    finally { if (request.current === token) { setPlaying(false); setProgress(0); } }
  };

  const importScore = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error("Choose a JSON score smaller than 2 MB.");
      const next = parseRumbleScore(JSON.parse(await file.text()), file.name.replace(/\.json$/i, ""));
      setImported(next);
      setSelected("imported");
      setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  const pitchValid = (pitch: number) => Number.isFinite(pitch) && pitch >= 41 && pitch <= 1252;
  const testTones = () => play({
    name: solo ? "Pitch test" : "Two-pitch test",
    segments: [{ start: 0, duration: 1, leftFrequency: solo ? rightPitch : leftPitch, rightFrequency: rightPitch }],
  }, 1);

  return (
    <section className="panel music-panel" aria-labelledby={`${id}-title`}>
      <header>
        <div>
          <h2 id={`${id}-title`}>HD Rumble Music</h2>
          <p className="music-hint">{solo ? "This Joy-Con plays the melody." : "Left: bass / lower voice · Right: melody / upper voice"}</p>
        </div>
        <button className="ghost" onClick={() => void stop()}>Stop</button>
      </header>

      <label className="music-label" htmlFor={`${id}-tune`}>Tune</label>
      <select id={`${id}-tune`} value={selected} disabled={playing}
        onChange={(event) => { setSelected(event.target.value); setProgress(0); }}>
        {RUMBLE_TUNES.map((tune) => <option key={tune.id} value={tune.id}>{tune.score.name}</option>)}
        {imported && <option value="imported">{imported.name} (imported)</option>}
      </select>

      <div className="music-settings">
        <label htmlFor={`${id}-strength`}>Strength <span>{Math.round(amplitude * 100)}%</span>
          <input id={`${id}-strength`} type="range" min={0} max={0.6} step={0.05}
            value={amplitude} disabled={playing} onChange={(event) => setAmplitude(event.target.valueAsNumber)} />
        </label>
        <label htmlFor={`${id}-speed`}>Tempo <span>{speed.toFixed(2)}×</span>
          <input id={`${id}-speed`} type="range" min={0.5} max={2} step={0.05}
            value={speed} disabled={playing} onChange={(event) => setSpeed(event.target.valueAsNumber)} />
        </label>
      </div>

      <div className="music-actions">
        <button className="primary" disabled={playing || !score} onClick={() => score && void play(score)}>Play tune</button>
        <button className="ghost" disabled={playing} onClick={() => void play({
          name: "Pulse", segments: [{ start: 0, duration: 0.4, leftFrequency: 320, rightFrequency: 320 }],
        }, 1)}>Pulse</button>
        <label className={`music-import${playing ? " disabled" : ""}`}>
          Import JSON
          <input type="file" accept=".json,application/json" disabled={playing} onChange={(event) => void importScore(event)} />
        </label>
      </div>

      <progress className="music-progress" value={progress} max={1} aria-label="Tune playback progress" />
      <p className="music-hint" role="status">
        {playing ? `Playing ${playingName} · ${Math.round(progress * 100)}%` : score ? `${(scoreDuration(score) / speed).toFixed(1)} s excerpt · Keep this tab visible during playback.` : "Choose a tune."}
      </p>
      {preset?.source && <p className="music-credit"><a href={preset.source} target="_blank" rel="noreferrer">{preset.credit}</a> · {preset.license}</p>}

      <details className="music-pitches">
        <summary>Test {solo ? "a pitch" : "two simultaneous pitches"}</summary>
        <div className="music-settings">
          {!solo && <label htmlFor={`${id}-left`}>Left (Hz)
            <input id={`${id}-left`} type="number" min={41} max={1252} step="any" value={Number.isNaN(leftPitch) ? "" : leftPitch}
              disabled={playing} onChange={(event) => setLeftPitch(event.target.valueAsNumber)} />
          </label>}
          <label htmlFor={`${id}-right`}>{solo ? "Pitch" : "Right"} (Hz)
            <input id={`${id}-right`} type="number" min={41} max={1252} step="any" value={Number.isNaN(rightPitch) ? "" : rightPitch}
              disabled={playing} onChange={(event) => setRightPitch(event.target.valueAsNumber)} />
          </label>
        </div>
        <button className="ghost" disabled={playing || !pitchValid(rightPitch) || (!solo && !pitchValid(leftPitch))}
          onClick={() => void testTones()}>Play for 1 second</button>
        <p className="music-hint">41–1252 Hz. Pitches round to the motors’ supported frequency steps.</p>
      </details>
      {error && <p className="music-error" role="alert">{error}</p>}
    </section>
  );
}
