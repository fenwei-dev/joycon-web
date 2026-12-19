# Bundled rumble scores

All compositions are public domain. Edition credits and licenses are below.
These assets adapt MIDI and score note timing into Nintendo HD Rumble frequency
events; they are not audio recordings. Inventions retain two voices, one per
handle, with 8 ms articulation gaps. Air retains melody and the lowest active
guitar accompaniment note. Rondo retains the upper voice, transposed down an
octave, at quarter note = 120. *Ah vous dirai-je, maman* (K. 265) covers the
Theme and Variations I–II without repeats in two voices (melody/upper voice on
right, bass/lower voice on left), transposed down an octave (with the two
cadence low C notes kept at C2 so every pitch stays within 41–1252 Hz), at
quarter note = 120. Pitches are ultimately rounded to the motors' steps.

| Asset | Composition | Source edition | Edition / adapted asset license |
| --- | --- | --- | --- |
| `air.json` | J. S. Bach, Air, BWV 1068 | Mike Blackstock, flute/guitar, Mutopia-2008/10/28-1534 | Public domain |
| `invention-01.json` | J. S. Bach, Invention 1, BWV 772 | jeff covey, Mutopia-2008/06/15-40 | CC BY-SA 3.0 |
| `invention-04.json` | J. S. Bach, Invention 4, BWV 775 | Allen Garvin, Mutopia-2008/06/15-67 | Public domain |
| `invention-06.json` | J. S. Bach, Invention 6, BWV 777 | jeff covey, Mutopia-2008/06/15-159 | CC BY-SA 3.0 |
| `invention-08.json` | J. S. Bach, Invention 8, BWV 779 | Allen Garvin, Mutopia-2008/06/15-61 | Public domain |
| `invention-13.json` | J. S. Bach, Invention 13, BWV 784 | Allen Garvin, Mutopia-2008/06/15-59 | Public domain |
| `invention-14.json` | J. S. Bach, Invention 14, BWV 785 | Allen Garvin, Mutopia-2008/06/15-72 | Public domain |
| `rondo.json` | W. A. Mozart, Rondo alla Turca, K. 331 | Rune Zedeler and Chris Sawer, Mutopia-2015/08/13-108 | Public domain |
| `ah-vous-dirai-je.json` | W. A. Mozart, 12 Variations on "Ah vous dirai-je, maman", K. 265 (Theme, Var. I–II) | Eric Bréchemier (Mozart autograph & 1785 Torricella first edition), cross-checked with Mutopia-2018/12/07-2236 | Public domain (CC0 1.0) |

The Bach editions derive from Bach-Gesellschaft. Mozart's Rondo edition derives
from IMSLP, and *Ah vous dirai-je, maman* derives from Mozart's autograph
facsimile and the 1785 Torricella first edition. The adaptations are excerpts
(Air: 30 s; Inventions: 20 s; Rondo: 24 s; *Ah vous dirai-je, maman*: 73 s),
with chord reduction, articulation, and rounding for rumble playback. The two
CC BY-SA 3.0 adaptations are available under that same license:
<https://creativecommons.org/licenses/by-sa/3.0/>.

Sources (downloads and original edition metadata):

- Air: <https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1534>
- Invention 1: <https://www.mutopiaproject.org/ftp/BachJS/BWV772/bach-invention-01/>
- Invention 4: <https://www.mutopiaproject.org/ftp/BachJS/BWV775/bach-invention-04/>
- Invention 6: <https://www.mutopiaproject.org/ftp/BachJS/BWV777/bach-invention-06/>
- Invention 8: <https://www.mutopiaproject.org/ftp/BachJS/BWV779/bach-invention-08/>
- Invention 13: <https://www.mutopiaproject.org/ftp/BachJS/BWV784/bach-invention-13/>
- Invention 14: <https://www.mutopiaproject.org/ftp/BachJS/BWV785/bach-invention-14/>
- Rondo: <https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=108>
- Ah vous dirai-je, maman: <https://github.com/eric-brechemier/mozart-kv265>

The JSON assets can be compacted from mono/stereo rumble scores with
`bun scripts/compact-score.ts input.json output.json`; this validates the input,
rounds timing/frequencies, and drops sub-microsecond segments.
