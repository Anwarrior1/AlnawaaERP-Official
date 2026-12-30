(() => {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function button(cls, text) {
    const n = el("button",cls,text);
    n.type = "button";
    return n;
  }
  function keyed(group, buttons) {
    group.addEventListener("keydown", event => {
      const i = buttons.indexOf(document.activeElement);
      if (i < 0) return;
      const rtl = document.documentElement.dir === "rtl";
      const d = {ArrowDown:1,ArrowUp:-1,ArrowRight:rtl?-1:1,ArrowLeft:rtl?1:-1}[event.key];
      if (!d && !["Home","End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length-1 : (i+d+buttons.length)%buttons.length;
      buttons[next].focus();
      buttons[next].click();
    });
  }
  function animateValue(target, value) {
    if (target.textContent === value) return;
    target.textContent = value;
    if (!reduced.matches && target.isConnected && target.animate) {
      target.getAnimations().forEach(a => a.cancel());
      target.animate([{opacity:.65,transform:"translateY(2px)"},{opacity:1,transform:"none"}],{duration:170});
    }
  }
  // Only the illustrative fixture's integer thousandths are aggregated for display.
  // Null, missing buckets and unfamiliar labels never become zero or 'overdue'.
  function units(value) {
    if (typeof value !== "string" || !/^-?\d+(\.\d{1,3})?$/.test(value)) return null;
    const [whole,frac=""] = value.replace("-","").split(".");
    return (BigInt(whole)*1000n+BigInt(frac.padEnd(3,"0")))*(value.startsWith("-")?-1n:1n);
  }
  function decimal(n) {
    const abs = n < 0n ? -n : n;
    return (n < 0n ? "-" : "") + (abs/1000n) + "." + String(abs%1000n).padStart(3,"0");
  }
  function readout(label, value, cls) {
    const box = el("div",cls);
    box.append(el("span","im-caption",label),el("bdi","im-value",value));
    return box;
  }
  function flow(model,{t,money}) {
    if (model?.series?.length !== 2 || !model.points.length ||
        !model.series.every(s=>s.values?.length === model.points.length && s.values.every(v=>units(v)!==null))) {
      return el("p","nx-state",t("No chart data available."));
    }
    const frame = el("div","im-flow"), lanes = el("div","im-lanes");
    const cap = Math.max(...model.series.flatMap(s=>s.values.map(v=>Math.abs(Number(v)))));
    const context = el("div","im-flow-readouts");
    const outputs = model.series.map((s,i)=>{
      const r = readout(t(s.label),"","im-output viz-tone-"+i);
      context.append(r);
      return r.lastChild;
    });
    const buttons = model.points.map((point, i)=>{
      const b = button("im-lane");
      const title=t(point.label);
      b.append(el("span","im-lane-label",title));
      const track=el("span","im-flow-track");
      track.setAttribute("aria-hidden","true");
      const vals = model.series.map(s=>s.values[i]);
      vals.forEach((v,j)=>{
        const n = Number(v), ray = el("i","im-ray viz-tone-"+j);
        ray.dataset.sign = n<0 ? "minus" : "plus";
        ray.style.inlineSize = (cap ? 50*Math.abs(n)/cap : 0)+"%";
        track.append(ray);
      });
      const tooltip = el("span","im-flow-tooltip");
      tooltip.setAttribute("aria-hidden","true");
      model.series.forEach((series,index) => {
        const row = el("span","im-flow-tooltip-row");
        row.append(el("span","",t(series.label)),el("bdi","",money(vals[index])));
        tooltip.append(row);
      });
      b.append(track,tooltip);
      b.setAttribute("aria-label",[title,...model.series.map((s,j)=>t(s.label)+" "+money(vals[j]))].join(", "));
      const select = () => {
        for (const item of lanes.children) item.setAttribute("aria-pressed", String(item===b));
        context.setAttribute("aria-label",title);
        caption.textContent = title;
        vals.forEach((v,j)=>animateValue(outputs[j],money(v)));
      };
      b.addEventListener("click",select);
      b.addEventListener("focus",select);
      b.addEventListener("pointerenter",e=>{if (e.pointerType==="mouse") select();});
      lanes.append(b);
      return b;
    });
    const caption=el("strong","im-flow-activity");
    const axis=el("div","im-flow-axis");
    axis.append(el("span","",t(model.series[1].label)),el("bdi","","0"),el("span","",t(model.series[0].label)));
    keyed(lanes,buttons);
    frame.append(caption,context,axis,lanes);
    buttons[0].click();
    return frame;
  }
  function aging(widgets,{t,money,language}) {
    const frame = el("div","im-aging");
    const buckets = ["Current","1–30","31–60","61+"];
    const entries = widgets.filter(w => ["posted.receivables-aging","posted.payables-aging"].includes(w.id) &&
      w.status==="ready" && w.chart?.points?.length===buckets.length &&
      w.chart.points.every((p,i)=>p.label===buckets[i]) && w.chart.series?.length &&
      w.chart.series.every(s=>s.values.length===buckets.length && s.values.every(v=>units(v)!==null && units(v)>=0n)))
      .map(w=>({widget:w,label:t(w.id.includes("receivables")?"Receivables":"Payables"),
        balances:buckets.map((_,i)=>w.chart.series.reduce((sum,s)=>sum+units(s.values[i]),0n))}));
    if (!entries.length) return el("p","nx-state",t("Data source unavailable"));
    const switches=el("div","im-switch"), readouts=el("div","im-aging-readouts"), strip=el("div","im-distribution");
    switches.setAttribute("role","group");
    switches.setAttribute("aria-label",t("Balance distribution"));
    let selected=0, bucket=0;
    const current=readout(t("Current balance"),"","im-output viz-tone-0");
    const overdue=readout(t("Overdue balance"),"","im-output viz-tone-1");
    readouts.append(current,overdue);
    const inspector=el("div","im-aging-inspect"), choices=el("div","im-buckets");
    const result=el("div","im-age-result"), detail=el("div","im-bucket-details");
    const title=el("strong",""), amount=el("bdi","");
    result.append(title,amount);
    const percent=new Intl.NumberFormat(language,{style:"percent",maximumFractionDigits:1});
    const toggles=entries.map((e,i)=>{
      const b=button("",e.label); b.dataset.widgetId=e.widget.id; switches.append(b);
      b.addEventListener("click",()=>{selected=i; update();});
      return b;
    });
    const controls=buckets.map((k,i)=>{
      const b=button("im-age-bucket");
      b.append(el(i === 0 ? "span" : "bdi","",t(k)));
      choices.append(b);
      const inspect = () => { if (bucket !== i) { bucket=i; update(); } };
      b.addEventListener("click",inspect);
      b.addEventListener("pointerenter",event => { if (event.pointerType === "mouse") inspect(); });
      return b;
    });
    const segments=buckets.map((k,i)=>{
      const seg=button("im-age-segment"); seg.dataset.bucket=i;
      seg.addEventListener("click",()=>controls[i].click()); strip.append(seg); return seg;
    });
    keyed(switches,toggles); keyed(choices,controls);
    function update() {
      const {widget,balances,label}=entries[selected], total=balances.reduce((a,b)=>a+b,0n);
      animateValue(current.lastChild,money(decimal(balances[0])));
      animateValue(overdue.lastChild,money(decimal(total-balances[0])));
      const pct=i=>total===0n ? null : Number(balances[i])/Number(total);
      toggles.forEach((b,i)=>b.setAttribute("aria-pressed",String(selected===i)));
      segments.forEach((seg,i)=>{
        const share=pct(i);
        seg.style.flexGrow=String(share??0);
        seg.hidden=balances[i]===0n;
        seg.tabIndex=-1;
        seg.setAttribute("title",t(buckets[i])+" · "+money(decimal(balances[i])));
        seg.setAttribute("aria-label",seg.title);
        seg.setAttribute("aria-pressed",String(i===bucket));
        controls[i].setAttribute("aria-pressed",String(i===bucket));
      });
      title.replaceChildren(document.createTextNode(label+" · "),el("bdi","",t(buckets[bucket])));
      animateValue(amount,money(decimal(balances[bucket])));
      detail.replaceChildren(...widget.chart.series.map(s=>readout(t(s.label),money(s.values[bucket]),"im-age-part")),
        readout(t("Share of balance"),pct(bucket)===null?"—":percent.format(pct(bucket)),"im-age-part"));
    }
    inspector.append(result,detail);
    frame.append(switches,readouts,strip,choices,inspector);
    update();
    return frame;
  }
  function healthMark(row,item) {
    // A percentage can use a bounded track. Ratios have no maximum or implied target.
    const m=/^(\d+(?:\.\d+)?)%$/.exec(item.value);
    if (!m || Number(m[1])>100) return;
    const track=el("span","im-health-track"), fill=el("i","");
    track.setAttribute("aria-hidden","true");
    fill.style.inlineSize=m[1]+"%"; track.append(fill); row.append(track);
  }
  let observer;
  function present(root) {
    observer?.disconnect();
    for (const card of root.children) {
      if (!card.classList.contains("im-revealed")) observer?.observe(card);
      if (card.querySelector(".im-sheen")) continue;
      const optics = el("div","im-optics");
      optics.setAttribute("aria-hidden","true");
      optics.append(el("span","im-sheen"));
      card.prepend(optics);
    }
  }
  function mount(root) {
    const pointer=matchMedia("(hover:hover) and (pointer:fine)");
    const ambient = el("div","im-ambient");
    const optics = el("div","im-optics");
    optics.setAttribute("aria-hidden","true");
    optics.append(ambient);
    root.prepend(optics);
    if ("IntersectionObserver" in window) {
      observer=new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{
        if (!isIntersecting) return;
        target.classList.add("im-revealed"); observer.unobserve(target);
      }),{threshold:.05});
    }
    let active=null, sheen=null, box, frame=0, last=0;
    let x=0,y=0,vx=0,vy=0,tx=0,ty=0;
    function clear(){
      if (frame) cancelAnimationFrame(frame);
      if (active) {active.style.transform=""; sheen.style.transform="";}
      ambient.style.transform="";
      frame=0; last=0; active=null; x=y=vx=vy=tx=ty=0;
    }
    function step(now){
      if (!active?.isConnected) { clear(); return; }
      const dt=Math.min(.025,(now-last)/1000 || .016); last=now;
      vx+=((tx-x)*230-vx*29)*dt; vy+=((ty-y)*230-vy*29)*dt;
      x+=vx*dt; y+=vy*dt;
      active.style.transform=`perspective(1200px) rotateX(${-y*.85}deg) rotateY(${x*1.1}deg) translateZ(1px)`;
      sheen.style.transform=`translate3d(${x*9}px,${y*6}px,0)`;
      ambient.style.transform=`translate3d(${x*10}px,${y*6}px,0)`;
      if (Math.max(Math.abs(x-tx),Math.abs(y-ty),Math.abs(vx),Math.abs(vy))>.012) frame=requestAnimationFrame(step);
      else {frame=0; if (tx===0 && ty===0) clear();}
    }
    const start=()=>{if (!frame) {last=performance.now(); frame=requestAnimationFrame(step);}};
    root.addEventListener("pointermove",e=>{
      if (reduced.matches || !pointer.matches || e.pointerType!=="mouse" || document.hidden) return;
      const card=e.target.closest(".nx-card");
      if (!card) {if(active){tx=ty=0; start();} return;}
      if (card!==active) {clear(); active=card; sheen=card.querySelector(".im-sheen"); box=card.getBoundingClientRect();}
      tx=Math.max(-1,Math.min(1,2*(e.clientX-box.left)/box.width-1));
      ty=Math.max(-1,Math.min(1,2*(e.clientY-box.top)/box.height-1));
      start();
    });
    root.addEventListener("pointerleave",()=>{if (active){tx=ty=0; start();}});
    for(const [target,event] of [[window,"scroll"],[window,"resize"],[document,"visibilitychange"],[window,"pagehide"],[reduced,"change"],[pointer,"change"]]) target.addEventListener(event,clear,{passive:true});
  }
  globalThis.AlNawaaImmersive={flow,aging,healthMark,animateValue,mount,present};
})();
