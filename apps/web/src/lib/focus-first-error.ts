/** Once the errors of a form are on screen, puts the focus on the first field that has one. */
export function focusFirstError(form: HTMLElement | null) {
  requestAnimationFrame(() => {
    const bad = form?.querySelector<HTMLElement>("[aria-invalid=true], [data-invalid]");
    if (!bad) return;
    bad.focus({ preventScroll: true });
    bad.scrollIntoView({ block: "center" });
  });
}
