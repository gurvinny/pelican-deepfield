/*
 * Deepfield head module: console palette and log helpers.
 *
 * A Vite entry emitted in <head> by the theme hook. Module scripts run in
 * document order, so this executes before Pelican's console.js (loaded further
 * down by the console widget) assigns window.Xterm. The setter below therefore
 * sees the assignment and patches the Terminal constructor before the console
 * builds one.
 */
import { activeTheme } from './lib/palettes.js';
import { parseSettings } from './lib/settings.js';
import { SEVERITY, severityOf, findAddresses } from './lib/consolelog.js';

const meta = () => document.querySelector('meta[name="df-settings"]');
const settings = () => parseSettings(meta()?.content);

/* The console is glass: xterm paints no background of its own, and the
   palette's screen colour goes to --df-term-screen, which the stylesheet lays
   over the blurred sky at high opacity so the log stays crisp. */
function theme() {
    const t = activeTheme({
        consoleMode: document.body?.getAttribute('data-df-console') || 'dark',
        dark: document.documentElement.classList.contains('dark'),
        palette: settings().terminal_palette,
    });
    const screen = /^#[0-9a-f]{6}$/i.test(t.background) ? t.background : '#ffffff';
    document.documentElement.style.setProperty('--df-term-screen', screen);
    return { ...t, background: 'rgba(0,0,0,0)' };
}

/* xterm reads its theme at construction, so a light/dark switch has to push
   the new palette into each live terminal. */
const terminals = new Set();
function repaint() {
    const next = theme();
    for (const t of terminals) {
        if (!document.getElementById('terminal')) { terminals.delete(t); continue; }
        try { t.options.theme = next; } catch { terminals.delete(t); }
    }
}
new MutationObserver(repaint).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

function wire(term) {
    const wrapper = document.getElementById('terminal');

    // Severity gutter: a one-cell mark in the level's colour.
    term.onLineFeed?.(() => {
        try {
            const buf = term.buffer.active;
            const line = buf.getLine(buf.cursorY - 1);
            const level = line && severityOf(line.translateToString(true));
            if (!level) return;
            const marker = term.registerMarker(0);
            if (marker) term.registerDecoration({ marker, x: 0, width: 1, height: 1, layer: 'top', backgroundColor: SEVERITY[level] });
        } catch { /* decorations are cosmetic */ }
    });

    // Bell: brief frame flash.
    term.onBell?.(() => {
        if (!wrapper) return;
        wrapper.classList.remove('df-bell-flash');
        void wrapper.offsetWidth;
        wrapper.classList.add('df-bell-flash');
        setTimeout(() => wrapper.classList.remove('df-bell-flash'), 650);
    });

    // Idle after 8s without output: the title-bar status light dims.
    let idle;
    const bump = () => {
        if (!wrapper) return;
        wrapper.classList.remove('df-idle');
        clearTimeout(idle);
        idle = setTimeout(() => wrapper.classList.add('df-idle'), 8000);
    };
    term.onLineFeed?.(bump);
    bump();

    // Addresses in the log copy to the clipboard on click.
    term.registerLinkProvider?.({
        provideLinks(y, callback) {
            try {
                const line = term.buffer.active.getLine(y - 1);
                const found = line ? findAddresses(line.translateToString()) : [];
                callback(found.map(({ text, start, end }) => ({
                    text,
                    range: { start: { x: start, y }, end: { x: end, y } },
                    activate() {
                        navigator.clipboard?.writeText(text).catch(() => {});
                        if (!wrapper) return;
                        wrapper.setAttribute('data-df-toast', `Copied ${text}`);
                        wrapper.classList.add('df-toast');
                        setTimeout(() => wrapper.classList.remove('df-toast'), 1400);
                    },
                })));
            } catch {
                callback(undefined);
            }
        },
    });
}

function patch(x) {
    if (!x || !x.Terminal || x.__dfPatched) return;
    const Orig = x.Terminal;
    function Patched(opts = {}) {
        opts.theme = { ...opts.theme, ...theme() };
        opts.allowTransparency = true;
        const t = new Orig(opts);
        terminals.add(t);
        requestAnimationFrame(() => wire(t));
        return t;
    }
    Patched.prototype = Orig.prototype;
    Object.setPrototypeOf(Patched, Orig);
    x.Terminal = Patched;
    x.__dfPatched = true;
}

if (window.Xterm) {
    patch(window.Xterm);
} else {
    let held;
    Object.defineProperty(window, 'Xterm', {
        configurable: true,
        get: () => held,
        set: (v) => { held = v; patch(v); },
    });
}
