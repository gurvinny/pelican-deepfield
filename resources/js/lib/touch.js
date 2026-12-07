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
