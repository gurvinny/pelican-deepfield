# Marketing artwork

Generated composites built from the captures in `../screenshots/`, the plugin's own
colour tokens and its self-hosted fonts (Inter and IBM Plex Mono). The background is a
still of the theme's sky: the radar star chart, centred on each frame's title, and the
corner aurora.

| File | Size | Use |
|---|---|---|
| `social-preview.png` | 1280 × 640 | GitHub → Settings → Social preview |
| `hub/01-hero.png` | 2520 × 1080 (21:9) | Pelican Hub: first screenshot, carries the version |
| `hub/02-console.png` | 2520 × 1080 | Pelican Hub |
| `hub/03-servers.png` | 2520 × 1080 | Pelican Hub |
| `hub/04-light.png` | 2520 × 1080 | Pelican Hub |
| `hub/05-admin.png` | 2520 × 1080 | Pelican Hub |
| `hub/06-login.png` | 2520 × 1080 | Pelican Hub |

## Rebuilding

```bash
node marketing/build.js                              # uses chromium / google-chrome on PATH
CHROME=/path/to/chrome node marketing/build.js
node marketing/build.js --options /tmp/layouts       # render every layout side by side
```

The version on the main frame comes from `plugin.json`. Copy, captions and layout live in
`build.js`; `LAYOUT=` picks one of its layouts (default `observatory`). Re-run it after
replacing any file in `../screenshots/` so the artwork stays in step with the release.

The captures come from a test panel with invented servers, never from a real one.
