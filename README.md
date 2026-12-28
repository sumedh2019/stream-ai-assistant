# Nova — All-in-One Stream AI Assistant

An **original, offline-first AI voice assistant for streamers**, written from scratch in Node.js with **zero npm dependencies** (no downloads required to run).

> Not a copy of Dexter's code, models, or artwork. It is an independent app covering the same kind of use case.

## Run
- Double-click **`start.bat`**, or run:
  ```bat
  cd C:\Users\Dell\stream-ai-assistant
  node server.js
  ```
- Open **http://127.0.0.1:3710** in **Chrome or Edge** (best for browser speech recognition & TTS).

## Install / Auto-start on Windows
- Run **`install.bat`** to create a Desktop shortcut and a Windows Startup shortcut (launches at login).
- Run **`uninstall.bat`** to remove those shortcuts (keeps your data).

## What's inside (All-in-One)
| Area | Features |
|---|---|
| **Voice & Wake Word** | Browser speech recognition, text-to-speech (voice + speed), push-to-talk **or** always-listening wake word (say **"Nova …"**; customizable phrase). Toggle wake word in the Voice panel or with `mute` / `unmute`. |
| **Offline commands** | `help`, `time`, `fact`, `note <text>`, `notes`, `clear notes`, `remind me in <min|sec> to <text>`, `alert <msg>`, `hype <msg>`, `say <msg>`, `theme <name>`, `stats`, `name is <name>`, `mute`, `unmute`, `play`, `pause`, `next track` |
| **Online AI (optional)** | OpenAI-compatible API URL + key + model in Settings. Any non-command message gets an AI reply. Leave blank for 100% local operation. |
| **Local STT hook** | `POST /api/stt` with `{"text": "..."}` (from any offline STT script like Vosk/whisper.cpp) runs that text as a voice command. If `localSttUrl` is set, it can also forward base64 audio `{"audio": "..."}` to your local STT server. |
| **OBS WebSocket v5** | Built-in pure-Node client (`lib/obs.js`). Enable in Settings (OBS → Tools → WebSocket Server Settings → port 4455 + password). Lists scenes and switches them by clicking or saying `scene <name>`; also `scenes`, `hotkey <name>`. |
| **OBS Overlay** | Transparent browser source at `http://127.0.0.1:3710/overlay.html` — animated avatar (theme-aware), captions, alerts, reminders, and live Twitch chat ticker. |
| **Twitch Chat** | Pure-Node IRC/TLS client (`lib/twitch.js`). Enter bot username, OAuth token (from twitchapps.com/tmi), and channel in Settings. Live chat feed, `twitch <msg>` to send to chat, subs/raids alerts, and viewers can run **`!nova <command>`** in chat. |
| **Stream Panel** | Clickable OBS scene buttons, quick info/hype alerts, overlay URL. |
| **Themes & Stats** | 6 original themes (Neon, Cozy, Retro, Sci-Fi, Anime, Hype) synced to dashboard and overlay; session counters (messages, alerts, reminders, Twitch lines, notes). |
| **Music** | Drop `.mp3` / `.wav` / `.ogg` / `.m4a` files into `music/`. Play/pause/skip from the Music tab or by voice. |

## Secrets & Privacy
- All settings and history stay in `data.json` in this folder (local only).
- API keys/tokens are masked in responses to the browser and never sent to overlays.
- OBS (4455) and Twitch (6697) only connect if you enable them with your own credentials.

## Comparison with Dexter 3.6.1
Nova covers the same **categories** (voice + wake word, avatar/themes, OBS, Twitch, alerts, notes, reminders, music, analytics, auto-start installer) in an original codebase with zero bundled proprietary models/artwork. Local wake-word uses browser speech recognition (so the phrase is matched from speech text rather than a dedicated neural wake-word model).
