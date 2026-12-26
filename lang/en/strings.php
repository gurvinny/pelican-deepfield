<?php

return [
    'saved'                => 'Deepfield settings saved.',

    'section_theme'           => 'Theme mode and colors',
    'section_theme_help'      => 'How Deepfield sits alongside the panel\'s light/dark switcher and any other theme you have installed. Which theme is the default is set from the Plugins page.',

    'section_background'      => 'Night sky',
    'section_background_help' => 'The star chart drawn behind every page. Turn the stars down first on older hardware.',

    'section_console'         => 'Server console',
    'section_console_help'    => 'Terminal colors and CRT treatment on the in-server console page.',

    'section_motion'          => 'Motion and accessibility',
    'section_motion_help'     => 'Animation preferences. System settings are always honoured on top of these.',

    'section_chrome'          => 'Extras',
    'section_chrome_help'     => 'Small cosmetic touches outside the main theme.',

    'theme_mode'           => 'Default theme mode',
    'theme_mode_help'      => 'Light or dark for users who have not picked one yet. It applies while Deepfield is the panel\'s default theme; each user\'s own switcher choice is always kept.',
    'mode_dark'            => 'Dark night sky (default)',
    'mode_light'           => 'Light observatory',
    'mode_system'          => 'Follow the operating system',

    'panel_colors'         => 'Apply Deepfield\'s component colors',
    'panel_colors_help'    => 'Sets Filament\'s primary / gray / danger / success / warning / info roles to match the theme. Turn this off to hand those colors to another plugin, such as Theme Customizer, and Deepfield will leave them alone.',

    'console_always_dark'  => 'Keep the console dark in light mode',
    'console_always_dark_help' => 'A terminal is a dark object, so by default the console screen keeps its dark palette even when the rest of the panel is light. Turn this off to let the console follow the light theme too. All four terminal palettes are dark-on-dark, so a light console uses one shared light palette instead, and the Minecraft preset stops matching vanilla 1:1.',
    'console_stock_charts' => 'Show Pelican\'s stock charts on the console',
    'console_stock_charts_help' => 'Off by default: Live telemetry already shows CPU, memory, network and disk I/O, and the console and the panel beside it fill the space. Turn this on to show Pelican\'s four charts under the console as well. Widgets added by other plugins are not affected.',

    'console_marks'        => 'Mark log lines by level',
    'console_marks_help'   => 'A thin colored line beside console lines that carry a level, such as INFO, WARN or ERROR. Used by Minecraft-style logs.',

    'star_density'         => 'Stars',
    'star_density_help'    => 'How many stars are plotted on the chart. Scales with screen size; lower it if older hardware struggles.',
    'density_off'          => 'Off',
    'density_low'          => 'Sparse',
    'density_medium'       => 'Balanced (default)',
    'density_high'         => 'Dense',

    'nebula_enabled'       => 'Nebula haze',
    'nebula_enabled_help'  => 'A faint coloured haze across one corner of the sky. Off by default for the cleanest look.',

    'nebula_hue'           => 'Nebula hue',
    'nebula_hue_help'      => 'Color of the haze.',
    'hue_violet'           => 'Violet (default)',
    'hue_teal'             => 'Teal',
    'hue_rose'             => 'Rose',

    'crt_bloom'            => 'CRT bloom',
    'crt_bloom_help'       => 'A soft phosphor glow on console text. Scanlines are set separately below.',

    'reduce_motion'        => 'Reduce motion',
    'reduce_motion_help'   => 'Stops the stars twinkling and the console flashing. Your system\'s reduced-motion preference is always respected as well.',

    'card_entrance'        => 'Animate server cards on page load',
    'card_entrance_help'   => 'Cards on the server list rise in when the page opens. Turn this off to show them at once. Cards you scroll to never animate.',

    'terminal_palette'     => 'Terminal palette',
    'terminal_palette_help'=> 'Colors inside the server console. Cosmic matches the theme; Minecraft Vanilla reproduces the game\'s § colors 1:1.',
    'palette_cosmic'       => 'Cosmic (default)',
    'palette_minecraft'    => 'Minecraft Vanilla',
    'palette_solarized'    => 'Solarized Aurora',
    'palette_nord'         => 'Nord Aurora',

    'scanline_density'     => 'CRT scanline density',
    'scanline_density_help'=> 'Horizontal scanline overlay on the console. Independent of CRT bloom.',
    'scan_off'             => 'Off',
    'scan_fine'            => 'Fine (tight, subtle)',
    'scan_normal'          => 'Normal (default)',
    'scan_heavy'           => 'Heavy (thick, pronounced)',

    'favicon'              => 'Use Deepfield\'s browser tab icon',
    'favicon_help'         => 'Replaces Pelican\'s stock icon. A custom favicon set in the panel\'s settings is always kept.',

    'audio_cues'           => 'Audio cues on server state change',
    'audio_cues_help'      => 'Play a short tone when a server starts, comes online or goes offline.',

    'tab_title_suffix'     => 'Append " · Deepfield" to the browser tab title',
    'tab_title_suffix_help'=> 'Makes the tab easy to spot when you have several panels open.',

    // Server list (fleet strip and cards)
    'fleet_lede'           => 'Manage your worlds, all in one place.',
    'fleet_label'          => 'Servers by state',
    'fleet_total'          => 'servers',
    'fleet_online'         => 'online',
    'fleet_busy'           => 'starting / stopping',
    'fleet_offline'        => 'offline',
    'fleet_unavailable'    => 'unavailable',
    'card_cpu'             => 'CPU',
    'card_memory'          => 'Memory',
    'card_disk'            => 'Storage',
    'card_of'              => 'of',
    'card_unlimited'       => 'Unlimited',
    'card_share'           => 'Share of allocated capacity',
    'card_console'         => 'Console',
    'card_sending'         => 'Sending…',
    'card_confirm_title'   => 'Stop :name?',
    'card_confirm_body'    => 'Players on the server will be disconnected.',
    'card_cancel'          => 'Cancel',
];
