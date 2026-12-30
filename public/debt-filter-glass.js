(() => {
  "use strict";

  const control = document.querySelector(".debt-view-switch");
  if (!control) return;
  let frame = 0;

  function positionLens() {
    const button = control.querySelector('[aria-pressed="true"]');
    if (!button?.offsetWidth) return;

    const {offsetLeft, offsetTop, offsetWidth, offsetHeight} = button;
    control.style.setProperty("--debt-lens-x", `${offsetLeft}px`);
    control.style.setProperty("--debt-lens-y", `${offsetTop}px`);
    control.style.setProperty("--debt-lens-width", `${offsetWidth}px`);
    control.style.setProperty("--debt-lens-height", `${offsetHeight}px`);
  }

  function fitLayout() {
    control.setAttribute("data-lens-layout", "");
    positionLens();
    if (control.offsetWidth) control.setAttribute("data-lens-ready", "");
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      control.removeAttribute("data-lens-layout");
    });
  }

  new MutationObserver(positionLens).observe(control, {
    subtree: true, attributes: true, attributeFilter: ["aria-pressed"],
  });
  const resize = new ResizeObserver(fitLayout);
  resize.observe(control);
  for (const button of control.querySelectorAll("button")) resize.observe(button);
  fitLayout();
})();
