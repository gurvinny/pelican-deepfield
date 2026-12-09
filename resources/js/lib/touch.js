/*
 * Touch helpers with no DOM of their own: deepfield.js passes elements in.
 */

/*
 * A table's selection checkbox is 16px, alone in its cell. On a touch screen a
 * tap anywhere in that cell toggles it, instead of missing and opening the
 * row. Returns the checkbox to click, or null to leave the tap alone.
 */
export function selectionCheckbox(target, coarse) {
    if (!coarse || !target || typeof target.closest !== 'function') return null;
    if (target.matches('input, label, button, a')) return null;
    const cell = target.closest('.fi-ta-selection-cell');
    const box = cell?.querySelector('input[type=checkbox]');
    return box && !box.disabled ? box : null;
}

/*
 * Where a sideways-scrolling tab bar should sit to show its open tab: the tab
 * centred, never past either end. `at` is the tab's left edge inside the bar's
 * scrolled content; all values in CSS px.
 */
export function tabScrollLeft(at, tabWidth, barWidth, contentWidth) {
    const max = Math.max(0, contentWidth - barWidth);
    const centred = at - (barWidth - tabWidth) / 2;
    return Math.min(max, Math.max(0, Math.round(centred)));
}

/*
 * Room to add after a scrolling tab bar's last tab so that its far end is a
 * snap place: scrolled all the way, a whole tab starts at the left edge
 * instead of a cut one. `starts` are the tabs' left edges in the bar's
 * scrolled content, `lastEnd` the last tab's right edge, `pad` the bar's
 * inline padding, `barWidth` its client width; all CSS px. 0 when every tab
 * is inside the bar, even if its end padding runs over (two tabs on the
 * webhooks page got a 176px tail for 2px of padding).
 */
export function tabsTail(starts, lastEnd, pad, barWidth) {
    // Every tab inside the bar (only the end padding runs over): nothing to scroll to.
    if (lastEnd <= barWidth + 0.5) return 0;
    for (const start of starts) {
        const span = lastEnd + pad - (start - pad);
        if (span <= barWidth + 0.5) return start === starts[0] ? 0 : Math.ceil(barWidth - span);
    }
    return 0;
}
