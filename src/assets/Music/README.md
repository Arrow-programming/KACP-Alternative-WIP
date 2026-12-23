# CloverCode game music

Eight tracks by **Kistol**, **Juhani Junkala (SubspaceAudio)**, and **Cleyton
Kauffman**, released by their artists under **CC0** on OpenGameArt. These are not
Minecraft recordings. Downloaded audio is unmodified.

| Picker name | Composition | Source | Original file |
| --- | --- | --- | --- |
| `piano/daisy` | Daisy | https://opengameart.org/content/daisy | `daisy_0.ogg` |
| `piano/bluebonnet` | Bluebonnet (looped) | https://opengameart.org/content/bluebonnet | `bluebonnet_in_b_major_looped_0.ogg` |
| `piano/forget-me-not` | Forget Me Not (looped) | https://opengameart.org/content/forget-me-not | `forget_me_not_in_f_major_looped.ogg` |
| `arcade/stage-1` | Stage 1 — Juhani Junkala | https://opengameart.org/content/4-chiptunes-adventure | `Juhani Junkala [Chiptune Adventures] 1. Stage 1.ogg` |
| `arcade/stage-2` | Stage 2 — Juhani Junkala | https://opengameart.org/content/4-chiptunes-adventure | `Juhani Junkala [Chiptune Adventures] 2. Stage 2.ogg` |
| `arcade/boss-fight` | Boss Fight — Juhani Junkala | https://opengameart.org/content/4-chiptunes-adventure | `Juhani Junkala [Chiptune Adventures] 3. Boss Fight.ogg` |
| `menu/stage-select` | Stage Select — Juhani Junkala | https://opengameart.org/content/4-chiptunes-adventure | `Juhani Junkala [Chiptune Adventures] 4. Stage Select.ogg` |
| `ambient/exploration` | Exploration Theme — Cleyton Kauffman | https://opengameart.org/content/exploration-theme | `Exploration Theme/Exploration Theme.ogg` |

The four chiptunes are from `Juhani Junkala [Chiptune Adventures] OGG.zip`.
Exploration Theme is from `exploration_theme.zip`. Original license notices are
preserved in `licenses/`. The artist pages and included notices both specify CC0.

Download prefix: `https://opengameart.org/sites/default/files/`.
License: https://creativecommons.org/publicdomain/zero/1.0/

Durations come from the Ogg Vorbis stream's final granule position and sample
rate. Music ships as local assets rather than large embedded base64 strings.
Exported HTML points to absolute CloverCode asset URLs and needs access to that
host. Offline deployments must include the music assets.

Click a track name inside `getMusic("piano/bluebonnet")` to browse and preview.
The picker's Repeat preview button only affects the preview player. In a program,
use `playMusic(track, { loop: true, volume: 0.4 })`, including during initialization.
If the browser blocks autoplay, playback retries on the next click or keypress.
`pauseMusic(track)` retains the position; `playMusic(track)` resumes it.
`stopMusic(track)` pauses and rewinds. Only one background track plays at a time.

Old generated track names remain aliases so existing sketches keep working.