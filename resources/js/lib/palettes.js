/* xterm palettes. All four presets are dark-on-dark, so a console that
   follows light mode uses the one light palette instead of inverting them. */
export const PAL = Object.freeze({
    cosmic: {
        background: '#060913', foreground: '#e6ebf7', cursor: '#4fd8ff', cursorAccent: '#060913',
        selectionBackground: 'rgba(79,216,255,0.30)', selectionForeground: '#060913',
        black: '#0d1322', blue: '#7cb6ff', green: '#4ade80', cyan: '#4fd8ff',
        red: '#f87171', magenta: '#c4a1ff', yellow: '#fbbf24', white: '#cdd6e4',
        brightBlack: '#8794af', brightBlue: '#a1c9ff', brightGreen: '#86efac', brightCyan: '#a1ebff',
        brightRed: '#ff9d9d', brightMagenta: '#ddc6ff', brightYellow: '#fde68a', brightWhite: '#ffffff',
    },
    minecraft: {
        background: '#060913', foreground: '#ffffff', cursor: '#ffffff', cursorAccent: '#060913',
        selectionBackground: 'rgba(255,255,85,0.40)', selectionForeground: '#060913',
        black: '#000000', blue: '#0000aa', green: '#00aa00', cyan: '#00aaaa',
        red: '#aa0000', magenta: '#aa00aa', yellow: '#ffaa00', white: '#aaaaaa',
        brightBlack: '#555555', brightBlue: '#5555ff', brightGreen: '#55ff55', brightCyan: '#55ffff',
        brightRed: '#ff5555', brightMagenta: '#ff55ff', brightYellow: '#ffff55', brightWhite: '#ffffff',
    },
    solarized_aurora: {
        background: '#001b26', foreground: '#93a1a1', cursor: '#2aa198', cursorAccent: '#001b26',
        selectionBackground: 'rgba(42,161,152,0.40)', selectionForeground: '#001b26',
        black: '#073642', blue: '#268bd2', green: '#859900', cyan: '#2aa198',
        red: '#dc322f', magenta: '#d33682', yellow: '#b58900', white: '#93a1a1',
        brightBlack: '#657b83', brightBlue: '#83a8ff', brightGreen: '#b0d34a', brightCyan: '#5eead4',
        brightRed: '#ff6b68', brightMagenta: '#ff7ebc', brightYellow: '#fde047', brightWhite: '#fdf6e3',
    },
    nord_aurora: {
        background: '#0d1420', foreground: '#e5e9f0', cursor: '#88c0d0', cursorAccent: '#0d1420',
        selectionBackground: 'rgba(136,192,208,0.40)', selectionForeground: '#0d1420',
        black: '#2e3440', blue: '#81a1c1', green: '#a3be8c', cyan: '#88c0d0',
        red: '#d08a91', magenta: '#b48ead', yellow: '#ebcb8b', white: '#d8dee9',
        brightBlack: '#7b88a1', brightBlue: '#9fb8d3', brightGreen: '#b6d195', brightCyan: '#8fbcbb',
        brightRed: '#e0a3a9', brightMagenta: '#c9a8c5', brightYellow: '#f0d798', brightWhite: '#eceff4',
    },
});

/* Each slot clears 4.5:1 on the light console surface; "bright" runs darker
   than its base, because on a light backdrop the lighter variant is the one
   that disappears. Background is transparent so the wrapper's surface shows. */
export const PAL_LIGHT = Object.freeze({
    background: 'rgba(0,0,0,0)', foreground: '#060913', cursor: '#0b6aa2', cursorAccent: '#ffffff',
    selectionBackground: 'rgba(11,106,162,0.22)', selectionForeground: '#060913',
    black: '#1a2338', brightBlack: '#434f6a',
    red: '#a11f15', brightRed: '#861b14',
    green: '#096b45', brightGreen: '#075436',
    yellow: '#8a4900', brightYellow: '#733d05',
    blue: '#1d53b0', brightBlue: '#1e468e',
    magenta: '#86198f', brightMagenta: '#701a75',
    cyan: '#0b6aa2', brightCyan: '#0d5785',
    white: '#434f6a', brightWhite: '#0d1322',
});

/* consoleMode is body[data-df-console]: 'dark' keeps the console dark, 'auto'
   lets it follow the page. */
export function activeTheme({ consoleMode, dark, palette }) {
    if (consoleMode === 'auto' && !dark) return PAL_LIGHT;
    return PAL[palette] || PAL.cosmic;
}
