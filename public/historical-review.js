"use strict";

(() => {
  const route = "/api/historical-review";
  const mode = new URLSearchParams(window.location.search).get("mode") === "proposals" ? "proposals" : null;
  const routeFor = (params = {}) => route + "?" + new URLSearchParams(mode ? { ...params, mode } : params);
  const output = document.querySelector("#historicalReviewCases");
  const status = document.querySelector("#historicalReviewStatus");
  const next = document.querySelector("#historicalReviewNext");
  const labels = {
    pending: "قيد المراجعة", approve: "معتمد للمراجعة", reclassify: "أعيد تصنيفه", exclude: "مستبعد",
    "source-changed": "تغيّر المصدر بعد القرار", "verify-collection-basis": "مسار التحصيل يحتاج تحققًا",
    "due-before-document": "تاريخ الاستحقاق يسبق المستند", "missing-supplier-invoice": "رقم فاتورة المورد مفقود",
    "parent-needs-review": "المستند الأصلي يحتاج مراجعة", "cash-evidence-conflict": "دليل الحركة النقدية غير كافٍ أو غير مطابق",
    "payment-document-conflict": "تعارض بين الدفعة والمستند", "expense-class-not-approved": "تصنيف المصروف غير معتمد",
    "payroll-source-review": "المصدر مرتبط بالرواتب", "payment-method-conflict": "طريقة الدفع لا تطابق الحساب",
    "already-linked": "يوجد ارتباط ترحيل سابق", "voided-source": "المصدر ملغى",
    sale: "فاتورة بيع", purchase: "فاتورة شراء", expense: "مصروف",
    "customer-payment": "تحصيل عميل", "supplier-payment": "دفعة مورد",
    "receivables / sales revenue": "الذمم المدينة / إيراد المبيعات",
    "approved acquisition account / payables": "حساب الاقتناء المعتمد / الذمم الدائنة",
    "mapped cash or bank / receivables": "الصندوق أو البنك المربوط / الذمم المدينة",
    "mapped cash or bank / payables": "الصندوق أو البنك المربوط / الذمم الدائنة",
    "approved expense class / mapped cash or bank": "تصنيف المصروف المعتمد / الصندوق أو البنك المربوط",
    "internal-transfer": "تحويل داخلي", "account-transaction": "حركة حساب",
    "mapped destination / source bank": "الحساب المستقبِل / الحساب المحوِّل",
    "supporting movement only": "حركة مؤيدة فقط", "reversed-movement": "الحركة معكوسة",
    "cash-bank": "الصندوق أو البنك", receivables: "ذمم العملاء", payables: "ذمم الموردين",
    "sales-revenue": "إيراد المبيعات", "inventory-acquisition": "اقتناء المخزون",
    rent: "إيجار", "printing-stationery": "طباعة وأمور ورقية", payroll: "رواتب", "expense-class": "حساب المصروف حسب التصنيف",
    "same-day-collection-included": "يتضمن القيد المقترح التحصيل؛ لا يُقيد الإيصال مرة ثانية.",
    "receipt-included-in-sale": "هذا الإيصال ممثل في اقتراح الفاتورة؛ لا يقترح له قيد مستقل.",
    "cost-recognition-deferred": "تكلفة المبيعات مؤجلة حتى اعتماد أدلة المخزون.",
    "inventory-quantity-unchanged": "الاقتراح المحاسبي لا يُنشئ حركة كمية للمخزون.",
    "no-standalone-cash-entry": "الحركة لا تحمل اقتراحًا لقيد نقدي مستقل.",
  };
  let csrfToken = "";
  let offset = 0;
  let nextOffset = null;

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  async function request(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) throw new Error(response.status === 401 ? "سجّل الدخول إلى ERP أولًا."
      : response.status === 404 ? "قائمة المراجعة المحلية غير مفعّلة."
        : response.status === 409 ? "تغيّرت الحالة أو سبق تسجيل قرار. أعد تحميل القائمة."
          : "تعذر إكمال العملية. تحقق من الصلاحية وبيانات المراجعة.");
    return response.json();
  }
  function addField(form, title, max) {
    const label = element("label", title);
    const input = element("input");
    input.maxLength = max;
    label.append(input);
    form.append(label);
    return { label, input };
  }
  function render(item) {
    const card = element("article");
    card.append(element("h2", item.documentNumber));
    const fields = element("dl");
    function accountLabel(side) {
      if (!side) return "—";
      const role = labels[side.role] || side.role;
      return side.account ? `${role} · ${side.account.code} — ${side.account.name}`
        : `${role}${side.reference ? " · " + side.reference : ""} — لا يوجد حساب أستاذ معتمد`;
    }
    for (const [title, text] of [
      ["التاريخ", item.date], ["المبلغ (LYD)", item.amount], ["المصدر", `${labels[item.source]} · ${item.sourceId}`],
      ["سبب التوقف", item.reasons.map(reason => labels[reason] || reason).join("، ") || "—"],
      ["الحساب المقترح", labels[item.proposedAccount] || item.proposedAccount],
      ["طريقة الدفع المسجلة", item.paymentMethod || "—"],
      ["المدين المقترح", accountLabel(item.proposal?.debit)], ["الدائن المقترح", accountLabel(item.proposal?.credit)],
      ["المراجع المرتبطة", item.proposal?.references?.join("، ") || "—"],
      ["الحالة", labels[item.status] || item.status],
    ]) fields.append(element("dt", title), element("dd", text));
    card.append(fields);
    if (item.proposal?.note) card.append(element("p", labels[item.proposal.note] || item.proposal.note));
    if (item.decision) {
      const log = item.decision;
      card.append(element("h3", "سجل المراجعة"), element("p", `${log.actorName} · ${log.at} · ${labels[log.action]}`),
        element("p", log.reason));
      if (log.classification) card.append(element("p", `التصنيف الجديد: ${log.classification}`));
      if (log.evidenceReference) card.append(element("p", `مرجع الدليل: ${log.evidenceReference}`));
      return card;
    }
    const form = element("form");
    const label = element("label", "القرار");
    const action = element("select");
    for (const [value, title] of [["approve", "Approve · اعتماد"], ["reclassify", "Reclassify · إعادة التصنيف"], ["exclude", "Exclude · استبعاد"]]) {
      if (value !== "exclude" && item.reasons.some(reason => ["reversed-movement", "voided-source"].includes(reason))) continue;
      const option = element("option", title);
      option.value = value;
      action.append(option);
    }
    label.append(action);
    form.append(label);
    const reason = addField(form, "السبب", 500);
    const classification = addField(form, "التصنيف الجديد", 160);
    const evidence = addField(form, "مرجع الدليل", 200);
    reason.input.required = true;
    const button = element("button", "حفظ القرار");
    button.type = "submit";
    form.append(button);
    const sync = () => {
      classification.label.hidden = action.value !== "reclassify";
      classification.input.required = !classification.label.hidden;
      evidence.label.hidden = action.value === "exclude";
      evidence.input.required = !evidence.label.hidden;
    };
    action.addEventListener("change", sync);
    sync();
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      button.disabled = true;
      try {
        await request(routeFor(), { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
          body: JSON.stringify({ key: item.key, sourceVersion: item.sourceVersion, action: action.value, reason: reason.input.value,
            classification: classification.input.value, evidenceReference: evidence.input.value }) });
        await load(offset);
        status.textContent = "حُفظ القرار في سجل المراجعة.";
      } catch (error) {
        status.textContent = error.message;
        button.disabled = false;
      }
    });
    card.append(form);
    return card;
  }
  async function load(at) {
    const page = await request(routeFor({ offset: String(at) }));
    csrfToken = page.csrfToken;
    offset = at;
    nextOffset = page.nextOffset;
    output.replaceChildren(...page.cases.map(render));
    next.hidden = nextOffset === null;
    status.textContent = page.cases.length ? "" : "لا توجد حالات في هذه الصفحة.";
  }
  next.addEventListener("click", () => load(nextOffset).catch(error => { status.textContent = error.message; }));
  load(0).catch(error => { status.textContent = error.message; });
})();
