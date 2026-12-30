(() => {
  "use strict";

  const shell = document.getElementById("appShell");
  const light = shell?.querySelector(".shell-aurora");
  if (!light) return;

  const pointer = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  let listeners;
  let frame = 0;
  let width = 1;
  let height = 1;
  let x = 0;
  let y = 0;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    light.style.removeProperty("--aurora-x");
    light.style.removeProperty("--aurora-y");
  }

  function measure() {
    width = window.innerWidth || 1;
    height = window.innerHeight || 1;
  }

  function move(event) {
    if (event.pointerType !== "mouse") return;
    x = event.clientX;
    y = event.clientY;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      light.style.setProperty("--aurora-x", `${(Math.max(0, Math.min(1, x / width)) - .5) * 26}px`);
      light.style.setProperty("--aurora-y", `${(Math.max(0, Math.min(1, y / height)) - .5) * 20}px`);
    });
  }

  function sync() {
    const active = pointer.matches && !document.hidden && !shell.classList.contains("hidden") &&
      document.body.classList.contains("theme-dark");
    if (!active) {
      listeners?.abort();
      listeners = undefined;
      reset();
      return;
    }
    if (listeners) return;
    listeners = new AbortController();
    const {signal} = listeners;
    measure();
    window.addEventListener("resize", measure, {signal, passive:true});
    window.addEventListener("pointermove", move, {signal, passive:true});
    window.addEventListener("pointerout", event => {
      if (!event.relatedTarget) reset();
    }, {signal, passive:true});
    window.addEventListener("blur", reset, {signal});
  }

  pointer.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  const observer = new MutationObserver(sync);
  for (const target of [shell, document.body]) {
    observer.observe(target, {attributes:true, attributeFilter:["class"]});
  }
  sync();
})();
