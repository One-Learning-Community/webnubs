// The `./drag` subpath: a pointer interface over slot selects, for mouse, touch and pen alike
// (webnubs-fill-blanks' word bank, webnubs-matching). Lit-free and import-free, host-provided like
// `./state`.
//
// A DROP WRITES THE SELECT, AND ONLY THE SELECT: `.value`, then a bubbling `change`. The nub's
// own change handler does the rest, so content, the stored record, telemetry and the
// "placed/moved" announcement come from the same code path as the keyboard, and the select stays
// the complete accessible way to do it (A11Y-023's reasoning, applied to slots). Nothing here is
// focusable and nothing here changes the tab order.
//
// THIS MODULE HOLDS NO TEXT. It reports `pickup`, `cancel` and `cleared` through `onAnnounce`,
// and the nub resolves its own catalog text and says it through the host's `announce`. No live
// region, and no role with implicit live semantics (A11Y-005).
//
// A DRAG FROM A SLOT STARTS ON ITS GRIP, NEVER ON THE SELECT. A pointerdown on a select opens
// its native picker, and suppressing that would break clicking it.
//
// Reduced motion arrives as the nub's pushed property (A11Y-012), read through
// `reducedMotion()`. The ghost tracks the pointer either way, because that is direct
// manipulation. The return to origin on a cancel is the only transition, and it is skipped when
// `reducedMotion()` is true. A drop does not animate.
//
// The ghost is positioned through CSSOM (`style.transform`), never a parsed style attribute, so
// a page's CSP needs no `unsafe-inline` for it; its text is set with `textContent`.
//
// Held near the top or bottom of the viewport, a drag scrolls the page (`edgeScrollStep`),
// because a touch drag cannot scroll it any other way. Only the page scrolls, not an inner
// scroll container.

/** How far, in CSS pixels, a press must travel before it becomes a drag. */
export const DRAG_THRESHOLD_PX = 4;

/** How long a cancelled ghost may take to return before it is removed regardless, in ms. */
const RETURN_LIMIT_MS = 400;

/**
 * Whether the pointer has moved far enough from `start` for a press to become a drag.
 *
 * @param {{x: number, y: number}} start
 * @param {{x: number, y: number}} point
 * @param {number} [threshold]
 */
export function pastThreshold(start, point, threshold = DRAG_THRESHOLD_PX) {
  return Math.hypot(point.x - start.x, point.y - start.y) >= threshold;
}

/** How close to the top or bottom of the viewport, in CSS pixels, a drag scrolls the page. */
const EDGE_PX = 40;

/** The most a drag scrolls the page per animation frame, in CSS pixels. */
const EDGE_STEP_PX = 12;

/**
 * How far to scroll the page this frame for a pointer at `y` in a viewport `height` tall:
 * negative near the top, positive near the bottom, faster nearer the edge, zero elsewhere. A
 * touch drag cannot scroll the page any other way, because its source is `touch-action: none`.
 *
 * @param {number} y
 * @param {number} height
 */
export function edgeScrollStep(y, height) {
  if (y < EDGE_PX) return -EDGE_STEP_PX * Math.min(1, (EDGE_PX - y) / EDGE_PX);
  if (y > height - EDGE_PX) return EDGE_STEP_PX * Math.min(1, (y - (height - EDGE_PX)) / EDGE_PX);
  return 0;
}

/**
 * What a drop does, from the drop target under the pointer (a slot wrapper, the bank, or null)
 * and the drag in hand. Pure over element-like objects (`matches`, `querySelector`, `disabled`),
 * so it is tested without a DOM.
 *
 * - `place`: an open slot other than the one the entry came from gets the entry.
 * - `clear`: a placed entry dropped on the bank empties its slot.
 * - `cancel`: everything else — its own slot, a disabled slot, a bank entry back on the bank,
 *   nothing at all. A cancel never writes, so it can never fire a same-value change.
 *
 * @param {{matches: (selector: string) => boolean, querySelector: (selector: string) => unknown} | null} over
 * @param {{entry: number, fromSelect: {disabled: boolean} | null}} drag
 * @param {{slots: string, bank: string}} selectors
 * @returns {{kind: 'place', select: object, value: string} | {kind: 'clear', select: object} | {kind: 'cancel'}}
 */
export function resolveDrop(over, { entry, fromSelect }, { slots, bank }) {
  if (over === null) return { kind: 'cancel' };
  if (over.matches(slots)) {
    const select = over.querySelector('select') ?? null;
    if (select === null || select.disabled || select === fromSelect) return { kind: 'cancel' };
    return { kind: 'place', select, value: String(entry) };
  }
  if (over.matches(bank) && fromSelect !== null && !fromSelect.disabled) {
    return { kind: 'clear', select: fromSelect };
  }
  return { kind: 'cancel' };
}

/** A slot select's index: `data-slot`, else `data-blank`. */
const slotIndexOf = (select) => Number(select.dataset.slot ?? select.dataset.blank);

/**
 * Attach dragging to a nub's shadow root. Listeners are delegated on `root`, so they survive
 * re-renders; call the returned function to detach them.
 *
 * @param {ShadowRoot} root
 * @param {{
 *   sources: string,
 *   slots: string,
 *   grips: string,
 *   bank: string,
 *   reducedMotion?: () => boolean,
 *   onAnnounce?: (event: {type: 'pickup' | 'cancel' | 'cleared', entry: number, label: string, slot?: number}) => void,
 * }} options `sources` matches the bank's draggable entries (each with `data-entry`, plus
 *   `data-used` once placed, and `data-word`); `slots` matches slot wrappers, each holding one
 *   select; `grips` matches the grip inside a filled slot's wrapper; `bank` matches the bank.
 * @returns {() => void}
 */
export function attachSlotDrag(root, options) {
  const {
    sources,
    slots,
    grips,
    bank,
    reducedMotion = () => false,
    onAnnounce = () => {},
  } = options;
  const view = root.ownerDocument?.defaultView ?? globalThis;

  /**
   * @type {null | {pointerId: number, source: Element, entry: number, label: string,
   *   fromSelect: HTMLSelectElement | null, start: {x: number, y: number}, started: boolean,
   *   ghost: HTMLElement | null, over: Element | null}}
   */
  let drag = null;
  /** The pending edge-scroll animation frame, or 0. */
  let frame = 0;
  /** Where the pointer last was during a started drag. */
  let last = { x: 0, y: 0 };

  const selectIn = (element) => element?.querySelector('select') ?? null;

  function begin(event) {
    if (drag !== null || event.button !== 0 || event.isPrimary === false) return;
    const target = event.target;
    if (typeof target?.closest !== 'function') return;
    const grip = target.closest(grips);
    const chip = grip === null ? target.closest(sources) : null;
    let entry;
    let label;
    let fromSelect = null;
    if (grip !== null) {
      fromSelect = selectIn(grip.closest(slots));
      if (fromSelect === null || fromSelect.disabled || fromSelect.value === '') return;
      entry = Number(fromSelect.value);
      label = fromSelect.selectedOptions[0]?.textContent.trim() ?? '';
    } else if (chip !== null) {
      if (chip.hasAttribute('data-used')) return;
      const open = [...root.querySelectorAll(slots)].some(
        (slot) => selectIn(slot)?.disabled === false,
      );
      if (!open) return;
      entry = Number(chip.dataset.entry);
      label = chip.dataset.word ?? chip.textContent.trim();
    } else {
      return;
    }
    if (!Number.isSafeInteger(entry)) return;
    const source = grip ?? chip;
    drag = {
      pointerId: event.pointerId,
      source,
      entry,
      label,
      fromSelect,
      start: { x: event.clientX, y: event.clientY },
      started: false,
      ghost: null,
      over: null,
    };
    try {
      source.setPointerCapture(event.pointerId);
    } catch {
      // A synthesised pointer has no active pointer to capture; its moves still reach the root.
    }
  }

  /** The slot wrapper or bank under a point, within this root, or null. */
  function dropTargetAt(x, y) {
    const hit = root.elementFromPoint(x, y);
    if (hit === null || !root.contains(hit)) return null;
    return hit.closest(slots) ?? hit.closest(bank);
  }

  function mark(over) {
    if (drag.over === over) return;
    drag.over?.removeAttribute('data-drop-target');
    over?.setAttribute('data-drop-target', '');
    drag.over = over;
  }

  function move(event) {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    const point = { x: event.clientX, y: event.clientY };
    if (!drag.started) {
      if (!pastThreshold(drag.start, point)) return;
      drag.started = true;
      const ghost = root.ownerDocument.createElement('div');
      ghost.setAttribute('data-drag-ghost', '');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.textContent = drag.label;
      Object.assign(ghost.style, {
        position: 'fixed',
        left: '0px',
        top: '0px',
        pointerEvents: 'none',
        zIndex: '2147483647',
      });
      root.append(ghost);
      drag.ghost = ghost;
      drag.source.setAttribute('data-dragging', '');
      view.addEventListener('keydown', onKey, true);
      onAnnounce({ type: 'pickup', entry: drag.entry, label: drag.label });
    }
    drag.ghost.style.transform = `translate(${point.x + 8}px, ${point.y + 8}px)`;
    mark(dropTargetAt(point.x, point.y));
    last = point;
    if (frame === 0 && edgeScrollStep(point.y, view.innerHeight) !== 0) {
      frame = view.requestAnimationFrame(scrollTick);
    }
  }

  /** Scroll the page while a started drag's pointer rests near an edge of the viewport. */
  function scrollTick() {
    frame = 0;
    if (drag === null || !drag.started) return;
    const step = edgeScrollStep(last.y, view.innerHeight);
    if (step === 0) return;
    view.scrollBy(0, step);
    mark(dropTargetAt(last.x, last.y));
    frame = view.requestAnimationFrame(scrollTick);
  }

  function end(event) {
    if (drag === null || event.pointerId !== drag.pointerId) return;
    if (!drag.started) {
      finish();
      return;
    }
    const drop = resolveDrop(dropTargetAt(event.clientX, event.clientY), drag, { slots, bank });
    if (drop.kind === 'cancel') {
      cancel();
      return;
    }
    const { entry, label } = drag;
    finish();
    if (drop.kind === 'place') {
      write(drop.select, drop.value);
      return;
    }
    write(drop.select, '');
    onAnnounce({ type: 'cleared', entry, label, slot: slotIndexOf(drop.select) });
  }

  function write(select, value) {
    select.value = value;
    // Like a native select's change: it bubbles, and it does not leave the shadow root.
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function cancel() {
    if (drag === null) return;
    const { started, entry, label, ghost, source } = drag;
    // A source that has left the page has no box to return to.
    const animate = ghost !== null && !reducedMotion() && source.isConnected;
    const origin = source.getBoundingClientRect();
    finish({ keepGhost: animate });
    if (started) onAnnounce({ type: 'cancel', entry, label });
    if (!animate) return;
    // Back to where it came from over the nub's motion duration, then gone; removed on a timer
    // too, so a transitionend that never comes cannot leave it behind.
    const remove = () => ghost.remove();
    ghost.addEventListener('transitionend', remove, { once: true });
    view.setTimeout(remove, RETURN_LIMIT_MS);
    ghost.style.transition = 'transform var(--wn-motion-duration, 150ms)';
    ghost.style.transform = `translate(${origin.left}px, ${origin.top}px)`;
  }

  function finish({ keepGhost = false } = {}) {
    if (drag === null) return;
    const { over, source, ghost, pointerId } = drag;
    drag = null;
    if (frame !== 0) view.cancelAnimationFrame(frame);
    frame = 0;
    over?.removeAttribute('data-drop-target');
    source.removeAttribute('data-dragging');
    if (!keepGhost) ghost?.remove();
    try {
      if (source.hasPointerCapture?.(pointerId)) source.releasePointerCapture(pointerId);
    } catch {
      // Nothing to release.
    }
    view.removeEventListener('keydown', onKey, true);
  }

  function onKey(event) {
    if (event.key === 'Escape' && drag?.started) {
      event.preventDefault();
      cancel();
    }
  }

  function onCancel(event) {
    if (drag !== null && event.pointerId === drag.pointerId) cancel();
  }

  function onLostCapture(event) {
    // Capture lost for any reason while a press or drag is live (the source re-rendered away,
    // the engine took the pointer) is a cancel, so a later press is never refused. After a
    // normal pointerup the drag is already finished, so this does nothing.
    if (drag !== null && event.pointerId === drag.pointerId) cancel();
  }

  root.addEventListener('pointerdown', begin);
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', onCancel);
  root.addEventListener('lostpointercapture', onLostCapture);

  return function detach() {
    finish();
    root.removeEventListener('pointerdown', begin);
    root.removeEventListener('pointermove', move);
    root.removeEventListener('pointerup', end);
    root.removeEventListener('pointercancel', onCancel);
    root.removeEventListener('lostpointercapture', onLostCapture);
  };
}
