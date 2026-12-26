/* The sheet of a record, thrown the way of a decision and dragged to take one (D-68).

   Plain DOM code, without React: the screening page calls attachSwipe() on the sheet (the
   reading part of the record, without the decision bar) and gets three calls back. What moves
   is never the sheet itself but a copy of the part of it seen in the window, in a layer above
   the page. The page keeps its layout, nothing is rendered again while a pointer moves, and
   the copy ends its flight whatever the page shows next. The sheet is hidden meanwhile.

   Right includes, left excludes, up answers maybe. */

export type SwipeDecision = "include" | "maybe" | "exclude";

export type SwipeBand = { top: number; bottom: number };

export type SwipeOptions = {
  /** The word stamped on the card for a decision. */
  label: (decision: SwipeDecision) => string;
  /** Whether a drag may start now. */
  canDrag: () => boolean;
  /** Whether the record leaves the list with this decision: the card flies away, or only leans
   *  the way of it and comes back. */
  leaves: (decision: SwipeDecision) => boolean;
  /** The band of the window where the sheet shows, between what covers its top and what
   *  covers its bottom, in px from the top of the window. */
  band: () => SwipeBand;
  /** A card released past the line. Answers whether the decision is being sent. */
  onDecide: (decision: SwipeDecision) => boolean;
};

export type SwipeHandle = {
  /** A decision taken with a button or a key: the card goes the way of it. */
  throwCard: (decision: SwipeDecision, leaves: boolean) => void;
  /** The sheet shows again: the next record is there, or the decision was refused. */
  reveal: () => void;
  destroy: () => void;
};

type Ghost = { stage: HTMLElement; card: HTMLElement; tint: HTMLElement; stamp: HTMLElement; left: number; top: number; width: number; height: number; sideLine: number; upLine: number; tilt: number; shown: string };
type Press = { id: number; x: number; y: number; touch: boolean; free: boolean };
type Drag = { id: number; touch: boolean; ghost: Ghost; x0: number; y0: number; dx: number; dy: number; vx: number; vy: number; trail: number[]; frame: number };
type Aim = { decision: SwipeDecision; reach: number };
type Cover = "none" | "drag" | "back" | "away";

// How far a pointer moves before a drag starts, in px.
const SLOP = 10;
// A finger on the text drags the card only when it sets off sideways, this many times further
// across than up or down: up and down scroll the page.
const SIDEWAYS = 1.2;
// Up answers maybe when the card went this many times further up than across.
const UPWARD = 1.5;
// The line a card is released past to decide: a share of its width (across) or of the height
// of the window (up), within limits in px.
const SIDE_LINE = 0.3;
const SIDE_MIN = 90;
const SIDE_MAX = 170;
const UP_LINE = 0.2;
const UP_MIN = 90;
const UP_MAX = 150;
// Near the top of the window the line up comes closer, so that a finger has the room to reach it
// (D-74): this share of the way from the finger to the top, and never less than UP_LEAST px.
const UP_ROOM = 0.5;
const UP_LEAST = 60;
// A flick decides short of the line: at least this fast (px per ms) over at least this far (px).
const FLICK_SPEED = 0.65;
const FLICK_TRAVEL = 48;
// The speed of a release is the way made over the last moments of the drag: this far back at
// most (ms), and over this long at least, so that a tremor of the hand is not a flick.
const SPEED_MS = 100;
const SPEED_MIN_MS = 16;
// Past the line, a card on its way back this fast (px per ms) as it is released decides nothing.
const BACK_SPEED = 0.4;
// The lean of the card, in degrees: at the line, and at most. A tall card leans less.
const LEAN_AT_LINE = 6;
const LEAN_MAX = 10;
const LEAN_HEIGHT = 520;
// How far a card that stays in the list goes before it comes back, in px.
const NUDGE = 72;
// The strongest tint of the card, at the line.
const TINT = 0.12;
// Durations, in ms.
const FLY_MIN_MS = 220;
const FLY_MAX_MS = 380;
const BACK_MS = 260;
const NUDGE_MS = 460;
const FADE_MS = 140;
// The speed of a card thrown from rest, in px per ms.
const FLY_SPEED = 2.6;
// The sheet shows again by itself after this long without news of its decision.
const REVEAL_MS = 12000;
// With less of the sheet than this in the window (px), nothing is thrown.
const MIN_SEEN = 48;
const SPRING = "cubic-bezier(0.2, 0.9, 0.3, 1.2)";
const THROW = "cubic-bezier(0.4, 0, 1, 1)";

// Where a press is left to the page: links, controls, the PDF.
const CONTROLS = "a[href], button, input, textarea, select, label, summary, iframe, [role='button'], [contenteditable='true'], [data-no-swipe]";
// Text a mouse selects: a press there starts a selection, not a drag.
const TEXT = "h1, h2, h3, h4, p, li, blockquote, [data-swipe-text]";

export function attachSwipe(sheet: HTMLElement, options: SwipeOptions): SwipeHandle {
  let press: Press | null = null;
  let drag: Drag | null = null;
  // What hides the sheet: a drag, a copy on its way back to it, or a copy thrown away (until
  // reveal() is called).
  let cover: Cover = "none";
  let back: Ghost | null = null;
  let revealTimer = 0;

  const calm = (): boolean => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // While dragged the sheet only turns transparent, so that it keeps the pointer; thrown away
  // it is hidden for good, and nothing in it can be clicked.
  const hide = (soft: boolean): void => {
    sheet.style.opacity = soft ? "0" : "";
    sheet.style.visibility = soft ? "" : "hidden";
  };
  const show = (): void => {
    sheet.style.opacity = "";
    sheet.style.visibility = "";
  };

  // The copy of what is seen of the sheet, in a layer of its own above the page.
  const makeGhost = (): Ghost | null => {
    const box = sheet.getBoundingClientRect();
    const band = options.band();
    const top = Math.max(box.top, band.top, 0);
    const bottom = Math.min(box.bottom, band.bottom, window.innerHeight);
    const height = bottom - top;
    if (height < MIN_SEEN || box.width < 1) return null;
    const stage = document.createElement("div");
    stage.className = "swipe-stage";
    stage.setAttribute("aria-hidden", "true");
    const card = document.createElement("div");
    card.className = "swipe-ghost";
    card.style.left = box.left + "px";
    card.style.top = top + "px";
    card.style.width = box.width + "px";
    card.style.height = height + "px";
    const copy = (sheet.cloneNode(true) as HTMLElement);
    copy.classList.add("swipe-copy");
    copy.style.opacity = "";
    copy.style.visibility = "";
    copy.style.width = box.width + "px";
    copy.style.top = (box.top - top) + "px";
    copy.setAttribute("inert", "");
    copy.removeAttribute("id");
    const named = copy.querySelectorAll("[id]");
    for (let i = 0; i < named.length; i += 1) named[i].removeAttribute("id");
    // A PDF is not loaded a second time: a plain box of its size takes its place.
    const frames = copy.querySelectorAll("iframe");
    for (let i = 0; i < frames.length; i += 1) {
      const blank = document.createElement("div");
      blank.className = frames[i].className + " swipe-blank";
      frames[i].replaceWith(blank);
    }
    const tint = document.createElement("div");
    tint.className = "swipe-tint";
    const stamp = document.createElement("div");
    stamp.className = "swipe-stamp";
    card.append(copy, tint, stamp);
    stage.append(card);
    document.body.append(stage);
    return {
      stage: stage, card: card, tint: tint, stamp: stamp, left: box.left, top: top, width: box.width, height: height,
      sideLine: Math.min(SIDE_MAX, Math.max(SIDE_MIN, SIDE_LINE * box.width)),
      upLine: Math.min(UP_MAX, Math.max(UP_MIN, UP_LINE * window.innerHeight)),
      tilt: Math.min(1, LEAN_HEIGHT / height), shown: "",
    };
  };

  // The decision a release would take, and how near the line the card is (1: past it).
  const aim = (g: Ghost, dx: number, dy: number): Aim | null => {
    const up = -dy;
    if (up > 0 && up > UPWARD * Math.abs(dx)) return { decision: "maybe", reach: Math.min(1, up / g.upLine) };
    if (dx === 0) return null;
    return { decision: dx > 0 ? "include" : "exclude", reach: Math.min(1, Math.abs(dx) / g.sideLine) };
  };

  const lean = (g: Ghost, dx: number): number => g.tilt * Math.max(-LEAN_MAX, Math.min(LEAN_MAX, (dx / g.sideLine) * LEAN_AT_LINE));
  const place = (g: Ghost, dx: number, dy: number, turn: number): string => "translate3d(" + dx + "px, " + dy + "px, 0) rotate(" + turn + "deg)";

  // The word and the colour of the decision on the card, stronger as the line comes near.
  const mark = (g: Ghost, a: Aim | null): void => {
    const decision = a ? a.decision : "";
    if (g.shown !== decision) {
      g.shown = decision;
      g.card.setAttribute("data-decision", decision);
      g.stamp.textContent = a ? options.label(a.decision) : "";
    }
    const reach = a ? a.reach : 0;
    g.stamp.style.opacity = String(reach);
    g.tint.style.opacity = String(reach * TINT);
    g.card.classList.toggle("swipe-armed", reach >= 1);
  };

  const dropGhost = (g: Ghost): void => {
    g.stage.remove();
  };

  // One animation, and what follows it: at its end, or a little after its time if the end
  // never comes (a tab in the background, a browser without the Web Animations API).
  const run = (el: HTMLElement, frames: Keyframe[], ms: number, easing: string, done: () => void): void => {
    let over = false;
    const end = (): void => {
      if (over) return;
      over = true;
      window.clearTimeout(timer);
      done();
    };
    const timer = window.setTimeout(end, ms + 150);
    if (typeof el.animate !== "function") return;
    const motion = el.animate(frames, { duration: ms, easing: easing, fill: "forwards" });
    motion.onfinish = end;
    motion.oncancel = end;
  };

  // A copy that came back to its place gives it back to the sheet.
  const settle = (g: Ghost): void => {
    dropGhost(g);
    if (back !== g) return;
    back = null;
    if (cover === "back") {
      cover = "none";
      show();
    }
  };
  const clearBack = (): void => {
    if (back) settle(back);
  };

  const comeBack = (g: Ghost, frames: Keyframe[], ms: number, easing: string): void => {
    cover = "back";
    back = g;
    hide(true);
    run(g.card, frames, calm() ? 1 : ms, easing, () => settle(g));
  };

  // A decision is taken: the copy goes the way of it, from where it is.
  const depart = (g: Ghost, decision: SwipeDecision, dx: number, dy: number, speed: number, leaves: boolean): void => {
    mark(g, { decision: decision, reach: 1 });
    const side = decision === "include" ? 1 : decision === "exclude" ? -1 : 0;
    const from = place(g, dx, dy, lean(g, dx));
    const rest = place(g, 0, 0, 0);
    if (!leaves) {
      // The record stays in the list: the card leans the way of the decision and comes back.
      if (dx !== 0 || dy !== 0) {
        comeBack(g, [{ transform: from }, { transform: rest }], BACK_MS, SPRING);
        return;
      }
      const out = place(g, side * NUDGE, side ? 0 : -NUDGE, lean(g, side * NUDGE));
      comeBack(g, [{ transform: rest }, { transform: out, offset: 0.4 }, { transform: rest }], NUDGE_MS, "ease-out");
      return;
    }
    cover = "away";
    hide(false);
    window.clearTimeout(revealTimer);
    revealTimer = window.setTimeout(reveal, REVEAL_MS);
    if (calm()) {
      run(g.card, [{ opacity: 1 }, { opacity: 0 }], FADE_MS, "linear", () => dropGhost(g));
      return;
    }
    // Out of the window, along the line the card was already following.
    let x = dx;
    let y = dy;
    if (side) {
      x = side > 0 ? window.innerWidth - g.left + 80 : -(g.left + g.width + 80);
      y = dx === 0 ? -40 : Math.max(-0.6 * window.innerHeight, Math.min(0.6 * window.innerHeight, dy * (x / dx)));
    } else {
      y = -(g.top + g.height + 80);
      x = dy === 0 ? 0 : Math.max(-0.4 * window.innerWidth, Math.min(0.4 * window.innerWidth, dx * (y / dy)));
    }
    const far = Math.hypot(x - dx, y - dy);
    const ms = Math.max(FLY_MIN_MS, Math.min(FLY_MAX_MS, far / Math.max(FLY_SPEED, speed)));
    const turn = side ? side * (LEAN_MAX + 6) * g.tilt : lean(g, x);
    run(g.card, [{ transform: from, opacity: 1 }, { transform: place(g, x, y, turn), opacity: 0.35 }], ms, dx === 0 && dy === 0 ? THROW : "linear", () => dropGhost(g));
  };

  const hush = (e: Event): void => {
    e.stopPropagation();
    e.preventDefault();
  };
  // The click a mouse drag ends with goes nowhere.
  const quietClick = (): void => {
    window.addEventListener("click", hush, true);
    window.setTimeout(() => window.removeEventListener("click", hush, true), 0);
  };

  const letGo = (id: number): void => {
    try {
      sheet.releasePointerCapture(id);
    } catch {
      // The pointer was not held.
    }
  };

  // The end of a drag: a decision past the line (or on a flick), otherwise back to its place.
  const finish = (cancelled: boolean): void => {
    const d = drag;
    if (!d) return;
    drag = null;
    window.cancelAnimationFrame(d.frame);
    unlisten();
    letGo(d.id);
    document.documentElement.classList.remove("swiping");
    if (!d.touch) quietClick();
    const g = d.ghost;
    const a = cancelled ? null : aim(g, d.dx, d.dy);
    let decision: SwipeDecision | null = null;
    let speed = 0;
    if (a) {
      speed = a.decision === "maybe" ? -d.vy : a.decision === "include" ? d.vx : -d.vx;
      const travel = a.decision === "maybe" ? -d.dy : Math.abs(d.dx);
      if ((a.reach >= 1 && speed > -BACK_SPEED) || (speed >= FLICK_SPEED && travel >= FLICK_TRAVEL)) decision = a.decision;
    }
    const leaves = decision ? options.leaves(decision) : true;
    if (decision && options.onDecide(decision)) {
      if (d.touch && typeof navigator.vibrate === "function") navigator.vibrate(8);
      depart(g, decision, d.dx, d.dy, speed, leaves);
      return;
    }
    mark(g, null);
    comeBack(g, [{ transform: place(g, d.dx, d.dy, lean(g, d.dx)) }, { transform: place(g, 0, 0, 0) }], BACK_MS, SPRING);
  };

  // A press or a drag is dropped at once, without a decision.
  const stop = (): void => {
    if (press) {
      press = null;
      unlisten();
    }
    const d = drag;
    if (!d) return;
    drag = null;
    window.cancelAnimationFrame(d.frame);
    unlisten();
    letGo(d.id);
    document.documentElement.classList.remove("swiping");
    dropGhost(d.ghost);
    if (cover === "drag") {
      cover = "none";
      show();
    }
  };

  const draw = (d: Drag): void => {
    d.frame = 0;
    d.ghost.card.style.transform = place(d.ghost, d.dx, d.dy, lean(d.ghost, d.dx));
    mark(d.ghost, aim(d.ghost, d.dx, d.dy));
  };

  // The speed of the pointer as it is released, in px per ms: none if it had stopped.
  const speedAt = (d: Drag, e: PointerEvent): void => {
    d.vx = 0;
    d.vy = 0;
    for (let i = 0; i < d.trail.length; i += 3) {
      const dt = e.timeStamp - d.trail[i];
      if (dt > SPEED_MS) continue;
      if (dt >= SPEED_MIN_MS) {
        d.vx = (e.clientX - d.trail[i + 1]) / dt;
        d.vy = (e.clientY - d.trail[i + 2]) / dt;
      }
      return;
    }
  };

  const follow = (d: Drag, e: PointerEvent): void => {
    // Where the pointer was and when (time, x, y in turn), over the last moments only.
    d.trail.push(e.timeStamp, e.clientX, e.clientY);
    while (d.trail.length > 3 && e.timeStamp - d.trail[0] > SPEED_MS) d.trail.splice(0, 3);
    d.dx = e.clientX - d.x0;
    d.dy = e.clientY - d.y0;
    if (!d.frame) d.frame = window.requestAnimationFrame(() => draw(d));
  };

  // The pointer has moved enough: the copy is made and follows it from here.
  const begin = (p: Press, e: PointerEvent): void => {
    press = null;
    const g = makeGhost();
    if (!g) {
      unlisten();
      return;
    }
    if (p.touch) g.upLine = Math.min(g.upLine, Math.max(UP_LEAST, UP_ROOM * e.clientY));
    cover = "drag";
    hide(true);
    try {
      sheet.setPointerCapture(p.id);
    } catch {
      // A pointer the browser does not know: the listeners on the window are enough.
    }
    document.documentElement.classList.add("swiping");
    const picked = window.getSelection();
    if (picked) picked.removeAllRanges();
    drag = { id: p.id, touch: p.touch, ghost: g, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, vx: 0, vy: 0, trail: [e.timeStamp, e.clientX, e.clientY], frame: 0 };
  };

  const onMove = (e: PointerEvent): void => {
    if (drag) {
      if (e.pointerId === drag.id) follow(drag, e);
      return;
    }
    if (!press || e.pointerId !== press.id) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (Math.hypot(dx, dy) < SLOP) return;
    if (!press.free && Math.abs(dx) < SIDEWAYS * Math.abs(dy)) {
      // A finger going up or down: the page scrolls.
      press = null;
      unlisten();
      return;
    }
    begin(press, e);
  };

  const onUp = (e: PointerEvent): void => {
    if (press && e.pointerId === press.id) {
      press = null;
      unlisten();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    drag.dx = e.clientX - drag.x0;
    drag.dy = e.clientY - drag.y0;
    speedAt(drag, e);
    finish(false);
  };

  // The browser takes the gesture over (it scrolls the page), or another finger comes down.
  const onCancel = (e: PointerEvent): void => {
    if (press && e.pointerId === press.id) {
      press = null;
      unlisten();
    } else if (drag && e.pointerId === drag.id) {
      finish(true);
    }
  };
  const onOther = (e: PointerEvent): void => {
    if (press && e.pointerId !== press.id) {
      press = null;
      unlisten();
    } else if (drag && e.pointerId !== drag.id) {
      finish(true);
    }
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== "Escape") return;
    if (drag) {
      e.stopPropagation();
      finish(true);
    } else if (press) {
      press = null;
      unlisten();
    }
  };
  const onBlur = (): void => {
    if (drag) finish(true);
    else stop();
  };

  const listen = (): void => {
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("pointerdown", onOther, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onBlur);
  };
  const unlisten = (): void => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("pointerdown", onOther, true);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("blur", onBlur);
  };

  // A press on the sheet. A mouse drags it by anything but its text and its controls; a finger
  // by anything but its controls, and sideways only, except on the grip.
  const onDown = (e: PointerEvent): void => {
    if (press || drag || cover !== "none" || !e.isPrimary || !options.canDrag()) return;
    const touch = e.pointerType === "touch";
    if (!touch && (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
    const target = e.target;
    if (!(target instanceof Element) || target.closest(CONTROLS)) return;
    const grip = target.closest("[data-swipe-grip]") !== null;
    if (!touch && !grip && target.closest(TEXT)) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: touch, free: grip || !touch };
    listen();
  };

  function throwCard(decision: SwipeDecision, leaves: boolean): void {
    stop();
    clearBack();
    if (calm()) return;
    const g = makeGhost();
    if (g) depart(g, decision, 0, 0, 0, leaves);
  }

  function reveal(): void {
    stop();
    if (cover !== "away") return;
    window.clearTimeout(revealTimer);
    cover = "none";
    show();
  }

  function destroy(): void {
    sheet.removeEventListener("pointerdown", onDown);
    stop();
    clearBack();
    window.clearTimeout(revealTimer);
    cover = "none";
    show();
  }

  sheet.addEventListener("pointerdown", onDown);
  return { throwCard: throwCard, reveal: reveal, destroy: destroy };
}
