/* Pure helpers for the console: log severity and clickable addresses. */
export const SEVERITY = Object.freeze({
    INFO: '#4ade80', WARN: '#fbbf24', ERROR: '#f87171', FATAL: '#f87171', DEBUG: '#4fd8ff', TRACE: '#8794af',
});

/* Matches the bracketed level used by Minecraft-family servers, e.g.
   "[14:02:11 INFO]:" and "[Server thread/WARN]:". */
const LEVEL = /[\s/](INFO|WARN|ERROR|FATAL|DEBUG|TRACE)\]:/i;

export function severityOf(line) {
    const m = LEVEL.exec(line || '');
    return m ? m[1].toUpperCase() : null;
}

const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const ADDRESS = new RegExp(`(?<![\\d.])${OCTET}(?:\\.${OCTET}){3}(?::(\\d{1,5}))?(?![\\d.])`, 'g');

/* Returns [{ text, start, end }] with 1-based inclusive columns, the shape
   xterm's link provider wants. Ports above 65535 are not addresses. */
export function findAddresses(line) {
    const out = [];
    if (!line) return out;
    for (const m of line.matchAll(ADDRESS)) {
        if (m[1] !== undefined && Number(m[1]) > 65535) continue;
        out.push({ text: m[0], start: m.index + 1, end: m.index + m[0].length });
    }
    return out;
}

/* Server state from a status label, for audio cues. */
const STATES = [['starting', 'starting'], ['stopping', 'offline'], ['offline', 'offline'], ['running', 'running'], ['online', 'running']];
export function stateOf(text) {
    const t = (text || '').trim().toLowerCase();
    for (const [needle, state] of STATES) if (t.includes(needle)) return state;
    return null;
}
