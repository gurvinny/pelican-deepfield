# Deepfield

**An observatory theme for [Pelican Panel](https://pelican.dev).** Your servers, read like instruments under a night sky.

![Version](https://img.shields.io/github/v/release/gurvinny/pelican-deepfield?style=flat-square&label=version&color=4fd8ff&labelColor=0e1424)
![CI](https://img.shields.io/github/actions/workflow/status/gurvinny/pelican-deepfield/ci.yml?branch=main&style=flat-square&label=CI&labelColor=0e1424)
![CodeQL](https://img.shields.io/github/actions/workflow/status/gurvinny/pelican-deepfield/codeql.yml?branch=main&style=flat-square&label=CodeQL&labelColor=0e1424)
![Pelican](https://img.shields.io/badge/pelican-%E2%89%A5_1.0.0--rc.3-4fd8ff?style=flat-square&labelColor=0e1424)
![License](https://img.shields.io/badge/license-MIT-4fd8ff?style=flat-square&labelColor=0e1424)

![Server console](https://raw.githubusercontent.com/gurvinny/pelican-deepfield/main/screenshots/dark/02-console.png)

## What you get

- **A night sky** behind every page: a slowly turning star chart with a soft aurora. Optional nebula haze.
- **The fleet at a glance**: a strip counting servers by state, and cards with CPU, memory and storage that start or stop their server in place.
- **An instrument console**: ring gauges, a two-minute CPU and memory stream, live readouts and power keys beside the log. Warnings and errors are marked in the margin, and addresses copy on click.
- **Dark and light**, from one palette. Deepfield sets the default; each user's own switcher choice is kept.
- **Four terminal palettes**, including a 1:1 Minecraft vanilla match, with optional CRT bloom and scanlines.
- **Self-hosted fonts** (Inter and IBM Plex Mono). No CDN.

Covers the admin, app and server panels and the error pages. Works down to phone width and honours reduced motion.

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

**Upgrading from 1.x:** import the 2.0.0 ZIP over the old one. If 1.3.1 was disabled at the time, it shows **Not Installed** afterwards: click **Install**. Your settings carry over.

## Settings

Admin → Plugins → Deepfield → **Settings**: default mode, panel colours, stars, nebula, terminal palette, CRT effects, reduced motion and a few extras. Values are saved to `.env`, so they survive updates.

Using **Theme Customizer**? Turn off *Apply Deepfield's component colors* to let it own the colours. Run other full themes one at a time.

## More

[Releases and changelog](https://github.com/gurvinny/pelican-deepfield/releases) · [Contributing](https://github.com/gurvinny/pelican-deepfield/blob/main/CONTRIBUTING.md) · [Security](https://github.com/gurvinny/pelican-deepfield/blob/main/SECURITY.md)

MIT licensed. The bundled fonts are SIL OFL 1.1 (see [NOTICE](https://github.com/gurvinny/pelican-deepfield/blob/main/NOTICE)). Made by [@gurvinny](https://github.com/gurvinny).
