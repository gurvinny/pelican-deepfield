// Builds the marketing artwork from the screenshots/ captures and the plugin's
// own fonts and colour tokens.
//
//   node marketing/build.js                      build the chosen layout into marketing/
//   node marketing/build.js --options <dir>      render every layout into <dir> to compare
//
// Needs a Chrome or Chromium binary: CHROME=/path/to/chrome, or one on PATH.
// SHOTS=<dir> reads captures from elsewhere (default: ../screenshots).

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import cp from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const REPO = path.resolve(__dirname, '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(REPO, 'plugin.json'), 'utf8')).version;
const SHOTS = path.resolve(process.env.SHOTS || path.join(REPO, 'screenshots'));
const LAYOUT = process.env.LAYOUT || 'observatory';
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'deepfield-mk-'));

function findChrome() {
    if (process.env.CHROME) return process.env.CHROME;
    for (const bin of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
        try { return cp.execFileSync('which', [bin]).toString().trim(); } catch { /* next */ }
    }
    throw new Error('No Chrome found: set CHROME=/path/to/chrome');
}
const CHROME = findChrome();

const font = f => fs.readFileSync(path.join(REPO, 'fonts', f)).toString('base64');
const shot = (mode, name) => 'data:image/png;base64,' +
    fs.readFileSync(path.join(SHOTS, mode, name + '.png')).toString('base64');

/* ---------------------------------------------------------------- tokens */

const T = {
    dark: {
        void: '#060913', ink: '#eef1f6', ink2: '#aab6ca', ink3: '#8794af', accent: '#4fd8ff',
        grid: 'rgb(135 160 215 / .075)', major: 'rgb(135 160 215 / .14)', star: '226 233 255',
        edge: 'rgb(170 190 235 / .13)', glass: 'rgb(16 23 40 / .80)', pane: '#0e1424', hi: 'rgb(255 255 255 / .07)',
        mark: '#5d6986', k: 1, shadow: '0 40px 120px rgb(2 4 10 / .85)',
    },
    light: {
        void: '#eef1f6', ink: '#060913', ink2: '#434f6a', ink3: '#5d6986', accent: '#0b6aa2',
        grid: 'rgb(13 19 34 / .06)', major: 'rgb(13 19 34 / .11)', star: '40 52 96',
        edge: 'rgb(13 19 34 / .09)', glass: 'rgb(255 255 255 / .82)', pane: '#f7f9fc', hi: 'rgb(255 255 255 / .9)',
        mark: '#8794af', k: .45, shadow: '0 0 0 1px rgb(13 19 34 / .06), 0 6px 14px rgb(13 19 34 / .22), 0 34px 80px rgb(13 19 34 / .38), 0 90px 200px rgb(13 19 34 / .55)',
    },
};

const FONTS = `
@font-face{font-family:'Inter';src:url(data:font/woff2;base64,${font('Inter-Variable.woff2')}) format('woff2');font-weight:300 700;font-display:block}
@font-face{font-family:'IBM Plex Mono';src:url(data:font/woff2;base64,${font('IBMPlexMono-Medium.woff2')}) format('woff2');font-weight:500;font-display:block}`;

/* The aurora, as the theme draws it (resources/css/deepfield.css, #df-aurora). */
const aurora = k => `
  radial-gradient(ellipse 34% 42% at 83% 21%, rgb(146 84 255 / ${.26 * k}), transparent 72%),
  radial-gradient(ellipse 35% 30% at 18% 63%, rgb(56 132 255 / ${.23 * k}), transparent 72%),
  radial-gradient(ellipse 29% 40% at 80% 86%, rgb(236 72 190 / ${.18 * k}), transparent 75%),
  radial-gradient(ellipse 35% 25% at 24% 95%, rgb(255 86 120 / ${.11 * k}), transparent 75%),
  radial-gradient(ellipse 38% 15% at 55% 15%, rgb(64 224 150 / ${.065 * k}), transparent 75%)`;

const BASE = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{overflow:hidden}
body{font-family:'Inter',sans-serif;-webkit-font-smoothing:antialiased;font-feature-settings:'cv11','ss01'}
.frame{position:relative;overflow:hidden;background:var(--void);color:var(--ink)}
.aurora{position:absolute;inset:-10%;pointer-events:none}
canvas.sky{position:absolute;inset:0;width:100%;height:100%}
.mono{font-family:'IBM Plex Mono',ui-monospace,monospace;font-weight:500}
.eyebrow{font-family:'IBM Plex Mono',monospace;font-weight:500;text-transform:uppercase;letter-spacing:.24em;color:var(--ink3);
  display:flex;align-items:center;gap:.9em}
.eyebrow i{width:.5em;height:.5em;border-radius:50%;background:var(--accent);box-shadow:0 0 .9em var(--accent)}
.word{display:inline-block;font-weight:650;letter-spacing:-.035em;line-height:.92;color:var(--ink)}
.ver{display:inline-flex;align-items:center;gap:.6em;font-family:'IBM Plex Mono',monospace;font-weight:500;
  color:var(--accent);border:1px solid var(--edge);border-radius:999px;background:var(--glass);letter-spacing:.04em;
  box-shadow:inset 0 1px 0 var(--hi)}
.ver b{width:.5em;height:.5em;border-radius:50%;background:#4ade80;box-shadow:0 0 .7em #4ade80}
.tag{font-weight:350;color:var(--ink2);letter-spacing:-.01em}
.spec{display:grid;grid-template-columns:auto 1fr;column-gap:1.4em;row-gap:.7em;align-items:baseline}
.spec dt{font-family:'IBM Plex Mono',monospace;font-weight:500;text-transform:uppercase;letter-spacing:.18em;color:var(--accent);font-size:.72em}
.spec dd{color:var(--ink2);font-weight:400}
/* a capture in a glass window, with registration ticks at its corners */
.win{position:absolute;border-radius:14px;background:var(--pane);border:1px solid var(--edge);
  box-shadow:inset 0 1px 0 var(--hi), var(--shadow)}
.win .bar{height:38px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;
  font-family:'IBM Plex Mono',monospace;font-weight:500;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink3);
  border-bottom:1px solid var(--edge)}
.win .bar span:first-child::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:10px;
  background:var(--accent);box-shadow:0 0 8px var(--accent);vertical-align:1px}
.win .pic{overflow:hidden;border-radius:0 0 13px 13px}
.win img{display:block;width:100%;height:auto}
.win .tick{position:absolute;width:22px;height:22px;border:0 solid var(--mark)}
.win .tl{left:-14px;top:-14px;border-left-width:1.5px;border-top-width:1.5px}
.win .tr{right:-14px;top:-14px;border-right-width:1.5px;border-top-width:1.5px}
.win .bl{left:-14px;bottom:-14px;border-left-width:1.5px;border-bottom-width:1.5px}
.win .br{right:-14px;bottom:-14px;border-right-width:1.5px;border-bottom-width:1.5px}
.foot{position:absolute;font-family:'IBM Plex Mono',monospace;font-weight:500;color:var(--ink3);letter-spacing:.08em}
`;

/* Static frame of the theme's sky: a radar chart of rings and twelve radials
   with catalogued stars ringed, seeded so every build matches. */
const SKY = `
function mulberry32(a){return function(){a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function sky(cv,o){
  const W=cv.width=cv.clientWidth,H=cv.height=cv.clientHeight,g=cv.getContext('2d'),r=mulberry32(o.seed||7);
  const cs=getComputedStyle(document.documentElement);
  const grid=cs.getPropertyValue('--grid'),major=cs.getPropertyValue('--major'),star=cs.getPropertyValue('--star').trim(),acc=cs.getPropertyValue('--accent').trim();
  let cx=W*(o.cx??.5),cy=H*(o.cy??.5);
  if(o.on){const e=document.querySelector(o.on),b=e.getBoundingClientRect(),f=cv.getBoundingClientRect();cx=b.left-f.left+b.width/2;cy=b.top-f.top+b.height/2;}
  const step=o.step||420,R=Math.hypot(Math.max(cx,W-cx),Math.max(cy,H-cy));
  const turn=o.turn||0;
  if(o.core){const rg=g.createRadialGradient(cx,cy,0,cx,cy,o.core);rg.addColorStop(0,'rgb('+o.glow+' / .16)');rg.addColorStop(.55,'rgb('+o.glow+' / .05)');rg.addColorStop(1,'rgb('+o.glow+' / 0)');g.fillStyle=rg;g.beginPath();g.arc(cx,cy,o.core,0,6.2832);g.fill();}
  g.lineWidth=1;
  for(let i=1,rad=o.first||step/2;rad<R;i++,rad+=step/2){g.strokeStyle=i%2?grid:major;g.beginPath();g.arc(cx,cy,rad,0,6.2832);g.stroke();}
  for(let i=0;i<12;i++){const a=turn+i*Math.PI/6,r0=o.first||step*.25;g.strokeStyle=i%3?grid:major;g.beginPath();g.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0);g.lineTo(cx+Math.cos(a)*R,cy+Math.sin(a)*R);g.stroke();}
  // bearing ticks on the first major ring
  g.strokeStyle=major;for(let i=0;i<72;i++){const a=turn+i*Math.PI/36,r0=(o.first||step/2)+step/2,r1=r0+(i%6?5:11);g.beginPath();g.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0);g.lineTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1);g.stroke();}
  const n=Math.round(W*H/(o.sparse?5200:3400));
  for(let i=0;i<n;i++){
    const d=Math.sqrt(r())*R,a=r()*6.2832,x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d,s=.35+r()*.85,al=.18+r()*.5,ring=r()<.035;
    if(x<0||y<0||x>W||y>H)continue;
    g.fillStyle='rgb('+star+' / '+al+')';g.beginPath();g.arc(x,y,s*1.3,0,6.2832);g.fill();
    if(ring&&x>W*(o.clear||0)&&Math.hypot(x-cx,y-cy)>(o.first||0)){g.strokeStyle=acc;g.globalAlpha=.45;g.beginPath();g.arc(x,y,7,0,6.2832);g.stroke();g.globalAlpha=1;}
  }
  (o.meteors||[]).forEach(([x,y,len,ang])=>{
    const dx=Math.cos(ang)*len,dy=Math.sin(ang)*len,lg=g.createLinearGradient(x,y,x+dx,y+dy);
    lg.addColorStop(0,'rgb('+star+' / 0)');lg.addColorStop(1,'rgb('+star+' / .9)');
    g.strokeStyle=lg;g.lineWidth=1.6;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(x+dx,y+dy);g.stroke();
  });
}
Promise.all([document.fonts.load("650 100px Inter"),document.fonts.load("500 20px 'IBM Plex Mono'")]).then(()=>document.fonts.ready).then(()=>{document.querySelectorAll('canvas.sky').forEach(c=>sky(c,JSON.parse(c.dataset.o||'{}')));});
`;

function vars(mode) {
    const t = T[mode];
    return `:root{--void:${t.void};--ink:${t.ink};--ink2:${t.ink2};--ink3:${t.ink3};--accent:${t.accent};--grid:${t.grid};--major:${t.major};
--star:${t.star};--edge:${t.edge};--glass:${t.glass};--pane:${t.pane};--hi:${t.hi};--mark:${t.mark};--shadow:${t.shadow}}`;
}

function page(w, h, mode, body, css) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}${BASE}${vars(mode)}
.frame{width:${w}px;height:${h}px}${css || ''}</style></head><body><div class="frame">${body}</div><script>${SKY}</script></body></html>`;
}

const sky = (o, mode) => `<div class="aurora" style="background:${aurora(T[mode].k)}"></div><canvas class="sky" data-o='${JSON.stringify(o)}'></canvas>`;

function win(mode, file, label, style, extra = '') {
    return `<div class="win" style="${style}"><i class="tick tl"></i><i class="tick tr"></i><i class="tick bl"></i><i class="tick br"></i>
<div class="bar"><span>${label}</span><span>deepfield ${VERSION}</span></div><div class="pic">${extra}<img src="${shot(mode, file)}"></div></div>`;
}

const FEATURES = [
    ['Sky', 'A slowly turning radar star chart with roaming aurora'],
    ['Fleet', 'Every server at a glance: state, CPU, memory, storage'],
    ['Power', 'Start and stop from the card, with permission checks'],
    ['Console', 'Live telemetry: gauges, network and disk I/O beside the log'],
    ['Modes', 'Dark and light; each user keeps their own'],
];

/* ------------------------------------------------------------- layouts */
// Each layout returns { hero: html (2520x1080), social: html (1280x640) }.

const HUB_W = 2520, HUB_H = 1080;

const LAYOUTS = {
    // A: copy over the chart's centre on the left, the console tilted in from the right.
    observatory() {
        const m = 'dark';
        const hero = page(HUB_W, HUB_H, m, `
${sky({ seed: 11, on: '.word', first: 470, core: 560, glow: '79 216 255', step: 440, meteors: [[1080, 60, 200, .62], [240, 960, 150, .58]] }, m)}
<div class="copy">
  <div class="eyebrow" style="font-size:17px"><i></i>Theme plugin for Pelican Panel</div>
  <div class="word" style="font-size:176px;margin:34px 0 30px">Deepfield</div>
  <p class="tag" style="font-size:38px;line-height:1.35">See what’s up, what’s down,<br>and what’s eating the RAM.</p>
  <div class="ver" style="font-size:20px;padding:12px 22px;margin-top:44px"><b></b>v${VERSION} &nbsp;·&nbsp; Pelican 1.0 rc.3+</div>
</div>
${win(m, '02-console', 'server console', 'left:1150px;top:190px;width:1250px;transform:perspective(3400px) rotateY(-14deg) rotateX(2deg) rotateZ(-.6deg)')}`,
            `.copy{position:absolute;left:150px;top:395px;width:1000px;z-index:2}`);
        const social = page(1280, 640, m, `
${sky({ seed: 12, on: '.word', first: 255, core: 300, glow: '79 216 255', step: 260, meteors: [[560, 30, 110, .62]] }, m)}
<div class="copy">
  <div class="eyebrow" style="font-size:11.5px"><i></i>Theme plugin for Pelican Panel</div>
  <div class="word" style="font-size:96px;margin:20px 0 18px">Deepfield</div>
  <p class="tag" style="font-size:21px;line-height:1.4">See what’s up, what’s down,<br>and what’s eating the RAM.</p>
  <div class="ver" style="font-size:13px;padding:8px 15px;margin-top:28px"><b></b>v${VERSION} &nbsp;·&nbsp; MIT</div>
</div>
${win(m, '02-console', 'server console', 'left:640px;top:110px;width:590px;transform:perspective(1900px) rotateY(-15deg) rotateX(2deg) rotateZ(-.6deg)')}
<div class="foot" style="left:72px;bottom:44px;font-size:12px">github.com/gurvinny/pelican-deepfield</div>`,
            `.copy{position:absolute;left:72px;top:222px;width:560px;z-index:2}`);
        return { hero, social };
    },

    // B: night and day: the dark server list in front, the light one behind it.
    daynight() {
        const m = 'dark';
        const hero = page(HUB_W, HUB_H, m, `
${sky({ seed: 21, clear: .38, cx: .62, cy: .5, step: 460, meteors: [[180, 120, 180, .6]] }, m)}
<div class="day"></div>
<div class="copy">
  <div class="eyebrow" style="font-size:17px"><i></i>Theme plugin for Pelican Panel</div>
  <div class="word" style="font-size:150px;margin:30px 0 28px">Deepfield</div>
  <p class="tag" style="font-size:34px;line-height:1.38">One theme, two skies.<br>Night and day, every server at a glance.</p>
  <div class="ver" style="font-size:20px;padding:12px 22px;margin-top:40px"><b></b>v${VERSION} &nbsp;·&nbsp; dark + light</div>
</div>
${win('light', '01-servers', 'server list · light', 'left:1400px;top:70px;width:1060px;--pane:#f7f9fc;--edge:rgb(13 19 34 / .12);--ink3:#5d6986;--accent:#0b6aa2;--mark:#8794af')}
${win(m, '01-servers', 'server list · dark', 'left:960px;top:300px;width:1060px')}`,
            `.copy{position:absolute;left:140px;top:300px;width:860px;z-index:2}
.day{position:absolute;right:0;top:0;width:52%;height:100%;background:linear-gradient(100deg,transparent 0%,rgb(238 241 246 / .0) 8%,rgb(238 241 246 / .10) 40%,rgb(238 241 246 / .16) 100%)}`);
        const social = page(1280, 640, m, `
${sky({ seed: 22, clear: .42, cx: .62, cy: .5, step: 300 }, m)}
<div class="copy">
  <div class="eyebrow" style="font-size:11.5px"><i></i>Theme plugin for Pelican Panel</div>
  <div class="word" style="font-size:84px;margin:18px 0 16px">Deepfield</div>
  <p class="tag" style="font-size:19px;line-height:1.42">One theme, two skies.<br>Every server at a glance.</p>
  <div class="ver" style="font-size:13px;padding:8px 15px;margin-top:24px"><b></b>v${VERSION} &nbsp;·&nbsp; MIT</div>
</div>
${win('light', '01-servers', 'server list · light', 'left:700px;top:52px;width:540px;--pane:#f7f9fc;--mark:#8794af;--edge:rgb(13 19 34 / .12);--ink3:#5d6986;--accent:#0b6aa2')}
${win(m, '01-servers', 'server list · dark', 'left:520px;top:236px;width:540px')}
<div class="foot" style="left:68px;bottom:40px;font-size:12px">github.com/gurvinny/pelican-deepfield</div>`,
            `.copy{position:absolute;left:68px;top:150px;width:470px;z-index:2}`);
        return { hero, social };
    },

    // C: a data sheet: flat capture centred on the chart, a spec list down the left.
    datasheet() {
        const m = 'dark';
        const specs = FEATURES.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
        const hero = page(HUB_W, HUB_H, m, `
${sky({ seed: 31, cx: .64, cy: .5, step: 420, sparse: true, clear: .42 }, m)}
<div class="copy">
  <div class="eyebrow" style="font-size:16px"><i></i>Pelican Panel · theme plugin</div>
  <div class="word" style="font-size:128px;margin:26px 0 34px">Deepfield</div>
  <div class="ver" style="font-size:19px;padding:11px 20px"><b></b>v${VERSION} &nbsp;·&nbsp; Pelican 1.0 rc.3+</div>
  <dl class="spec" style="font-size:25px;margin-top:58px">${specs}</dl>
</div>
${win(m, '01-servers', 'server list', 'left:1080px;top:84px;width:1330px')}`,
            `.copy{position:absolute;left:130px;top:170px;width:880px;z-index:2}
.spec dd{line-height:1.35}`);
        const social = page(1280, 640, m, `
${sky({ seed: 32, clear: .46, cx: .66, cy: .5, step: 280, sparse: true }, m)}
<div class="copy">
  <div class="eyebrow" style="font-size:11px"><i></i>Pelican Panel · theme plugin</div>
  <div class="word" style="font-size:76px;margin:16px 0 24px">Deepfield</div>
  <div class="ver" style="font-size:12.5px;padding:7px 14px"><b></b>v${VERSION} &nbsp;·&nbsp; MIT</div>
  <dl class="spec" style="font-size:15px;margin-top:30px">${FEATURES.slice(0, 4).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
</div>
${win(m, '01-servers', 'server list', 'left:610px;top:96px;width:620px')}`,
            `.copy{position:absolute;left:64px;top:110px;width:540px;z-index:2}`);
        return { hero, social };
    },
};

/* ---------------------------------------------------------- feature frames */
// Hub screens after the first: one capture each with a heading and a line.

const PANELS = [
    ['02-console', 'dark', '02-console', 'server console', 'Numbers beside the log',
        'CPU, memory and disk gauges plus network and disk I/O, with a two-minute history beside the console. Warnings and errors are marked in the margin.'],
    ['03-servers', 'dark', '01-servers', 'server list', 'What’s down? One look.',
        'A strip counts servers online, starting or stopping, offline and unavailable. Each card shows CPU, memory and storage against its limits, with start and stop for users allowed to use them.'],
    ['04-light', 'light', '01-servers', 'server list · light', 'Dark or light, your call',
        'You set the panel’s default; every user’s own toggle is kept. The console stays dark in light mode, so terminal colours still read right.'],
    ['05-admin', 'dark', '03-admin', 'admin', 'Admin pages too',
        'Admin, client and server pages share one look, so tables, forms and menus all match. No database migrations, no changes to Pelican’s code.'],
    ['06-login', 'dark', '00-login', 'sign in', 'Nothing phones home',
        'Fonts ship with the plugin. No CDN, no tracking, no requests to anyone else’s servers. Settings live in the panel and save to .env.'],
];

// Size the tilted window to sit wholly inside the frame, centred top to bottom, right edge fixed.
// Desktop captures are 1440x900 CSS px.
const BAR = 38, MAX_W = 1400, MAX_H = 860, RIGHT = 2410, ASPECT = 1440 / 900;
function fit() {
    const w = Math.round(Math.min(MAX_W, (MAX_H - BAR) * ASPECT)), h = w / ASPECT + BAR;
    return `left:${RIGHT - w}px;top:${Math.round((HUB_H - h) / 2)}px;width:${w}px;` +
        'transform:perspective(3400px) rotateY(-14deg) rotateX(2deg) rotateZ(-.6deg)';
}

function panel([, mode, file, label, title, body], i) {
    return page(HUB_W, HUB_H, mode, `
${sky({ seed: 40 + i, on: 'h2', first: 380, core: 470, glow: mode === 'dark' ? '79 216 255' : '11 106 162', step: 420 }, mode)}
<div class="copy">
  <div class="eyebrow" style="font-size:16px"><i></i>Deepfield ${VERSION}</div>
  <h2>${title}</h2>
  <p>${body}</p>
</div>
${win(mode, file, label, fit())}`,
        `.copy{position:absolute;left:120px;top:300px;width:660px;z-index:2}
h2{display:inline-block;font-size:62px;line-height:1.08;font-weight:620;letter-spacing:-.03em;margin:30px 0 28px}
.copy p{font-size:25px;line-height:1.55;color:var(--ink2);font-weight:380}`);
}

/* ---------------------------------------------------------------- render */

function render(html, out, w, h) {
    const f = path.join(SP, path.basename(out, '.png') + '-' + Math.random().toString(36).slice(2) + '.html');
    fs.writeFileSync(f, html);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    cp.execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars', '--no-sandbox',
        '--force-color-profile=srgb', '--font-render-hinting=none', `--window-size=${w},${h}`,
        '--virtual-time-budget=5000', `--screenshot=${out}`, 'file://' + f], { stdio: 'ignore' });
    console.log('  ->', path.relative(process.cwd(), out), fs.statSync(out).size + 'b');
}

const optIdx = process.argv.indexOf('--options');
if (optIdx > -1) {
    const dir = path.resolve(process.argv[optIdx + 1] || 'marketing-options');
    for (const [name, make] of Object.entries(LAYOUTS)) {
        const { hero, social } = make();
        render(hero, path.join(dir, name + '-hero.png'), HUB_W, HUB_H);
        render(social, path.join(dir, name + '-social.png'), 1280, 640);
    }
} else {
    const make = LAYOUTS[LAYOUT];
    if (!make) throw new Error(`Unknown LAYOUT ${LAYOUT}: ${Object.keys(LAYOUTS).join(', ')}`);
    const { hero, social } = make();
    const OUT = process.env.OUT ? path.resolve(process.env.OUT) : __dirname;
    render(social, path.join(OUT, 'social-preview.png'), 1280, 640);
    render(hero, path.join(OUT, 'hub', '01-hero.png'), HUB_W, HUB_H);
    PANELS.forEach((p, i) => render(panel(p, i), path.join(OUT, 'hub', p[0] + '.png'), HUB_W, HUB_H));
}
fs.rmSync(SP, { recursive: true, force: true });
