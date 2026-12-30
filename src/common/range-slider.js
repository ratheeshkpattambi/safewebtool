/**
 * Dragging for a two-handle range slider, by mouse, finger or pen.
 *
 * Everything listens on the track itself. Pointer capture keeps the drag alive when the
 * finger leaves the track, so nothing is attached to document or window and there is
 * nothing to clean up when the page is replaced. Call it once per page, not once per file.
 *
 * @param {HTMLElement} track - Element whose width represents the full range
 * @param {object} options
 * @param {() => ({start: number, end: number} | null)} options.getRange - Current handle
 *   positions as fractions of the track (0-1), or null while there is nothing to drag
 * @param {(which: 'start' | 'end', fraction: number) => void} options.onDrag - Receives
 *   the clamped position (0-1); the caller keeps start before end
 */
export function attachRangeSlider(track, { getRange, onDrag }) {
  let active = null;
  let grabOffset = 0;

  // Without this a touch drag scrolls the page instead of moving the handle.
  track.style.touchAction = 'none';

  const fractionAt = (event) => {
    const rect = track.getBoundingClientRect();
    return rect.width ? (event.clientX - rect.left) / rect.width : 0;
  };
  const drag = (fraction) => onDrag(active, Math.min(1, Math.max(0, fraction)));
  const release = () => { active = null; };

  track.addEventListener('pointerdown', (event) => {
    const range = getRange();
    if (!range || active || event.button !== 0) return;
    event.preventDefault();

    // Nearest handle, not the element under the pointer: when the handles overlap, the
    // one on top would otherwise be the only one that can ever be moved.
    const fraction = fractionAt(event);
    active = fraction - range.start < range.end - fraction ? 'start' : 'end';
    // Pressing a handle off-centre must not make it jump; pressing the bare track does.
    const onHandle = event.target.closest('[data-range-handle]');
    grabOffset = onHandle ? range[active] - fraction : 0;

    track.setPointerCapture(event.pointerId);
    if (!onHandle) drag(fraction);
  });
  track.addEventListener('pointermove', (event) => {
    if (active) drag(fractionAt(event) + grabOffset);
  });
  track.addEventListener('pointerup', release);
  track.addEventListener('pointercancel', release);
  track.addEventListener('lostpointercapture', release);
}
