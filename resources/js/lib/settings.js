/* Settings the PHP side emits in <meta name="df-settings">. Every key is
   allowlisted there; this only parses and fills defaults. */
export const DEFAULTS = Object.freeze({
    star_density: 'medium',
    nebula_enabled: false,
    nebula_hue: 'violet',
    crt_bloom: true,
    reduce_motion: false,
    terminal_palette: 'cosmic',
    scanline_density: 'normal',
    audio_cues: false,
    tab_title_suffix: true,
    console_marks: true,
    card_entrance: true,
});

export function parseSettings(content) {
    const out = { ...DEFAULTS };
    if (typeof content !== 'string' || content === '') return out;
    let parsed;
    try {
        parsed = JSON.parse(content);
    } catch {
        return out;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
    for (const key of Object.keys(DEFAULTS)) {
        if (key in parsed && typeof parsed[key] === typeof DEFAULTS[key]) out[key] = parsed[key];
    }
    return out;
}

export function motionAllowed(settings, prefersReduced) {
    return !prefersReduced && !settings.reduce_motion;
}

export function withSuffix(title, suffix = ' · Deepfield') {
    if (!title) return title;
    return title.endsWith(suffix) ? title : title + suffix;
}
