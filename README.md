# joycon-web

A WebHID dashboard for Nintendo Switch controllers. Connect a Joy-Con (L/R) or
Pro Controller over Bluetooth and inspect buttons, sticks, IMU data, battery,
player LEDs, HOME LED, and rumble in a live 3D view.

It also plays musical pitches directly through Nintendo HD Rumble—entirely in
the browser, with no Swift, native helper, or speaker audio.

## Requirements

- Chrome, Edge, or another Chromium-based browser with WebHID.
- macOS, Windows, or Linux with the controller paired in the OS Bluetooth
  settings.
- HTTPS or `localhost` (WebHID requires a secure context).

## Development

```bash
bun install
bun run dev
```

Open <http://localhost:3000>. Press a controller's sync button to pair it with
the OS, then click **Connect Joy-Con** and pick it from the browser chooser.
Previously granted controllers reconnect automatically.

Click **Arrange** to open the compact controller-order menu. Drag a chip and
drop it near the left/right edges of another chip to reorder the 3D layout.
Dropping on a compatible left/right chip's horizontal middle merges them into
one rigid unit: the target chip highlights and shows **Release to merge**, while
the dragged chip's placeholder is hidden. The preview draws a translucent
connector and rotates both halves together. Use **Unlink** to split a pair, or
**×** to disconnect a controller.

For keyboard sorting, focus a chip's drag area, press **Space**, move with the
arrow keys, then press **Space** to drop.

## HD Rumble music

Each controller unit has an **HD Rumble Music** panel:

- Choose Air on the G String, six Bach Inventions, Rondo alla Turca, or
  Mozart's *Ah vous dirai-je, maman* (Theme, Variations I–II), then click
  **Play tune**. Classical presets are short excerpts.
- A Pro Controller plays lower voice/bass in the left handle and melody/upper
  voice in the right. Link two Joy-Cons using **Arrange** for the same two-voice
  playback. A lone Joy-Con plays the melody on its own actuator.
- Adjust **Strength** (default 35%, maximum 60%) and **Tempo** before playback.
  Tempo changes timing, not pitch. **Test two simultaneous pitches** accepts
  independent frequencies in Hz; **Pulse** is a brief rumble check.
- **Stop** cancels playback and silences the motors. Playback also stops when
  the tab is hidden, the unit changes, or a controller is disconnected. Keep
  the tab visible: browser background timers cannot maintain musical timing.
- The driver uses the low band for pitches below 82 Hz and the high band above
  it, without adding an unwanted second tone. Supported range is 41–1252 Hz;
  Nintendo's logarithmic frequency steps give approximate, not concert-tuned,
  pitches. How audible they are depends on the controller and how it is held.

### Importing a tune

**Import JSON** reads a local score without uploading it. Times are seconds,
frequencies are Hz, and `0` is a rest. Segments must be ordered and must not
overlap (use two frequencies in the same segment for simultaneous voices):

```json
{
  "name": "A short duet",
  "segments": [
    { "start": 0, "duration": 0.4, "leftFrequency": 261.63, "rightFrequency": 329.63 },
    { "start": 0.5, "duration": 0.4, "leftFrequency": 196, "rightFrequency": 392 }
  ]
}
```

A plain array is also accepted. Use `frequency` instead of `leftFrequency` /
`rightFrequency` for a mono tune played on both handles. Omitted time ranges
are silent. Files are limited to 2 MB, 20,000 segments, and 10 minutes. MIDI
files must first be converted to this frequency/timing format; direct MIDI
import is not included.

The reusable `JoyCon.rumbleTones(left, right)` API accepts
`{ frequency, amplitude }` or `null` for each handle, and `RumblePlayer` handles
timing, cancellation, and refreshing sustained notes. The existing
`JoyCon.rumble(lowFreq, lowAmp, highFreq, highAmp)` API remains available with
corrected frequency and amplitude encoding.

Preset edition credits, sources, and licenses: [src/scores/README.md](src/scores/README.md).

## Scripts

```bash
bun run dev        # Bun dev server with HMR
bun test           # protocol, rumble/music playback, orientation + 3D model tests
bun run typecheck  # tsc --noEmit
bun run build      # clean static build into dist/
bun run preview    # serve the built dist/
```

## Deployment

The build is a static site. `wrangler.toml` is configured to publish `dist/`
with Cloudflare Workers static assets:

```bash
bun run build
bunx wrangler deploy
```

## Notes

- Protocol references:
  [dekuNukem/Nintendo_Switch_Reverse_Engineering](https://github.com/dekuNukem/Nintendo_Switch_Reverse_Engineering).
- The HID layer parses report `0x30` (inputs + 3 IMU frames) and `0x21`
  (subcommand replies). Subcommands are serialized because `0x21` replies do
  not echo the request packet number.
- Orientation is integrated from the gyroscope with accelerometer tilt
  correction. Use **Recenter** while the controller is still to reset the
  reference frame and gyro bias.
- The right Joy-Con's IMU is mounted mirrored, so its raw Y/Z axes are inverted
  before fusion. The displayed IMU values and 3D orientation therefore use the
  same canonical axes as the left Joy-Con and Pro Controller.
- Linked Joy-Cons use the left half's orientation for the shared rigid body; if
  that half has no reading, the right half is used instead.
