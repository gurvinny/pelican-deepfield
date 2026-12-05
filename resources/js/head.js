/*
 * Deepfield head module.
 *
 * Loaded as a Vite entry in <head> (via the theme's STYLES_AFTER hook), so it
 * executes before the panel's console.js assigns window.Xterm further down the
 * document. Module scripts run in document order, which is what makes the
 * window.Xterm setter below reliable.
 */
(function(){
  /* No theme forcing here. Filament has already resolved the mode from
     localStorage.theme (the user's choice) falling back to the panel's
     defaultThemeMode, which register() sets. Writing that key from this hook
     is what used to overwrite the choice on every page load. */
  /* Route markers — set body attributes so route-specific CSS only applies where it should.
     Body doesn't exist yet at head-time, so defer to DOMContentLoaded, and re-run on Livewire nav. */
  function markRoute(){
    try{
      if (!document.body) return;
      var p = location.pathname.toLowerCase().replace(/\/+$/,'') || '/';

      /* Auth routes */
      if (/\/login|\/register|\/password|\/reset|\/verify|\/two-factor/.test(p)) {
        document.body.setAttribute('data-df-auth','1');
      } else {
        document.body.removeAttribute('data-df-auth');
      }

      /* Server list — Pelican app-panel root. Panel routes vary, so match broadly:
         - "/"
         - anything ending in "/servers"
         - "/admin" / "/app" / "/dashboard" roots
         - Also promote if the page has a server table and the URL contains "server". */
      var isServerList = (
        p === '/' || p === '' ||
        /\/servers\/?$/.test(p) ||
        /^\/(admin|app|dashboard)\/?$/.test(p) ||
        /^\/(admin|app)\/servers\/?$/.test(p)
      );
      if (isServerList) {
        document.body.setAttribute('data-df-page','server-list');
      } else {
        document.body.removeAttribute('data-df-page');
      }
      /* Fallback promotion: if URL contains "server" and a servers table is present */
      if (!isServerList && /server/i.test(p)) {
        setTimeout(function(){
          var hasServerTable = document.querySelector('.fi-ta-table tbody tr');
          if (hasServerTable) document.body.setAttribute('data-df-page','server-list');
        }, 200);
      }
      /* Debug: log the pathname once so we can tune matching if needed */
      if (!window.__dfLogged) {
        window.__dfLogged = true;
      }
    }catch(e){}
  }
  if (document.body) markRoute();
  else document.addEventListener('DOMContentLoaded', markRoute);
  document.addEventListener('livewire:navigated', markRoute);

  /* ---------- Palette catalogue ---------- */
  var PAL = {
    cosmic: {
      background:'#050614', foreground:'#e8ecff', cursor:'#38e1ff', cursorAccent:'#050614',
      selectionBackground:'rgba(94,234,212,0.40)', selectionForeground:'#050614',
      black:'#0b0a1e', blue:'#5b8dff', green:'#22c55e', cyan:'#0ea5e9',
      red:'#ef4444', magenta:'#a855f7', yellow:'#eab308', white:'#d4d4d8',
      brightBlack:'#6b7280', brightBlue:'#60a5fa', brightGreen:'#4ade80', brightCyan:'#22d3ee',
      brightRed:'#f87171', brightMagenta:'#e879f9', brightYellow:'#fde047', brightWhite:'#ffffff'
    },
    minecraft: {
      background:'#050614', foreground:'#ffffff', cursor:'#ffffff', cursorAccent:'#050614',
      selectionBackground:'rgba(255,255,85,0.40)', selectionForeground:'#050614',
      black:'#000000', blue:'#0000aa', green:'#00aa00', cyan:'#00aaaa',
      red:'#aa0000', magenta:'#aa00aa', yellow:'#ffaa00', white:'#aaaaaa',
      brightBlack:'#555555', brightBlue:'#5555ff', brightGreen:'#55ff55', brightCyan:'#55ffff',
      brightRed:'#ff5555', brightMagenta:'#ff55ff', brightYellow:'#ffff55', brightWhite:'#ffffff'
    },
    solarized_aurora: {
      background:'#001b26', foreground:'#93a1a1', cursor:'#2aa198', cursorAccent:'#001b26',
      selectionBackground:'rgba(42,161,152,0.40)', selectionForeground:'#001b26',
      black:'#073642', blue:'#268bd2', green:'#859900', cyan:'#2aa198',
      red:'#dc322f', magenta:'#d33682', yellow:'#b58900', white:'#93a1a1',
      brightBlack:'#586e75', brightBlue:'#83a8ff', brightGreen:'#b0d34a', brightCyan:'#5eead4',
      brightRed:'#ff6b68', brightMagenta:'#ff7ebc', brightYellow:'#fde047', brightWhite:'#fdf6e3'
    },
    nord_aurora: {
      background:'#0d1420', foreground:'#e5e9f0', cursor:'#88c0d0', cursorAccent:'#0d1420',
      selectionBackground:'rgba(136,192,208,0.40)', selectionForeground:'#0d1420',
      black:'#2e3440', blue:'#5e81ac', green:'#a3be8c', cyan:'#88c0d0',
      red:'#bf616a', magenta:'#b48ead', yellow:'#ebcb8b', white:'#d8dee9',
      brightBlack:'#4c566a', brightBlue:'#81a1c1', brightGreen:'#b6d195', brightCyan:'#8fbcbb',
      brightRed:'#d08a91', brightMagenta:'#c9a8c5', brightYellow:'#f0d798', brightWhite:'#eceff4'
    }
  };

  /* The four presets above are all dark-on-dark: every one of them pairs a
     near-black background with a near-white foreground. Handing any of them a
     light backdrop gives white text on white. So when the console is asked to
     follow light mode there is one light palette rather than four, built from
     the same aurora hues walked down until each clears 4.5:1 on white. The
     background is fully transparent so #terminal's own token-driven surface
     shows through, which is what keeps it in step with the rest of the page. */
  var PAL_LIGHT = {
    background:'rgba(0,0,0,0)', foreground:'#14162b', cursor:'#0e7490', cursorAccent:'#ffffff',
    selectionBackground:'rgba(15,118,110,0.28)', selectionForeground:'#14162b',
    /* Every slot clears 4.5:1 against the light console surface (min 5.01), and
       "bright" runs darker than its base rather than lighter — the usual
       convention inverts on a light backdrop, where a lighter variant is the
       one that disappears. That is also why white/brightWhite are the two
       strongest inks here rather than the two faintest. */
    black:'#1f2430', brightBlack:'#4b5563',
    red:'#991b1b',   brightRed:'#b91c1c',
    green:'#065f46', brightGreen:'#047857',
    yellow:'#854d0e',brightYellow:'#a1520a',
    blue:'#1e40af',  brightBlue:'#1d4ed8',
    magenta:'#86198f', brightMagenta:'#a21caf',
    cyan:'#155e75',  brightCyan:'#0e7490',
    white:'#4b5563', brightWhite:'#111827'
  };

  /* Read settings from meta */
  var CFG = { terminal_palette:'cosmic', crt_bloom:true, reduce_motion:false };
  try { var m = document.querySelector('meta[name="df-settings"]'); if (m) Object.assign(CFG, JSON.parse(m.content)); } catch(e){}

  /* Resolved per terminal rather than once: the mode can change under us. */
  function activeTheme(){
    var followsLight = document.body
      && document.body.getAttribute('data-df-console') === 'auto'
      && !document.documentElement.classList.contains('dark');
    return followsLight ? PAL_LIGHT : (PAL[CFG.terminal_palette] || PAL.cosmic);
  }

  /* xterm.js reads its theme at construction and paints the scrollable element
     with an inline background, so a live theme switch has to push the new
     palette into each terminal that already exists. */
  var terminals = [];
  function repaintTerminals(){
    var theme = activeTheme();
    for (var i = terminals.length - 1; i >= 0; i--) {
      var t = terminals[i];
      if (!t || !document.getElementById('terminal')) { terminals.splice(i, 1); continue; }
      try {
        if (t.options) t.options.theme = theme;
        else if (typeof t.setOption === 'function') t.setOption('theme', theme);
      } catch(e){ terminals.splice(i, 1); }
    }
  }
  new MutationObserver(repaintTerminals).observe(document.documentElement, {
    attributes: true, attributeFilter: ['class']
  });

  /* Terminal instance hooks — installed after constructor */
  function installHooks(term){
    if (!term || term.__dfHooked) return;
    term.__dfHooked = true;
    var wrapper = document.getElementById('terminal');
    var idleTimer = null;

    /* Log severity gutter */
    var SEV = { INFO:'#4ade80', WARN:'#fde047', ERROR:'#f87171', FATAL:'#f87171', DEBUG:'#22d3ee', TRACE:'#5b608a' };
    if (typeof term.onLineFeed === 'function' && typeof term.registerMarker === 'function' && typeof term.registerDecoration === 'function') {
      term.onLineFeed(function(){
        try {
          var buf = term.buffer.active;
          var y = buf.cursorY - 1;
          if (y < 0) return;
          var line = buf.getLine(y);
          if (!line) return;
          var text = line.translateToString(true);
          var mm = text.match(/\/(INFO|WARN|ERROR|FATAL|DEBUG|TRACE)\]:/i);
          if (!mm) return;
          var color = SEV[mm[1].toUpperCase()];
          var marker = term.registerMarker(0);
          if (!marker) return;
          term.registerDecoration({ marker: marker, x: 0, width: 1, height: 1, layer: 'top', backgroundColor: color });
        } catch(e){}
      });
    }

    /* Bell → aurora border flash */
    if (typeof term.onBell === 'function') {
      term.onBell(function(){
        if (!wrapper) return;
        wrapper.classList.remove('df-bell-flash');
        void wrapper.offsetWidth;
        wrapper.classList.add('df-bell-flash');
        setTimeout(function(){ wrapper && wrapper.classList.remove('df-bell-flash'); }, 700);
      });
    }

    /* Idle border pulse — after 8s idle */
    function bumpIdle(){
      if (!wrapper) return;
      wrapper.classList.remove('df-idle');
      clearTimeout(idleTimer);
      if (CFG.reduce_motion) return;
      idleTimer = setTimeout(function(){ wrapper && wrapper.classList.add('df-idle'); }, 8000);
    }
    if (typeof term.onLineFeed === 'function') term.onLineFeed(bumpIdle);
    if (typeof term.onData === 'function') term.onData(bumpIdle);
    bumpIdle();

    /* Link provider — Minecraft-style IPv4:port with click-to-copy */
    if (typeof term.registerLinkProvider === 'function') {
      term.registerLinkProvider({
        provideLinks: function(bufferLineNumber, callback){
          try {
            var line = term.buffer.active.getLine(bufferLineNumber - 1);
            if (!line){ callback(undefined); return; }
            var text = line.translateToString();
            var links = [];
            var re = /(?:\d{1,3}\.){3}\d{1,3}(?::\d{2,5})?/g;
            var mm;
            while ((mm = re.exec(text)) !== null) {
              (function(ipVal, s, e){
                links.push({
                  range: { start: { x: s, y: bufferLineNumber }, end: { x: e, y: bufferLineNumber } },
                  text: ipVal,
                  activate: function(){
                    try { navigator.clipboard && navigator.clipboard.writeText(ipVal); } catch(_){}
                    if (wrapper){
                      wrapper.setAttribute('data-df-toast', 'Copied ' + ipVal);
                      wrapper.classList.add('df-toast');
                      setTimeout(function(){ wrapper.classList.remove('df-toast'); }, 1400);
                    }
                  },
                  hover: function(){}, leave: function(){}
                });
              })(mm[0], mm.index + 1, mm.index + mm[0].length);
            }
            callback(links);
          } catch(e){ callback(undefined); }
        }
      });
    }
  }

  /* xterm.js constructor patch */
  function patchXterm(x){
    if(!x || !x.Terminal || x.__dfPatched) return;
    var Orig = x.Terminal;
    var Patched = function(opts){
      opts = opts || {};
      opts.theme = Object.assign({}, opts.theme, activeTheme());
      opts.allowTransparency = true;
      var t = new Orig(opts);
      terminals.push(t);
      requestAnimationFrame(function(){ installHooks(t); });
      return t;
    };
    Patched.prototype = Orig.prototype;
    try { Object.setPrototypeOf(Patched, Orig); } catch(e){}
    x.Terminal = Patched;
    x.__dfPatched = true;
  }
  if (window.Xterm) { patchXterm(window.Xterm); }
  else {
    var _x;
    try {
      Object.defineProperty(window, 'Xterm', {
        configurable: true,
        get: function(){ return _x; },
        set: function(v){ _x = v; patchXterm(v); }
      });
    } catch(e){}
  }
})();
