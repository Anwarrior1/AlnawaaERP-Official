(() => {
  "use strict";

  const screen = document.getElementById("loginScreen");
  const wheel = document.getElementById("loginLogoWheel");
  const rotor = wheel?.querySelector(".login-logo-rotor");
  if (!screen || !wheel || !(rotor instanceof HTMLElement)) return;

  const fullTurn = 2 * Math.PI;
  const keyboardStep = Math.PI / 12;
  const friction = Math.LN2 / 165;
  const maxSpeed = 0.016;
  const stopSpeed = 0.00018;
  const releaseWindow = 100;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let angle = 0;
  let velocity = 0;
  let lastFrameTime = 0;
  let frameId = null;
  let drag = null;
  let inputListeners = null;

  function paint(now) {
    frameId = null;
    if (velocity) {
      const elapsed = Math.max(0, now - lastFrameTime);
      const decay = Math.exp(-friction * elapsed);
      angle += velocity * (1 - decay) / friction;
      velocity *= decay;
      if (Math.abs(velocity) < stopSpeed) velocity = 0;
      lastFrameTime = now;
    }
    angle %= fullTurn;
    rotor.style.transform = `rotate(${angle}rad)`;
    if (velocity) schedulePaint();
  }

  function schedulePaint() {
    if (frameId === null) frameId = requestAnimationFrame(paint);
  }

  function stopMomentum() {
    velocity = 0;
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
  }

  function pointerAngle(event, pivot) {
    const x = event.clientX - pivot.x;
    const y = event.clientY - pivot.y;
    // A pointer through the hub has no reliable direction.
    return x * x + y * y < 36 ? null : Math.atan2(y, x);
  }

  function grab(event) {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    stopMomentum();
    const bounds = wheel.getBoundingClientRect();
    const [originX, originY] = getComputedStyle(rotor).transformOrigin.split(" ").map(parseFloat);
    const pivot = { x: bounds.left + originX, y: bounds.top + originY };
    drag = { id: event.pointerId, pivot, previous: pointerAngle(event, pivot), time: event.timeStamp, speed: 0 };
    wheel.setPointerCapture(event.pointerId);
    wheel.classList.add("is-grabbing");
  }

  function move(event) {
    if (drag?.id !== event.pointerId) return;
    const next = pointerAngle(event, drag.pivot);
    if (next !== null && drag.previous !== null) {
      const delta = next - drag.previous;
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
      angle += turn;
      const elapsed = event.timeStamp - drag.time;
      if (elapsed > 0) {
        const speed = Math.min(maxSpeed, Math.max(-maxSpeed, turn / elapsed));
        drag.speed += (speed - drag.speed) * (1 - Math.exp(-elapsed / 36));
      }
      schedulePaint();
    } else {
      drag.speed = 0;
    }
    drag.previous = next;
    drag.time = event.timeStamp;
  }

  function releaseCapture(releasePointer = true) {
    const id = drag?.id;
    drag = null;
    wheel.classList.remove("is-grabbing");
    if (releasePointer && id !== undefined && wheel.hasPointerCapture(id)) wheel.releasePointerCapture(id);
  }

  function release(event) {
    if (drag?.id !== event.pointerId) return;
    if (!reducedMotion.matches && event.timeStamp - drag.time < releaseWindow) {
      velocity = Math.abs(drag.speed) >= stopSpeed ? drag.speed : 0;
      lastFrameTime = performance.now();
    }
    // Pointer-up releases capture natively. Releasing it a second time can
    // deliver a lost-capture event during the next grab.
    releaseCapture(false);
    schedulePaint();
  }

  function cancelGesture(event) {
    if (drag?.id === event.pointerId) releaseCapture();
  }

  function rotateByKeyboard(turn) {
    if (drag) return;
    stopMomentum();
    angle += turn;
    schedulePaint();
  }

  function interrupt() {
    stopMomentum();
    releaseCapture();
    // A pointer move may have queued a final angle before the interruption.
    rotor.style.transform = `rotate(${angle % fullTurn}rad)`;
  }

  function unbind() {
    if (!inputListeners) return;
    inputListeners.abort();
    inputListeners = null;
    interrupt();
    angle = 0;
    rotor.style.removeProperty("transform");
  }

  function syncVisibility() {
    if (screen.hidden || screen.classList.contains("hidden")) {
      unbind();
      return;
    }
    if (inputListeners) return;

    inputListeners = new AbortController();
    const { signal } = inputListeners;
    wheel.addEventListener("pointerdown", grab, { signal });
    wheel.addEventListener("pointermove", move, { signal });
    wheel.addEventListener("pointerup", release, { signal });
    wheel.addEventListener("pointercancel", cancelGesture, { signal });
    wheel.addEventListener("lostpointercapture", event => {
      if (drag?.id === event.pointerId && (event.buttons & 1)) {
        // A delayed capture event can arrive during a new primary press.
        wheel.setPointerCapture(event.pointerId);
        return;
      }
      cancelGesture(event);
    }, { signal });
    wheel.addEventListener("dragstart", (event) => event.preventDefault(), { signal });
    wheel.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      rotateByKeyboard(event.key === "ArrowLeft" ? -keyboardStep : keyboardStep);
    }, { signal });
    wheel.addEventListener("click", (event) => {
      if (event.detail === 0) rotateByKeyboard(keyboardStep);
    }, { signal });
    reducedMotion.addEventListener("change", () => {
      if (reducedMotion.matches && velocity) stopMomentum();
    }, { signal });
    window.addEventListener("blur", interrupt, { signal });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) interrupt();
    }, { signal });
  }

  const observer = new MutationObserver(syncVisibility);
  function activate() {
    observer.observe(screen, { attributes: true, attributeFilter: ["class", "hidden"] });
    syncVisibility();
  }

  window.addEventListener("pageshow", activate);
  window.addEventListener("pagehide", () => {
    observer.disconnect();
    unbind();
  });
  activate();
})();
