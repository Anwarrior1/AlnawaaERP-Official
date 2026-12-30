(() => {
  "use strict";

  const screen = document.getElementById("loginScreen");
  const wheel = document.getElementById("loginLogoWheel");
  const assembly = wheel?.querySelector(".login-logo-assembly");
  const art = wheel?.querySelector(".login-logo");
  if (!screen || !wheel || !(assembly instanceof HTMLElement) || !art) return;

  // Pixel bounds of the colored connected components in alnawaa-identity.png.
  // A seven-pixel margin retains antialiasing. No painted pixels overlap crops.
  const teal = [
    [174, 475, 541, 730],
    [461, 183, 717, 548],
    [840, 66, 1042, 476],
    [1169, 174, 1425, 541],
    [1351, 461, 1716, 717],
    [1423, 840, 1833, 1042],
    [1359, 1168, 1725, 1424],
    [1182, 1351, 1438, 1716],
    [857, 1423, 1060, 1833],
    [475, 1358, 731, 1725],
    [183, 1182, 549, 1438],
    [66, 857, 477, 1060],
  ];
  const coral = [
    [655, 762, 805, 870],
    [766, 650, 873, 799],
    [912, 605, 998, 772],
    [1038, 647, 1145, 796],
    [1109, 757, 1258, 864],
    [1136, 903, 1303, 990],
    [1111, 1030, 1261, 1137],
    [1043, 1100, 1151, 1249],
    [918, 1127, 1005, 1294],
    [771, 1103, 878, 1252],
    [659, 1034, 808, 1142],
    [614, 909, 781, 996],
  ];

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

  if (!reduced.matches && !document.hidden) {
    const size = Number(art.getAttribute("width"));
    const percent = value => `${value * 100}%`;
    const pieces = document.createDocumentFragment();
    for (const [ring, boxes] of [["teal", teal], ["coral", coral]]) {
      const inner = ring === "coral";
      boxes.forEach(([left, top, right, bottom], index) => {
        const width = right - left;
        const height = bottom - top;
        const angle = Math.atan2(top + height / 2 - size / 2, left + width / 2 - size / 2);
        const wave = Math.acos(Math.max(-1, Math.min(1, -Math.sin(angle)))) / Math.PI;
        const distance = inner ? 22 + 9 * wave : 40 + 15 * wave;
        const side = index % 2 ? 1 : -1;
        const part = document.createElement("span");
        part.dataset.logoPart = `${ring}-${index + 1}`;
        Object.assign(part.style, {
          left:percent(left / size), top:percent(top / size),
          width:percent(width / size), height:percent(height / size),
          backgroundSize:`${percent(size / width)} ${percent(size / height)}`,
          backgroundPosition:`${percent(left / (size - width))} ${percent(top / (size - height))}`,
        });
        part.style.setProperty("--piece-x", `${Math.cos(angle) * distance - Math.sin(angle) * 10 * side}px`);
        part.style.setProperty("--piece-y", `${Math.sin(angle) * distance + Math.cos(angle) * 10 * side}px`);
        part.style.setProperty("--piece-z", `${-25 - wave * 85 - (inner ? 30 : 0)}px`);
        part.style.setProperty("--piece-turn", `${side * (inner ? 20 : 28)}deg`);
        part.style.setProperty("--piece-tilt", `${side * (12 + wave * 17)}deg`);
        part.style.setProperty("--piece-delay", `${(inner ? 325 : 30) + Math.round(wave * (inner ? 260 : 340)) + index * 5}ms`);
        pieces.append(part);
      });
    }
    assembly.append(pieces);

    const interrupt = new AbortController();
    const {signal} = interrupt;
    function finish() {
      interrupt.abort();
      screen.dataset.loginIdentity = "settled";
      assembly.replaceChildren();
      visibility.disconnect();
    }
    const visibility = new MutationObserver(() => {
      if (screen.hidden || screen.classList.contains("hidden")) finish();
    });
    visibility.observe(screen, {attributes:true, attributeFilter:["class","hidden"]});
    for (const event of ["focusin","pointerdown","submit"]) screen.addEventListener(event, finish, {signal, capture:true});
    screen.addEventListener("animationend", event => {
      if (event.animationName === "alnawaa-login-form") finish();
    }, {signal});
    document.addEventListener("visibilitychange", () => { if (document.hidden) finish(); }, {signal});
    reduced.addEventListener("change", finish, {signal});
    screen.dataset.loginIdentity = "revealing";
  }

  let bounds;
  let frame = 0;
  let position;
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    wheel.removeAttribute("data-logo-hover");
    for (const property of ["--logo-tilt-x","--logo-tilt-y","--logo-glint"]) wheel.style.removeProperty(property);
  }
  wheel.addEventListener("pointerenter", () => { bounds = wheel.getBoundingClientRect(); }, {passive:true});
  wheel.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || event.buttons || reduced.matches || !finePointer.matches ||
      screen.dataset.loginIdentity !== "settled" || wheel.classList.contains("is-grabbing")) return;
    bounds ??= wheel.getBoundingClientRect();
    position = event;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const unit = value => Math.max(-.5, Math.min(.5, value - .5));
      const x = unit((position.clientX - bounds.left) / bounds.width);
      const y = unit((position.clientY - bounds.top) / bounds.height);
      wheel.setAttribute("data-logo-hover", "");
      wheel.style.setProperty("--logo-tilt-x", `${-y * 11}deg`);
      wheel.style.setProperty("--logo-tilt-y", `${x * 11}deg`);
      wheel.style.setProperty("--logo-glint", `${x * 70}%`);
    });
  }, {passive:true});
  for (const event of ["pointerleave","pointerdown","pointercancel"]) wheel.addEventListener(event, reset, {passive:true});
  reduced.addEventListener("change", reset);
  finePointer.addEventListener("change", reset);
  document.addEventListener("visibilitychange", reset);
  window.addEventListener("resize", () => { bounds = undefined; reset(); }, {passive:true});
  window.addEventListener("pagehide", reset);
})();
