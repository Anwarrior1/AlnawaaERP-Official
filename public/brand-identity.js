/* global AlnawaaI18n */
(() => {
  "use strict";

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const shell = document.getElementById("appShell");
  const grip = document.getElementById("sidebarGlassGrip");
  const tooltip = document.querySelector(".sidebar-compact-tooltip");
  const desktop = matchMedia("(min-width: 761px)");
  const compact = () => desktop.matches && shell?.hasAttribute("data-sidebar-compact");
  const sidebar = document.querySelector(".sidebar");
  const strip = sidebar?.querySelector(".sidebar-brand");
  const rail = sidebar?.querySelector(".sidebar-brand-rail");
  const nav = sidebar?.querySelector(".nav-list");
  const menu = sidebar?.querySelector(".sidebar-mobile-toggle");
  if (sidebar && strip && rail instanceof HTMLElement && nav && menu) {
    let frame = 0;
    let entered = false;

    strip.addEventListener("animationend", event => {
      if (event.target === strip.querySelector(".sidebar-brand-copy")) strip.removeAttribute("data-brand-reveal");
    });

    function positionRail() {
      frame = 0;
      if (!sidebar.getClientRects().length) return;
      const shell = sidebar.getBoundingClientRect();
      const origin = shell.top + sidebar.clientTop;
      const brand = strip.getBoundingClientRect();
      const viewport = nav.getBoundingClientRect();
      const expanded = viewport.height > 0;
      if (!entered) {
        entered = true;
        if (!reducedMotion.matches) strip.setAttribute("data-brand-reveal", "");
      }
      const start = brand.bottom + 2;
      const last = expanded && [...nav.children].reverse().find(item => item.getClientRects().length);
      const end = last ? Math.min(viewport.bottom, last.getBoundingClientRect().bottom) : start;
      const current = nav.querySelector('[aria-current="page"]');
      const currentGroup = nav.querySelector(".sidebar-group-current > .sidebar-group-toggle");
      const selected = compact() && currentGroup ? currentGroup : current?.getClientRects().length ? current : nav.querySelector('[aria-current="location"]');
      const openPanel = compact() && nav.querySelector(":popover-open");
      const anchor = openPanel && openPanel.parentElement.querySelector(".sidebar-group-toggle");
      const target = expanded ? anchor || selected : null;
      const bounds = target?.getBoundingClientRect();
      const center = bounds ? bounds.top + bounds.height / 2 : start;
      const visible = Boolean(bounds?.height) && center >= viewport.top && center <= viewport.bottom;
      const brandCenter = `${brand.top + brand.height / 2}px`;
      if (grip && grip.style.getPropertyValue("--sidebar-brand-center") !== brandCenter) {
        grip.style.setProperty("--sidebar-brand-center", brandCenter);
      }
      rail.style.setProperty("--rail-top", `${start - origin}px`);
      rail.style.setProperty("--rail-length", `${Math.max(0, end - start)}px`);
      rail.style.setProperty("--rail-active", `${Math.max(0, center - start)}px`);
      rail.toggleAttribute("data-connected", expanded);
      rail.toggleAttribute("data-active", visible);
    }

    function scheduleRail() {
      if (!frame) frame = requestAnimationFrame(positionRail);
    }

    // Read existing navigation state after each layout change. The rail has no routing state.
    new MutationObserver(scheduleRail).observe(sidebar, {
      subtree:true, attributes:true, childList:true, characterData:true,
      attributeFilter:["aria-current","aria-expanded","class","hidden","popover"],
    });
    if ("ResizeObserver" in window) {
      const heights = new WeakMap();
      const resize = new ResizeObserver(entries => {
        let moved = false;
        for (const {target, contentRect} of entries) {
          if (heights.get(target) !== contentRect.height) moved = true;
          heights.set(target, contentRect.height);
        }
        if (moved) scheduleRail();
      });
      for (const element of [sidebar, strip, nav]) resize.observe(element);
    }
    nav.addEventListener("scroll", scheduleRail, {passive:true});
    window.addEventListener("resize", scheduleRail, {passive:true});
    document.fonts?.ready.then(scheduleRail);
    scheduleRail();

    const trackPointer = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const sweep = strip.querySelector(".sidebar-brand-sweep");
    let reflection;
    let pointerFrame = 0;
    let point;
    function settleGlass() {
      cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
      strip.removeAttribute("data-brand-tracking");
      strip.style.removeProperty("--glass-x");
      strip.style.removeProperty("--glass-y");
    }

    strip.addEventListener("pointerenter", event => {
      if (!trackPointer.matches || event.pointerType !== "mouse") return;
      strip.setAttribute("data-brand-tracking", "");
      const direction = getComputedStyle(strip).direction === "rtl" ? -1 : 1;
      reflection?.cancel();
      reflection = sweep.animate([
        {transform: `translateX(${-85 * direction}%)`, opacity:0},
        {opacity:.75, offset:.25},
        {transform: `translateX(${100 * direction}%)`, opacity:0},
      ], {duration:620, easing:"cubic-bezier(.2,.65,.35,1)"});
    }, {passive:true});
    strip.addEventListener("pointermove", event => {
      if (!trackPointer.matches || event.pointerType !== "mouse") return;
      point = {x:event.clientX, y:event.clientY};
      if (pointerFrame) return;
      pointerFrame = requestAnimationFrame(() => {
        pointerFrame = 0;
        const bounds = strip.querySelector(".sidebar-brand-glass").getBoundingClientRect();
        // Keep the reflection within the lens, including when the mobile identity is compact.
        const x = Math.max(-30, Math.min(30, (point.x - bounds.left - bounds.width / 2) * .36));
        const y = (point.y - bounds.top - bounds.height / 2) * .42;
        strip.style.setProperty("--glass-x", `${x}px`);
        strip.style.setProperty("--glass-y", `${y}px`);
      });
    }, {passive:true});
    strip.addEventListener("pointerleave", settleGlass, {passive:true});
    trackPointer.addEventListener("change", () => {
      reflection?.cancel();
      settleGlass();
    });
    reducedMotion.addEventListener("change", () => strip.removeAttribute("data-brand-reveal"));
  }

  if (shell && grip && sidebar && tooltip instanceof HTMLElement) {
    const preference = "alnawaa_sidebar_compact";
    function setCompact(value) {
      shell.toggleAttribute("data-sidebar-compact", value);
      grip.setAttribute("aria-expanded", String(!value));
      AlnawaaI18n.setText(grip, value ? "Expand sidebar" : "Collapse sidebar", {}, "aria-label");
      tooltip.hidden = true;
    }
    try {
      setCompact(localStorage.getItem(preference) === "true");
    } catch {
      setCompact(false);
    }
    const glass = sidebar.querySelector(".sidebar-brand-glass");
    const workspaceHeading = shell.querySelector(".topbar-heading");
    const topbar = workspaceHeading?.parentElement;
    const companyName = document.getElementById("dashboardCompanyName");
    const wordmark = strip.querySelector(".sidebar-brand-copy");
    let animations = [];

    function stopMotion() {
      for (const animation of animations) animation.cancel();
    }
    grip.addEventListener("pointerdown", event => {
      if (event.isPrimary && event.button === 0) grip.setPointerCapture(event.pointerId);
    });
    grip.addEventListener("click", () => {
      const value = !compact();
      const move = !reducedMotion.matches;
      const layers = move ? [
        glass, grip, strip.querySelector(".sidebar-brand-symbol"), workspaceHeading, companyName,
      ].filter(Boolean) : [];
      // Capture what is actually on screen, including an interrupted transition.
      const first = layers.map(node => node.getBoundingClientRect());
      const caption = move ? getComputedStyle(wordmark) : null;
      const opacity = caption ? Number(caption.opacity) : 0;
      const captionX = caption ? parseFloat(caption.translate) || 0 : 0;
      const direction = move && document.documentElement.dir === "rtl" ? 1 : -1;
      stopMotion();
      strip.removeAttribute("data-brand-reveal");
      setCompact(value);
      shell.dispatchEvent(new Event("sidebar-layout-change"));

      // Real layout changes once. Only the small decorative plates scale.
      const last = layers.map(node => node.getBoundingClientRect());
      const timing = {duration:320, easing:value ? "cubic-bezier(.36,.03,.26,1)" : "cubic-bezier(.22,.76,.25,1)"};
      animations = layers.flatMap((node, i) => {
        const from = first[i], to = last[i];
        if (!from.width || !to.width) return [];
        if (node === glass) {
          return node.animate([{scale:`${from.width / to.width} 1`}, {scale:"1 1"}], timing);
        }
        const delta = from.left - to.left;
        const x = node === workspaceHeading && !value ? Math.max(-24, Math.min(24, delta * .16)) : delta;
        const y = from.top - to.top;
        return x || y ? node.animate([{translate:`${x}px ${y}px`}, {translate:"0 0"}], timing) : [];
      });
      if (move && value && topbar) {
        // The shell commits its width immediately. Keep the header's visible
        // edge behind the travelling hit target until the gutter has opened.
        const bar = topbar.getBoundingClientRect();
        const rtl = direction === 1;
        const previousGrip = first[layers.indexOf(grip)];
        const overlap = rtl ? bar.right - previousGrip.left : previousGrip.right - bar.left;
        if (overlap > 0) {
          const inset = rtl ? `0 ${overlap}px 0 0` : `0 0 0 ${overlap}px`;
          animations.push(topbar.animate([
            {clipPath: `inset(${inset} round 20px)`}, {clipPath:"inset(0 round 20px)"},
          ], timing));
        }
      }
      if (move) {
        const resting = {opacity:value ? 0 : 1, translate:`${value ? direction * 6 : 0}px 0`};
        const start = {opacity, translate:`${opacity ? captionX : direction * 6}px 0`};
        const staged = value ? [{...resting,offset:.25}] : opacity ? [] : [{...start,offset:.60}];
        animations.push(wordmark.animate([start, ...staged, resting], {duration:timing.duration,easing:"linear"}));
      }
      try { localStorage.setItem(preference, String(value)); } catch { /* Storage is optional. */ }
    });

    let gripBounds;
    grip.addEventListener("pointerenter", () => { gripBounds = grip.getBoundingClientRect(); }, {passive:true});
    grip.addEventListener("pointermove", event => {
      if (event.pointerType === "mouse" && gripBounds && !reducedMotion.matches) {
        grip.style.setProperty("--grip-light-x", `${(event.clientX - gripBounds.left - gripBounds.width / 2) * .22}px`);
        grip.style.setProperty("--grip-light-y", `${(event.clientY - gripBounds.top - gripBounds.height / 2) * .24}px`);
      }
    }, {passive:true});
    grip.addEventListener("pointerleave", () => {
      grip.style.removeProperty("--grip-light-x");
      grip.style.removeProperty("--grip-light-y");
    });
    for (const query of [desktop, reducedMotion]) {
      query.addEventListener("change", stopMotion);
    }

    const tooltipTarget = ".nav-list > .nav-item, .sidebar-group-toggle, .sidebar-actions button";
    function showTooltip(event) {
      if (!compact() || !(event.target instanceof Element)) return;
      const button = event.target.closest(tooltipTarget);
      if (!button || button.getAttribute("aria-expanded") === "true") return;
      const bounds = button.getBoundingClientRect();
      tooltip.textContent = button.getAttribute("aria-label");
      tooltip.style.setProperty("--tooltip-top", `${bounds.top + bounds.height / 2}px`);
      tooltip.hidden = false;
    }
    const hideTooltip = () => { tooltip.hidden = true; };
    sidebar.addEventListener("pointerover", event => {
      if (event.pointerType === "mouse") showTooltip(event);
    }, {passive:true});
    sidebar.addEventListener("focusin", showTooltip);
    for (const event of ["pointerout", "focusout", "click"]) sidebar.addEventListener(event, hideTooltip);
    sidebar.addEventListener("keydown", event => { if (event.key === "Escape") hideTooltip(); });
    sidebar.addEventListener("scroll", hideTooltip, {capture:true, passive:true});
    desktop.addEventListener("change", hideTooltip);
  }

})();
