(() => {
  "use strict";

  const ns = "http://www.w3.org/2000/svg";
  const decimal = /^-?\d+(\.\d{1,3})?$/;
  let serial = 0;
  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function svg(tag, attributes) {
    const element = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }
  function graphic(w, h) {
    return svg("svg", { viewBox: `0 0 ${w} ${h}`, "aria-hidden": "true", focusable: "false" });
  }
  function tones(defs, id, index) {
    const fill = svg("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1, class: `viz-tone-${index}` });
    fill.append(svg("stop", { offset: 0, class: "nx-stop-start" }), svg("stop", { offset: 1, class: "nx-stop-end" }));
    defs.append(fill);
    return `url(#${id})`;
  }
  function button(text, className) {
    const element = node("button", className, text);
    element.type = "button";
    return element;
  }
  function validValue(value) {
    return typeof value === "string" && decimal.test(value) && Number.isFinite(Number(value)) && Math.abs(Number(value)) <= 1e100;
  }
  function valid(model) {
    return model && ["line", "area", "bar", "stacked", "donut"].includes(model.kind) &&
      ["money","count"].includes(model.unit) && typeof model.dimension === "string" &&
      Array.isArray(model.points) && model.points.length > 0 && model.points.length <= 24 &&
      Array.from(model.points).every(point => point && typeof point.label === "string") &&
      Array.isArray(model.series) && model.series.length > 0 && model.series.length <= 4 &&
      Array.from(model.series).every(series => series && typeof series.label === "string" &&
        Array.isArray(series.values) && series.values.length === model.points.length &&
        Array.from(series.values).every(value => value === null || validValue(value))) &&
      (model.kind !== "donut" || (model.series.length === 1 && model.points.length <= 4 &&
        model.series[0].values.every(value => value === null || Number(value) >= 0)));
  }

  // Slopes vanish at local extrema. Each cubic's control ordinates stay ordered
  // between its two real observations, including when the chart reads RTL.
  function curve(points) {
    const slopes = points.slice(1).map(([x,y], i) => (y - points[i][1]) / Math.abs(x - points[i][0]));
    const tangent = i => {
      const a = slopes[i - 1], b = slopes[i];
      if (a === undefined) return b ?? 0;
      if (b === undefined) return a;
      return a * b > 0 ? 2 / (1 / a + 1 / b) : 0;
    };
    let d = `M${points[0].join(" ")}`;
    for (let i = 1; i < points.length; i++) {
      const [x0,y0] = points[i - 1], [x1,y1] = points[i];
      const dx = (x1 - x0) / 3, span = Math.abs(dx);
      let a = tangent(i - 1) * span, b = tangent(i) * span;
      const total = Math.abs(a) + Math.abs(b), delta = Math.abs(y1 - y0);
      if (total > delta) { const scale = delta / total; a *= scale; b *= scale; }
      d += ` C${x0 + dx} ${y0 + a} ${x1 - dx} ${y1 - b} ${x1} ${y1}`;
    }
    return d;
  }

  function sparkline(values, rtl) {
    const chart = graphic(112, 34);
    chart.classList.add("nx-spark");
    if (!Array.isArray(values) || values.length < 2 || !values.every(validValue)) return chart;
    const samples = values.map(Number), min = Math.min(...samples), max = Math.max(...samples);
    const points = samples.map((value, i) => [rtl ? 107 - 102 * i / (values.length - 1) : 5 + 102 * i / (values.length - 1),
      max === min ? 17 : 29 - 24 * (value - min) / (max - min)]);
    chart.append(svg("path", { d: curve(points), fill: "none" }));
    const [cx,cy] = points.at(-1);
    chart.append(svg("circle", { cx, cy, r: 2.5 }));
    return chart;
  }

  function table(model, options, display) {
    const details = node("details", "nx-chart-data");
    details.append(node("summary", "", options.label("View chart data")));
    const scroll = node("div", "nx-scroll");
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", options.label("Chart data"));
    const grid = node("table", "nx-table");
    const head = grid.createTHead().insertRow();
    for (const label of [model.dimension, ...model.series.map(series => series.label)]) {
      const cell = node("th", "", options.label(label));
      cell.scope = "col";
      head.append(cell);
    }
    const body = grid.createTBody();
    model.points.forEach((point, index) => {
      const row = body.insertRow(), heading = node("th", "", options.label(point.label));
      heading.scope = "row";
      row.append(heading);
      for (const series of model.series) row.insertCell().append(node("bdi", "", display(series.values[index])));
    });
    scroll.append(grid);
    details.append(scroll);
    return details;
  }

  function marker(index) {
    return node("i", `nx-series-mark viz-tone-${index}`);
  }

  function pointKeys(group, controls, rtl) {
    group.addEventListener("keydown", event => {
      const index = controls.indexOf(document.activeElement);
      if (index < 0) return;
      const delta = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
      let next;
      if (event.key === "Home") next = 0;
      else if (event.key === "End") next = controls.length - 1;
      else if (delta) next = Math.min(controls.length - 1, Math.max(0, index + delta));
      else return;
      event.preventDefault();
      controls[next].focus({ preventScroll: true });
    });
  }

  function domain(model, values) {
    if (model.kind !== "stacked") return values.flat();
    return model.points.flatMap((_, i) => {
      const bucket = values.map(row => row[i] ?? 0);
      return [bucket.filter(x => x < 0).reduce((a,b) => a+b, 0), bucket.filter(x => x >= 0).reduce((a,b) => a+b, 0)];
    });
  }

  function cartesian(root, model, options, display) {
    const {label, rtl, locale} = options;
    const line = model.kind === "line" || model.kind === "area";
    const W = 660, H = line ? 196 : 170, minY = 14, maxY = H - 12;
    const width = W - 28, count = model.points.length, axis = rtl ? -1 : 1;
    const a = rtl ? W - 14 : 14;
    const x = i => a + axis * width * (i + .5) / count;
    const values = model.series.map(item => item.values.map(value => value === null ? null : Number(value)));
    const extent = domain(model, values);
    const bottom = Math.min(0, ...extent), top = Math.max(0, ...extent) || (bottom === 0 ? 1 : 0);
    const y = n => maxY - (n - bottom) / (top - bottom) * (maxY - minY);
    const zero = y(0);
    root.dataset.domainMin = bottom;
    root.dataset.domainMax = top;
    const axisLabels = node("div", "nx-axis-labels");
    const canvas = node("div", `nx-plot ${line ? "nx-plot-trend" : "nx-plot-bars"}`);
    const board = node("div", "nx-chart-board");
    const art = graphic(W,H), defs = svg("defs", {}), chartId = "nx-" + serial++;
    art.setAttribute("preserveAspectRatio", "none");
    art.append(defs);
    const ticks = bottom < 0 && top > 0 ? [top, 0, bottom] : [top, (top+bottom)/2, bottom];
    const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
    const scientific = new Intl.NumberFormat(locale, { notation: "scientific", maximumFractionDigits: 1 });
    for (const tick of ticks) {
      const level = y(tick);
      art.append(svg("line", { x1: 0, x2: W, y1: level, y2: level, class: tick === 0 ? "nx-zero" : "nx-gridline" }));
      const text = node("span", "", (Math.abs(tick) >= 1e15 ? scientific : compact).format(tick));
      text.style.top = (level / H * 100) + "%";
      axisLabels.append(text);
    }

    const groups = [], marks = Array.from({length: count}, () => []);
    for (const [s, row] of values.entries()) {
      const group = svg("g", { class: `viz-tone-${s}`, "data-series": s });
      const fill = tones(defs, chartId + "-" + s, s);
      groups.push(group);
      if (line) {
        let run = [];
        const flush = () => {
          if (!run.length) return;
          const d = curve(run);
          group.append(svg("path", { d: `${d} L${run.at(-1)[0]} ${zero} L${run[0][0]} ${zero} Z`, fill, class: "nx-ribbon" }));
          if (options.immersive) {
            group.append(svg("path", { d, class: "im-trace-depth", fill: "none" }));
          }
          group.append(svg("path", { d, class: "nx-trace", fill: "none" }));
          run = [];
        };
        row.forEach((value, i) => { if (value === null) flush(); else run.push([x(i),y(value)]); });
        flush();
        row.forEach((value, i) => {
          if (value === null) return;
          const cx = x(i), cy = y(value);
          const mark = s % 2 ? svg("rect", { x: cx - 4, y: cy - 4, width: 8, height: 8, rx: 2 }) : svg("circle", { cx, cy, r: 4 });
          mark.classList.add("nx-plot-mark");
          mark.setAttribute("data-observation", i);
          if (options.immersive) {
            const halo = svg("circle",{cx,cy,r:9,class:"im-observation","data-observation":i});
            group.append(halo); marks[i].push(halo);
          }
          group.append(mark);
          marks[i].push(mark);
        });
      } else {
        const stacked = model.kind === "stacked";
        const slot = width / count;
        const barWidth = Math.min(stacked ? 42 : 27, slot * .68 / (stacked ? 1 : values.length));
        row.forEach((value,i) => {
          if (value === null) return;
          const base = stacked ? values.slice(0,s).map(series => series[i] ?? 0)
            .filter(n => (n < 0) === (value < 0)).reduce((sum,n) => sum+n,0) : 0;
          const start = y(base), end = y(base+value);
          const left = x(i) - barWidth/2 + (stacked ? 0 : axis * (s - (values.length - 1)/2) * (barWidth + 4));
          const mark = svg("rect", { x: left, y: Math.min(start,end), width: barWidth, height: Math.abs(start-end), rx: Math.min(7,Math.abs(start-end)/2),
            fill, class: "nx-capsule", "data-observation": i, "data-bar-base": base, "data-bar-value": value });
          group.append(mark);
          marks[i].push(mark);
        });
      }
      art.append(group);
    }
    const cross = svg("line", { x1: 0, x2: 0, y1: minY, y2: maxY, class: "nx-crosshair" });
    art.insertBefore(cross, groups[0]);
    const axes = node("div", "nx-x-axis");
    axes.style.setProperty("--tick-width", (100/count)+"%");
    const inspector = node("div", "nx-inspector");
    const tooltip = node("div", "nx-tooltip");
    tooltip.hidden = true;
    const activeLabel = node("span", "nx-active-label");
    const contextual = node("div", "nx-active-values");
    const context = node("div", "nx-context");
    context.append(activeLabel, contextual);
    const shown = model.series.map(() => true);
    let selected = count - 1, active = false;
    const readouts = [];
    if (options.immersive) {
      for (const [i,series] of model.series.entries()) {
        const item = node("span","nx-context-value");
        item.append(marker(i),node("span","",label(series.label)),node("bdi",""));
        contextual.append(item);
        readouts.push(item);
      }
    }
    function update() {
      const position = x(selected), selectedLabel = label(model.points[selected].label);
      activeLabel.textContent = selectedLabel;
      if (!options.immersive) contextual.replaceChildren();
      tooltip.replaceChildren(node("strong","",selectedLabel));
      for (const [i,series] of model.series.entries()) {
        if (options.immersive) readouts[i].hidden = !shown[i];
        if (!shown[i]) continue;
        const value = display(series.values[selected]);
        if (options.immersive) globalThis.AlNawaaImmersive.animateValue(readouts[i].lastChild,value);
        else {
          const item = node("span","nx-context-value");
          item.append(marker(i),node("span","",label(series.label)),node("bdi","",value));
          contextual.append(item);
        }
        const tip = node("span","nx-tooltip-row");
        tip.append(marker(i),node("span","",label(series.label)),node("bdi","",value));
        tooltip.append(tip);
      }
      tooltip.hidden = !active;
      tooltip.style.setProperty("--point-x", (position/W*100)+"%");
      cross.setAttribute("x1",position);
      cross.setAttribute("x2",position);
      marks.flat().forEach(mark => mark.classList.toggle("is-current", Number(mark.getAttribute("data-observation")) === selected));
      controls.forEach((control,i) => {
        control.tabIndex = i === selected ? 0 : -1;
        control.setAttribute("aria-label",[label(model.points[i].label), ...model.series.flatMap((series,index) =>
          shown[index] ? [label(series.label) + ": " + display(series.values[i])] : [])].join(", "));
        axes.children[i].classList.toggle("is-current",i === selected);
      });
    }
    function pick(index) { if (active && selected === index) return; selected = index; active = true; update(); }
    const controls = model.points.map((point,index) => {
      const ctl = button("", "nx-plot-point");
      ctl.style.setProperty("--point", (x(index)/W*100)+"%");
      ctl.style.setProperty("--point-span", (width/count/W*100)+"%");
      ctl.addEventListener("pointerenter", event => { if (event.pointerType !== "touch") pick(index); });
      ctl.addEventListener("focus", () => pick(index));
      ctl.addEventListener("click", () => { ctl.focus({preventScroll:true}); pick(index); });
      inspector.append(ctl);
      const tick = node("span","",label(point.axisLabel ?? point.label));
      tick.style.setProperty("--point", (x(index)/W*100)+"%");
      if (count > 6 && ![0,Math.floor((count-1)/2),count-1].includes(index)) tick.classList.add("nx-tick-dense");
      if (count > 4 && ![0,Math.floor((count-1)/2),count-1].includes(index)) tick.classList.add("nx-tick-minor");
      axes.append(tick);
      return ctl;
    });
    pointKeys(inspector,controls,rtl);
    const legend = node("div","nx-legend");
    if (model.series.length > 1) {
      const toggles = model.series.map((series,i) => {
        const toggle = button("", "nx-legend-toggle");
        toggle.append(marker(i),node("span","",label(series.label)));
        toggle.setAttribute("aria-pressed","true");
        toggle.addEventListener("click", () => {
          if (shown[i] && shown.filter(Boolean).length === 1) return;
          shown[i] = !shown[i];
          groups[i].classList.toggle("is-muted",!shown[i]);
          toggles.forEach((control,index) => {
            control.setAttribute("aria-pressed",String(shown[index]));
            control.setAttribute("aria-disabled",String(shown[index] && shown.filter(Boolean).length === 1));
          });
          update();
        });
        legend.append(toggle);
        return toggle;
      });
    }
    canvas.append(art,inspector,tooltip);
    board.append(axisLabels,canvas,axes);
    root.append(context,board,legend);
    root.addEventListener("pointerleave",() => { if (!controls.includes(document.activeElement)) { active = false; update(); } });
    inspector.addEventListener("focusout",event => { if (!controls.includes(event.relatedTarget)) { active = false; update(); } });
    root.addEventListener("keydown",event => { if (event.key === "Escape" && active) { event.preventDefault(); active = false; update(); } });
    update();
  }

  function radial(root, model, options, display) {
    const {label, locale, rtl} = options;
    const row = model.series[0].values;
    const total = row.reduce((sum,value) => sum + Number(value ?? 0),0);
    const ratio = value => total > 0 ? Number(value ?? 0)/total : 0;
    const percent = new Intl.NumberFormat(locale,{style:"percent",maximumFractionDigits:1});
    const art = graphic(190,190), track = {cx:95,cy:95,r:75,fill:"none","stroke-width":16};
    const circumference = 2 * Math.PI * track.r;
    const hub = node("div","nx-ring-center"), centerValue = node("strong",""), centerLabel = node("span","");
    hub.append(centerValue,centerLabel);
    const progress = svg("circle",{cx:95,cy:95,r:59,fill:"none","stroke-width":3,transform:"rotate(-90 95 95)",class:"nx-ring-progress"});
    art.append(svg("circle",{...track,class:"nx-ring-track"}),svg("circle",{cx:95,cy:95,r:59,fill:"none","stroke-width":3,class:"nx-ring-track"}),progress);
    if (options.immersive) {
      // Each fourth tick marks a tenth of the complete batch population.
      for (let i=0;i<40;i++) art.append(svg("line",{
        x1:95,x2:95,y1:3,y2:i%4===0?9:6,transform:`rotate(${i*9} 95 95)`,class:"im-dial-tick"
      }));
    }
    let offset = 0;
    const segments = row.map((value,i) => {
      const length = ratio(value)*circumference;
      const arc = svg("circle",{...track,"stroke-dasharray":`${length} ${circumference}`,"stroke-dashoffset":-offset,
        transform:"rotate(-90 95 95)",class:`nx-segment viz-tone-${i}`,"data-weight":value ?? ""});
      if (length > 0) {
        if (options.immersive) {
          const bevel = arc.cloneNode(false);
          bevel.setAttribute("r",75);
          bevel.setAttribute("stroke-width",18);
          bevel.setAttribute("transform","translate(0 2) rotate(-90 95 95)");
          bevel.removeAttribute("data-weight");
          bevel.setAttribute("class","im-ring-edge");
          art.insertBefore(bevel,art.firstChild);
        }
        art.append(arc);
      }
      offset += length;
      return arc;
    });
    const dial = node("div","nx-ring-dial");
    dial.append(art,hub);
    const group = node("div","nx-ring-legend");
    let pinned = -1;
    function show(index) {
      if (index < 0) {
        centerValue.textContent = row.every(value => value !== null) ? new Intl.NumberFormat(locale,{maximumFractionDigits:3}).format(total) : "—";
        centerLabel.textContent = label(model.series[0].label);
      } else {
        centerValue.textContent = row[index] === null ? "—" : percent.format(ratio(row[index]));
        centerLabel.textContent = label(model.points[index].label);
      }
      progress.setAttribute("stroke-dasharray",`${index < 0 ? 0 : ratio(row[index])*2*Math.PI*59} ${2*Math.PI*59}`);
      segments.forEach((arc,i) => arc.classList.toggle("is-muted",index >= 0 && i !== index));
      controls.forEach((ctl,i) => ctl.setAttribute("aria-pressed",String(i === pinned)));
    }
    const controls = row.map((value,i) => {
      const ctl = button("", "nx-ring-item");
      ctl.append(marker(i),node("span","nx-ring-label",label(model.points[i].label)),node("bdi","",display(value)),
        node("span","nx-ring-share",value === null ? "—" : percent.format(ratio(value))));
      ctl.setAttribute("aria-label",[label(model.points[i].label),display(value),value === null ? "" : percent.format(ratio(value))].filter(Boolean).join(", "));
      const hover = event => { if (event.pointerType !== "touch") show(i); };
      const click = () => { pinned = pinned === i ? -1 : i; show(pinned); };
      for (const target of [ctl,segments[i]]) {
        target.addEventListener("pointerenter",hover);
        target.addEventListener("click",click);
      }
      ctl.addEventListener("focus",() => show(i));
      group.append(ctl);
      return ctl;
    });
    pointKeys(group,controls,rtl);
    root.addEventListener("pointerleave", () => { if (!controls.includes(document.activeElement)) show(pinned); });
    group.addEventListener("focusout",event => { if (!controls.includes(event.relatedTarget)) show(pinned); });
    root.addEventListener("keydown",event => { if (event.key === "Escape") { pinned = -1; show(pinned); } });
    const content = node("div","nx-ring");
    content.append(dial,group);
    root.append(content);
    show(-1);
  }

  function ranking(root, model, options, display) {
    const {label,rtl} = options;
    const row = model.series[0].values.map(value => value === null ? null : Number(value));
    const low = Math.min(0,...row), high = Math.max(0,...row) || (low === 0 ? 1 : 0);
    const normalized = value => ((value-low)/(high-low))*100;
    const zero = normalized(0);
    const group = node("div","nx-rank");
    const share = options.immersive && row.every(n=>n!==null && n>=0) && row.some(n=>n>0)
      ? node("div","im-share") : null;
    const total = share ? row.reduce((a,b)=>a+b,0) : 0;
    const percent = new Intl.NumberFormat(options.locale,{style:"percent",maximumFractionDigits:1});
    if (share) share.append(node("div",""),node("bdi","im-share-value"));
    let pinned = -1;
    function select(index) {
      if (share) {
        const current = index<0 ? row.indexOf(Math.max(...row)) : index;
        share.firstChild.replaceChildren(node("strong","",label(model.points[current].label)),
          node("small","",label("Share of category sales")));
        globalThis.AlNawaaImmersive.animateValue(share.lastChild,percent.format(row[current]/total));
      }
      controls.forEach((ctl,i) => {
        ctl.classList.toggle("is-selected",i === index);
        ctl.setAttribute("aria-pressed",String(i === pinned));
      });
    }
    const controls = row.map((value,i) => {
      const ctl = button("", "nx-rank-item"), info = node("span","nx-rank-info");
      info.append(node("span","",label(model.points[i].label)),node("bdi","",display(model.series[0].values[i])));
      if (share) ctl.setAttribute("aria-label",[label(model.points[i].label),display(model.series[0].values[i]),
        label("Share of category sales"),percent.format(value/total)].join(", "));
      const track = node("span","nx-rank-track");
      const baseline = node("span","nx-rank-zero");
      baseline.style.insetInlineStart = zero + "%";
      track.append(baseline);
      if (value !== null) {
        const rail = node("span","nx-rank-fill");
        if (value < 0) rail.classList.add("is-negative");
        rail.style.insetInlineStart = Math.min(zero,normalized(value))+"%";
        rail.style.inlineSize = Math.abs(normalized(value)-zero)+"%";
        track.append(rail);
      }
      ctl.append(info,track);
      ctl.addEventListener("pointerenter",event => { if (event.pointerType !== "touch") select(i); });
      ctl.addEventListener("focus",() => select(i));
      ctl.addEventListener("click",() => { pinned = pinned === i ? -1 : i; select(pinned); });
      group.append(ctl);
      return ctl;
    });
    pointKeys(group,controls,rtl);
    group.addEventListener("pointerleave",() => { if (!controls.includes(document.activeElement)) select(pinned); });
    group.addEventListener("focusout",event => { if (!controls.includes(event.relatedTarget)) select(pinned); });
    group.addEventListener("keydown",event => { if (event.key === "Escape") { pinned = -1; select(pinned); } });
    if (share) root.append(share);
    root.append(group);
    select(-1);
  }

  function render(model, options) {
    const root = node("div","nx-chart");
    if (!valid(model) || !model.series.some(item => item.values.some(value => value !== null)) ||
        (model.kind === "donut" && model.series[0].values.includes(null))) {
      root.append(node("p","nx-state",options.label("No chart data available.")));
      return root;
    }
    root.dataset.chartKind = model.kind;
    const display = value => value === null ? options.label("No value") : options.format(value,model.unit);
    if (model.kind === "donut") radial(root,model,options,display);
    else if (model.kind === "bar" && model.orientation === "horizontal" && model.series.length === 1) ranking(root,model,options,display);
    else cartesian(root,model,options,display);
    root.append(table(model,options,display));
    return root;
  }

  globalThis.AlnawaaDashboardCharts = { render, sparkline };
  globalThis.AlNawaaPreviewCharts = globalThis.AlnawaaDashboardCharts;
})();

(() => {
  "use strict";

  const paths = {
    trend: "M3 3v18h18M6 15l5-5 4 3 5-6",
    wallet: "M5 5h14a2 2 0 0 1 2 2v12H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm16 6h-6a2 2 0 0 0 0 4h6m-6-2h.01",
    bars: "M3 3v18h18M7 16v-4m5 4V7m5 9V9",
    box: "M12 3 3.5 7.5v9L12 21l8.5-4.5v-9L12 3Zm0 18v-9m-8.5-4.5L12 12l8.5-4.5",
    layers: "m12 3 9 4.5-9 4.5-9-4.5L12 3Zm-9 9 9 4.5 9-4.5m-18 5 9 4.5 9-4.5",
    alert: "M10 4.5a2.3 2.3 0 0 1 4 0l7 12a2.3 2.3 0 0 1-2 3.5H5a2.3 2.3 0 0 1-2-3.5l7-12ZM12 9v4m0 3h.01",
    clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2",
    up: "M12 19V5m-6 6 6-6 6 6",
    down: "M12 5v14m-6-6 6 6 6-6",
    flat: "M5 12h14",
  };
  const icons = {
    "ops.sales-total":"trend", "ops.purchase-total":"wallet", "ops.sales-purchases-trend":"trend", "ops.inventory-health":"box",
    "ops.sales-by-category":"bars", "ops.purchasing-activity":"trend", "ops.stock-alerts":"alert", "ops.recent-sales":"clock",
    "posted.income-summary":"layers", "posted.revenue-profit-trend":"trend", "posted.cash-flow":"wallet", "posted.receivables-aging":"bars",
    "posted.payables-aging":"bars", "posted.financial-health":"layers", "posted.coverage-warnings":"alert",
  };
  const layouts = {
    operations: [
      ["ops.sales-purchases-trend","hero"],
      ["ops.sales-total","sales-kpi"],["ops.purchase-total","purchase-kpi"],
      ["ops.inventory-health","inventory"],["ops.sales-by-category","categories"],
      ["ops.purchasing-activity","orders"],["ops.stock-alerts","stock"],["ops.recent-sales","recent"],
    ],
    executive: [
      ["posted.revenue-profit-trend","hero"],["posted.income-summary","posted"],
      ["posted.cash-flow","cash"],["posted.coverage-warnings","coverage"],
      ["posted.receivables-aging","receivables"],["posted.payables-aging","payables"],["posted.financial-health","health"],
    ],
  };
  function render(root, {view, widgets, range, language, translate:t, money, onDrill, effects = true, mode = "live"}) {
    const immersive = effects ? globalThis.AlNawaaImmersive : null;
    const charts = globalThis.AlnawaaDashboardCharts;
    const data = new Map(widgets.map(widget => [widget.id, widget]));
    function node(tag, className, text) {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    }
    function icon(key) {
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns,"svg"), path = document.createElementNS(ns,"path");
      svg.setAttribute("viewBox","0 0 24 24");
      svg.setAttribute("aria-hidden","true");
      path.setAttribute("d",paths[key]);
      svg.append(path);
      return svg;
    }

    function widgetHeading(widget) {
      const header = node("header","nx-card-head");
      const badge = node("span","nx-item-icon");
      const caption = node("div","nx-card-caption");
      const name = node("h2","",t(widget.title));
      name.id = "nx-title-" + widget.id;
      const basis = t(widget.basis === "operational" ? "Operational" : "Posted accounting");
      caption.append(name,node("span","nx-basis",basis));
      badge.append(icon(icons[widget.id] ?? "layers"));
      header.append(badge,caption);
      if (widget.illustrative) header.append(node("span","nx-demo",t("Illustrative data")));
      return header;
    }

    function chartFor(widget, range) {
      let model = widget.chart;
      if (model && widget.rangeable && range) {
        const count = range.pointCount;
        model = { ...model, points: model.points.slice(-count), series: model.series.map(series => ({ ...series, values: series.values.slice(-count) })) };
      }
      return charts.render(model, {
        immersive:Boolean(immersive), label:t, rtl:language === "ar", locale:language === "ar" ? "ar-LY" : "en",
        format:(value, unit) => unit === "money" ? money(value) : value,
      });
    }

    function comparison(widget, trend) {
      const history = widget.sparkline;
      if (!Array.isArray(history) || history.length < 2 || !trend?.chart?.points?.length) return null;
      const [previous,current] = history.slice(-2);
      if (previous === null || current === null) return null;
      const order = Math.sign(Number(current)-Number(previous));
      const compare = node("div","nx-comparison");
      const marker = node("span", `nx-compare-mark${order < 0 ? " is-down" : ""}`);
      marker.append(icon(order > 0 ? "up" : order < 0 ? "down" : "flat"),
        node("span","",t(order > 0 ? "Higher" : order < 0 ? "Lower" : "Unchanged")));
      const names = trend.chart.points.slice(-2).map(point => t(point.label));
      const note = node("small","nx-compare-note",names.join(language === "ar" ? " ← " : " → "));
      note.title = t("Month-over-month comparison");
      const pair = node("div","nx-compare-pair");
      pair.append(node("bdi","",money(previous)),node("bdi","",money(current)));
      compare.append(marker,note,pair);
      return compare;
    }

    function metric(widget, data) {
      const deck = node("div","nx-metric");
      deck.append(node("bdi","nx-big-number",money(widget.amount)));
      const trend = data.get("ops.sales-purchases-trend");
      const contrast = comparison(widget,trend);
      if (contrast) {
        const signal = node("div","nx-metric-signal");
        signal.append(contrast,charts.sparkline(widget.sparkline,language === "ar"));
        deck.append(signal);
      }
      return deck;
    }

    function statement(widget) {
      const body = node("div","nx-statement");
      const totals = node("dl","nx-statement-values");
      for (const [key,label] of [["netProfit","Posted net result"],["income","Income"],["expenses","Expenses"]]) {
        const row = node("div",key === "netProfit" ? "nx-statement-primary" : "");
        const value = node("dd","");
        value.append(node("bdi","",money(widget.amounts[key])));
        row.append(node("dt","",t(label)),value);
        totals.append(row);
      }
      if (widget.scope) body.append(node("bdi","nx-period",widget.scope.from + " – " + widget.scope.to));
      body.append(totals);
      return body;
    }

    function timeline(widget) {
      const overview = node("ul","nx-timeline");
      const stock = widget.type === "stock";
      for (const row of widget.rows) {
        const record = node("li","nx-timeline-row");
        const title = node("span","nx-timeline-name");
        title.append(node(stock ? "strong" : "bdi","",stock ? (widget.illustrative ? t(row.name) : row.name) : row.invoiceNumber),
          node("bdi","",stock ? row.batch + " · " + (row.expiry || "—") : row.date));
        const states = { "low-stock":"Low stock", "near-expiry":"Near expiry", expired:"Expired", "expiry-watch":"Expiry watch" };
        if (stock) title.append(node("span","nx-stock-quantity",t("Stock: {p0}",{p0:row.quantity})));
        record.append(title, stock ? node("span","nx-stock-status",t(states[row.status] ?? "Status")) : node("bdi","nx-row-value",money(row.amount)));
        overview.append(record);
      }
      return overview;
    }

    function state(text) {
      const article = node("p","nx-state",t(text));
      article.setAttribute("role","status");
      return article;
    }

    function card(widget, area, range, data) {
      const frame = node("article","nx-card");
      frame.dataset.area = area;
      frame.dataset.widgetId = widget.id;
      if (widget.placeholder) frame.dataset.dashboardUnavailable = widget.id;
      else frame.dataset.dashboardWidget = widget.id;
      frame.setAttribute("aria-labelledby","nx-title-" + widget.id);
      frame.append(widgetHeading(widget));
      if (immersive && area === "receivables") {
        const aging = immersive.aging([...data.values()], {t, money, language});
        frame.querySelector("h2").textContent = t("Balance aging");
        if (widget.asOf) frame.append(node("bdi","nx-period",t("As of {p0} (UTC)",{p0:widget.asOf})));
        frame.append(aging);
        return frame;
      }
      if (widget.through) frame.append(node("bdi","nx-period",t("Through {p0} (UTC)",{p0:widget.through})));
      if (widget.scope && widget.type !== "statement") frame.append(node("bdi","nx-period",widget.scope.from + " – " + widget.scope.to));
      if (widget.asOf && widget.type !== "stock") frame.append(node("bdi","nx-period",t("As of {p0} (UTC)",{p0:widget.asOf})));
      if (widget.status === "loading") frame.append(state("Loading dashboard…"));
      else if (widget.status === "empty") frame.append(state("No activity for this period."));
      else if (widget.status === "unavailable") frame.append(state(widget.type === "statement" ?
        "Posted results are unavailable for the current accounting period." : "Data source unavailable"));
      else if (immersive && area === "cash") {
        frame.append(immersive.flow(widget.chart, {t, money}));
        if (widget.netMovement) {
          const total = node("p","nx-cash-total",t("Net cash movement"));
          total.append(node("bdi","",money(widget.netMovement)));
          frame.append(total);
        }
      }
      else if (widget.type === "chart") frame.append(chartFor(widget,range));
      else if (widget.type === "money") frame.append(metric(widget,data));
      else if (widget.type === "statement") frame.append(statement(widget));
      else if (widget.type === "stock" || widget.type === "sales") {
        if (widget.asOf) frame.append(node("bdi","nx-period",t("As of {p0} (UTC)",{p0:widget.asOf})));
        frame.append(widget.rows.length ? timeline(widget) : state(widget.type === "stock" ? "No stock alerts right now." : "No sales yet."));
      } else if (widget.type === "indicators") {
        const health = node("dl","nx-health");
        for (const item of widget.indicators) {
          const row = node("div","");
          const value = node("dd","");
          value.append(node("bdi","",item.value));
          row.append(node("dt","",t(item.label)),value);
          if (immersive) immersive.healthMark(row, item);
          health.append(row);
        }
        frame.append(health);
      }
      if (widget.type === "warnings" && widget.status === "ready" && !widget.warnings?.length) {
        frame.append(state("No accounting coverage warnings."));
      }
      if (widget.warnings?.length) {
        const list = node("ul","nx-warnings");
        for (const warning of new Set(widget.warnings)) {
          const entry = node("li","");
          const key = "fs."+warning;
          const message = t(key);
          entry.append(icon("alert"),node("span","",message === key ? t("Posted report has coverage warnings.") : message));
          list.append(entry);
        }
        frame.append(list);
      }
      if (widget.drillLabel && !widget.illustrative && widget.status === "ready" && onDrill) {
        const button = node("button","button ghost dashboard-drill",t(widget.drillLabel));
        button.type = "button";
        button.addEventListener("click", () => onDrill(widget.id, button));
        frame.append(button);
      }
      return frame;
    }

    const layout = layouts[view].filter(([id,area]) => data.has(id) &&
      !(immersive && area === "payables" && data.has("posted.receivables-aging")));
    const known = new Set(layouts[view].map(([id]) => id));
    for (const id of data.keys()) if (!known.has(id)) layout.push([id,"extra"]);
    const sameView = root.dataset.view === view && root.dataset.mode === mode && root.lang === language;
    const interactionState = new Map();
    const controls = ".nx-legend-toggle, .nx-ring-item, .nx-rank-item, .im-switch button, .im-age-bucket, .im-lane";
    if (sameView) for (const card of root.children) {
      interactionState.set(card.dataset.widgetId, [...card.querySelectorAll(controls)].map(button => button.getAttribute("aria-pressed")));
    }
    root.dataset.view = view;
    root.dataset.mode = mode;
    root.lang = language;
    root.replaceChildren(...layout.map(([id,area]) => card(data.get(id),immersive && area === "payables" ? "receivables" : area,range,data)));
    for (const card of root.children) {
      const states = interactionState.get(card.dataset.widgetId);
      if (!states) continue;
      card.querySelectorAll(controls).forEach((button,index) => {
        if (states[index] !== null && states[index] !== undefined && states[index] !== button.getAttribute("aria-pressed")) button.click();
      });
    }
    if (immersive) immersive.present(root);
  }

  globalThis.AlnawaaDashboardView = { render, layouts };
})();
