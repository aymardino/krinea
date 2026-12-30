/** Ref of a panel whose height ends at the bottom of the window: keeps `--panel-top`, how far the
 *  top of the panel is from the top of the window, up to date while the page scrolls. A panel
 *  that starts under the headers of the page and then sticks higher up has more room once it is
 *  there, which CSS alone cannot tell. Written on the element, not in a state: scrolling the page
 *  renders nothing. */
export function followTop(el: HTMLElement) {
  let frame = 0;
  const measure = () => {
    frame = 0;
    el.style.setProperty("--panel-top", `${Math.round(el.getBoundingClientRect().top)}px`);
  };
  const soon = () => { frame ||= requestAnimationFrame(measure); };
  measure();
  window.addEventListener("scroll", soon, { passive: true });
  window.addEventListener("resize", soon);
  // What stands above the panel in its container can take another row (filters once loaded).
  const around = new ResizeObserver(soon);
  if (el.parentElement) around.observe(el.parentElement);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", soon);
    window.removeEventListener("resize", soon);
    around.disconnect();
  };
}
