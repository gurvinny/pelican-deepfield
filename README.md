# Deepfield

**A dark and light theme for [Pelican Panel](https://pelican.dev), built for people who run game servers.** Readable at a glance, and nothing phones home.

![Version](https://img.shields.io/github/v/release/gurvinny/pelican-deepfield?style=flat-square&label=version&color=4fd8ff&labelColor=0e1424)
![CI](https://img.shields.io/github/actions/workflow/status/gurvinny/pelican-deepfield/ci.yml?branch=main&style=flat-square&label=CI&labelColor=0e1424)
![CodeQL](https://img.shields.io/github/actions/workflow/status/gurvinny/pelican-deepfield/codeql.yml?branch=main&style=flat-square&label=CodeQL&labelColor=0e1424)
![Pelican](https://img.shields.io/badge/pelican-%E2%89%A5_1.0.0--rc.3-4fd8ff?style=flat-square&labelColor=0e1424)
![License](https://img.shields.io/badge/license-MIT-4fd8ff?style=flat-square&labelColor=0e1424)

![Server console](https://raw.githubusercontent.com/gurvinny/pelican-deepfield/main/screenshots/dark/02-console.png)

## What you get

- **Server list that answers "what's down?"**: a strip counts servers online, starting or stopping, offline and unavailable. Each card shows CPU, memory and storage against its limits, with start and stop buttons that only appear for users allowed to use them. Stopping asks first.
- **A console with the numbers next to it**: CPU, memory and disk gauges, plus network and disk I/O, with a two-minute history beside the log (below it on smaller screens; hover or drag across it to read back), plus address, status and power keys. The layout adapts to the space it has. Warnings and errors are marked in the margin; click an IPv4 address (with or without port) to copy it.
- **Terminal colour schemes**: four of them, including an exact match for Minecraft's `§` colour codes. Optional CRT glow and scanlines.
- **Light and dark**: you set the default, each user's own toggle is kept.
- **Everywhere**: admin, client and server pages, error pages, and phones.
- **A quiet night-sky backdrop**: a slowly turning star chart. Turn it down or off on slow machines; reduced motion is honoured.

**What it doesn't do:** no tracking, no CDN, no outside requests (fonts are bundled). No database migrations and no changes to Pelican's code; settings are saved to `.env`, so updates keep them.

![Server list](https://raw.githubusercontent.com/gurvinny/pelican-deepfield/main/screenshots/dark/01-servers.png)

![Server list in light mode](https://raw.githubusercontent.com/gurvinny/pelican-deepfield/main/screenshots/light/01-servers.png)

More screens, in both modes, are in [`screenshots/`](https://github.com/gurvinny/pelican-deepfield/tree/main/screenshots). They come from a test panel with invented servers.

## Requirements

- **Pelican Panel 1.0.0-rc.3 or newer.** On an older panel, stay on Deepfield 1.3.1.
- **Node.js 22+ and Yarn** on hosts without Docker: the panel builds the theme when you install it. The official Docker image already has both.

## Install

Admin → Plugins → **Import from File** → `deepfield.zip` from [releases](https://github.com/gurvinny/pelican-deepfield/releases), then **Install**. Hard-refresh the panel (`Ctrl+Shift+R`).

Or from the panel's root (`/var/www/html` in Docker, usually `/var/www/pelican` otherwise):

```bash
git clone https://github.com/gurvinny/pelican-deepfield.git plugins/deepfield
php artisan p:plugin:install   # pick "deepfield"
```

The folder must be named `deepfield`.

**Updating the panel itself (Docker):** a new Pelican image does not include the built assets of any plugin. Until they are built again the panel shows its stock look. Build them with `docker compose exec panel sh -c "yarn install && yarn build"` (use your own service name) to bring Deepfield back.

**Upgrading from 1.x:** import the 2.0.0 ZIP over the old one. If 1.3.1 was disabled at the time, it shows **Not Installed** afterwards: click **Install**. Your settings carry over.

## Settings

Admin → Plugins → Deepfield → **Settings**: default mode, colours, stars, nebula haze, terminal colours, log line marks, CRT effects, card animation, reduced motion, the browser tab icon and a few extras. A custom favicon set in Pelican is always kept.

Using **Theme Customizer**? Turn off *Apply Deepfield's component colors* to let it own the colours. Run other full themes one at a time.

Live telemetry replaces Pelican's four stock CPU, Memory, Network and Disk I/O charts on the console, so they are hidden by default and the console grows into the space. Want them back? Turn on *Show Pelican's stock charts on the console*. Widgets from other plugins always stay.

## Help and contributing

Found a bug, or something looks off with your egg or setup? [Open an issue](https://github.com/gurvinny/pelican-deepfield/issues) with your Pelican version and a screenshot. Pull requests are welcome.

[Releases and changelog](https://github.com/gurvinny/pelican-deepfield/releases) · [Contributing](https://github.com/gurvinny/pelican-deepfield/blob/main/CONTRIBUTING.md) · [Security](https://github.com/gurvinny/pelican-deepfield/blob/main/SECURITY.md)

MIT licensed. The bundled fonts are SIL OFL 1.1 (see [NOTICE](https://github.com/gurvinny/pelican-deepfield/blob/main/NOTICE)). Made by [@gurvinny](https://github.com/gurvinny).
