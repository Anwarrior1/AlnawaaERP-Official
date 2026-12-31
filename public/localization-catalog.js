/* Central presentation catalog. Stored values and API enums are never translated. */
(function (root, factory) {
  const catalog = factory();
  if (typeof module === "object" && module.exports) module.exports = catalog;
  else root.AlnawaaCatalog = catalog;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  return {
  "No activity for this period.": {"en": "No activity for this period.", "ar": "لا يوجد نشاط في هذه الفترة."},
  "Unclassified Expenses": {"en": "Unclassified Expenses", "ar": "مصروفات غير مصنفة"},
  "Historical Review Queue": {"en": "Historical Review Queue", "ar": "قائمة مراجعة العمليات التاريخية"},
  "قائمة مراجعة العمليات التاريخية": {"en": "Historical Review Queue", "ar": "قائمة مراجعة العمليات التاريخية"},
  "Historical review is unavailable": {"en": "Historical review is unavailable", "ar": "المراجعة التاريخية غير متاحة"},
  "Historical review requires an administrator": {"en": "Historical review requires an administrator", "ar": "المراجعة التاريخية تتطلب مسؤول النظام"},
  "Invalid historical review view": {"en": "Invalid historical review view", "ar": "عرض المراجعة التاريخية غير صالح"},
  "Invalid review offset": {"en": "Invalid review offset", "ar": "بداية صفحة المراجعة غير صالحة"},
  "Historical review case is no longer available": {"en": "Historical review case is no longer available", "ar": "حالة المراجعة التاريخية لم تعد متاحة"},
  "Unapproved historical expense:": {"en": "Unapproved historical expense:", "ar": "مصروف تاريخي غير معتمد:"},
  "JSON import validation failed: {p0}": {"en": "JSON import validation failed: {p0}", "ar": "فشل التحقق من استيراد JSON: {p0}"},
  "Fixed Expenses": {"en": "Fixed Expenses", "ar": "المصروفات الثابتة"},
  "Variable Expenses": {"en": "Variable Expenses", "ar": "المصروفات المتغيرة"},
  "Fixed Expense History": {"en": "Fixed Expense History", "ar": "سجل المصروفات الثابتة"},
  "Variable Expense History": {"en": "Variable Expense History", "ar": "سجل المصروفات المتغيرة"},
  "Fixed Expenses total": {"en": "Fixed Expenses total", "ar": "إجمالي المصروفات الثابتة"},
  "Variable Expenses total": {"en": "Variable Expenses total", "ar": "إجمالي المصروفات المتغيرة"},
  "Payroll total": {"en": "Payroll total", "ar": "إجمالي الرواتب"},
  "Payroll report": {"en": "Payroll report", "ar": "تقرير الرواتب"},
  "Combined operating expense total": {"en": "Combined operating expense total", "ar": "إجمالي المصروفات التشغيلية والرواتب"},
  "Edit reason": {"en": "Edit reason", "ar": "سبب التعديل"},
  "Expense type": {"en": "Expense type", "ar": "نوع المصروف"},
  "Fixed": {"en": "Fixed", "ar": "ثابت"},
  "Variable": {"en": "Variable", "ar": "متغير"},
  "Vendor (optional)": {"en": "Vendor (optional)", "ar": "المورد (اختياري)"},
  "No vendor": {"en": "No vendor", "ar": "بدون مورد"},
  "Save fixed expense": {"en": "Save fixed expense", "ar": "حفظ المصروف الثابت"},
  "Save variable expense": {"en": "Save variable expense", "ar": "حفظ المصروف المتغير"},
  "Fixed expense saved.": {"en": "Fixed expense saved.", "ar": "تم حفظ المصروف الثابت."},
  "Variable expense saved.": {"en": "Variable expense saved.", "ar": "تم حفظ المصروف المتغير."},
  "No fixed expenses yet.": {"en": "No fixed expenses yet.", "ar": "لا توجد مصروفات ثابتة بعد."},
  "No variable expenses yet.": {"en": "No variable expenses yet.", "ar": "لا توجد مصروفات متغيرة بعد."},
  "Recurring fixed operating expenses. Payroll is reported separately.": {"en": "Recurring fixed operating expenses. Payroll is reported separately.", "ar": "مصروفات تشغيلية ثابتة ومتكررة. تُعرض الرواتب في تقرير منفصل."},
  "Activity-dependent operating expenses. Vendor is optional.": {"en": "Activity-dependent operating expenses. Vendor is optional.", "ar": "مصروفات تشغيلية مرتبطة بالنشاط. المورد اختياري."},
  "Choose a saved vendor or clear the optional vendor field.": {"en": "Choose a saved vendor or clear the optional vendor field.", "ar": "اختر مورداً محفوظاً أو امسح حقل المورد الاختياري."},
  "Unclassified expenses require review; they remain included in profit.": {"en": "Unclassified expenses require review; they remain included in profit.", "ar": "المصروفات غير المصنفة تحتاج مراجعة وتظل محتسبة في الربح."},
  "Edit via accounting correction": {"en": "Edit via accounting correction", "ar": "تعديل عبر التصحيح المحاسبي"},
  "Void via accounting reversal": {"en": "Void via accounting reversal", "ar": "إلغاء عبر العكس المحاسبي"},
  "expense_type must be FIXED or VARIABLE": {"en": "expense_type must be FIXED or VARIABLE", "ar": "يجب أن يكون نوع المصروف ثابتاً أو متغيراً"},
  "An edit reason of 1–500 characters is required": {"en": "An edit reason of 1–500 characters is required", "ar": "يجب إدخال سبب للتعديل من حرف إلى 500 حرف"},
  "Expense has already been voided": {"en": "Expense has already been voided", "ar": "تم إلغاء المصروف سابقاً"},
  "Expense awaits protected fixed asset routing": {"en": "Expense awaits protected fixed asset routing", "ar": "المصروف بانتظار المعالجة المحمية للأصول الثابتة"},
  "Expense posting is inconsistent; reconcile it before editing or voiding": {"en": "Expense posting is inconsistent; reconcile it before editing or voiding", "ar": "توجد مشكلة في ربط المصروف؛ طابقه قبل التعديل أو الإلغاء"},
  "Posted expense is protected. Use Accounting > Expenses correction/reversal workflow; the original source remains unchanged.": {"en": "Posted expense is protected. Use Accounting > Expenses correction/reversal workflow; the original source remains unchanged.", "ar": "المصروف المرحل محمي. استخدم إجراءات التصحيح أو العكس في المحاسبة؛ يبقى المصدر الأصلي محفوظاً."},
  "Expense date belongs to a closed accounting period; use the protected correction workflow": {"en": "Expense date belongs to a closed accounting period; use the protected correction workflow", "ar": "تاريخ المصروف ضمن فترة محاسبية مغلقة؛ استخدم إجراءات التصحيح المحمية"},
  "Expenses must be voided without deleting their source records": {"en": "Expenses must be voided without deleting their source records", "ar": "يجب إلغاء المصروفات دون حذف سجلاتها الأصلية"},
  "Posted expense classification requires the protected accounting correction workflow": {"en": "Posted expense classification requires the protected accounting correction workflow", "ar": "تصنيف المصروف المرحل يتطلب إجراءات التصحيح المحاسبية المحمية"},
  "A void reason is required": {"en": "A void reason is required", "ar": "يجب إدخال سبب الإلغاء"},
  "XLSX": {"en":"XLSX","ar":"XLSX"},
  "PDF": {"en":"PDF","ar":"PDF"},
  "Sales quantities exclude bonus items.": {"en": "Sales quantities exclude bonus items.", "ar": "كميات المبيعات لا تشمل أصناف المكافآت المجانية."},
  "Invalid posted invoice direction": {"en": "Invalid posted invoice direction", "ar": "اتجاه حركة الفاتورة المرحّلة غير صالح"},
  "Duplicate posted invoice line": {"en": "Duplicate posted invoice line", "ar": "تكرار في بند الفاتورة المرحّلة"},
  "Duplicate returned movement": {"en": "Duplicate returned movement", "ar": "تكرار في حركة المرتجع"},
  "Unsupported sales analytics pagination": {"en": "Unsupported sales analytics pagination", "ar": "إعدادات صفحات تقرير المبيعات غير صالحة"},
  "Select a product and customer before opening invoices": {"en": "Select a product and customer before opening invoices", "ar": "اختر دواءً وعميلاً قبل فتح الفواتير"},
  "Return quantities unavailable without inventory permission.": {"en": "Return quantities unavailable without inventory permission.", "ar": "كميات المرتجعات غير متاحة دون صلاحية المخزون."},
  "Medicine sales distribution": {"en": "Medicine sales distribution", "ar": "توزيع مبيعات الأدوية"},
  "Medicine search": {"en": "Medicine search", "ar": "بحث بالدواء أو الرمز"},
  "Customer search": {"en": "Customer search", "ar": "بحث بالعميل"},
  "Product category": {"en": "Product category", "ar": "فئة المنتج"},
  "Advanced filters": {"en": "Advanced filters", "ar": "تصفية متقدمة"},
  "Reset filters": {"en": "Reset filters", "ar": "إعادة ضبط التصفية"},
  "Product code": {"en": "Product code", "ar": "رمز المنتج"},
  "Gross sold quantity": {"en": "Gross sold quantity", "ar": "الكمية المباعة الإجمالية"},
  "Returned quantity": {"en": "Returned quantity", "ar": "الكمية المرتجعة"},
  "Net sold quantity": {"en": "Net sold quantity", "ar": "صافي الكمية المباعة"},
  "Purchasing customers": {"en": "Purchasing customers", "ar": "العملاء المشترون"},
  "Sales value": {"en": "Sales value", "ar": "قيمة المبيعات"},
  "Related invoices": {"en": "Related invoices", "ar": "الفواتير المرتبطة"},
  "Invoice count": {"en": "Invoice count", "ar": "عدد الفواتير"},
  "This page": {"en": "This page", "ar": "هذه الصفحة"},
  "Not applicable": {"en": "Not applicable", "ar": "لا ينطبق"},
  "Invoice details": {"en": "Invoice details", "ar": "تفاصيل الفاتورة"},
  "Loading invoice details": {"en": "Loading invoice details", "ar": "جارٍ تحميل تفاصيل الفاتورة"},
  "Invoice line details unavailable": {"en": "Invoice line details unavailable", "ar": "تفاصيل بنود الفاتورة غير متاحة"},
  "Invoice unavailable": {"en": "Invoice unavailable", "ar": "الفاتورة غير متاحة"},
  "Expand to see all invoices": {"en": "Expand to see all invoices", "ar": "وسّع لعرض جميع الفواتير"},
  "Choose a listed representative or warehouse, or clear the field": {"en": "Choose a listed representative or warehouse, or clear the field", "ar": "اختر مندوباً أو مستودعاً من القائمة أو امسح الحقل"},
  "Sales value is gross invoiced value; document concessions are not allocated to medicines.": {"en": "Sales value is gross invoiced value; document concessions are not allocated to medicines.", "ar": "قيمة المبيعات هي إجمالي القيمة المفوترة؛ لا تُوزّع خصومات وتسويات المستندات على الأدوية."},
  "Quantities use recorded stock units per medicine. Returns use their posting dates.": {"en": "Quantities use recorded stock units per medicine. Returns use their posting dates.", "ar": "الكميات بوحدات المخزون المسجّلة لكل دواء. تُحتسب المرتجعات حسب تاريخ ترحيلها."},
  "Expand each customer to see quantities per medicine; different medicines are not combined into one unit total.": {"en": "Expand each customer to see quantities per medicine; different medicines are not combined into one unit total.", "ar": "وسّع كل عميل لعرض الكميات لكل دواء؛ لا تُجمع وحدات أدوية مختلفة في إجمالي واحد."},
  "Sales analytics detail": {"en": "Sales analytics detail", "ar": "تفاصيل تحليلات المبيعات"},
  "Invoices and adjustments": {"en": "Invoices and adjustments", "ar": "الفواتير والتسويات"},
  "Physical returns": {"en": "Physical returns", "ar": "المرتجعات الفعلية"},
  "Recorded stock units": {"en": "Recorded stock units", "ar": "وحدات المخزون المسجّلة"},
  "Some quantities unavailable": {"en": "Some quantities unavailable", "ar": "بعض الكميات غير متاحة"},
  "Posted physical return movements": {"en": "Posted physical return movements", "ar": "حركات المرتجعات الفعلية المرحّلة"},
  "No posted physical returns for these filters": {"en": "No posted physical returns for these filters", "ar": "لا توجد مرتجعات فعلية مرحّلة تطابق عوامل التصفية"},
  "Unknown warehouse": {"en": "Unknown warehouse", "ar": "مستودع غير معروف"},
  "Movement date": {"en": "Movement date", "ar": "تاريخ الحركة"},
  "Observed return destination": {"en": "Observed return destination", "ar": "وجهة المرتجع المرصودة"},
  "Use the one-based movement numbers in the approved restock.": {"en": "Use the one-based movement numbers in the approved restock.", "ar": "استخدم أرقام الحركات في إعادة التخزين المعتمدة، بدءًا من الرقم ١."},
  "Observed warehouse allocations": {"en": "Observed warehouse allocations", "ar": "توزيع الكميات المرصودة حسب المستودع"},
  "Record only confirmed stock movements. Line numbers follow the invoice and bonus lists separately.": {"en": "Record only confirmed stock movements. Line numbers follow the invoice and bonus lists separately.", "ar": "سجّل حركات المخزون المؤكدة فقط. ترقيم بنود الفاتورة مستقل عن ترقيم البنود المجانية."},
  "Add allocation": {"en": "Add allocation", "ar": "إضافة توزيع كمية"},
  "Select warehouse": {"en": "Select warehouse", "ar": "اختر المستودع"},
  "Line type": {"en": "Line type", "ar": "نوع البند"},
  "Line number": {"en": "Line number", "ar": "رقم البند"},
  "Warehouse allocations must match the recorded line quantity": {"en": "Warehouse allocations must match the recorded line quantity", "ar": "يجب أن يطابق مجموع الكميات الموزعة على المستودعات كمية البند المسجّلة"},
  "Select an active warehouse from the approved directory": {"en": "Select an active warehouse from the approved directory", "ar": "اختر مستودعًا نشطًا من الدليل المعتمد"},
  "Sales analytics changed. Apply filters again before downloading": {"en": "Sales analytics changed. Apply filters again before downloading", "ar": "تغيّرت تحليلات المبيعات. أعد تطبيق عوامل التصفية قبل التنزيل"},
  "Posted sales, AR and tax/FX movements": {"en": "Posted sales, AR and tax/FX movements", "ar": "حركات المبيعات والذمم المدينة والضرائب والعملات المرحّلة"},
  "Frozen exchange rate": {"en": "Frozen exchange rate", "ar": "سعر الصرف المثبّت"},
  "Reconciled period net sales": {"en": "Reconciled period net sales", "ar": "صافي مبيعات الفترة بعد المطابقة"},
  "Sales Analytics": {"en": "Sales Analytics", "ar": "تحليلات المبيعات"},
  "By Product": {"en": "By Product", "ar": "حسب المنتج"},
  "By Client": {"en": "By Client", "ar": "حسب العميل"},
  "Posting date from": {"en": "Posting date from", "ar": "تاريخ الترحيل من"},
  "Posting date to": {"en": "Posting date to", "ar": "تاريخ الترحيل إلى"},
  "Client ID": {"en": "Client ID", "ar": "معرّف العميل"},
  "Product ID": {"en": "Product ID", "ar": "معرّف المنتج"},
  "Sales representative ID": {"en": "Sales representative ID", "ar": "معرّف مندوب المبيعات"},
  "Warehouse": {"en": "Warehouse", "ar": "المستودع"},
  "Unknown": {"en": "Unknown", "ar": "غير معروف"},
  "Apply filters": {"en": "Apply filters", "ar": "تطبيق عوامل التصفية"},
  "Download Excel": {"en": "Download Excel", "ar": "تنزيل ملف إكسل"},
  "Record": {"en": "Record", "ar": "السجل"},
  "Gross invoiced sales": {"en": "Gross invoiced sales", "ar": "إجمالي المبيعات المفوترة"},
  "Discounts": {"en": "Discounts", "ar": "الخصومات"},
  "Returns": {"en": "Returns", "ar": "المرتجعات"},
  "Unallocated adjustments": {"en": "Unallocated adjustments", "ar": "تسويات غير موزعة"},
  "Net sales": {"en": "Net sales", "ar": "صافي المبيعات"},
  "Sales representative": {"en": "Sales representative", "ar": "مندوب المبيعات"},
  "Representative attribution is recorded on new sales only": {"en": "Representative attribution is recorded on new sales only", "ar": "يُسجّل مندوب المبيعات عند إنشاء عملية بيع جديدة فقط"},
  "Unavailable": {"en": "Unavailable", "ar": "غير متاح"},
  "Net sales unavailable until reconciled": {"en": "Net sales unavailable until reconciled", "ar": "صافي المبيعات غير متاح إلى حين إتمام المطابقة"},
  "Document-level adjustments": {"en": "Document-level adjustments", "ar": "تسويات على مستوى المستند"},
  "Loading sales analytics": {"en": "Loading sales analytics", "ar": "جارٍ تحميل تحليلات المبيعات"},
  "Narrow the sales analytics date range or filters": {"en": "Narrow the sales analytics date range or filters", "ar": "ضيّق نطاق التواريخ أو عوامل التصفية لتحليلات المبيعات"},
  "No posted sales for these filters": {"en": "No posted sales for these filters", "ar": "لا توجد مبيعات مرحّلة تطابق عوامل التصفية"},
  "Sales analytics unavailable": {"en": "Sales analytics unavailable", "ar": "تحليلات المبيعات غير متاحة"},
  "Sales attribution requires PostgreSQL": {"en": "Sales attribution requires PostgreSQL", "ar": "يتطلب تسجيل بيانات إسناد المبيعات قاعدة بيانات PostgreSQL"},
  "Sales representative selection is not authorized": {"en": "Sales representative selection is not authorized", "ar": "لا تملك صلاحية اختيار مندوب المبيعات"},
  "Select an existing sales representative": {"en": "Select an existing sales representative", "ar": "اختر مندوب مبيعات مسجّلاً"},
  "Sales attribution source changed; reload": {"en": "Sales attribution source changed; reload", "ar": "تغيّر مصدر بيانات إسناد المبيعات. أعد تحميل البيانات"},
  "Unsupported sales analytics export": {"en": "Unsupported sales analytics export", "ar": "صيغة تصدير تحليلات المبيعات أو لغته غير مدعومة"},
  "Narrow the sales analytics range before exporting": {"en": "Narrow the sales analytics range before exporting", "ar": "ضيّق نطاق تحليلات المبيعات قبل التصدير"},
  "Duplicate sales analytics filter": {"en": "Duplicate sales analytics filter", "ar": "عامل تصفية مكرّر في تحليلات المبيعات"},
  "Operations Dashboard": {"en":"Operations Dashboard","ar":"لوحة العمليات"},
  "Executive Dashboard": {"en":"Executive Dashboard","ar":"لوحة المتابعة التنفيذية"},
  "Chart date range": {"en":"Chart date range","ar":"الفترة الزمنية للرسم"},
  "Data source unavailable": {"en":"Data source unavailable","ar":"مصدر البيانات غير متاح"},
  "This Dashboard has no data source for this view yet.": {"en":"This Dashboard has no data source for this view yet.","ar":"لا يوجد مصدر بيانات لهذا العرض في لوحة التحكم حتى الآن."},
  "Aging and financial health": {"en":"Aging and financial health","ar":"أعمار الذمم والوضع المالي"},
  "Operations intelligence": {"en":"Operations intelligence","ar":"متابعة العمليات"},
  "Financial intelligence": {"en":"Financial intelligence","ar":"المتابعة المالية"},
  "Live Data": {"en":"Live Data","ar":"بيانات فعلية"},
  "Demo Data": {"en":"Demo Data","ar":"بيانات تجريبية"},
  "Dashboard data source": {"en":"Dashboard data source","ar":"مصدر بيانات لوحة التحكم"},
  "DEMO DATA · Illustrative figures only": {"en":"DEMO DATA · Illustrative figures only","ar":"بيانات تجريبية · أرقام توضيحية فقط"},
  "Last 12 demo months": {"en":"Last 12 demo months","ar":"آخر ١٢ شهرًا تجريبيًا"},
  "Last 6 demo months": {"en":"Last 6 demo months","ar":"آخر ٦ أشهر تجريبية"},
  "Last 3 demo months": {"en":"Last 3 demo months","ar":"آخر ٣ أشهر تجريبية"},
  "Month-over-month comparison": {"en":"Month-over-month comparison","ar":"مقارنة شهرية"},
  "Higher": {"en":"Higher","ar":"ارتفاع"},
  "Lower": {"en":"Lower","ar":"انخفاض"},
  "Unchanged": {"en":"Unchanged","ar":"دون تغيير"},
  "Net cash movement": {"en":"Net cash movement","ar":"صافي الحركة النقدية"},
  "Stock: {p0}": {"en":"Stock: {p0}","ar":"المخزون: {p0}"},
  "Sample item C": {"en":"Sample item C","ar":"صنف توضيحي ج"},
  "Balance aging": {"en":"Balance aging","ar":"أعمار الأرصدة"},
  "Receivables": {"en":"Receivables","ar":"الذمم المدينة"},
  "Payables": {"en":"Payables","ar":"الذمم الدائنة"},
  "Share of category sales": {"en":"Share of category sales","ar":"الحصة من مبيعات الفئات"},
  "Share of balance": {"en":"Share of balance","ar":"الحصة من الرصيد"},
  "Cash movements": {"en":"Cash movements","ar":"الحركات النقدية"},
  "Selected activity": {"en":"Selected activity","ar":"النشاط المحدد"},
  "Balance distribution": {"en":"Balance distribution","ar":"توزيع الأرصدة"},
  "Selected bucket": {"en":"Selected bucket","ar":"الشريحة المحددة"},
  "Dec": {"en":"Dec","ar":"ديسمبر"},
  "Jan": {"en":"Jan","ar":"يناير"},
  "Feb": {"en":"Feb","ar":"فبراير"},
  "Mar": {"en":"Mar","ar":"مارس"},
  "Apr": {"en":"Apr","ar":"أبريل"},
  "May": {"en":"May","ar":"مايو"},
  "June – November": {"en":"June – November","ar":"يونيو – نوفمبر"},
  "September – November": {"en":"September – November","ar":"سبتمبر – نوفمبر"},
  "Illustrative data": {"en":"Illustrative data","ar":"بيانات توضيحية"},
  "Dashboard visual preview": {"en":"Dashboard visual preview","ar":"معاينة تصميم لوحة التحكم"},
  "Illustrative data only. No ERP database is connected.": {"en":"Illustrative data only. No ERP database is connected.","ar":"هذه بيانات توضيحية فقط. لا يوجد اتصال بقاعدة بيانات النظام."},
  "Dark mode": {"en":"Dark mode","ar":"المظهر الداكن"},
  "Light mode": {"en":"Light mode","ar":"المظهر الفاتح"},
  "View chart data": {"en":"View chart data","ar":"عرض بيانات الرسم"},
  "Chart data": {"en":"Chart data","ar":"بيانات الرسم"},
  "No value": {"en":"No value","ar":"لا توجد قيمة"},
  "No chart data available.": {"en":"No chart data available.","ar":"لا توجد بيانات متاحة للرسم."},
  "No accounting coverage warnings.": {"en":"No accounting coverage warnings.","ar":"لا توجد تنبيهات بشأن التغطية المحاسبية."},
  "Sales vs Purchases Trend": {"en":"Sales vs Purchases Trend","ar":"اتجاه المبيعات والمشتريات"},
  "Inventory Health": {"en":"Inventory Health","ar":"حالة المخزون"},
  "Sales by Category": {"en":"Sales by Category","ar":"المبيعات حسب الفئة"},
  "Purchasing Activity": {"en":"Purchasing Activity","ar":"نشاط المشتريات"},
  "Jun": {"en":"Jun","ar":"يونيو"},
  "Jul": {"en":"Jul","ar":"يوليو"},
  "Aug": {"en":"Aug","ar":"أغسطس"},
  "Sep": {"en":"Sep","ar":"سبتمبر"},
  "Oct": {"en":"Oct","ar":"أكتوبر"},
  "Nov": {"en":"Nov","ar":"نوفمبر"},
  "Purchase orders": {"en":"Purchase orders","ar":"أوامر الشراء"},
  "Healthy stock": {"en":"Healthy stock","ar":"مخزون بحالة جيدة"},
  "Batch count": {"en":"Batch count","ar":"عدد التشغيلات"},
  "Medicines": {"en":"Medicines","ar":"الأدوية"},
  "Supplements": {"en":"Supplements","ar":"المكملات"},
  "Equipment": {"en":"Equipment","ar":"المعدات"},
  "Personal care": {"en":"Personal care","ar":"العناية الشخصية"},
  "Sample item A": {"en":"Sample item A","ar":"صنف توضيحي أ"},
  "Sample item B": {"en":"Sample item B","ar":"صنف توضيحي ب"},
  "Posted Revenue and Profit Trend": {"en":"Posted Revenue and Profit Trend","ar":"اتجاه الإيرادات والأرباح المرحّلة"},
  "Revenue": {"en":"Revenue","ar":"الإيرادات"},
  "Posted Cash Flow": {"en":"Posted Cash Flow","ar":"التدفقات النقدية المرحّلة"},
  "Activity": {"en":"Activity","ar":"النشاط"},
  "Cash inflows": {"en":"Cash inflows","ar":"التدفقات النقدية الداخلة"},
  "Cash outflows": {"en":"Cash outflows","ar":"التدفقات النقدية الخارجة"},
  "Age bucket": {"en":"Age bucket","ar":"الفئة العمرية للرصيد"},
  "Current": {"en":"Current","ar":"غير مستحق"},
  "Group A": {"en":"Group A","ar":"المجموعة أ"},
  "Group B": {"en":"Group B","ar":"المجموعة ب"},
  "Receivables Aging": {"en":"Receivables Aging","ar":"أعمار الذمم المدينة"},
  "Payables Aging": {"en":"Payables Aging","ar":"أعمار الذمم الدائنة"},
  "Financial Health Indicators": {"en":"Financial Health Indicators","ar":"مؤشرات الوضع المالي"},
  "Current ratio": {"en":"Current ratio","ar":"نسبة التداول"},
  "Operating cash coverage": {"en":"Operating cash coverage","ar":"تغطية النقد التشغيلي"},
  "Posted net margin": {"en":"Posted net margin","ar":"هامش صافي الربح المرحّل"},
  "Accounting Coverage Warnings": {"en":"Accounting Coverage Warnings","ar":"تنبيهات التغطية المحاسبية"},
  "Operations": {"en":"Operations","ar":"العمليات"},
  "Executive": {"en":"Executive","ar":"الإدارة التنفيذية"},
  "Dashboard views": {"en":"Dashboard views","ar":"طرق عرض لوحة التحكم"},
  "Posted accounting": {"en":"Posted accounting","ar":"المحاسبة المرحلة"},
  "Operational": {"en":"Operational","ar":"تشغيلي"},
  "Posted income summary": {"en":"Posted income summary","ar":"ملخص الدخل المرحّل"},
  "Posted net result": {"en":"Posted net result","ar":"صافي النتيجة المرحّلة"},
  "Financial Statements": {"en":"Financial Statements","ar":"القوائم المالية"},
  "Through {p0} (UTC)": {"en":"Through {p0} (UTC)","ar":"حتى {p0} (التوقيت العالمي المنسق)"},
  "As of {p0} (UTC)": {"en":"As of {p0} (UTC)","ar":"اعتبارًا من {p0} (التوقيت العالمي المنسق)"},
  "Posted report has coverage warnings.": {"en":"Posted report has coverage warnings.","ar":"يتضمن التقرير المرحّل تنبيهات بشأن اكتمال التغطية."},
  "Posted results are unavailable for the current accounting period.": {"en":"Posted results are unavailable for the current accounting period.","ar":"النتائج المرحّلة غير متاحة للفترة المحاسبية الحالية."},
  "Expiry watch": {"en":"Expiry watch","ar":"متابعة الصلاحية"},
  "Loading dashboard…": {"en":"Loading dashboard…","ar":"جارٍ تحميل لوحة التحكم…"},
  "Dashboard could not be loaded.": {"en":"Dashboard could not be loaded.","ar":"تعذّر تحميل لوحة التحكم."},
  "No dashboard widgets are available for this view.": {"en":"No dashboard widgets are available for this view.","ar":"لا توجد عناصر متاحة لهذا العرض."},
  "Dashboard destination is unavailable.": {"en":"Dashboard destination is unavailable.","ar":"الوجهة المطلوبة من لوحة التحكم غير متاحة."},
  "Invalid dashboard request": {"en":"Invalid dashboard request","ar":"طلب لوحة التحكم غير صالح"},
  "Books and reporting": {"en": "Books and reporting", "ar": "الدفاتر والتقارير"},
  "Subledgers and integration": {"en": "Subledgers and integration", "ar": "الدفاتر الفرعية والتكامل"},
  "Setup and controls": {"en": "Setup and controls", "ar": "الإعداد والضوابط"},
  "Contact": {"en": "Contact", "ar": "بيانات الاتصال"},
  "Sales & Customers": {"en": "Sales & Clients", "ar": "المبيعات والعملاء"},
  "Inventory & Purchasing": {"en": "Inventory & Purchasing", "ar": "المخزون والمشتريات"},
  "Finance Operations": {"en": "Finance Operations", "ar": "العمليات المالية"},
  "Operational Reports": {"en": "Operational Reports", "ar": "التقارير التشغيلية"},
  "Administration": {"en": "Administration", "ar": "الإدارة"},
  "Collapse sidebar": {"en": "Collapse sidebar", "ar": "طي الشريط الجانبي"},
  "Expand sidebar": {"en": "Expand sidebar", "ar": "توسيع الشريط الجانبي"},
  "Navigation": {"en": "Navigation", "ar": "التنقل"},
  "Skip to main content": {"en": "Skip to main content", "ar": "انتقل إلى المحتوى الرئيسي"},
  "auto.planStatus": {"en": "Plan status", "ar": "حالة الخطة"},
  "auto.policyStatus": {"en": "Policy status", "ar": "حالة السياسة"},
  "auto.coverageStatus": {"en": "Coverage status", "ar": "حالة التغطية"},
  "auto.event.recognition": {"en": "Recognition", "ar": "الاعتراف المحاسبي"},
  "auto.event.operational": {"en": "Operational record", "ar": "سجل تشغيلي"},
  "auto.event.accounting-workflow": {"en": "Accounting workflow", "ar": "سير عمل محاسبي"},
  "auto.event.workflow": {"en": "Workflow", "ar": "سير العمل"},
  "auto.event.settlement": {"en": "Settlement", "ar": "التسوية"},
  "auto.event.review-required": {"en": "Review required", "ar": "المراجعة مطلوبة"},
  "auto.event.unconfigured": {"en": "Unconfigured", "ar": "غير مضبوط"},
  "auto.event.configured": {"en": "Configured", "ar": "مضبوط"},
  "auto.event.posted-only": {"en": "Posted scope only", "ar": "النطاق المرحّل فقط"},
  "auto.statusTitle": {"en": "Automatic posting operations", "ar": "عمليات الترحيل التلقائي"},
  "auto.status": {"en": "Integration status", "ar": "حالة التكامل"},
  "auto.report": {"en": "View", "ar": "العرض"},
  "auto.operations": {"en": "Captured operations", "ar": "العمليات المسجّلة"},
  "auto.exceptions": {"en": "Exceptions", "ar": "الحالات الاستثنائية"},
  "auto.policies": {"en": "Policy history", "ar": "سجل السياسات"},
  "auto.legacy": {"en": "Legacy review", "ar": "مراجعة السجلات السابقة"},
  "auto.reconciliation": {"en": "Reconciliation", "ar": "التسوية"},
  "auto.sourceType": {"en": "Source type", "ar": "نوع المصدر"},
  "auto.allSources": {"en": "All sources", "ar": "جميع المصادر"},
  "auto.chooseSource": {"en": "Select a source type", "ar": "اختر نوع المصدر"},
  "auto.back": {"en": "Back to operations", "ar": "العودة إلى العمليات"},
  "auto.reload": {"en": "Reload", "ar": "إعادة التحميل"},
  "auto.previous": {"en": "Previous", "ar": "السابق"},
  "auto.next": {"en": "Next", "ar": "التالي"},
  "auto.loading": {"en": "Loading automatic posting evidence…", "ar": "جارٍ تحميل أدلة الترحيل التلقائي…"},
  "auto.choosePeriod": {"en": "Select an accounting period to view reconciliation.", "ar": "اختر فترة محاسبية لعرض التسوية."},
  "auto.denied": {"en": "You do not have permission to read this automatic posting view.", "ar": "ليست لديك صلاحية قراءة عرض الترحيل التلقائي هذا."},
  "auto.unavailable": {"en": "Automatic posting requires PostgreSQL.", "ar": "يتطلب الترحيل التلقائي قاعدة بيانات PostgreSQL."},
  "auto.missing": {"en": "The requested record is no longer available.", "ar": "السجل المطلوب غير متاح الآن."},
  "auto.invalidScope": {"en": "The selected scope could not be loaded. Select it again and retry.", "ar": "تعذر تحميل النطاق المحدد. حدده مرة أخرى ثم أعد المحاولة."},
  "auto.error": {"en": "Could not load automatic posting evidence.", "ar": "تعذر تحميل أدلة الترحيل التلقائي."},
  "auto.empty": {"en": "No records in this view.", "ar": "لا توجد سجلات في هذا العرض."},
  "auto.enabled": {"en": "Integration policy active", "ar": "سياسة التكامل نشطة"},
  "auto.disabled": {"en": "Integration policy inactive", "ar": "سياسة التكامل غير نشطة"},
  "auto.enabledHint": {"en": "The integration policy is active. See operation history for recorded execution and posting results.", "ar": "سياسة التكامل نشطة. راجع سجل العمليات للاطلاع على نتائج التنفيذ والترحيل المسجّلة."},
  "auto.disabledHint": {"en": "No active automatic posting policy is configured.", "ar": "لم تُضبط سياسة نشطة للترحيل التلقائي."},
  "auto.policyId": {"en": "Policy ID", "ar": "معرّف السياسة"},
  "auto.sequence": {"en": "Policy sequence", "ar": "تسلسل السياسة"},
  "auto.cutoverDate": {"en": "Cutover date", "ar": "تاريخ بدء التطبيق"},
  "auto.serviceActorId": {"en": "Configured service account", "ar": "حساب الخدمة المحدد"},
  "auto.currency": {"en": "Currency", "ar": "العملة"},
  "auto.precision": {"en": "Decimal places", "ar": "المنازل العشرية"},
  "auto.historicalBackfill": {"en": "Historical backfill", "ar": "معالجة السجلات التاريخية"},
  "auto.yes": {"en": "Yes", "ar": "نعم"},
  "auto.no": {"en": "No", "ar": "لا"},
  "auto.sourceId": {"en": "Source reference", "ar": "مرجع المصدر"},
  "auto.event": {"en": "Source event", "ar": "حدث المصدر"},
  "auto.eligible": {"en": "Captured as eligible", "ar": "سُجّل كمؤهل"},
  "auto.origin": {"en": "Origin", "ar": "المنشأ"},
  "auto.captured": {"en": "Source captured", "ar": "تم تسجيل المصدر"},
  "auto.openTrace": {"en": "Open source trace", "ar": "فتح تتبّع المصدر"},
  "auto.sourceTrace": {"en": "Source trace", "ar": "تتبّع المصدر"},
  "auto.openOperational": {"en": "Open operational source", "ar": "فتح المصدر التشغيلي"},
  "auto.facts": {"en": "Source evidence", "ar": "أدلة المصدر"},
  "auto.factId": {"en": "Fact ID", "ar": "معرّف دليل المصدر"},
  "auto.version": {"en": "Version", "ar": "الإصدار"},
  "auto.at": {"en": "Recorded at", "ar": "وقت التسجيل"},
  "auto.sourceHash": {"en": "Source fingerprint", "ar": "بصمة المصدر"},
  "auto.reason": {"en": "Reason", "ar": "السبب"},
  "auto.snapshot": {"en": "Recorded source snapshot", "ar": "لقطة المصدر المسجّلة"},
  "auto.plans": {"en": "Posting plans", "ar": "خطط الترحيل"},
  "auto.planId": {"en": "Plan ID", "ar": "معرّف الخطة"},
  "auto.execution": {"en": "Execution evidence", "ar": "دليل التنفيذ"},
  "auto.revision": {"en": "Revision", "ar": "رقم المراجعة"},
  "auto.postingDate": {"en": "Posting date", "ar": "تاريخ الترحيل"},
  "auto.originalPlanId": {"en": "Original plan ID", "ar": "معرّف الخطة الأصلية"},
  "auto.fingerprint": {"en": "Plan fingerprint", "ar": "بصمة الخطة"},
  "auto.createdByName": {"en": "Created by", "ar": "أنشأه"},
  "auto.approvedByName": {"en": "Approved by", "ar": "اعتمده"},
  "auto.postedAt": {"en": "Posted at", "ar": "وقت الترحيل"},
  "auto.approvalReason": {"en": "Approval reason", "ar": "سبب الاعتماد"},
  "auto.voidReason": {"en": "Void reason", "ar": "سبب الإلغاء"},
  "auto.planEvidence": {"en": "Frozen plan evidence", "ar": "أدلة الخطة المثبّتة"},
  "auto.role": {"en": "Posting role", "ar": "دور الترحيل"},
  "auto.module": {"en": "Accounting module", "ar": "الوحدة المحاسبية"},
  "auto.workflowType": {"en": "Workflow type", "ar": "نوع سير العمل"},
  "auto.workflowId": {"en": "Workflow ID", "ar": "معرّف سير العمل"},
  "auto.journalEntryId": {"en": "Journal entry ID", "ar": "معرّف القيد"},
  "auto.openJournal": {"en": "Open posted journal", "ar": "فتح القيد المرحّل"},
  "auto.events": {"en": "Recent posting events", "ar": "أحداث الترحيل الأخيرة"},
  "auto.action": {"en": "Event", "ar": "الحدث"},
  "auto.actorName": {"en": "Recorded by", "ar": "سجّله"},
  "auto.stage": {"en": "Stage", "ar": "المرحلة"},
  "auto.requestId": {"en": "Execution request ID", "ar": "معرّف طلب التنفيذ"},
  "auto.lastFailure": {"en": "Last recorded failure", "ar": "آخر إخفاق مسجّل"},
  "auto.exceptionsHint": {"en": "This list shows recorded failures on the current operations page. Open the source trace to check whether a later request or posting resolved the failure.", "ar": "تعرض القائمة الإخفاقات المسجّلة في صفحة العمليات الحالية. افتح تتبّع المصدر للتحقق مما إذا عالجها طلب أو ترحيل لاحق."},
  "auto.noExceptions": {"en": "No recorded failures on this page.", "ar": "لا توجد إخفاقات مسجّلة في هذه الصفحة."},
  "auto.failureHint": {"en": "Review the captured source, policy and period before requesting another attempt.", "ar": "راجع المصدر المسجّل والسياسة والفترة قبل طلب محاولة أخرى."},
  "auto.policyVersion": {"en": "Policy version", "ar": "إصدار السياسة"},
  "auto.configuration": {"en": "Policy configuration", "ar": "إعدادات السياسة"},
  "auto.legacyHint": {"en": "Registration is unverified. Review the source evidence before deciding how it should be accounted for.", "ar": "لم يُتحقق من التسجيل. راجع أدلة المصدر قبل تحديد معالجته المحاسبية."},
  "auto.unverified": {"en": "Registration unverified", "ar": "التسجيل غير متحقق منه"},
  "auto.date": {"en": "Source date", "ar": "تاريخ المصدر"},
  "auto.canonical": {"en": "Automatic posting reconciliation", "ar": "تسوية الترحيل التلقائي"},
  "auto.period": {"en": "Accounting period", "ar": "الفترة المحاسبية"},
  "auto.postedPlans": {"en": "Posted plans", "ar": "الخطط المرحّلة"},
  "auto.expectedRoles": {"en": "Expected posting roles", "ar": "أدوار الترحيل المتوقعة"},
  "auto.actualRoles": {"en": "Recorded posting roles", "ar": "أدوار الترحيل المسجّلة"},
  "auto.complete": {"en": "Posting roles complete", "ar": "اكتمال أدوار الترحيل"},
  "auto.pendingEligibleOperations": {"en": "Pending eligible operations", "ar": "العمليات المؤهلة المعلّقة"},
  "auto.fullyReconciled": {"en": "Full reconciliation", "ar": "التسوية الكاملة"},
  "auto.payroll": {"en": "Payroll account reconciliation", "ar": "تسوية حسابات الرواتب"},
  "auto.reconciled": {"en": "Balances reconcile", "ar": "الأرصدة متطابقة"},
  "auto.accountId": {"en": "Account ID", "ar": "معرّف الحساب"},
  "auto.registeredPayrollBalance": {"en": "Registered payroll balance", "ar": "رصيد الرواتب المسجّل"},
  "auto.generalLedgerBalance": {"en": "General Ledger balance", "ar": "رصيد دفتر الأستاذ العام"},
  "auto.coverage": {"en": "Subledger coverage", "ar": "تغطية دفاتر الأستاذ المساعدة"},
  "auto.postedScopeReconciled": {"en": "Posted scope reconciled", "ar": "تمت تسوية النطاق المرحّل"},
  "auto.event.enabled": {"en": "Enabled", "ar": "مفعّل"},
  "auto.event.active": {"en": "Active", "ar": "نشط"},
  "auto.event.draft": {"en": "Draft", "ar": "مسودة"},
  "auto.event.approved": {"en": "Approved", "ar": "معتمد"},
  "auto.event.voided": {"en": "Voided", "ar": "ملغى"},
  "auto.event.posted": {"en": "Posted", "ar": "مرحّل"},
  "auto.event.prepared": {"en": "Plan prepared", "ar": "تم إعداد الخطة"},
  "auto.event.prepare": {"en": "Preparation", "ar": "الإعداد"},
  "auto.event.execute": {"en": "Service execution", "ar": "تنفيذ الخدمة"},
  "auto.event.awaitingService": {"en": "Approved with no recent execution outcome", "ar": "معتمد دون نتيجة تنفيذ حديثة"},
  "auto.event.execution-requested": {"en": "Execution requested", "ar": "طُلب التنفيذ"},
  "auto.event.attempt-failed": {"en": "Worker attempt failed", "ar": "أخفقت محاولة التنفيذ"},
  "auto.source.sale": {"en": "Sale", "ar": "عملية بيع"},
  "auto.source.purchase": {"en": "Purchase", "ar": "عملية شراء"},
  "auto.source.customer-payment": {"en": "Customer payment", "ar": "دفعة عميل"},
  "auto.source.supplier-payment": {"en": "Supplier payment", "ar": "دفعة مورّد"},
  "auto.source.expense": {"en": "Expense", "ar": "مصروف"},
  "auto.source.salary-payment": {"en": "Salary payment", "ar": "دفعة راتب"},
  "auto.source.withdrawal": {"en": "Withdrawal", "ar": "سحب"},
  "auto.source.internal-transfer": {"en": "Internal transfer", "ar": "تحويل داخلي"},
  "auto.source.account-transaction": {"en": "Bank account transaction", "ar": "حركة حساب مصرفي"},
  "auto.source.sales": {"en": "Sales accounting", "ar": "محاسبة المبيعات"},
  "auto.source.purchases": {"en": "Purchase accounting", "ar": "محاسبة المشتريات"},
  "auto.source.receivables": {"en": "Accounts receivable", "ar": "الذمم المدينة"},
  "auto.source.payables": {"en": "Accounts payable", "ar": "الذمم الدائنة"},
  "auto.source.cash-bank": {"en": "Cash and banking", "ar": "النقدية والمصارف"},
  "auto.source.cashBank": {"en": "Cash and banking", "ar": "النقدية والمصارف"},
  "auto.source.inventory": {"en": "Inventory", "ar": "المخزون"},
  "auto.source.fixedAssets": {"en": "Fixed assets", "ar": "الأصول الثابتة"},
  "auto.source.fixed-assets": {"en": "Fixed assets", "ar": "الأصول الثابتة"},
  "auto.source.expensesRevenue": {"en": "Expenses and revenue", "ar": "المصروفات والإيرادات"},
  "auto.source.expenses-revenue": {"en": "Expenses and revenue", "ar": "المصروفات والإيرادات"},
  "auto.source.taxCurrencies": {"en": "Tax and currencies", "ar": "الضرائب والعملات"},
  "auto.source.tax-currencies": {"en": "Tax and currencies", "ar": "الضرائب والعملات"},
  "Automatic posting": {"en": "Automatic posting", "ar": "الترحيل التلقائي"},
  "Back to automatic posting": {"en": "Back to automatic posting", "ar": "العودة إلى الترحيل التلقائي"},
  "Choose an account for the selected accounting period.": {"en":"Choose an account for the selected accounting period.","ar":"اختر حسابًا للفترة المحاسبية المحددة."},
  "fs.open": {"en": "Open", "ar": "مفتوحة"},
  "fs.locked": {"en": "Locked", "ar": "مقفلة"},
  "fs.posted-general-ledger": {"en": "Posted general ledger", "ar": "دفتر الأستاذ العام المرحل"},
  "fs.existing-subledger-reconciliation": {"en": "Existing subledger reconciliation", "ar": "مطابقة الدفتر المساعد القائمة"},
  "fs.title": {"en": "Financial statements and close", "ar": "القوائم المالية والإقفال"},
  "fs.report": {"en": "Financial report or workflow", "ar": "التقرير المالي أو الإجراء"},
  "fs.scope": {"en": "Reporting scope", "ar": "نطاق التقرير"},
  "fs.selectedPeriod": {"en": "Selected accounting period", "ar": "الفترة المحاسبية المحددة"},
  "fs.fiscalYear": {"en": "Selected fiscal year", "ar": "السنة المالية المحددة"},
  "fs.income-statement": {"en": "Income statement", "ar": "قائمة الدخل"},
  "fs.balance-sheet": {"en": "Balance sheet", "ar": "قائمة المركز المالي"},
  "fs.cash-flow": {"en": "Cash flow", "ar": "التدفقات النقدية"},
  "fs.earnings-review": {"en": "Earnings review", "ar": "مراجعة الأرباح"},
  "fs.reconciliation": {"en": "Statement reconciliation", "ar": "مطابقة القوائم المالية"},
  "fs.configuration": {"en": "Statement policy", "ar": "سياسة القوائم المالية"},
  "fs.cash-classifications": {"en": "Cash classification queue", "ar": "قائمة تصنيفات التدفقات النقدية"},
  "fs.closes": {"en": "Period closes", "ar": "إقفالات الفترات"},
  "fs.classification": {"en": "Cash classification", "ar": "تصنيف التدفق النقدي"},
  "fs.close": {"en": "Period close evidence", "ar": "إثبات إقفال الفترة"},
  "fs.reportScope": {"en": "Report scope", "ar": "نطاق التقرير"},
  "fs.chooseScope": {"en": "Select an accounting period or a fiscal year above to load a report.", "ar": "اختر فترة محاسبية أو سنة مالية أعلاه لعرض تقرير."},
  "fs.reportConflict": {"en": "The report scope or evidence changed. Reload to review it again.", "ar": "تغيّر نطاق التقرير أو إثباته. أعد تحميله للمراجعة."},
  "fs.withheld": {"en": "Requires review", "ar": "يتطلب المراجعة"},
  "fs.coverage": {"en": "Coverage and review warnings", "ar": "تحذيرات التغطية والمراجعة"},
  "fs.noWarnings": {"en": "The server returned no coverage warnings for this scope.", "ar": "لم يُرجع الخادم تحذيرات تغطية لهذا النطاق."},
  "fs.operational-bank-opening-not-independently-reconciled": {"en": "An operational bank opening balance lacks an independent reconciliation.", "ar": "يوجد رصيد مصرفي تشغيلي افتتاحي دون مطابقة مستقلة."},
  "fs.incomplete-accounting-period-coverage": {"en": "Part of this date range has no configured accounting period.", "ar": "جزء من هذا النطاق الزمني خارج الفترات المحاسبية المعدّة."},
  "fs.report-opening-precedes-accounting-cutover": {"en": "The reporting range begins before accounting cutover.", "ar": "يبدأ نطاق التقرير قبل تاريخ بدء العمل المحاسبي."},
  "fs.inventory-opening-or-movement-review-required": {"en": "Inventory openings or movements still require review.", "ar": "لا تزال افتتاحيات المخزون أو حركاته بحاجة إلى مراجعة."},
  "fs.scheduled-depreciation-not-posted": {"en": "Scheduled depreciation remains unposted.", "ar": "توجد دفعات إهلاك مجدولة لم تُرحّل."},
  "fs.scheduled-expense-revenue-allocations-not-posted": {"en": "Scheduled expense or revenue allocations remain unposted.", "ar": "توجد توزيعات مجدولة للمصروفات أو الإيرادات لم تُرحّل."},
  "fs.retained-equity-income-expense-journals-require-review": {"en": "Posted journals linking retained earnings and income or expense require review.", "ar": "تتطلب القيود المرحلة التي تربط الأرباح المحتجزة بالإيرادات أو المصروفات مراجعة."},
  "fs.financial-statement-policy-unconfigured": {"en": "Configure the financial statement policy.", "ar": "يلزم إعداد سياسة القوائم المالية."},
  "fs.unmapped-bank-accounts-no-estimated-balance": {"en": "Some operational bank accounts have no ledger mapping. Their balances are unavailable in this report.", "ar": "بعض الحسابات المصرفية التشغيلية غير مرتبطة بالأستاذ. أرصدتها غير متاحة في هذا التقرير."},
  "fs.operational-source-references-without-posted-journals": {"en": "Some operational sources have no posted journal reference.", "ar": "بعض المصادر التشغيلية دون مرجع لقيد مرحل."},
  "fs.cash-flow-purpose-unclassified-or-stale": {"en": "Some cash movements have missing or stale classification evidence.", "ar": "بعض الحركات النقدية دون إثبات تصنيف صالح أو محدّث."},
  "fs.unconfiguredAccountingDays": {"en": "Days without a configured period", "ar": "أيام دون فترة معدّة"},
  "fs.unverifiedBankOpeningSummaries": {"en": "Unverified bank openings", "ar": "الأرصدة المصرفية الافتتاحية غير المتحققة"},
  "fs.pendingDepreciationInstallments": {"en": "Pending depreciation installments", "ar": "دفعات الإهلاك المعلقة"},
  "fs.pendingScheduledAllocations": {"en": "Pending scheduled allocations", "ar": "التوزيعات المجدولة المعلقة"},
  "fs.earningsReviewCount": {"en": "Earnings review candidates", "ar": "القيود المرشحة لمراجعة الأرباح"},
  "fs.periodEarningsReviewCount": {"en": "Candidates in selected scope", "ar": "القيود المرشحة ضمن النطاق المحدد"},
  "fs.accountingCutover": {"en": "Accounting cutover", "ar": "تاريخ بدء العمل المحاسبي"},
  "fs.unmappedBankAccounts": {"en": "Bank accounts without a ledger mapping", "ar": "الحسابات المصرفية غير المرتبطة بالأستاذ"},
  "fs.operationalReferencesWithoutJournals": {"en": "Sources without a posted journal", "ar": "المصادر دون قيد مرحل"},
  "fs.missingSettings": {"en": "Statement policy missing", "ar": "سياسة القوائم المالية غير معدّة"},
  "fs.unreviewedInventoryBatches": {"en": "Inventory batches pending review", "ar": "دفعات المخزون بانتظار المراجعة"},
  "fs.profit": {"en": "Income statement totals", "ar": "إجماليات قائمة الدخل"},
  "fs.postedMovements": {"en": "Ledger movements under review", "ar": "حركات الأستاذ قيد المراجعة"},
  "fs.income": {"en": "Income", "ar": "الإيرادات"},
  "fs.expenses": {"en": "Expenses", "ar": "المصروفات"},
  "fs.netProfit": {"en": "Net income", "ar": "صافي الدخل"},
  "fs.netPnL": {"en": "Net movement in income and expenses", "ar": "صافي حركة الإيرادات والمصروفات"},
  "fs.earnings-reclassification-review-required": {"en": "Net income and its breakdown are withheld pending earnings review.", "ar": "صافي الدخل وتفاصيله محجوبة لحين مراجعة الأرباح."},
  "fs.transfer-or-correction-purpose-unverified": {"en": "Transfer or correction purpose requires review", "ar": "الغرض من التحويل أو التصحيح يتطلب مراجعة"},
  "fs.earningsHint": {"en": "Open the posted journal to review the possible transfer or correction. This screen records no earnings transfer.", "ar": "افتح القيد المرحل لمراجعة التحويل أو التصحيح المحتمل. هذه الشاشة لا تسجل تحويل الأرباح."},
  "fs.assets": {"en": "Assets", "ar": "الأصول"},
  "fs.liabilities": {"en": "Liabilities", "ar": "الالتزامات"},
  "fs.postedEquity": {"en": "Posted equity", "ar": "حقوق الملكية المرحلة"},
  "fs.untransferredEarnings": {"en": "Untransferred earnings", "ar": "الأرباح غير المحولة"},
  "fs.priorUntransferredEarnings": {"en": "Prior-year untransferred earnings", "ar": "أرباح السنوات السابقة غير المحولة"},
  "fs.currentUntransferredEarnings": {"en": "Current-year untransferred earnings", "ar": "أرباح السنة الحالية غير المحولة"},
  "fs.totalEquity": {"en": "Total presented equity", "ar": "إجمالي حقوق الملكية المعروضة"},
  "fs.liabilitiesAndEquity": {"en": "Liabilities and equity", "ar": "الالتزامات وحقوق الملكية"},
  "fs.postedRetainedEarnings": {"en": "Posted retained earnings", "ar": "الأرباح المحتجزة المرحلة"},
  "fs.includedInPostedEquity": {"en": "Included in posted equity", "ar": "مدرجة ضمن حقوق الملكية المرحلة"},
  "fs.retainedBalances": {"en": "Retained earnings balances", "ar": "أرصدة الأرباح المحتجزة"},
  "fs.derived-from-posted-income-expense-balances-not-posted-equity": {"en": "Untransferred earnings are derived from posted income and expense balances and shown separately from posted equity.", "ar": "تُستخرج الأرباح غير المحولة من أرصدة الإيرادات والمصروفات المرحلة وتُعرض منفصلة عن حقوق الملكية المرحلة."},
  "fs.opening": {"en": "Opening", "ar": "افتتاحي"},
  "fs.closing": {"en": "Closing", "ar": "ختامي"},
  "fs.periodMovement": {"en": "Period movement", "ar": "حركة الفترة"},
  "fs.debit": {"en": "Debit", "ar": "مدين"},
  "fs.credit": {"en": "Credit", "ar": "دائن"},
  "fs.net": {"en": "Net", "ar": "الصافي"},
  "fs.active": {"en": "Active account", "ar": "حساب نشط"},
  "fs.liability": {"en": "Liability", "ar": "التزام"},
  "fs.equity": {"en": "Equity", "ar": "حقوق ملكية"},
  "fs.asset": {"en": "Asset", "ar": "أصل"},
  "fs.cashFlowTotals": {"en": "Cash-flow totals", "ar": "إجماليات التدفق النقدي"},
  "fs.cashBalances": {"en": "Posted cash balances", "ar": "أرصدة النقدية المرحلة"},
  "fs.operating": {"en": "Operating", "ar": "تشغيلي"},
  "fs.investing": {"en": "Investing", "ar": "استثماري"},
  "fs.financing": {"en": "Financing", "ar": "تمويلي"},
  "fs.fx": {"en": "Foreign exchange", "ar": "صرف أجنبي"},
  "fs.internal": {"en": "Internal transfer", "ar": "تحويل داخلي"},
  "fs.unclassified": {"en": "Unclassified", "ar": "غير مصنف"},
  "fs.stale": {"en": "Evidence changed", "ar": "تغيّر الإثبات"},
  "fs.gross": {"en": "Gross cash movement", "ar": "إجمالي الحركة النقدية"},
  "fs.unclassifiedDebit": {"en": "Unclassified debits", "ar": "حركات مدينة غير مصنفة"},
  "fs.unclassifiedCredit": {"en": "Unclassified credits", "ar": "حركات دائنة غير مصنفة"},
  "fs.netMovement": {"en": "Net cash movement", "ar": "صافي الحركة النقدية"},
  "fs.incompleteJournalCount": {"en": "Cash journals awaiting review", "ar": "قيود نقدية بانتظار المراجعة"},
  "fs.classificationComplete": {"en": "Classification complete", "ar": "اكتمل التصنيف"},
  "fs.ledgerCheck": {"en": "Posted ledger checks", "ar": "فحوص الأستاذ المرحل"},
  "fs.ledgerReconciled": {"en": "Posted ledger reconciled", "ar": "مطابقة الأستاذ المرحل"},
  "fs.fullyReconciled": {"en": "Full coverage reconciled", "ar": "مطابقة التغطية الكاملة"},
  "fs.postedScopeReconciled": {"en": "Posted scope reconciled", "ar": "مطابقة النطاق المرحل"},
  "fs.trialCheck": {"en": "Trial Balance totals", "ar": "إجماليات ميزان المراجعة"},
  "fs.trialDifferences": {"en": "Trial Balance differences", "ar": "فروق ميزان المراجعة"},
  "fs.balanceCheck": {"en": "Balance sheet check", "ar": "فحص المركز المالي"},
  "fs.cashCheck": {"en": "Cash movement check", "ar": "فحص حركة النقدية"},
  "fs.balanced": {"en": "Balanced", "ar": "متوازن"},
  "fs.openingDebit": {"en": "Opening debit", "ar": "مدين افتتاحي"},
  "fs.openingCredit": {"en": "Opening credit", "ar": "دائن افتتاحي"},
  "fs.periodDebit": {"en": "Period debit", "ar": "مدين الفترة"},
  "fs.periodCredit": {"en": "Period credit", "ar": "دائن الفترة"},
  "fs.closingDebit": {"en": "Closing debit", "ar": "مدين ختامي"},
  "fs.closingCredit": {"en": "Closing credit", "ar": "دائن ختامي"},
  "fs.movement": {"en": "Movement difference", "ar": "فرق الحركة"},
  "fs.receivables": {"en": "Receivables", "ar": "الذمم المدينة"},
  "fs.payables": {"en": "Payables", "ar": "الذمم الدائنة"},
  "fs.cashBank": {"en": "Cash and banking", "ar": "النقدية والمصارف"},
  "fs.inventory": {"en": "Inventory", "ar": "المخزون"},
  "fs.fixedAssets": {"en": "Fixed assets", "ar": "الأصول الثابتة"},
  "fs.expensesRevenue": {"en": "Expenses and revenue", "ar": "المصروفات والإيرادات"},
  "fs.taxCurrencies": {"en": "Tax and FX", "ar": "الضرائب والصرف الأجنبي"},
  "fs.coverageBasis": {"en": "Coverage basis", "ar": "أساس التغطية"},
  "fs.unreconciledMappingCount": {"en": "Bank mappings without completed reconciliation", "ar": "روابط مصرفية دون مطابقة مكتملة"},
  "fs.reconciliationEvidence": {"en": "Open reconciliation evidence", "ar": "فتح إثبات المطابقة"},
  "fs.reconciled": {"en": "Reconciled", "ar": "مطابق"},
  "fs.difference": {"en": "Difference", "ar": "الفرق"},
  "fs.unconfigured": {"en": "Unconfigured", "ar": "غير معدّ"},
  "fs.partially-configured": {"en": "Partially configured", "ar": "معدّ جزئياً"},
  "fs.closingTreatment": {"en": "Closing treatment", "ar": "معالجة الإقفال"},
  "fs.cashFlowMethod": {"en": "Cash-flow method", "ar": "طريقة التدفق النقدي"},
  "fs.snapshot-and-lock-no-earnings-transfer": {"en": "Freeze the snapshot and lock the period", "ar": "تثبيت اللقطة وقفل الفترة"},
  "fs.direct-explicit": {"en": "Direct method with explicit classifications", "ar": "الطريقة المباشرة بتصنيفات صريحة"},
  "fs.configuredPolicy": {"en": "Configured policy", "ar": "السياسة المعدّة"},
  "fs.retainedEarningsAccountId": {"en": "Retained earnings account", "ar": "حساب الأرباح المحتجزة"},
  "fs.noPolicy": {"en": "The retained earnings account has not been configured.", "ar": "لم يُعدّ حساب الأرباح المحتجزة."},
  "fs.configure": {"en": "Set financial statement policy", "ar": "إعداد سياسة القوائم المالية"},
  "fs.configureHint": {"en": "Choose the retained earnings account and record the policy reason. This setup is immutable.", "ar": "اختر حساب الأرباح المحتجزة وسجّل سبب اعتماد السياسة. هذا الإعداد ثابت."},
  "fs.noEquityAccount": {"en": "No active posting equity account is available.", "ar": "لا يوجد حساب ترحيل نشط لحقوق الملكية."},
  "fs.classify": {"en": "Prepare cash classification", "ar": "إعداد تصنيف التدفق النقدي"},
  "fs.classifyHint": {"en": "Allocate the full gross debits as positive amounts and gross credits as negative amounts. Internal transfers must balance to zero. Approval is a separate step.", "ar": "وزّع إجمالي الحركات المدينة كمبالغ موجبة وإجمالي الحركات الدائنة كمبالغ سالبة. يجب أن تتوازن التحويلات الداخلية إلى صفر. الاعتماد خطوة مستقلة."},
  "fs.signedAmount": {"en": "Signed amount", "ar": "المبلغ بإشارته"},
  "fs.addAllocation": {"en": "Add allocation", "ar": "إضافة توزيع"},
  "fs.removeAllocation": {"en": "Remove allocation", "ar": "إزالة التوزيع"},
  "fs.allocation": {"en": "Cash allocation", "ar": "توزيع نقدي"},
  "fs.allocationInvalid": {"en": "Review the signed allocations against the gross debits and credits shown above.", "ar": "راجع التوزيعات الموقعة مقابل إجمالي الحركات المدينة والدائنة المعروضة أعلاه."},
  "fs.createClose": {"en": "Prepare period close", "ar": "إعداد إقفال الفترة"},
  "fs.createCloseHint": {"en": "Preparing a draft captures an accounting snapshot for independent review. The period remains open until an approved close is sealed.", "ar": "يُنشئ إعداد المسودة لقطة محاسبية للمراجعة المستقلة. تظل الفترة مفتوحة حتى ختم الإقفال المعتمد."},
  "fs.closeHint": {"en": "Review coverage and reconciliation before preparing the period close.", "ar": "راجع التغطية والمطابقة قبل إعداد إقفال الفترة."},
  "fs.periodOnly": {"en": "Select a specific accounting period to prepare or process a close.", "ar": "اختر فترة محاسبية محددة لإعداد الإقفال أو معالجته."},
  "fs.controlsUnavailable": {"en": "Workflow actions require current reconciliation evidence and access to Accounting Controls.", "ar": "تتطلب الإجراءات إثبات مطابقة حديثاً وإمكانية الوصول إلى الضوابط المحاسبية."},
  "fs.acknowledgeIncomplete": {"en": "Acknowledge incomplete evidence", "ar": "الإقرار بنقص الإثبات"},
  "fs.acknowledgeHint": {"en": "Acknowledge gaps only after reviewing the coverage. This acknowledgment is recorded with the frozen evidence.", "ar": "أقرّ بالثغرات بعد مراجعة التغطية فقط. يُسجّل هذا الإقرار مع الإثبات الثابت."},
  "fs.approveHint": {"en": "Approve the exact revision shown. The backend verifies independent approval and current evidence.", "ar": "اعتمد المراجعة المعروضة بعينها. يتحقق الخادم من استقلالية الاعتماد وحداثة الإثبات."},
  "fs.voidHint": {"en": "Record why this draft or approval is being voided. The audit history is retained.", "ar": "سجّل سبب إلغاء هذه المسودة أو هذا الاعتماد. يُحتفظ بسجل التدقيق."},
  "fs.seal": {"en": "Seal accounting period", "ar": "ختم الفترة المحاسبية"},
  "fs.sealHint": {"en": "Earlier periods must already be locked. Sealing freezes this close and locks the posting horizon through the period end. Sealed dates cannot reopen.", "ar": "يجب قفل الفترات السابقة أولاً. يُثبت الختم هذا الإقفال ويقفل الترحيل حتى نهاية الفترة. لا يمكن إعادة فتح التواريخ المختومة."},
  "fs.sealed": {"en": "Sealed", "ar": "مختوم"},
  "fs.sealedAt": {"en": "Sealed at", "ar": "وقت الختم"},
  "fs.sealedThrough": {"en": "Sealed through", "ar": "مختوم حتى"},
  "fs.sealReason": {"en": "Seal reason", "ar": "سبب الختم"},
  "fs.voidReason": {"en": "Void reason", "ar": "سبب الإلغاء"},
  "fs.createdAt": {"en": "Prepared at", "ar": "وقت الإعداد"},
  "fs.startDate": {"en": "Start date", "ar": "تاريخ البداية"},
  "fs.endDate": {"en": "End date", "ar": "تاريخ النهاية"},
  "fs.snapshotScope": {"en": "Frozen period scope", "ar": "نطاق الفترة الثابت"},
  "fs.frozenEvidence": {"en": "Frozen evidence", "ar": "الإثبات الثابت"},
  "fs.incomplete": {"en": "Incomplete evidence", "ar": "إثبات غير مكتمل"},
  "fs.journalFingerprint": {"en": "Journal fingerprint", "ar": "بصمة القيود"},
  "fs.cashFingerprint": {"en": "Cash evidence fingerprint", "ar": "بصمة إثبات النقدية"},
  "fs.hash": {"en": "Source fingerprint", "ar": "بصمة المصدر"},
  "fs.auditHistory": {"en": "Audit history", "ar": "سجل التدقيق"},
  "fs.originalJournal": {"en": "View original journal", "ar": "عرض القيد الأصلي"},
  "fs.accountId": {"en": "Ledger account ID", "ar": "معرّف حساب الأستاذ"},
  "fs.reload": {"en": "Reload report", "ar": "إعادة تحميل التقرير"},
  "fs.previous": {"en": "Previous page", "ar": "الصفحة السابقة"},
  "fs.next": {"en": "Next page", "ar": "الصفحة التالية"},
  "Financial statements and close": {"en": "Financial statements and close", "ar": "القوائم المالية والإقفال"},
  "Back to financial statements": {"en": "Back to financial statements", "ar": "العودة إلى القوائم المالية"},
  "sp.postedCogsLines": {"en": "Posted COGS journal lines", "ar": "بنود قيود تكلفة البضاعة المباعة المرحلة"},
  "sp.debit": {"en": "Debit", "ar": "مدين"},
  "sp.credit": {"en": "Credit", "ar": "دائن"},
  "sp.entityType": {"en": "Source record type", "ar": "نوع سجل المصدر"},
  "sp.beforeStock": {"en": "Physical stock before", "ar": "المخزون الفعلي قبل الحركة"},
  "sp.afterStock": {"en": "Physical stock after", "ar": "المخزون الفعلي بعد الحركة"},
  "sp.id": {"en": "Record ID", "ar": "معرّف السجل"},
  "sp.method": {"en": "Accounting method", "ar": "الطريقة المحاسبية"},
  "sp.currencyCode": {"en": "Currency code", "ar": "رمز العملة"},
  "sp.count": {"en": "Count", "ar": "العدد"},
  "sp.quantity": {"en": "Quantity", "ar": "الكمية"},
  "sp.base": {"en": "Base currency policy", "ar": "سياسة العملة الأساسية"},
  "sp.revenue": {"en": "Revenue", "ar": "الإيراد"},
  "sp.category": {"en": "Category", "ar": "الفئة"},
  "sp.paymentReference": {"en": "Settlement reference", "ar": "مرجع التسوية"},
  "sp.expense": {"en": "Expense", "ar": "المصروف"},
  "sp.sale": {"en": "Sale", "ar": "بيع"},
  "sp.purchase": {"en": "Purchase", "ar": "شراء"},
  "sp.label": {"en": "Label", "ar": "التسمية"},
  "sp.reversedOn": {"en": "Reversed on", "ar": "تاريخ العكس"},
  "sp.workflow": {"en": "Workflow detail", "ar": "تفاصيل سير العمل"},
  "sp.notApplicable": {"en": "Not applicable", "ar": "غير منطبق"},
  "sp.title": {"en": "Inventory and specialist accounting", "ar": "المخزون والمحاسبة المتخصصة"},
  "sp.area": {"en": "Accounting area", "ar": "المجال المحاسبي"},
  "sp.report": {"en": "Report or workflow", "ar": "التقرير أو سير العمل"},
  "sp.inventory": {"en": "Inventory accounting", "ar": "محاسبة المخزون"},
  "sp.assets": {"en": "Fixed assets", "ar": "الأصول الثابتة"},
  "sp.expenses": {"en": "Expenses and revenue", "ar": "المصروفات والإيرادات"},
  "sp.tax": {"en": "Taxes and foreign exchange", "ar": "الضرائب والصرف الأجنبي"},
  "sp.valuation": {"en": "Inventory valuation", "ar": "تقييم المخزون"},
  "sp.ledger": {"en": "Inventory ledger", "ar": "دفتر المخزون"},
  "sp.stockEvents": {"en": "Stock and source events", "ar": "أحداث المخزون والمصادر"},
  "sp.register": {"en": "Asset register", "ar": "سجل الأصول"},
  "sp.asset": {"en": "Asset detail", "ar": "تفاصيل الأصل"},
  "sp.categories": {"en": "Asset categories", "ar": "فئات الأصول"},
  "sp.depreciationSchedule": {"en": "Depreciation schedule", "ar": "جدول الإهلاك"},
  "sp.assetEvents": {"en": "Asset history", "ar": "سجل أحداث الأصل"},
  "sp.documents": {"en": "Accounting documents", "ar": "المستندات المحاسبية"},
  "sp.document": {"en": "Accounting document", "ar": "المستند المحاسبي"},
  "sp.documentEvents": {"en": "Document history", "ar": "سجل أحداث المستند"},
  "sp.subledger": {"en": "Posted expense and revenue subledger", "ar": "الدفتر المساعد للمصروفات والإيرادات المرحلة"},
  "sp.classifications": {"en": "Classifications", "ar": "التصنيفات"},
  "sp.recognitionSchedule": {"en": "Recognition schedule", "ar": "جدول الإثبات"},
  "sp.exchangeRates": {"en": "Exchange-rate versions", "ar": "إصدارات أسعار الصرف"},
  "sp.taxCodes": {"en": "Tax codes", "ar": "رموز الضرائب"},
  "sp.taxRates": {"en": "Effective tax rates", "ar": "معدلات الضرائب السارية"},
  "sp.quote": {"en": "Tax and FX quote", "ar": "احتساب الضريبة والصرف"},
  "sp.taxReport": {"en": "Posted tax report", "ar": "تقرير الضرائب المرحلة"},
  "sp.fxReport": {"en": "Foreign exchange report", "ar": "تقرير الصرف الأجنبي"},
  "sp.currency": {"en": "Currency definition", "ar": "تعريف العملة"},
  "sp.currencies": {"en": "Currencies", "ar": "العملات"},
  "sp.taxRate": {"en": "Selected tax rate", "ar": "معدل الضريبة المحدد"},
  "sp.exchangeRate": {"en": "Selected exchange rate", "ar": "سعر الصرف المحدد"},
  "sp.calculation": {"en": "Server calculation", "ar": "الاحتساب من الخادم"},
  "sp.postedCogs": {"en": "Open posted cost of goods sold", "ar": "فتح تكلفة البضاعة المباعة المرحلة"},
  "sp.selectPeriod": {"en": "Select an accounting period above to open the posted COGS ledger.", "ar": "اختر فترة محاسبية أعلاه لفتح دفتر تكلفة البضاعة المباعة المرحلة."},
  "sp.sourceWorkflowScope": {"en": "This page shows inventory workflows for the selected source. Use the next page to review more records.", "ar": "تعرض هذه الصفحة إجراءات المخزون للمصدر المحدد. انتقل إلى الصفحة التالية لمراجعة المزيد من السجلات."},
  "sp.purchaseSource": {"en": "Open posted purchase accounting", "ar": "فتح محاسبة المشتريات المرحلة"},
  "sp.saleSource": {"en": "Open posted sales accounting", "ar": "فتح محاسبة المبيعات المرحلة"},
  "sp.expenseSource": {"en": "Open operational expense", "ar": "فتح المصروف التشغيلي"},
  "sp.originalTaxDocument": {"en": "Open original tax document", "ar": "فتح مستند الضريبة الأصلي"},
  "sp.quoteHelp": {"en": "Select the currency, dated rate versions, an exact amount and tax treatment. The server calculates the quote.", "ar": "اختر العملة وإصدارات الأسعار المؤرخة والمبلغ الدقيق والمعاملة الضريبية. يحتسب الخادم القيمة."},
  "sp.readConflict": {"en": "Accounting setup or source evidence is required for this report. Review configuration and the selected record.", "ar": "يلزم إعداد المحاسبة أو إثبات المصدر لهذا التقرير. راجع الإعدادات والسجل المحدد."},
  "sp.choicesUnavailable": {"en": "Related accounting records are unavailable or access was denied.", "ar": "السجلات المحاسبية المرتبطة غير متاحة أو تم رفض الوصول إليها."},
  "sp.savedRefresh": {"en": "The accounting action was recorded. The operational stock view could not refresh yet.", "ar": "تم تسجيل الإجراء المحاسبي. تعذّر تحديث عرض المخزون التشغيلي بعد."},
  "sp.notAvailable": {"en": "Unavailable for this date", "ar": "غير متاح لهذا التاريخ"},
  "sp.inventoryPolicy": {"en": "Set up recorded-cost inventory accounting", "ar": "إعداد محاسبة المخزون بالتكلفة المسجلة"},
  "sp.opening": {"en": "Prepare reviewed inventory opening", "ar": "إعداد افتتاح مخزون مُراجع"},
  "sp.receipt": {"en": "Prepare purchase inventory receipt", "ar": "إعداد استلام مخزون المشتريات"},
  "sp.issue": {"en": "Prepare sales issue and COGS", "ar": "إعداد صرف مخزون المبيعات وتكلفة البضاعة المباعة"},
  "sp.sales-return": {"en": "Sales inventory return", "ar": "مرتجع مخزون المبيعات"},
  "sp.purchase-return": {"en": "Purchase inventory return", "ar": "مرتجع مخزون المشتريات"},
  "sp.adjustment-in": {"en": "Increase stock by adjustment", "ar": "زيادة المخزون بالتسوية"},
  "sp.adjustment-out": {"en": "Decrease stock by adjustment", "ar": "خفض المخزون بالتسوية"},
  "sp.write-off": {"en": "Inventory write-off", "ar": "شطب المخزون"},
  "sp.value-in": {"en": "Increase recorded inventory value", "ar": "زيادة القيمة المسجلة للمخزون"},
  "sp.value-out": {"en": "Decrease recorded inventory value", "ar": "خفض القيمة المسجلة للمخزون"},
  "sp.createCategory": {"en": "Add an asset category", "ar": "إضافة فئة أصول"},
  "sp.registerAsset": {"en": "Register an asset from a posted purchase", "ar": "تسجيل أصل من عملية شراء مرحلة"},
  "sp.capitalize": {"en": "Prepare capitalization", "ar": "إعداد الرسملة"},
  "sp.depreciation": {"en": "Prepare depreciation", "ar": "إعداد الإهلاك"},
  "sp.transfer": {"en": "Prepare transfer", "ar": "إعداد النقل"},
  "sp.disposal": {"en": "Prepare disposal", "ar": "إعداد الاستبعاد"},
  "sp.classify": {"en": "Add a classification", "ar": "إضافة تصنيف"},
  "sp.paid-expense": {"en": "Register a posted operational expense", "ar": "تسجيل مصروف تشغيلي مرحل"},
  "sp.accrual": {"en": "Register an accrual", "ar": "تسجيل استحقاق"},
  "sp.prepaid": {"en": "Register a prepaid expense", "ar": "تسجيل مصروف مدفوع مقدماً"},
  "sp.deferred": {"en": "Register deferred revenue", "ar": "تسجيل إيراد مؤجل"},
  "sp.recurring": {"en": "Register a recurring expense", "ar": "تسجيل مصروف دوري"},
  "sp.adopt": {"en": "Prepare attribution to existing journal", "ar": "إعداد الإسناد إلى قيد قائم"},
  "sp.allocate": {"en": "Prepare scheduled allocation", "ar": "إعداد توزيع مجدول"},
  "sp.recognize": {"en": "Prepare recognition", "ar": "إعداد الإثبات"},
  "sp.fund": {"en": "Prepare funding", "ar": "إعداد التمويل"},
  "sp.settle": {"en": "Prepare settlement", "ar": "إعداد التسوية"},
  "sp.revalue": {"en": "Prepare FX revaluation", "ar": "إعداد إعادة التقييم بسعر الصرف"},
  "sp.taxPolicy": {"en": "Set up tax and FX accounts", "ar": "إعداد حسابات الضرائب والصرف"},
  "sp.createCurrency": {"en": "Add a currency definition", "ar": "إضافة تعريف عملة"},
  "sp.createExchangeRate": {"en": "Add a dated exchange rate", "ar": "إضافة سعر صرف مؤرخ"},
  "sp.createTaxCode": {"en": "Add a tax code", "ar": "إضافة رمز ضريبي"},
  "sp.createTaxRate": {"en": "Add a tax rate version", "ar": "إضافة إصدار لمعدل ضريبي"},
  "sp.taxExternal": {"en": "Register an external tax document", "ar": "تسجيل مستند ضريبي خارجي"},
  "sp.taxAdopt": {"en": "Link tax to an existing posted source", "ar": "ربط الضريبة بمصدر مرحل قائم"},
  "sp.taxReturnExternal": {"en": "Register a linked external tax return", "ar": "تسجيل رد ضريبي خارجي مرتبط"},
  "sp.taxReturnAdopt": {"en": "Register tax on a posted return", "ar": "تسجيل ضريبة على مرتجع مرحل"},
  "sp.cancelDocument": {"en": "Cancel unrecognized tax document", "ar": "إلغاء مستند ضريبي غير مثبت"},
  "sp.recorded-transaction-cost": {"en": "Recorded transaction cost", "ar": "تكلفة المعاملة المسجلة"},
  "sp.approved-recorded-transaction-cost": {"en": "Approved recorded transaction cost", "ar": "تكلفة المعاملة المسجلة المعتمدة"},
  "sp.current-source-documents-filtered-by-date": {"en": "Current source documents through the selected date", "ar": "مستندات المصدر الحالية حتى التاريخ المحدد"},
  "sp.current-operational-stock": {"en": "Current physical stock", "ar": "المخزون الفعلي الحالي"},
  "sp.not-inferred-for-historical-date": {"en": "Historical physical stock is unavailable", "ar": "المخزون الفعلي التاريخي غير متاح"},
  "sp.no-reviewed-opening": {"en": "No reviewed opening", "ar": "لا يوجد افتتاح مُراجع"},
  "sp.accounting-posting-date": {"en": "Accounting posting date", "ar": "تاريخ الترحيل المحاسبي"},
  "sp.straight-line": {"en": "Straight line", "ar": "القسط الثابت"},
  "sp.reducing-balance": {"en": "Reducing balance", "ar": "الرصيد المتناقص"},
  "sp.monthly-full-month": {"en": "Full-month convention", "ar": "سياسة الشهر الكامل"},
  "sp.restock": {"en": "Return to stock", "ar": "إعادة إلى المخزون"},
  "sp.inclusive": {"en": "Tax included", "ar": "شامل للضريبة"},
  "sp.exclusive": {"en": "Tax excluded", "ar": "غير شامل للضريبة"},
  "sp.standard": {"en": "Standard rate", "ar": "معدل قياسي"},
  "sp.zero": {"en": "Zero-rated", "ar": "خاضع لمعدل صفري"},
  "sp.exempt": {"en": "Exempt", "ar": "معفى"},
  "sp.out-of-scope": {"en": "Outside tax scope", "ar": "خارج نطاق الضريبة"},
  "sp.external": {"en": "External source", "ar": "مصدر خارجي"},
  "sp.external-expense": {"en": "External expense", "ar": "مصروف خارجي"},
  "sp.external-revenue": {"en": "External revenue", "ar": "إيراد خارجي"},
  "sp.external-sale": {"en": "External sale", "ar": "بيع خارجي"},
  "sp.external-purchase": {"en": "External purchase", "ar": "شراء خارجي"},
  "sp.sale-return": {"en": "Sales return", "ar": "مرتجع مبيعات"},
  "sp.expense-return": {"en": "Expense refund", "ar": "رد مصروف"},
  "sp.openingQuantity": {"en": "Opening quantity", "ar": "الكمية الافتتاحية"},
  "sp.movementQuantity": {"en": "Quantity movement", "ar": "حركة الكمية"},
  "sp.closingQuantity": {"en": "Closing quantity", "ar": "الكمية الختامية"},
  "sp.openingValue": {"en": "Opening value", "ar": "القيمة الافتتاحية"},
  "sp.movementValue": {"en": "Movement value", "ar": "قيمة الحركة"},
  "sp.closingValue": {"en": "Closing value", "ar": "القيمة الختامية"},
  "sp.totalValue": {"en": "Total recorded value", "ar": "إجمالي القيمة المسجلة"},
  "sp.generalLedgerValue": {"en": "General ledger value", "ar": "قيمة دفتر الأستاذ العام"},
  "sp.value": {"en": "Recorded value", "ar": "القيمة المسجلة"},
  "sp.physicalQuantity": {"en": "Physical quantity", "ar": "الكمية الفعلية"},
  "sp.physicalQuantityDifference": {"en": "Physical quantity difference", "ar": "فرق الكمية الفعلية"},
  "sp.physicalQuantityBasis": {"en": "Basis of physical stock", "ar": "أساس المخزون الفعلي"},
  "sp.operationalCoverageBasis": {"en": "Basis of operational coverage", "ar": "أساس التغطية التشغيلية"},
  "sp.entryCount": {"en": "Posted entries", "ar": "القيود المرحلة"},
  "sp.unreviewedBatches": {"en": "Batches without a reviewed opening", "ar": "الدفعات دون افتتاح مُراجع"},
  "sp.pendingSources": {"en": "Sources pending accounting attribution", "ar": "المصادر بانتظار الإسناد المحاسبي"},
  "sp.acquisitionReclassifications": {"en": "Acquisition reclassifications", "ar": "إعادة تصنيف تكاليف الاقتناء"},
  "sp.batches": {"en": "Inventory batches", "ar": "دفعات المخزون"},
  "sp.entries": {"en": "Posted ledger entries", "ar": "بنود الدفتر المرحلة"},
  "sp.sourceEvents": {"en": "Source history", "ar": "سجل المصادر"},
  "sp.product": {"en": "Batch identity", "ar": "بيانات الدفعة"},
  "sp.productSnapshot": {"en": "Recorded batch evidence", "ar": "بيانات الدفعة المسجلة"},
  "sp.accounts": {"en": "General ledger accounts", "ar": "حسابات دفتر الأستاذ العام"},
  "sp.cost": {"en": "Cost", "ar": "التكلفة"},
  "sp.residualValue": {"en": "Residual value", "ar": "القيمة المتبقية"},
  "sp.accumulatedDepreciation": {"en": "Accumulated depreciation", "ar": "مجمع الإهلاك"},
  "sp.carryingValue": {"en": "Carrying value", "ar": "القيمة الدفترية"},
  "sp.assetBalance": {"en": "Asset balance", "ar": "رصيد الأصل"},
  "sp.glBalance": {"en": "General ledger balance", "ar": "رصيد دفتر الأستاذ العام"},
  "sp.subledgerBalance": {"en": "Subledger balance", "ar": "رصيد الدفتر المساعد"},
  "sp.recognized": {"en": "Recognized", "ar": "المثبت"},
  "sp.funded": {"en": "Funded", "ar": "الممول"},
  "sp.settled": {"en": "Settled", "ar": "المسوّى"},
  "sp.accruedBalance": {"en": "Accrued balance", "ar": "رصيد الاستحقاق"},
  "sp.deferralBalance": {"en": "Deferred balance", "ar": "الرصيد المؤجل"},
  "sp.unrecognized": {"en": "Unrecognized", "ar": "غير المثبت"},
  "sp.totalsByKind": {"en": "Totals by document kind", "ar": "الإجماليات حسب نوع المستند"},
  "sp.foreignAmount": {"en": "Amount in original currency", "ar": "المبلغ بالعملة الأصلية"},
  "sp.foreignGross": {"en": "Gross in original currency", "ar": "الإجمالي بالعملة الأصلية"},
  "sp.foreignNet": {"en": "Net in original currency", "ar": "الصافي بالعملة الأصلية"},
  "sp.foreignTax": {"en": "Tax in original currency", "ar": "الضريبة بالعملة الأصلية"},
  "sp.foreignOutstanding": {"en": "Outstanding in original currency", "ar": "المستحق بالعملة الأصلية"},
  "sp.baseGross": {"en": "Gross in LYD", "ar": "الإجمالي بالدينار الليبي"},
  "sp.baseNet": {"en": "Net in LYD", "ar": "الصافي بالدينار الليبي"},
  "sp.baseTax": {"en": "Tax in LYD", "ar": "الضريبة بالدينار الليبي"},
  "sp.baseCurrency": {"en": "Base currency", "ar": "العملة الأساسية"},
  "sp.basePrecision": {"en": "Base currency precision", "ar": "دقة العملة الأساسية"},
  "sp.recoverableTax": {"en": "Recoverable tax", "ar": "الضريبة القابلة للاسترداد"},
  "sp.nonrecoverableTax": {"en": "Nonrecoverable tax", "ar": "الضريبة غير القابلة للاسترداد"},
  "sp.outputTax": {"en": "Output tax", "ar": "ضريبة المخرجات"},
  "sp.recoverableInputTax": {"en": "Recoverable input tax", "ar": "ضريبة المدخلات القابلة للاسترداد"},
  "sp.nonrecoverableInputTax": {"en": "Nonrecoverable input tax", "ar": "ضريبة المدخلات غير القابلة للاسترداد"},
  "sp.netTaxLiability": {"en": "Net tax liability", "ar": "صافي الالتزام الضريبي"},
  "sp.realizedFX": {"en": "Realized FX", "ar": "فروق الصرف المحققة"},
  "sp.unrealizedFX": {"en": "Unrealized FX", "ar": "فروق الصرف غير المحققة"},
  "sp.roundingResidual": {"en": "Rounding residual", "ar": "متبقي التقريب"},
  "sp.carryingDelta": {"en": "Change in carrying value", "ar": "التغير في القيمة الدفترية"},
  "sp.fxGain": {"en": "FX gain or loss", "ar": "ربح أو خسارة الصرف"},
  "sp.cashBase": {"en": "Cash movement in LYD", "ar": "الحركة النقدية بالدينار الليبي"},
  "sp.pendingReturns": {"en": "Returns awaiting tax attribution", "ar": "المرتجعات بانتظار الإسناد الضريبي"},
  "sp.taxMode": {"en": "Inclusive or exclusive tax", "ar": "الضريبة الشاملة أو غير الشاملة"},
  "sp.ratePpm": {"en": "Tax rate in parts per million", "ar": "معدل الضريبة بالأجزاء في المليون"},
  "sp.recoverablePpm": {"en": "Recoverable share in parts per million", "ar": "الحصة القابلة للاسترداد بالأجزاء في المليون"},
  "sp.rate": {"en": "Exchange rate", "ar": "سعر الصرف"},
  "sp.precision": {"en": "Decimal precision", "ar": "الدقة العشرية"},
  "sp.effectiveDate": {"en": "Effective date", "ar": "تاريخ السريان"},
  "sp.inServiceDate": {"en": "In-service date", "ar": "تاريخ بدء الاستخدام"},
  "sp.evidence": {"en": "Source evidence", "ar": "إثبات المصدر"},
  "sp.evidenceReason": {"en": "Recorded cost and source review", "ar": "مراجعة التكلفة المسجلة والمصدر"},
  "sp.expiryReviewReason": {"en": "Expiry review reason", "ar": "سبب مراجعة الصلاحية"},
  "sp.location": {"en": "Location", "ar": "الموقع"},
  "sp.custodianReference": {"en": "Custodian reference", "ar": "مرجع أمين الأصل"},
  "sp.usefulLifeMonths": {"en": "Useful life in months", "ar": "العمر الإنتاجي بالأشهر"},
  "sp.annualRateBps": {"en": "Annual rate in basis points", "ar": "المعدل السنوي بنقاط الأساس"},
  "sp.convention": {"en": "Depreciation convention", "ar": "سياسة احتساب الإهلاك"},
  "sp.proceeds": {"en": "Disposal proceeds", "ar": "متحصلات الاستبعاد"},
  "sp.disposition": {"en": "Return disposition", "ar": "معالجة المرتجع"},
  "sp.approvedSourceId": {"en": "Posted source or workflow ID", "ar": "معرّف المصدر أو الإجراء المرحل"},
  "sp.purchaseWorkflowId": {"en": "Posted purchase workflow ID", "ar": "معرّف إجراء الشراء المرحل"},
  "sp.noteWorkflowId": {"en": "Posted financial note workflow ID", "ar": "معرّف إجراء الإشعار المالي المرحل"},
  "sp.journalId": {"en": "Existing posted journal ID", "ar": "معرّف القيد المرحل القائم"},
  "sp.saleId": {"en": "Sales invoice", "ar": "فاتورة المبيعات"},
  "sp.purchaseId": {"en": "Purchase record", "ar": "سجل المشتريات"},
  "sp.medicineId": {"en": "Medicine and batch", "ar": "الدواء والدفعة"},
  "sp.expenseId": {"en": "Operational expense", "ar": "المصروف التشغيلي"},
  "sp.classificationId": {"en": "Classification", "ar": "التصنيف"},
  "sp.categoryId": {"en": "Asset category", "ar": "فئة الأصل"},
  "sp.assetId": {"en": "Asset ID", "ar": "معرّف الأصل"},
  "sp.documentId": {"en": "Document ID", "ar": "معرّف المستند"},
  "sp.exchangeRateId": {"en": "Historical exchange-rate version ID", "ar": "معرّف إصدار سعر الصرف التاريخي"},
  "sp.taxRateId": {"en": "Effective tax-rate version ID", "ar": "معرّف إصدار معدل الضريبة الساري"},
  "sp.taxCodeId": {"en": "Tax code ID", "ar": "معرّف الرمز الضريبي"},
  "sp.periodId": {"en": "Accounting period ID", "ar": "معرّف الفترة المحاسبية"},
  "sp.periodIds": {"en": "Recurring period IDs", "ar": "معرّفات الفترات الدورية"},
  "sp.periodAmount": {"en": "Amount per period", "ar": "مبلغ كل فترة"},
  "sp.allocations": {"en": "Allocation schedule", "ar": "جدول التوزيع"},
  "sp.returns": {"en": "Original movement allocations", "ar": "توزيعات الحركات الأصلية"},
  "sp.periodIdsHelp": {"en": "Enter one accounting period ID per line, in chronological order.", "ar": "أدخل معرّف فترة محاسبية واحداً في كل سطر وبالترتيب الزمني."},
  "sp.allocationsHelp": {"en": "Enter a period ID and an exact amount per line, separated by a space and ordered by period.", "ar": "أدخل معرّف الفترة والمبلغ الدقيق في كل سطر وافصل بينهما بمسافة ورتب حسب الفترة."},
  "sp.returnsHelp": {"en": "Enter an original movement ID and a whole quantity per line, separated by a space.", "ar": "أدخل معرّف الحركة الأصلية والكمية الصحيحة في كل سطر وافصل بينهما بمسافة."},
  "sp.periodIdsList": {"en": "IDs from the selected fiscal-year page", "ar": "معرّفات صفحة السنة المالية المحددة"},
  "sp.expenseSourceKind": {"en": "Classification kind", "ar": "نوع التصنيف"},
  "sp.number": {"en": "Schedule installment number", "ar": "رقم الدفعة في الجدول"},
  "sp.nextNumber": {"en": "Next schedule installment", "ar": "الدفعة التالية في الجدول"},
  "sp.capitalized": {"en": "Capitalized", "ar": "مرسمل"},
  "sp.disposed": {"en": "Disposed", "ar": "مستبعد"},
  "sp.voidedAt": {"en": "Canceled at", "ar": "وقت الإلغاء"},
  "sp.archived": {"en": "Archived source", "ar": "مصدر مؤرشف"},
  "sp.reversed": {"en": "Reversed", "ar": "معكوس"},
  "sp.lockVersion": {"en": "Document version", "ar": "إصدار المستند"},
  "sp.reversalDate": {"en": "Reversal date", "ar": "تاريخ العكس"},
  "sp.returnedMovementId": {"en": "Returned movement ID", "ar": "معرّف الحركة المرتجعة"},
  "sp.originalMovementId": {"en": "Original movement ID", "ar": "معرّف الحركة الأصلية"},
  "sp.originalId": {"en": "Original document ID", "ar": "معرّف المستند الأصلي"},
  "sp.at": {"en": "Event time", "ar": "وقت الحدث"},
  "sp.actorName": {"en": "Performed by", "ar": "نُفّذ بواسطة"},
  "sp.createdByName": {"en": "Prepared by", "ar": "أعدّه"},
  "sp.updatedByName": {"en": "Last updated by", "ar": "آخر تحديث بواسطة"},
  "sp.approvedByName": {"en": "Approved by", "ar": "اعتمده"},
  "sp.postedByName": {"en": "Posted by", "ar": "رحّله"},
  "sp.reversedByName": {"en": "Reversed by", "ar": "عكسه"},
  "sp.approvalReason": {"en": "Approval reason", "ar": "سبب الاعتماد"},
  "sp.approvedAt": {"en": "Approval date", "ar": "تاريخ الاعتماد"},
  "sp.costAccountId": {"en": "Asset cost account", "ar": "حساب تكلفة الأصل"},
  "sp.accumulatedAccountId": {"en": "Accumulated depreciation account", "ar": "حساب مجمع الإهلاك"},
  "sp.expenseAccountId": {"en": "Depreciation expense account", "ar": "حساب مصروف الإهلاك"},
  "sp.gainAccountId": {"en": "Gain account", "ar": "حساب الأرباح"},
  "sp.lossAccountId": {"en": "Loss account", "ar": "حساب الخسائر"},
  "sp.inventoryAccountId": {"en": "Inventory control account", "ar": "حساب مراقبة المخزون"},
  "sp.cogsAccountId": {"en": "Cost of goods sold account", "ar": "حساب تكلفة البضاعة المباعة"},
  "sp.writeoffAccountId": {"en": "Inventory write-off account", "ar": "حساب شطب المخزون"},
  "sp.adjustmentAccountId": {"en": "Inventory adjustment account", "ar": "حساب تسوية المخزون"},
  "sp.varianceAccountId": {"en": "Inventory variance account", "ar": "حساب فروق المخزون"},
  "sp.openingAccountId": {"en": "Inventory opening account", "ar": "حساب افتتاح المخزون"},
  "sp.recognitionAccountId": {"en": "Recognition account", "ar": "حساب الإثبات"},
  "sp.accruedAccountId": {"en": "Accrual account", "ar": "حساب الاستحقاق"},
  "sp.deferralAccountId": {"en": "Deferral account", "ar": "حساب التأجيل"},
  "sp.outputAccountId": {"en": "Output tax account", "ar": "حساب ضريبة المخرجات"},
  "sp.inputAccountId": {"en": "Input tax account", "ar": "حساب ضريبة المدخلات"},
  "sp.resultAccountId": {"en": "Revenue or expense account", "ar": "حساب الإيراد أو المصروف"},
  "sp.proceedsAccountId": {"en": "Disposal proceeds clearing account", "ar": "حساب تسوية متحصلات الاستبعاد"},
  "sp.jurisdiction": {"en": "Tax jurisdiction", "ar": "الاختصاص الضريبي"},
  "sp.partyReference": {"en": "Counterparty reference", "ar": "مرجع الطرف المقابل"},
  "sp.sourceDate": {"en": "Source date", "ar": "تاريخ المصدر"},
  "sp.sourceReference": {"en": "Source reference", "ar": "مرجع المصدر"},
  "sp.sourceJournal": {"en": "Original source journal", "ar": "قيد المصدر الأصلي"},
  "sp.adoptedJournal": {"en": "Attributed posted journal", "ar": "القيد المرحل المُسند"},
  "sp.purchaseWorkflow": {"en": "Linked purchase workflow", "ar": "إجراء الشراء المرتبط"},
  "sp.openingEvidence": {"en": "Opening evidence", "ar": "إثبات الافتتاح"},
  "sp.activeWorkflows": {"en": "Effective posted workflows", "ar": "الإجراءات المرحلة السارية"},
  "sp.schedule": {"en": "Schedule", "ar": "الجدول"},
  "sp.state": {"en": "Accounting state", "ar": "الحالة المحاسبية"},
  "sp.rows": {"en": "Report rows", "ar": "صفوف التقرير"},
  "sp.components": {"en": "Posting components", "ar": "مكونات الترحيل"},
  "sp.treatment": {"en": "Tax treatment", "ar": "المعاملة الضريبية"},
  "sp.signed": {"en": "Signed amount", "ar": "المبلغ بإشارته"},
  "sp.expected": {"en": "Expected balance", "ar": "الرصيد المتوقع"},
  "sp.generalLedger": {"en": "General ledger", "ar": "دفتر الأستاذ العام"},
  "sp.stock": {"en": "Operational stock", "ar": "المخزون التشغيلي"},
  "sp.sku": {"en": "Item code", "ar": "رمز الصنف"},
  "sp.batch": {"en": "Batch", "ar": "الدفعة"},
  "sp.expiry": {"en": "Expiry date", "ar": "تاريخ انتهاء الصلاحية"},
  "Inventory and specialist accounting": {"en": "Inventory and specialist accounting", "ar": "المخزون والمحاسبة المتخصصة"},
  "Back to inventory and specialist accounting": {"en": "Back to inventory and specialist accounting", "ar": "العودة إلى المخزون والمحاسبة المتخصصة"},
  "Posted inventory ledger": {"en": "Posted inventory ledger", "ar": "دفتر المخزون المرحل"},
  "Posted expense accounting": {"en": "Posted expense accounting", "ar": "محاسبة المصروفات المرحلة"},
  "Back to inventory and specialist reports": {"en": "Back to inventory and specialist reports", "ar": "العودة إلى تقارير المخزون والمحاسبة المتخصصة"},
  "sl.inventorySource": {"en": "Inventory movements for this source", "ar": "حركات المخزون لهذا المصدر"},
  "sl.taxEvidence": {"en": "Open tax accounting evidence", "ar": "فتح إثبات المحاسبة الضريبية"},
  "sl.current-operational-invoice": {"en": "Current operational invoice", "ar": "الفاتورة التشغيلية الحالية"},
  "sl.archived-operational-snapshot": {"en": "Archived operational snapshot", "ar": "النسخة التشغيلية المؤرشفة"},
  "sl.immutable-accounting-reference": {"en": "Immutable accounting reference", "ar": "مرجع محاسبي ثابت"},
  "sl.approved-posted-purchase-accounting": {"en": "Approved posted purchase accounting", "ar": "محاسبة المشتريات المعتمدة والمرحّلة"},
  "sl.approved-posted-sales-accounting": {"en": "Approved posted sales accounting", "ar": "محاسبة المبيعات المعتمدة والمرحّلة"},
  "sl.committed-cash-bank-journal-lines": {"en": "Posted cash and bank journal lines", "ar": "بنود قيود النقدية والمصارف المرحّلة"},
  "sl.nextSettlements": {
    "en": "Load more settlement workflows",
    "ar": "عرض المزيد من إجراءات التسوية"
  },
  "sl.operationalBridge": {
    "en": "Operational reconciliation bridge",
    "ar": "جسر المطابقة مع العمليات التشغيلية"
  },
  "sl.postedArBalance": {
    "en": "Posted receivables balance",
    "ar": "رصيد الذمم المدينة المُرحّل"
  },
  "sl.postedApBalance": {
    "en": "Posted payables balance",
    "ar": "رصيد الذمم الدائنة المُرحّل"
  },
  "sl.fullyReconciled": {
    "en": "Full scope reconciled",
    "ar": "النطاق الكامل مطابق"
  },
  "sl.independentArMovement": {
    "en": "Independent receivables movement",
    "ar": "حركة الذمم المدينة المستقلة"
  },
  "sl.independentApMovement": {
    "en": "Independent payables movement",
    "ar": "حركة الذمم الدائنة المستقلة"
  },
  "sl.netPurchaseReference": {
    "en": "Net purchases reference",
    "ar": "صافي المشتريات المرجعي"
  },
  "sl.taxAdjustedNetPurchaseReference": {
    "en": "Tax-adjusted net purchases",
    "ar": "صافي المشتريات المعدل ضريبيًا"
  },
  "sl.documentId": {
    "en": "Document reference",
    "ar": "مرجع المستند"
  },
  "sl.invoiceSourceId": {
    "en": "Invoice source reference",
    "ar": "مرجع مصدر الفاتورة"
  },
  "sl.invoiceAmount": {
    "en": "Invoice amount",
    "ar": "مبلغ الفاتورة"
  },
  "sl.paidAmount": {
    "en": "Paid amount",
    "ar": "المبلغ المدفوع"
  },
  "sl.netAmount": {
    "en": "Net amount",
    "ar": "صافي المبلغ"
  },
  "sl.coverage": {
    "en": "Coverage",
    "ar": "التغطية"
  },
  "sl.classification": {
    "en": "Classification",
    "ar": "التصنيف"
  },
  "sl.title": {
    "en": "Posted subledgers",
    "ar": "دفاتر المحاسبة المُرحّلة"
  },
  "sl.postedOnly": {
    "en": "Posted amounts and source evidence are shown separately from operational balances.",
    "ar": "تُعرض المبالغ المُرحّلة وأدلة المصدر بصورة منفصلة عن الأرصدة التشغيلية."
  },
  "sl.area": {
    "en": "Accounting area",
    "ar": "المجال المحاسبي"
  },
  "sl.report": {
    "en": "Report or workflow",
    "ar": "التقرير أو سير العمل"
  },
  "sl.subject": {
    "en": "Account, party or source",
    "ar": "الحساب أو الطرف أو المصدر"
  },
  "sl.select": {
    "en": "Select a record",
    "ar": "اختر سجلًا"
  },
  "sl.ar": {
    "en": "Accounts receivable",
    "ar": "الذمم المدينة"
  },
  "sl.ap": {
    "en": "Accounts payable",
    "ar": "الذمم الدائنة"
  },
  "sl.cash": {
    "en": "Cash and banking",
    "ar": "النقدية والمصارف"
  },
  "sl.sale": {
    "en": "Sales accounting",
    "ar": "محاسبة المبيعات"
  },
  "sl.purchase": {
    "en": "Purchase accounting",
    "ar": "محاسبة المشتريات"
  },
  "sl.aging": {
    "en": "Aging",
    "ar": "أعمار الذمم"
  },
  "sl.statement": {
    "en": "Posted statement",
    "ar": "كشف الحساب المُرحّل"
  },
  "sl.reconciliation": {
    "en": "Reconciliation",
    "ar": "المطابقة"
  },
  "sl.legacy": {
    "en": "Legacy coverage",
    "ar": "تغطية العمليات السابقة"
  },
  "sl.configuration": {
    "en": "Configuration",
    "ar": "الإعدادات"
  },
  "sl.workflows": {
    "en": "Workflow queue",
    "ar": "قائمة سير العمل"
  },
  "sl.workflow": {
    "en": "Workflow",
    "ar": "سير العمل"
  },
  "sl.mappings": {
    "en": "Cash and bank mappings",
    "ar": "ربط حسابات النقدية والمصارف"
  },
  "sl.ledger": {
    "en": "Posted cashbook",
    "ar": "دفتر النقدية المُرحّل"
  },
  "sl.unreconciled": {
    "en": "Unreconciled entries",
    "ar": "قيود غير مطابقة"
  },
  "sl.movements": {
    "en": "Cash movements",
    "ar": "الحركات النقدية"
  },
  "sl.movement": {
    "en": "Cash movement",
    "ar": "حركة نقدية"
  },
  "sl.reconciliations": {
    "en": "Bank reconciliations",
    "ar": "المطابقات المصرفية"
  },
  "sl.bankDetail": {
    "en": "Bank reconciliation",
    "ar": "المطابقة المصرفية"
  },
  "sl.invoice": {
    "en": "Invoice accounting",
    "ar": "محاسبة الفاتورة"
  },
  "sl.source": {
    "en": "Source evidence",
    "ar": "أدلة المصدر"
  },
  "sl.from": {
    "en": "From",
    "ar": "من"
  },
  "sl.to": {
    "en": "To",
    "ar": "إلى"
  },
  "sl.asOf": {
    "en": "As of",
    "ar": "حتى تاريخ"
  },
  "sl.load": {
    "en": "Load report",
    "ar": "عرض التقرير"
  },
  "sl.back": {
    "en": "Back to list",
    "ar": "العودة إلى القائمة"
  },
  "sl.next": {
    "en": "Next page",
    "ar": "الصفحة التالية"
  },
  "sl.detail": {
    "en": "View details",
    "ar": "عرض التفاصيل"
  },
  "sl.journal": {
    "en": "View journal",
    "ar": "عرض القيد"
  },
  "sl.discountJournal": {
    "en": "Discount journal",
    "ar": "قيد الخصم"
  },
  "sl.reversalJournal": {
    "en": "Reversal journal",
    "ar": "القيد العكسي"
  },
  "sl.operational": {
    "en": "Open operational view",
    "ar": "فتح العرض التشغيلي"
  },
  "sl.filter": {
    "en": "Filters",
    "ar": "عوامل التصفية"
  },
  "sl.filtersRequired": {
    "en": "Choose the required record and valid dates, then load the report.",
    "ar": "اختر السجل المطلوب وتواريخ صحيحة ثم اعرض التقرير."
  },
  "sl.loading": {
    "en": "Loading posted accounting…",
    "ar": "جارٍ تحميل المحاسبة المُرحّلة…"
  },
  "sl.loadError": {
    "en": "This accounting report could not be loaded.",
    "ar": "تعذر تحميل هذا التقرير المحاسبي."
  },
  "sl.denied": {
    "en": "Your current permissions do not allow this accounting operation.",
    "ar": "أذوناتك الحالية لا تسمح بهذه العملية المحاسبية."
  },
  "sl.unavailable": {
    "en": "Posted accounting requires an available PostgreSQL service.",
    "ar": "تتطلب المحاسبة المُرحّلة توفر خدمة PostgreSQL."
  },
  "sl.missing": {
    "en": "This record is no longer available.",
    "ar": "لم يعد هذا السجل متاحًا."
  },
  "sl.conflict": {
    "en": "The record or its source changed, or an accounting rule rejected the action. Review the refreshed evidence.",
    "ar": "تغيّر السجل أو مصدره، أو رفضت قاعدة محاسبية الإجراء. راجع الأدلة المحدّثة."
  },
  "sl.invalid": {
    "en": "Check the required selections, dates, references and exact amounts.",
    "ar": "تحقق من الخيارات المطلوبة والتواريخ والمراجع والمبالغ الدقيقة."
  },
  "sl.saving": {
    "en": "Submitting accounting action…",
    "ar": "جارٍ إرسال الإجراء المحاسبي…"
  },
  "sl.saved": {
    "en": "The accounting action was recorded.",
    "ar": "تم تسجيل الإجراء المحاسبي."
  },
  "sl.retryExact": {
    "en": "The result could not be confirmed. Keep these values to retry the exact request safely.",
    "ar": "تعذر تأكيد النتيجة. أبقِ القيم كما هي لإعادة محاولة الطلب نفسه بأمان."
  },
  "sl.empty": {
    "en": "No records returned.",
    "ar": "لم تُرجع الخدمة أي سجلات."
  },
  "sl.yes": {
    "en": "Yes",
    "ar": "نعم"
  },
  "sl.no": {
    "en": "No",
    "ar": "لا"
  },
  "sl.configure": {
    "en": "Configure accounting mapping",
    "ar": "إعداد الربط المحاسبي"
  },
  "sl.adjust": {
    "en": "Prepare adjustment or note",
    "ar": "إعداد تسوية أو إشعار"
  },
  "sl.allocate": {
    "en": "Allocate posted credit",
    "ar": "تخصيص الرصيد المُرحّل"
  },
  "sl.adopt": {
    "en": "Link existing posted journal",
    "ar": "ربط قيد مُرحّل موجود"
  },
  "sl.documentReverse": {
    "en": "Reverse posted document",
    "ar": "عكس المستند المُرحّل"
  },
  "sl.map": {
    "en": "Add cash or bank mapping",
    "ar": "إضافة ربط نقدي أو مصرفي"
  },
  "sl.movementReverse": {
    "en": "Reverse cash movement",
    "ar": "عكس الحركة النقدية"
  },
  "sl.reconcile": {
    "en": "Prepare bank reconciliation",
    "ar": "إعداد مطابقة مصرفية"
  },
  "sl.match": {
    "en": "Match statement and journal lines",
    "ar": "مطابقة سطر الكشف مع سطر القيد"
  },
  "sl.complete": {
    "en": "Complete reconciliation",
    "ar": "إتمام المطابقة"
  },
  "sl.voidReconciliation": {
    "en": "Void reconciliation",
    "ar": "إلغاء المطابقة"
  },
  "sl.recognize": {
    "en": "Prepare invoice recognition or correction",
    "ar": "إعداد إثبات الفاتورة أو تصحيحها"
  },
  "sl.payment": {
    "en": "Prepare linked settlement",
    "ar": "إعداد تسوية مرتبطة"
  },
  "sl.receipt": {
    "en": "Prepare customer receipt",
    "ar": "إعداد قبض من عميل"
  },
  "sl.supplierPayment": {
    "en": "Prepare supplier payment",
    "ar": "إعداد سداد لمورد"
  },
  "sl.approve": {
    "en": "Approve",
    "ar": "اعتماد"
  },
  "sl.post": {
    "en": "Post",
    "ar": "ترحيل"
  },
  "sl.void": {
    "en": "Void",
    "ar": "إلغاء"
  },
  "sl.reverse": {
    "en": "Reverse",
    "ar": "عكس"
  },
  "sl.settlements": {
    "en": "Settlement workflows",
    "ar": "إجراءات التسوية"
  },
  "sl.confirm": {
    "en": "Confirm action",
    "ar": "تأكيد الإجراء"
  },
  "sl.cancel": {
    "en": "Cancel",
    "ar": "إلغاء"
  },
  "sl.financialConsequence": {
    "en": "Review the exact amounts and records before continuing. This action can post a journal, record a reversal, or finalize a reconciliation according to the selected workflow.",
    "ar": "راجع المبالغ والسجلات الدقيقة قبل المتابعة. قد يرحّل هذا الإجراء قيدًا أو يسجل عكسًا أو يتم المطابقة حسب سير العمل المحدد."
  },
  "sl.confirmationConsequence": {
    "en": "Review the selected records before confirming this accounting action.",
    "ar": "راجع السجلات المحددة قبل تأكيد هذا الإجراء المحاسبي."
  },
  "sl.code": {
    "en": "Code",
    "ar": "الرمز"
  },
  "sl.name": {
    "en": "Name",
    "ar": "الاسم"
  },
  "sl.accountName": {
    "en": "Account name",
    "ar": "اسم الحساب"
  },
  "sl.accountType": {
    "en": "Account type",
    "ar": "نوع الحساب"
  },
  "sl.invoiceNumber": {
    "en": "Invoice number",
    "ar": "رقم الفاتورة"
  },
  "sl.supplierInvoiceCode": {
    "en": "Supplier invoice code",
    "ar": "رمز فاتورة المورد"
  },
  "sl.description": {
    "en": "Description",
    "ar": "الوصف"
  },
  "sl.kind": {
    "en": "Document type",
    "ar": "نوع المستند"
  },
  "sl.mode": {
    "en": "Settlement mode",
    "ar": "طريقة التسوية"
  },
  "sl.status": {
    "en": "Status",
    "ar": "الحالة"
  },
  "sl.state": {
    "en": "State",
    "ar": "الحالة"
  },
  "sl.date": {
    "en": "Date",
    "ar": "التاريخ"
  },
  "sl.postingDate": {
    "en": "Posting date",
    "ar": "تاريخ الترحيل"
  },
  "sl.recognitionDate": {
    "en": "Recognition date",
    "ar": "تاريخ الإثبات"
  },
  "sl.dueDate": {
    "en": "Due date",
    "ar": "تاريخ الاستحقاق"
  },
  "sl.startDate": {
    "en": "Start date",
    "ar": "تاريخ البداية"
  },
  "sl.endDate": {
    "en": "End date",
    "ar": "تاريخ النهاية"
  },
  "sl.at": {
    "en": "Recorded at",
    "ar": "وقت التسجيل"
  },
  "sl.sourceType": {
    "en": "Source type",
    "ar": "نوع المصدر"
  },
  "sl.sourceId": {
    "en": "Source reference",
    "ar": "مرجع المصدر"
  },
  "sl.reference": {
    "en": "Reference",
    "ar": "المرجع"
  },
  "sl.externalId": {
    "en": "Statement line identifier",
    "ar": "معرّف سطر الكشف"
  },
  "sl.customerName": {
    "en": "Customer",
    "ar": "العميل"
  },
  "sl.supplierName": {
    "en": "Supplier",
    "ar": "المورد"
  },
  "sl.customerId": {
    "en": "Customer",
    "ar": "العميل"
  },
  "sl.supplierId": {
    "en": "Supplier",
    "ar": "المورد"
  },
  "sl.accountId": {
    "en": "Control account",
    "ar": "حساب الرقابة"
  },
  "sl.bankAccountId": {
    "en": "Operational bank account",
    "ar": "الحساب المصرفي التشغيلي"
  },
  "sl.ledgerAccountId": {
    "en": "Ledger account",
    "ar": "حساب الأستاذ"
  },
  "sl.mappingId": {
    "en": "Cash or bank mapping",
    "ar": "الربط النقدي أو المصرفي"
  },
  "sl.destinationMappingId": {
    "en": "Destination mapping",
    "ar": "ربط الحساب المستفيد"
  },
  "sl.counterAccountId": {
    "en": "Counter account",
    "ar": "الحساب المقابل"
  },
  "sl.revenueAccountId": {
    "en": "Revenue account",
    "ar": "حساب الإيرادات"
  },
  "sl.discountAccountId": {
    "en": "Discount account",
    "ar": "حساب الخصومات"
  },
  "sl.returnsAccountId": {
    "en": "Returns account",
    "ar": "حساب المرتجعات"
  },
  "sl.receivableAccountId": {
    "en": "Receivables control",
    "ar": "رقابة الذمم المدينة"
  },
  "sl.acquisitionAccountId": {
    "en": "Acquisition account",
    "ar": "حساب الاقتناء"
  },
  "sl.payableAccountId": {
    "en": "Payables control",
    "ar": "رقابة الذمم الدائنة"
  },
  "sl.acquisitionTreatment": {
    "en": "Acquisition treatment",
    "ar": "المعالجة المحاسبية للاقتناء"
  },
  "sl.journalId": {
    "en": "Posted journal reference",
    "ar": "مرجع القيد المُرحّل"
  },
  "sl.journalNumber": {
    "en": "Journal number",
    "ar": "رقم القيد"
  },
  "sl.amount": {
    "en": "Amount",
    "ar": "المبلغ"
  },
  "sl.grossAmount": {
    "en": "Gross amount",
    "ar": "المبلغ الإجمالي"
  },
  "sl.discountAmount": {
    "en": "Discount amount",
    "ar": "مبلغ الخصم"
  },
  "sl.debit": {
    "en": "Debit",
    "ar": "مدين"
  },
  "sl.credit": {
    "en": "Credit",
    "ar": "دائن"
  },
  "sl.expectedDebit": {
    "en": "Expected debit",
    "ar": "المدين المتوقع"
  },
  "sl.expectedCredit": {
    "en": "Expected credit",
    "ar": "الدائن المتوقع"
  },
  "sl.ledgerDebit": {
    "en": "Ledger debit",
    "ar": "مدين الأستاذ"
  },
  "sl.ledgerCredit": {
    "en": "Ledger credit",
    "ar": "دائن الأستاذ"
  },
  "sl.debitDifference": {
    "en": "Debit difference",
    "ar": "فرق المدين"
  },
  "sl.creditDifference": {
    "en": "Credit difference",
    "ar": "فرق الدائن"
  },
  "sl.balance": {
    "en": "Balance",
    "ar": "الرصيد"
  },
  "sl.openingBalance": {
    "en": "Opening balance",
    "ar": "الرصيد الافتتاحي"
  },
  "sl.closingBalance": {
    "en": "Closing balance",
    "ar": "الرصيد الختامي"
  },
  "sl.runningBalance": {
    "en": "Running balance",
    "ar": "الرصيد المتحرك"
  },
  "sl.allocated": {
    "en": "Allocated",
    "ar": "المبلغ المخصص"
  },
  "sl.outstanding": {
    "en": "Outstanding",
    "ar": "المبلغ المتبقي"
  },
  "sl.settlement": {
    "en": "Settlement status",
    "ar": "حالة التسوية"
  },
  "sl.allocationStatus": {
    "en": "Allocation status",
    "ar": "حالة التخصيص"
  },
  "sl.bucket": {
    "en": "Aging bucket",
    "ar": "شريحة الاستحقاق"
  },
  "sl.daysOverdue": {
    "en": "Overdue days",
    "ar": "أيام التأخير"
  },
  "sl.reversedOn": {
    "en": "Reversed on",
    "ar": "تاريخ العكس"
  },
  "sl.allowNegative": {
    "en": "Allow a negative balance",
    "ar": "السماح برصيد سالب"
  },
  "sl.revision": {
    "en": "Revision",
    "ar": "المراجعة"
  },
  "sl.actorName": {
    "en": "Recorded by",
    "ar": "سجّله"
  },
  "sl.action": {
    "en": "Action",
    "ar": "الإجراء"
  },
  "sl.reason": {
    "en": "Reason",
    "ar": "السبب"
  },
  "sl.approvalReason": {
    "en": "Approval reason",
    "ar": "سبب الاعتماد"
  },
  "sl.completionReason": {
    "en": "Completion reason",
    "ar": "سبب الإتمام"
  },
  "sl.voidReason": {
    "en": "Void reason",
    "ar": "سبب الإلغاء"
  },
  "sl.statementReference": {
    "en": "Bank statement reference",
    "ar": "مرجع كشف المصرف"
  },
  "sl.creditId": {
    "en": "Credit document",
    "ar": "المستند الدائن"
  },
  "sl.creditDocumentId": {
    "en": "Available credit document",
    "ar": "المستند الدائن المتاح"
  },
  "sl.debitId": {
    "en": "Debit document",
    "ar": "المستند المدين"
  },
  "sl.paymentId": {
    "en": "Payment document",
    "ar": "مستند السداد"
  },
  "sl.paymentDocumentId": {
    "en": "Available payment or debit",
    "ar": "السداد أو المدين المتاح"
  },
  "sl.invoiceId": {
    "en": "Open invoice or adjustment",
    "ar": "فاتورة أو تسوية مفتوحة"
  },
  "sl.statementLineId": {
    "en": "Unmatched statement line",
    "ar": "سطر كشف غير مطابق"
  },
  "sl.journalLineId": {
    "en": "Outstanding journal line",
    "ar": "سطر قيد غير مطابق"
  },
  "sl.type": {
    "en": "Type",
    "ar": "النوع"
  },
  "sl.cashReceiptReference": {
    "en": "Cash receipt reference",
    "ar": "مرجع إيصال القبض"
  },
  "sl.cashPaymentReference": {
    "en": "Cash payment reference",
    "ar": "مرجع إيصال السداد"
  },
  "sl.legacyPaymentId": {
    "en": "Existing operational receipt or payment",
    "ar": "قبض أو سداد تشغيلي موجود"
  },
  "sl.legacyReviewReason": {
    "en": "Legacy recognition review reason",
    "ar": "سبب مراجعة الإثبات السابق"
  },
  "sl.duplicateReviewReason": {
    "en": "Duplicate candidates review reason",
    "ar": "سبب مراجعة السطور المتشابهة"
  },
  "sl.employeeReference": {
    "en": "Employee reference",
    "ar": "مرجع الموظف"
  },
  "sl.employeeName": {
    "en": "Employee name",
    "ar": "اسم الموظف"
  },
  "sl.lines": {
    "en": "Statement or journal lines",
    "ar": "سطور الكشف أو القيد"
  },
  "sl.addLine": {
    "en": "Add statement line",
    "ar": "إضافة سطر كشف"
  },
  "sl.removeLine": {
    "en": "Remove row",
    "ar": "إزالة السطر"
  },
  "sl.allocations": {
    "en": "Allocations",
    "ar": "التخصيصات"
  },
  "sl.addAllocation": {
    "en": "Add allocation",
    "ar": "إضافة تخصيص"
  },
  "sl.totals": {
    "en": "Totals",
    "ar": "الإجماليات"
  },
  "sl.transactions": {
    "en": "Posted transactions",
    "ar": "العمليات المُرحّلة"
  },
  "sl.openItems": {
    "en": "Open items",
    "ar": "البنود المفتوحة"
  },
  "sl.credits": {
    "en": "Credit documents",
    "ar": "المستندات الدائنة"
  },
  "sl.payments": {
    "en": "Payments and debit notes",
    "ar": "السداد والإشعارات المدينة"
  },
  "sl.legacyCoverage": {
    "en": "Legacy coverage",
    "ar": "تغطية العمليات السابقة"
  },
  "sl.customerBalances": {
    "en": "Customer posted balances",
    "ar": "أرصدة العملاء المُرحّلة"
  },
  "sl.supplierBalances": {
    "en": "Supplier posted balances",
    "ar": "أرصدة الموردين المُرحّلة"
  },
  "sl.unattributedJournals": {
    "en": "Unattributed journals",
    "ar": "قيود غير منسوبة إلى مصدر"
  },
  "sl.sales": {
    "en": "Sales recognition",
    "ar": "إثبات المبيعات"
  },
  "sl.purchases": {
    "en": "Purchase recognition",
    "ar": "إثبات المشتريات"
  },
  "sl.taxSourceAdjustments": {
    "en": "Existing tax adjustment links",
    "ar": "روابط التسويات الضريبية الموجودة"
  },
  "sl.settings": {
    "en": "Accounting settings",
    "ar": "الإعدادات المحاسبية"
  },
  "sl.control": {
    "en": "Control account",
    "ar": "حساب الرقابة"
  },
  "sl.entries": {
    "en": "Posted entries",
    "ar": "القيود المُرحّلة"
  },
  "sl.duplicateCandidates": {
    "en": "Possible duplicate lines",
    "ar": "سطور متشابهة للمراجعة"
  },
  "sl.events": {
    "en": "Audit events",
    "ar": "أحداث التدقيق"
  },
  "sl.original": {
    "en": "Recognized original",
    "ar": "المستند الأصلي المُثبت"
  },
  "sl.relatedARCreditsAndPayments": {
    "en": "Related receivable credits and receipts",
    "ar": "الدائن والقبض المرتبطان بالذمم المدينة"
  },
  "sl.relatedAPNotesAndPayments": {
    "en": "Related payable notes and payments",
    "ar": "إشعارات الذمم الدائنة والمدفوعات المرتبطة"
  },
  "sl.document": {
    "en": "Posted document",
    "ar": "المستند المُرحّل"
  },
  "sl.invoiceLinks": {
    "en": "Related source records",
    "ar": "سجلات المصدر المرتبطة"
  },
  "sl.postedDocument": {
    "en": "Posted document",
    "ar": "المستند المُرحّل"
  },
  "sl.arDocument": {
    "en": "Receivable document",
    "ar": "مستند الذمم المدينة"
  },
  "sl.apDocument": {
    "en": "Payable document",
    "ar": "مستند الذمم الدائنة"
  },
  "sl.matches": {
    "en": "Reconciliation matches",
    "ar": "السطور المطابقة"
  },
  "sl.reversal": {
    "en": "Reversal",
    "ar": "القيد العكسي"
  },
  "sl.costReference": {
    "en": "Recorded cost evidence",
    "ar": "أدلة التكلفة المسجلة"
  },
  "sl.generatedAt": {
    "en": "Generated at",
    "ar": "وقت إنشاء التقرير"
  },
  "sl.basis": {
    "en": "Accounting basis",
    "ar": "الأساس المحاسبي"
  },
  "sl.configured": {
    "en": "Configured",
    "ar": "تم الإعداد"
  },
  "sl.unappliedCredit": {
    "en": "Unapplied credit",
    "ar": "دائن غير مخصص"
  },
  "sl.unappliedDebit": {
    "en": "Unapplied debit",
    "ar": "مدين غير مخصص"
  },
  "sl.periodDebit": {
    "en": "Period debit",
    "ar": "مدين الفترة"
  },
  "sl.periodCredit": {
    "en": "Period credit",
    "ar": "دائن الفترة"
  },
  "sl.total": {
    "en": "Total",
    "ar": "الإجمالي"
  },
  "sl.controlAccountId": {
    "en": "Control account",
    "ar": "حساب الرقابة"
  },
  "sl.generalLedgerBalance": {
    "en": "General Ledger balance",
    "ar": "رصيد الأستاذ العام"
  },
  "sl.subledgerBalance": {
    "en": "Subledger balance",
    "ar": "رصيد دفتر الذمم"
  },
  "sl.postedBalance": {
    "en": "Posted balance",
    "ar": "الرصيد المُرحّل"
  },
  "sl.difference": {
    "en": "Difference",
    "ar": "الفرق"
  },
  "sl.reconciled": {
    "en": "Reconciled",
    "ar": "مطابق"
  },
  "sl.postedScopeReconciled": {
    "en": "Posted scope reconciled",
    "ar": "النطاق المُرحّل مطابق"
  },
  "sl.legacyCoverageComplete": {
    "en": "Legacy coverage complete",
    "ar": "تغطية العمليات السابقة مكتملة"
  },
  "sl.taxesSupported": {
    "en": "Tax posting supported",
    "ar": "الترحيل الضريبي مدعوم"
  },
  "sl.inventoryPosting": {
    "en": "Inventory posting",
    "ar": "ترحيل المخزون"
  },
  "sl.openingVerifiedThrough": {
    "en": "Opening verified through",
    "ar": "الرصيد الافتتاحي متحقق حتى"
  },
  "sl.current": {
    "en": "Current",
    "ar": "غير مستحق"
  },
  "sl.days1to30": {
    "en": "1–30 days",
    "ar": "١–٣٠ يومًا"
  },
  "sl.days31to60": {
    "en": "31–60 days",
    "ar": "٣١–٦٠ يومًا"
  },
  "sl.days61to90": {
    "en": "61–90 days",
    "ar": "٦١–٩٠ يومًا"
  },
  "sl.days91plus": {
    "en": "91+ days",
    "ar": "٩١ يومًا فأكثر"
  },
  "sl.unknownDueDate": {
    "en": "Unknown due date",
    "ar": "تاريخ الاستحقاق غير معروف"
  },
  "sl.bookClosing": {
    "en": "Book closing balance",
    "ar": "الرصيد الدفتري الختامي"
  },
  "sl.outstandingTotal": {
    "en": "Total outstanding",
    "ar": "إجمالي غير المطابق"
  },
  "sl.adjustedStatementClosing": {
    "en": "Adjusted closing balance",
    "ar": "الرصيد الختامي المعدل للكشف"
  },
  "sl.statementDifference": {
    "en": "Statement difference",
    "ar": "فرق كشف المصرف"
  },
  "sl.bookDifference": {
    "en": "Book difference",
    "ar": "الفرق الدفتري"
  },
  "sl.unmatchedStatementCount": {
    "en": "Unmatched statement lines",
    "ar": "عدد سطور الكشف غير المطابقة"
  },
  "sl.recognizedGross": {
    "en": "Recognized gross",
    "ar": "الإجمالي المُثبت"
  },
  "sl.additionalDiscounts": {
    "en": "Additional discounts",
    "ar": "خصومات إضافية"
  },
  "sl.returnsAndCreditNotes": {
    "en": "Returns and credit notes",
    "ar": "مرتجعات وإشعارات دائنة"
  },
  "sl.returnsAndDebitNotes": {
    "en": "Returns and debit notes",
    "ar": "مرتجعات وإشعارات مدينة"
  },
  "sl.externalApprovedCredits": {
    "en": "External approved credits",
    "ar": "دائن خارجي معتمد"
  },
  "sl.netSalesReference": {
    "en": "Net sales reference",
    "ar": "صافي المبيعات المرجعي"
  },
  "sl.taxReclassified": {
    "en": "Reclassified tax",
    "ar": "الضريبة المعاد تصنيفها"
  },
  "sl.taxAdjustedNetSalesReference": {
    "en": "Tax-adjusted net sales",
    "ar": "صافي المبيعات المعدل ضريبيًا"
  },
  "sl.expectedMovement": {
    "en": "Expected movement",
    "ar": "الحركة المتوقعة"
  },
  "sl.ledgerMovement": {
    "en": "Ledger movement",
    "ar": "حركة الأستاذ"
  },
  "sl.accounts": {
    "en": "Ledger accounts",
    "ar": "حسابات الأستاذ"
  },
  "sl.legacyMappingGaps": {
    "en": "Legacy mapping gaps",
    "ar": "فجوات ربط العمليات السابقة"
  },
  "sl.unmappedSettlements": {
    "en": "Unmapped settlements",
    "ar": "تسويات غير مربوطة"
  },
  "sl.mappedBalances": {
    "en": "Mapped balances",
    "ar": "أرصدة الحسابات المربوطة"
  },
  "sl.issues": {
    "en": "Coverage issues",
    "ar": "مشكلات التغطية"
  },
  "sl.invoices": {
    "en": "Operational invoices",
    "ar": "الفواتير التشغيلية"
  },
  "sl.lineIds": {
    "en": "Journal line references",
    "ar": "مراجع سطور القيود"
  },
  "sl.statementLineIds": {
    "en": "Statement line references",
    "ar": "مراجع سطور الكشف"
  },
  "sl.unlinkedInvoiceCount": {
    "en": "Unlinked invoice count",
    "ar": "عدد الفواتير غير المربوطة"
  },
  "sl.unlinkedPaymentCount": {
    "en": "Unlinked payment count",
    "ar": "عدد المدفوعات غير المربوطة"
  },
  "sl.archivedSourceCount": {
    "en": "Archived source count",
    "ar": "عدد المصادر المؤرشفة"
  },
  "sl.unlinkedInvoiceTotal": {
    "en": "Unlinked invoice total",
    "ar": "إجمالي الفواتير غير المربوطة"
  },
  "sl.unlinkedPaymentTotal": {
    "en": "Unlinked payments",
    "ar": "إجمالي المدفوعات غير المربوطة"
  },
  "sl.draft": {
    "en": "Draft",
    "ar": "مسودة"
  },
  "sl.approved": {
    "en": "Approved",
    "ar": "معتمد"
  },
  "sl.posted": {
    "en": "Posted",
    "ar": "مُرحّل"
  },
  "sl.voided": {
    "en": "Voided",
    "ar": "ملغى"
  },
  "sl.reversed": {
    "en": "Reversed",
    "ar": "معكوس"
  },
  "sl.completed": {
    "en": "Completed",
    "ar": "مكتمل"
  },
  "sl.partial": {
    "en": "Partial",
    "ar": "جزئي"
  },
  "sl.settled": {
    "en": "Settled",
    "ar": "مسوّى"
  },
  "sl.unpaid": {
    "en": "Unpaid",
    "ar": "غير مدفوع"
  },
  "sl.unapplied": {
    "en": "Unapplied",
    "ar": "غير مخصص"
  },
  "sl.credit-note": {
    "en": "Credit note",
    "ar": "إشعار دائن"
  },
  "sl.debit-note": {
    "en": "Debit note",
    "ar": "إشعار مدين"
  },
  "sl.credit-adjustment": {
    "en": "Credit adjustment",
    "ar": "تسوية دائنة"
  },
  "sl.debit-adjustment": {
    "en": "Debit adjustment",
    "ar": "تسوية مدينة"
  },
  "sl.return": {
    "en": "Return",
    "ar": "مرتجع"
  },
  "sl.deposit": {
    "en": "Deposit",
    "ar": "إيداع"
  },
  "sl.withdrawal": {
    "en": "Withdrawal",
    "ar": "سحب"
  },
  "sl.transfer": {
    "en": "Transfer",
    "ar": "تحويل"
  },
  "sl.expense": {
    "en": "Expense",
    "ar": "مصروف"
  },
  "sl.expense-payment": {
    "en": "Expense payment",
    "ar": "سداد مصروف"
  },
  "sl.salary-payment": {
    "en": "Salary payment",
    "ar": "دفع راتب"
  },
  "sl.payroll-payment": {
    "en": "Payroll payment",
    "ar": "سداد الرواتب"
  },
  "sl.owner-withdrawal": {
    "en": "Owner withdrawal",
    "ar": "مسحوبات المالك"
  },
  "sl.employee-advance": {
    "en": "Employee advance",
    "ar": "سلفة موظف"
  },
  "sl.internal-transfer": {
    "en": "Internal transfer",
    "ar": "تحويل داخلي"
  },
  "sl.inventory-clearing": {
    "en": "Inventory clearing",
    "ar": "وسيط المخزون"
  },
  "Posted subledgers": {
    "en": "Posted subledgers",
    "ar": "دفاتر المحاسبة المُرحّلة"
  },
  "Back to posted subledgers": {
    "en": "Back to posted subledgers",
    "ar": "العودة إلى الدفاتر المُرحّلة"
  },
  "Posted accounting details": {
    "en": "Posted accounting details",
    "ar": "تفاصيل المحاسبة المُرحّلة"
  },
  "Posted statement": {
    "en": "Posted statement",
    "ar": "كشف الحساب المُرحّل"
  },
  "Posted cashbook": {
    "en": "Posted cashbook",
    "ar": "دفتر النقدية المُرحّل"
  },
  "pc.title": {
    "en": "Period controls",
    "ar": "ضوابط الفترات المحاسبية"
  },
  "pc.choosePeriod": {
    "en": "Select an accounting period above to view its controls and history.",
    "ar": "اختر فترة محاسبية أعلاه لعرض ضوابطها وسجلها."
  },
  "{code} · {start} to {end} · {status}": {
    "en": "{code} · {start} to {end} · {status}",
    "ar": "{code} · من {start} إلى {end} · {status}"
  },
  "pc.open": {
    "en": "Open",
    "ar": "مفتوحة"
  },
  "pc.locked": {
    "en": "Locked",
    "ar": "مقفلة"
  },
  "pc.sealed": {
    "en": "Covered by a sealed close",
    "ar": "مشمولة بإقفال مالي نهائي"
  },
  "pc.lock": {
    "en": "Lock period",
    "ar": "قفل الفترة"
  },
  "pc.request": {
    "en": "Request reopening",
    "ar": "طلب إعادة فتح الفترة"
  },
  "pc.approve": {
    "en": "Approve request",
    "ar": "اعتماد الطلب"
  },
  "pc.apply": {
    "en": "Apply approved reopening",
    "ar": "تنفيذ إعادة الفتح المعتمدة"
  },
  "pc.void": {
    "en": "Void request",
    "ar": "إلغاء الطلب"
  },
  "pc.configure": {
    "en": "Configure",
    "ar": "إعداد"
  },
  "pc.reopen": {
    "en": "Reopen",
    "ar": "إعادة فتح"
  },
  "pc.draft": {
    "en": "Awaiting approval",
    "ar": "بانتظار الاعتماد"
  },
  "pc.approved": {
    "en": "Approved",
    "ar": "معتمد"
  },
  "pc.applied": {
    "en": "Applied",
    "ar": "تم التنفيذ"
  },
  "pc.voided": {
    "en": "Voided",
    "ar": "ملغى"
  },
  "Lock {code}? Posting dates in this period will be blocked. Existing posted entries remain intact.": {
    "en": "Lock {code}? Posting dates in this period will be blocked. Existing posted entries remain intact.",
    "ar": "قفل الفترة {code}؟ سيُمنع الترحيل بتواريخ تقع ضمن هذه الفترة. ستبقى القيود المرحّلة الحالية سليمة."
  },
  "Request reopening for {code}? The period stays locked until independent approval and application.": {
    "en": "Request reopening for {code}? The period stays locked until independent approval and application.",
    "ar": "طلب إعادة فتح الفترة {code}؟ تبقى الفترة مقفلة حتى الاعتماد المستقل والتنفيذ."
  },
  "Approve reopening for {code}? A different administrator must apply the approved request.": {
    "en": "Approve reopening for {code}? A different administrator must apply the approved request.",
    "ar": "اعتماد إعادة فتح الفترة {code}؟ يجب أن ينفذ الطلب المعتمد مسؤول آخر."
  },
  "Apply reopening for {code}? Eligible posting dates become available again. Earlier approvals tied to this period may require renewed review.": {
    "en": "Apply reopening for {code}? Eligible posting dates become available again. Earlier approvals tied to this period may require renewed review.",
    "ar": "تنفيذ إعادة فتح الفترة {code}؟ تصبح تواريخ الترحيل المؤهلة متاحة مجددًا. قد تتطلب الاعتمادات السابقة المرتبطة بها مراجعة جديدة."
  },
  "Void the reopening request for {code}? The period status stays the same and the request remains in the history.": {
    "en": "Void the reopening request for {code}? The period status stays the same and the request remains in the history.",
    "ar": "إلغاء طلب إعادة فتح الفترة {code}؟ تظل حالة الفترة كما هي ويبقى الطلب في السجل."
  },
  "pc.reason": {
    "en": "Reason",
    "ar": "السبب"
  },
  "pc.cancel": {
    "en": "Cancel",
    "ar": "إلغاء"
  },
  "pc.confirm": {
    "en": "Confirm action",
    "ar": "تأكيد الإجراء"
  },
  "pc.retryAction": {
    "en": "Retry exact request",
    "ar": "إعادة محاولة الطلب نفسه"
  },
  "pc.refresh": {
    "en": "Refresh period controls",
    "ar": "تحديث ضوابط الفترة"
  },
  "pc.more": {
    "en": "Load more audit events",
    "ar": "عرض المزيد من أحداث التدقيق"
  },
  "pc.requests": {
    "en": "Reopening requests",
    "ar": "طلبات إعادة الفتح"
  },
  "pc.audit": {
    "en": "Period audit history",
    "ar": "سجل تدقيق الفترة"
  },
  "pc.auditEvent": {
    "en": "Event",
    "ar": "الحدث"
  },
  "pc.requestState": {
    "en": "Request status",
    "ar": "حالة الطلب"
  },
  "pc.reference": {
    "en": "Request reference",
    "ar": "مرجع الطلب"
  },
  "pc.revision": {
    "en": "Revision",
    "ar": "المراجعة"
  },
  "pc.requestedBy": {
    "en": "Requested by",
    "ar": "مقدّم الطلب"
  },
  "pc.approvedBy": {
    "en": "Approved by",
    "ar": "المعتمِد"
  },
  "pc.updatedBy": {
    "en": "Recorded by",
    "ar": "سجّله"
  },
  "pc.noRequests": {
    "en": "No reopening requests in the available history.",
    "ar": "لا توجد طلبات إعادة فتح في السجل المتاح."
  },
  "pc.requestHistoryUnavailable": {
    "en": "Reopening request history is unavailable.",
    "ar": "سجل طلبات إعادة الفتح غير متاح."
  },
  "pc.boundedHistory": {
    "en": "Showing matches from the latest 200 reopening requests. Creation is paused because older requests cannot be checked here.",
    "ar": "تُعرض النتائج المطابقة من أحدث 200 طلب. تم إيقاف الإنشاء مؤقتًا لأن الطلبات الأقدم لا يمكن التحقق منها هنا."
  },
  "pc.noAudit": {
    "en": "No audit events recorded for this period. Earlier history may be unavailable.",
    "ar": "لا توجد أحداث تدقيق مسجلة لهذه الفترة. قد لا يتوفر السجل السابق."
  },
  "pc.auditUnavailable": {
    "en": "Period audit history is unavailable.",
    "ar": "سجل تدقيق الفترة غير متاح."
  },
  "pc.auditPageError": {
    "en": "Could not load the next audit page. Try again.",
    "ar": "تعذر تحميل صفحة التدقيق التالية. حاول مجددًا."
  },
  "pc.loading": {
    "en": "Loading period controls…",
    "ar": "جارٍ تحميل ضوابط الفترة…"
  },
  "pc.evidenceUnavailable": {
    "en": "Required policy, close or request evidence is unavailable. Refresh to check again.",
    "ar": "أدلة السياسة أو الإقفال أو الطلب المطلوبة غير متاحة. حدّث للتحقق مجددًا."
  },
  "pc.sealedHint": {
    "en": "The sealed close prevents reopening this period.",
    "ar": "يمنع الإقفال المالي النهائي إعادة فتح هذه الفترة."
  },
  "pc.inactive": {
    "en": "An active accounting control policy is required to reopen this period.",
    "ar": "يلزم وجود سياسة ضوابط محاسبية نشطة لإعادة فتح هذه الفترة."
  },
  "pc.unavailableActions": {
    "en": "No period actions are available for your current permissions or this workflow state.",
    "ar": "لا تتوفر إجراءات للفترة وفق أذوناتك الحالية أو حالة سير العمل."
  },
  "pc.reasonRequired": {
    "en": "Enter a reason of 1–2,000 characters.",
    "ar": "أدخل سببًا من حرف واحد إلى ٢٠٠٠ حرف."
  },
  "pc.saving": {
    "en": "Submitting period action…",
    "ar": "جارٍ إرسال إجراء الفترة…"
  },
  "pc.saved": {
    "en": "Period action recorded.",
    "ar": "تم تسجيل إجراء الفترة."
  },
  "pc.denied": {
    "en": "You do not have permission for this period action.",
    "ar": "ليس لديك إذن لتنفيذ إجراء الفترة."
  },
  "pc.conflict": {
    "en": "The period or request changed, or the action no longer meets accounting controls. Review the refreshed evidence before trying again.",
    "ar": "تغيّرت الفترة أو الطلب، أو لم يعد الإجراء يفي بالضوابط المحاسبية. راجع الأدلة المحدّثة قبل المحاولة مجددًا."
  },
  "pc.uncertain": {
    "en": "The result could not be confirmed. Retry the exact request to check or complete it safely.",
    "ar": "تعذر تأكيد النتيجة. أعد محاولة الطلب نفسه للتحقق منه أو إتمامه بأمان."
  },
  "pc.invalid": {
    "en": "The server rejected this action. Review the reason and try again.",
    "ar": "رفض الخادم الإجراء. راجع السبب وحاول مجددًا."
  },
  "as.configuration": {
    "en": "Current configuration",
    "ar": "الإعدادات الحالية"
  },
  "as.setup": {
    "en": "Fiscal setup",
    "ar": "الإعداد المالي"
  },
  "as.action": {
    "en": "Setup action",
    "ar": "إجراء الإعداد"
  },
  "as.configure": {
    "en": "Initialize accounting",
    "ar": "تهيئة المحاسبة"
  },
  "as.fiscal-years": {
    "en": "Create fiscal year",
    "ar": "إضافة سنة مالية"
  },
  "as.periods": {
    "en": "Create accounting period",
    "ar": "إضافة فترة محاسبية"
  },
  "as.policy-versions": {
    "en": "Add policy version",
    "ar": "إضافة إصدار للسياسة"
  },
  "as.cutover": {
    "en": "Accounting cutover date",
    "ar": "تاريخ بدء العمل المحاسبي"
  },
  "as.effective": {
    "en": "Policy effective date",
    "ar": "تاريخ سريان السياسة"
  },
  "as.year": {
    "en": "Fiscal year",
    "ar": "السنة المالية"
  },
  "as.chooseYear": {
    "en": "Select a fiscal year",
    "ar": "اختر سنة مالية"
  },
  "as.code": {
    "en": "Code",
    "ar": "الرمز"
  },
  "as.start": {
    "en": "Start date",
    "ar": "تاريخ البداية"
  },
  "as.end": {
    "en": "End date",
    "ar": "تاريخ النهاية"
  },
  "as.reason": {
    "en": "Reason",
    "ar": "السبب"
  },
  "as.save": {
    "en": "Save",
    "ar": "حفظ"
  },
  "as.policies": {
    "en": "Policy history",
    "ar": "سجل السياسات"
  },
  "as.changes": {
    "en": "Configuration change history",
    "ar": "سجل تغييرات الإعدادات"
  },
  "as.currency": {
    "en": "Base currency",
    "ar": "العملة الأساسية"
  },
  "as.precision": {
    "en": "Decimal places",
    "ar": "المنازل العشرية"
  },
  "as.lastChanged": {
    "en": "Last updated",
    "ar": "آخر تحديث"
  },
  "as.changed": {
    "en": "Changed on",
    "ar": "تاريخ التغيير"
  },
  "as.author": {
    "en": "Changed by",
    "ar": "غيّره"
  },
  "as.status": {
    "en": "Configuration status",
    "ar": "حالة الإعداد"
  },
  "as.unconfigured": {
    "en": "Accounting setup is pending.",
    "ar": "الإعداد المحاسبي قيد الانتظار."
  },
  "as.noPolicies": {
    "en": "No policy versions yet.",
    "ar": "لا توجد إصدارات للسياسة بعد."
  },
  "as.noChanges": {
    "en": "No configuration changes yet.",
    "ar": "لا توجد تغييرات في الإعدادات بعد."
  },
  "as.reload": {
    "en": "Reload settings",
    "ar": "إعادة تحميل الإعدادات"
  },
  "as.loading": {
    "en": "Loading accounting settings…",
    "ar": "جارٍ تحميل إعدادات المحاسبة…"
  },
  "as.readDenied": {
    "en": "You do not have permission to view accounting settings.",
    "ar": "ليس لديك إذن لعرض إعدادات المحاسبة."
  },
  "as.unavailable": {
    "en": "Accounting settings require an available PostgreSQL service.",
    "ar": "تتطلب إعدادات المحاسبة توفر خدمة PostgreSQL."
  },
  "as.readError": {
    "en": "Accounting settings could not be loaded.",
    "ar": "تعذر تحميل إعدادات المحاسبة."
  },
  "as.saving": {
    "en": "Saving fiscal setup…",
    "ar": "جارٍ حفظ الإعداد المالي…"
  },
  "as.saved": {
    "en": "Fiscal setup saved.",
    "ar": "تم حفظ الإعداد المالي."
  },
  "as.savedRefreshFailed": {
    "en": "The change was saved. Reload settings to see the latest configuration.",
    "ar": "تم حفظ التغيير. أعد تحميل الإعدادات لعرض أحدث إعداد."
  },
  "as.writeDenied": {
    "en": "You do not have permission to save fiscal setup.",
    "ar": "ليس لديك إذن بحفظ الإعداد المالي."
  },
  "as.conflict": {
    "en": "The change conflicts with existing settings, dates, or codes. Review the refreshed configuration before saving again.",
    "ar": "يتعارض التغيير مع الإعدادات أو التواريخ أو الرموز الحالية. راجع الإعدادات المحدثة قبل الحفظ مجددًا."
  },
  "as.invalid": {
    "en": "The server rejected the change. Review the fields and try again.",
    "ar": "رفض الخادم التغيير. راجع الحقول وحاول مجددًا."
  },
  "as.retrySave": {
    "en": "The save could not be confirmed. To retry the same request, save again without changing the fields.",
    "ar": "تعذر تأكيد الحفظ. لإعادة محاولة الطلب نفسه، احفظ مجددًا دون تغيير الحقول."
  },
  "as.reasonRequired": {
    "en": "Enter a reason.",
    "ar": "أدخل السبب."
  },
  "as.rangeError": {
    "en": "Enter a start date on or before the end date.",
    "ar": "أدخل تاريخ بداية يسبق تاريخ النهاية أو يساويه."
  },
  "as.initialDate": {
    "en": "The initial policy must take effect on or before the cutover date.",
    "ar": "يجب أن تسري السياسة الأولى في تاريخ بدء العمل المحاسبي أو قبله."
  },
  "as.insideYear": {
    "en": "Enter dates within the selected fiscal year.",
    "ar": "أدخل تواريخ تقع ضمن السنة المالية المحددة."
  },
  "Calendar and Settings": {
    "en": "Calendar and Settings",
    "ar": "التقويم والإعدادات"
  },
  "Review posted reports, manage accounts, and set up the fiscal calendar.": {
    "en": "Review posted reports, manage accounts, and set up the fiscal calendar.",
    "ar": "راجع التقارير المرحلة وأدر الحسابات واضبط التقويم المالي."
  },
  "Accounting is not configured. An administrator must complete fiscal setup before posted reports can be used.": {
    "en": "Accounting is not configured. An administrator must complete fiscal setup before posted reports can be used.",
    "ar": "لم تُضبط المحاسبة بعد. يجب على مسؤول النظام إكمال الإعداد المالي قبل استخدام التقارير المرحلة."
  },
  "am.create": {
    "en": "Add Account",
    "ar": "إضافة حساب"
  },
  "am.edit": {
    "en": "Edit Account",
    "ar": "تعديل الحساب"
  },
  "am.activate": {
    "en": "Activate Account",
    "ar": "تفعيل الحساب"
  },
  "am.deactivate": {
    "en": "Deactivate Account",
    "ar": "إيقاف الحساب"
  },
  "am.delete": {
    "en": "Delete Account",
    "ar": "حذف الحساب"
  },
  "am.cancel": {
    "en": "Cancel",
    "ar": "إلغاء"
  },
  "am.save": {
    "en": "Save account",
    "ar": "حفظ الحساب"
  },
  "am.saving": {
    "en": "Saving…",
    "ar": "جارٍ الحفظ…"
  },
  "am.retryExact": {
    "en": "Retry the same request",
    "ar": "إعادة محاولة الطلب نفسه"
  },
  "am.classification": {
    "en": "Posting classification",
    "ar": "تصنيف الترحيل"
  },
  "am.root": {
    "en": "No parent — root account",
    "ar": "دون حساب أب — حساب رئيسي"
  },
  "am.changeReason": {
    "en": "Change reason (required)",
    "ar": "سبب التغيير (مطلوب)"
  },
  "am.used": {
    "en": "Used accounts and their used ancestors have protected codes, types, parents and posting classifications.",
    "ar": "تُحمى رموز الحسابات المستخدمة وآبائها المستخدمة وأنواعها وعلاقاتها وتصنيفات الترحيل."
  },
  "am.children": {
    "en": "This account has children; its type and group classification are protected and it cannot be deleted.",
    "ar": "لهذا الحساب حسابات فرعية؛ يُحمى نوعه وتصنيفه التجميعي ولا يمكن حذفه."
  },
  "am.referenced": {
    "en": "Deletion is blocked by accounting use, child accounts or dependent records. No force deletion is available.",
    "ar": "الحذف ممنوع بسبب استخدام محاسبي أو حسابات فرعية أو سجلات مرتبطة. لا يتوفر حذف إجباري."
  },
  "am.ancestor": {
    "en": "An inactive ancestor prevents future posting through this account.",
    "ar": "يمنع أحد الحسابات الأب غير النشطة الترحيل اللاحق عبر هذا الحساب."
  },
  "am.inactive": {
    "en": "This account is inactive. Historical records remain available.",
    "ar": "هذا الحساب غير نشط. تبقى السجلات التاريخية متاحة."
  },
  "am.unconfigured": {
    "en": "Accounting must be configured before accounts can be added.",
    "ar": "يلزم إعداد المحاسبة قبل إضافة حسابات."
  },
  "am.denied": {
    "en": "Account management is unavailable under your current permissions.",
    "ar": "إدارة الحسابات غير متاحة وفق صلاحياتك الحالية."
  },
  "am.protected": {
    "en": "This field is protected by the current account rules.",
    "ar": "هذا الحقل محمي وفق قواعد الحساب الحالية."
  },
  "am.unavailable": {
    "en": "Account management could not be loaded. Your account directory remains separate.",
    "ar": "تعذر تحميل إدارة الحسابات. يبقى دليل الحسابات مستقلاً."
  },
  "am.loading": {
    "en": "Checking account permissions and current details…",
    "ar": "جارٍ التحقق من صلاحيات الحساب وبياناته الحالية…"
  },
  "am.discard": {
    "en": "Discard the unsaved account changes? Choose Cancel to keep editing.",
    "ar": "هل تريد تجاهل تغييرات الحساب غير المحفوظة؟ اختر إلغاء لمتابعة التحرير."
  },
  "am.unsaved": {
    "en": "Unsaved changes",
    "ar": "تغييرات غير محفوظة"
  },
  "am.editWarning": {
    "en": "Account metadata only. Name or status changes may invalidate draft approvals. No balance or journal is created.",
    "ar": "بيانات الحساب فقط. قد تُبطل تغييرات الاسم أو الحالة اعتماد المسودات. لا يُنشأ رصيد أو قيد."
  },
  "am.deactivateWarning": {
    "en": "Deactivation can block future posting and reversals, including through descendants. It does not deactivate children or remove historical records.",
    "ar": "قد يمنع الإيقاف الترحيل والعكس لاحقاً، بما في ذلك عبر الحسابات الفرعية. لا يوقف الحسابات الفرعية ولا يحذف السجلات التاريخية."
  },
  "am.activateWarning": {
    "en": "Activation changes this account only. Posting still requires eligible classification, active ancestors and current accounting controls.",
    "ar": "يقتصر التفعيل على هذا الحساب. يظل الترحيل مشروطاً بتصنيف مؤهل وحسابات أب نشطة والضوابط المحاسبية الحالية."
  },
  "am.deleteWarning": {
    "en": "Delete this account permanently? The server will recheck its revision, use and all dependencies. Retained audit history is not deleted.",
    "ar": "هل تريد حذف هذا الحساب نهائياً؟ سيعيد الخادم فحص الإصدار والاستخدام وجميع الارتباطات. لا يُحذف سجل التدقيق المحتفظ به."
  },
  "am.confirmDelete": {
    "en": "I confirm deletion of this account.",
    "ar": "أؤكد حذف هذا الحساب."
  },
  "am.parentHelp": {
    "en": "Choose a group of the same type. Inactive ancestry can block future posting.",
    "ar": "اختر حساباً تجميعياً من النوع نفسه. قد تمنع الحسابات الأب غير النشطة الترحيل لاحقاً."
  },
  "am.invalidParent": {
    "en": "Choose a compatible parent or explicitly choose a root account.",
    "ar": "اختر حساباً أب متوافقاً أو اختر حساباً رئيسياً صراحةً."
  },
  "am.reasonRequired": {
    "en": "Enter a nonblank change reason of at most 2,000 characters.",
    "ar": "أدخل سبب تغيير غير فارغ لا يتجاوز ٢٠٠٠ حرف."
  },
  "am.noChanges": {
    "en": "Change at least one eligible account field before saving.",
    "ar": "غيّر حقلاً واحداً مؤهلاً على الأقل قبل الحفظ."
  },
  "am.validation": {
    "en": "Check the account code, name, type, parent and required reason. Your input has been kept.",
    "ar": "تحقق من رمز الحساب واسمه ونوعه وحسابه الأب والسبب المطلوب. تم الاحتفاظ بمدخلاتك."
  },
  "am.stale": {
    "en": "The account or accounting context changed. Compare the current version before submitting again.",
    "ar": "تغير الحساب أو السياق المحاسبي. قارن الإصدار الحالي قبل الإرسال مجدداً."
  },
  "am.fieldsChanged": {
    "en": "Field eligibility changed. Review the current protected fields before continuing.",
    "ar": "تغيرت أهلية الحقول. راجع الحقول المحمية الحالية قبل المتابعة."
  },
  "am.duplicate": {
    "en": "That account code already exists. Review your code; no account was created.",
    "ar": "رمز الحساب موجود بالفعل. راجع الرمز؛ لم يُنشأ أي حساب."
  },
  "am.hierarchy": {
    "en": "The account hierarchy or classification conflicts with current rules. Review the parent, type and children.",
    "ar": "يتعارض تسلسل الحساب أو تصنيفه مع القواعد الحالية. راجع الحساب الأب والنوع والحسابات الفرعية."
  },
  "am.conflict": {
    "en": "The request conflicts with the current account state. Review before retrying.",
    "ar": "يتعارض الطلب مع حالة الحساب الحالية. راجع البيانات قبل إعادة المحاولة."
  },
  "am.keyConflict": {
    "en": "This request key belongs to a different request. Review the operation before retrying.",
    "ar": "مفتاح هذا الطلب مخصص لطلب مختلف. راجع العملية قبل إعادة المحاولة."
  },
  "am.uncertain": {
    "en": "The result is uncertain. Inputs are locked; retry the exact same request to recover its receipt. Do not start another operation.",
    "ar": "نتيجة الطلب غير مؤكدة. المدخلات مقفلة؛ أعد محاولة الطلب نفسه لاستعادة إيصال العملية. لا تبدأ عملية أخرى."
  },
  "am.unresolved": {
    "en": "The server has an unresolved processing record. Keep this request and ask the owner to reconcile it; do not create a new request.",
    "ar": "لدى الخادم سجل معالجة غير محسوم. احتفظ بهذا الطلب واطلب من المالك تسويته؛ لا تنشئ طلباً جديداً."
  },
  "am.missing": {
    "en": "The account no longer exists or cannot be read in this scope.",
    "ar": "لم يعد الحساب موجوداً أو تتعذر قراءته في هذا النطاق."
  },
  "am.compare": {
    "en": "Review the conflict",
    "ar": "مراجعة التعارض"
  },
  "am.reviewed": {
    "en": "Reviewed comparison — protected fields use current values",
    "ar": "المقارنة المراجعة — تستخدم الحقول المحمية القيم الحالية"
  },
  "am.field": {
    "en": "Field",
    "ar": "الحقل"
  },
  "am.original": {
    "en": "Original version",
    "ar": "الإصدار الأصلي"
  },
  "am.proposed": {
    "en": "Your proposal",
    "ar": "تغييراتك المقترحة"
  },
  "am.current": {
    "en": "Current version",
    "ar": "الإصدار الحالي"
  },
  "am.reconcile": {
    "en": "Review my changes against the current revision",
    "ar": "مراجعة تغييراتي وفق الإصدار الحالي"
  },
  "am.saved": {
    "en": "Account saved. The directory is refreshing.",
    "ar": "تم حفظ الحساب. جارٍ تحديث الدليل."
  },
  "am.deleted": {
    "en": "Account deleted. Its audit history is retained.",
    "ar": "تم حذف الحساب. تم الاحتفاظ بسجل التدقيق."
  },
  "Posted reports remain read-only. Authorized account management is available within the chart. Operational summaries stay separate.": {
    "en": "Posted reports remain read-only. Authorized account management is available within the chart. Operational summaries stay separate.",
    "ar": "تبقى التقارير المرحلة للقراءة فقط. تتاح إدارة الحسابات للمخولين داخل الدليل. تظل الملخصات التشغيلية مستقلة."
  },
  "Account type": {
    "en": "Account type",
    "ar": "نوع الحساب"
  },
  "+ Add Medical Rep": {
    "en": "+ Add Medical Rep",
    "ar": "+ إضافة مندوب"
  },
  "+ Add New Vendor": {
    "en": "+ Add New Vendor",
    "ar": "+ إضافة مورد خدمي جديد"
  },
  "+ Add Partner": {
    "en": "+ Add Partner",
    "ar": "+ إضافة شريك"
  },
  "+ Link Product": {
    "en": "+ Link Product",
    "ar": "+ ربط منتج"
  },
  "+ {p0} bonus": {
    "en": "+ {p0} bonus",
    "ar": "+ {p0} بونص"
  },
  "0 units": {
    "en": "0 units",
    "ar": "0 وحدة"
  },
  "1 invoice requires payment.": {
    "en": "1 invoice requires payment.",
    "ar": "فاتورة واحدة تتطلب الدفع."
  },
  "1 item": {
    "en": "1 item",
    "ar": "بند واحد"
  },
  "1 product is below the minimum stock level.": {
    "en": "1 product is below the minimum stock level.",
    "ar": "منتج واحد دون الحد الأدنى للمخزون."
  },
  "A line cannot contain both a debit and a credit": {
    "en": "A line cannot contain both a debit and a credit",
    "ar": "لا يمكن أن يحتوي السطر على مدين ودائن معاً"
  },
  "A paid or delivered invoice cannot be edited. Void it with a reason and create a correcting invoice instead.": {
    "en": "A paid or delivered invoice cannot be edited. Void it with a reason and create a correcting invoice instead.",
    "ar": "لا يمكن تعديل فاتورة مدفوعة أو مسلمة. ألغها مع ذكر السبب وأنشئ فاتورة تصحيحية بدلاً منها."
  },
  "A partner with this name already exists": {
    "en": "A partner with this name already exists",
    "ar": "يوجد شريك بهذا الاسم بالفعل"
  },
  "A purchase with this supplier invoice number already exists": {
    "en": "A purchase with this supplier invoice number already exists",
    "ar": "توجد مشتريات برقم فاتورة المورد هذا بالفعل"
  },
  "A reason of 1–2000 characters is required": {
    "en": "A reason of 1–2000 characters is required",
    "ar": "يلزم سبب يتراوح طوله بين 1 و2000 حرف"
  },
  "A reconciliation reason is required": {
    "en": "A reconciliation reason is required",
    "ar": "سبب التسوية مطلوب"
  },
  "A salary payment for this employee and month already exists. Void it with a reason before recording a correction.": {
    "en": "A salary payment for this employee and month already exists. Void it with a reason before recording a correction.",
    "ar": "توجد دفعة راتب لهذا الموظف وهذا الشهر بالفعل. ألغها مع ذكر السبب قبل تسجيل تصحيح."
  },
  "A saved replay requires a validated request identity.": {
    "en": "A saved replay requires a validated request identity.",
    "ar": "تتطلب إعادة النتيجة المحفوظة التحقق من هوية الطلب."
  },
  "A transfer requires two distinct cash/bank mappings": {
    "en": "A transfer requires two distinct cash/bank mappings",
    "ar": "يتطلب التحويل تعيينين مختلفين للنقدية/البنك"
  },
  "A user with this email already exists": {
    "en": "A user with this email already exists",
    "ar": "يوجد مستخدم بهذا البريد الإلكتروني بالفعل"
  },
  "A valid Idempotency-Key is required for this operation": {
    "en": "A valid Idempotency-Key is required for this operation",
    "ar": "يلزم مفتاح Idempotency-Key صالح لهذه العملية"
  },
  "A valid expectedRevision is required": {
    "en": "A valid expectedRevision is required",
    "ar": "تلزم قيمة expectedRevision صالحة"
  },
  "A vendor with this name already exists": {
    "en": "A vendor with this name already exists",
    "ar": "يوجد مورد خدمي بهذا الاسم بالفعل"
  },
  "A void reason of at least 3 characters is required": {
    "en": "A void reason of at least 3 characters is required",
    "ar": "يلزم سبب إلغاء لا يقل عن 3 أحرف"
  },
  "AC01 base currency must remain LYD with precision 3": {
    "en": "AC01 base currency must remain LYD with precision 3",
    "ar": "يجب أن تبقى العملة الأساسية في AC01 هي LYD بدقة 3 منازل"
  },
  "ALNAWAA_BACKUP_SIGNING_KEY must be at least 32 characters in production.": {
    "en": "ALNAWAA_BACKUP_SIGNING_KEY must be at least 32 characters in production.",
    "ar": "يجب ألا يقل طول ALNAWAA_BACKUP_SIGNING_KEY عن 32 حرفاً في بيئة الإنتاج."
  },
  "ALNAWAA_SESSION_SIGNING_KEY must be at least 32 characters in production.": {
    "en": "ALNAWAA_SESSION_SIGNING_KEY must be at least 32 characters in production.",
    "ar": "يجب ألا يقل طول ALNAWAA_SESSION_SIGNING_KEY عن 32 حرفاً في بيئة الإنتاج."
  },
  "AP attribution requires a poster independent of the approving Admin": {
    "en": "AP attribution requires a poster independent of the approving Admin",
    "ar": "يتطلب إسناد الحسابات الدائنة منفذ ترحيل مستقلاً عن المدير المعتمد"
  },
  "AP document not found": {
    "en": "AP document not found",
    "ar": "مستند الحسابات الدائنة غير موجود"
  },
  "AP operation is not authorized": {
    "en": "AP operation is not authorized",
    "ar": "عملية الحسابات الدائنة غير مصرح بها"
  },
  "AP request is already voided": {
    "en": "AP request is already voided",
    "ar": "أُلغي طلب الحسابات الدائنة بالفعل"
  },
  "AP workflow changed; reload": {
    "en": "AP workflow changed; reload",
    "ar": "تغير مسار الحسابات الدائنة؛ أعد التحميل"
  },
  "AP workflow not found": {
    "en": "AP workflow not found",
    "ar": "مسار الحسابات الدائنة غير موجود"
  },
  "AP write conflicts with a source, approval, period, account or allocation rule. Reload and retry safely.": {
    "en": "AP write conflicts with a source, approval, period, account or allocation rule. Reload and retry safely.",
    "ar": "تعارضت كتابة الحسابات الدائنة مع قاعدة المصدر أو الاعتماد أو الفترة أو الحساب أو التوزيع. أعد التحميل وحاول مجدداً بأمان."
  },
  "API route not found": {
    "en": "API route not found",
    "ar": "لم يتم العثور على مسار API"
  },
  "AR allocation exceeds document amount": {
    "en": "AR allocation exceeds document amount",
    "ar": "يتجاوز توزيع الحسابات المدينة مبلغ المستند"
  },
  "AR document amount must be positive": {
    "en": "AR document amount must be positive",
    "ar": "يجب أن يكون مبلغ مستند الحسابات المدينة موجباً"
  },
  "AR document not found": {
    "en": "AR document not found",
    "ar": "مستند الحسابات المدينة غير موجود"
  },
  "AR operation is not authorized": {
    "en": "AR operation is not authorized",
    "ar": "عملية الحسابات المدينة غير مصرح بها"
  },
  "AR request is already voided": {
    "en": "AR request is already voided",
    "ar": "أُلغي طلب الحسابات المدينة بالفعل"
  },
  "AR workflow changed; reload": {
    "en": "AR workflow changed; reload",
    "ar": "تغير مسار الحسابات المدينة؛ أعد التحميل"
  },
  "AR workflow not found": {
    "en": "AR workflow not found",
    "ar": "مسار الحسابات المدينة غير موجود"
  },
  "AR write conflicts with a source, approval, period, account or allocation rule. Reload and retry safely.": {
    "en": "AR write conflicts with a source, approval, period, account or allocation rule. Reload and retry safely.",
    "ar": "تعارضت كتابة الحسابات المدينة مع قاعدة المصدر أو الاعتماد أو الفترة أو الحساب أو التوزيع. أعد التحميل وحاول مجدداً بأمان."
  },
  "Abnormal balance": {
    "en": "Abnormal balance",
    "ar": "رصيد غير طبيعي"
  },
  "Account": {
    "en": "Account",
    "ar": "الحساب"
  },
  "Account added.": {
    "en": "Account added.",
    "ar": "تمت إضافة الحساب."
  },
  "Account code": {
    "en": "Account code",
    "ar": "رمز الحساب"
  },
  "Account code is required": {
    "en": "Account code is required",
    "ar": "رمز الحساب مطلوب"
  },
  "Account code must contain 1–40 letters, digits, dots, hyphens or underscores": {
    "en": "Account code must contain 1–40 letters, digits, dots, hyphens or underscores",
    "ar": "يجب أن يتكون رمز الحساب من 1 إلى 40 حرفاً أو رقماً أو نقطة أو شرطة أو شرطة سفلية"
  },
  "Account count": {
    "en": "Account count",
    "ar": "عدد الحسابات"
  },
  "Account data could not be loaded.": {
    "en": "Account data could not be loaded.",
    "ar": "تعذر تحميل بيانات الحسابات."
  },
  "Account detail could not be loaded.": {
    "en": "Account detail could not be loaded.",
    "ar": "تعذر تحميل تفاصيل الحساب."
  },
  "Account details": {
    "en": "Account details",
    "ar": "تفاصيل الحساب"
  },
  "Account directory": {
    "en": "Account directory",
    "ar": "دليل الحسابات"
  },
  "Account history": {
    "en": "Account history",
    "ar": "سجل الحساب"
  },
  "Account identity": {
    "en": "Account identity",
    "ar": "هوية الحساب"
  },
  "Account name": {
    "en": "Account name",
    "ar": "اسم الحساب"
  },
  "Account name is required": {
    "en": "Account name is required",
    "ar": "اسم الحساب مطلوب"
  },
  "Account name must contain 1–200 characters without control characters": {
    "en": "Account name must contain 1–200 characters without control characters",
    "ar": "يجب أن يتكون اسم الحساب من 1 إلى 200 حرف دون محارف تحكم"
  },
  "Account references": {
    "en": "Account references",
    "ar": "مراجع الحساب"
  },
  "Account snapshot": {
    "en": "Account snapshot",
    "ar": "لقطة الحساب"
  },
  "Account updated.": {
    "en": "Account updated.",
    "ar": "تم تحديث الحساب."
  },
  "Account — current Trial Balance page": {
    "en": "Account — current Trial Balance page",
    "ar": "الحساب — صفحة ميزان المراجعة الحالية"
  },
  "Accountant": {
    "en": "Accountant",
    "ar": "محاسب"
  },
  "Accounting": {
    "en": "Accounting",
    "ar": "المحاسبة"
  },
  "Accounting Summary": {
    "en": "Accounting Summary",
    "ar": "ملخص المحاسبة"
  },
  "Accounting amounts must be exact decimal strings with at most three decimal places": {
    "en": "Accounting amounts must be exact decimal strings with at most three decimal places",
    "ar": "يجب أن تكون المبالغ المحاسبية نصوصاً عشرية دقيقة بثلاث منازل عشرية كحد أقصى"
  },
  "Accounting author is required": {
    "en": "Accounting author is required",
    "ar": "يلزم محرر محاسبي"
  },
  "Accounting control conflicts with approval, source ownership, current policy, period or immutable evidence. Reload and retry safely.": {
    "en": "Accounting control conflicts with approval, source ownership, current policy, period or immutable evidence. Reload and retry safely.",
    "ar": "تعارضت الضوابط المحاسبية مع الاعتماد أو ملكية المصدر أو السياسة الحالية أو الأدلة غير القابلة للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Accounting controls require PostgreSQL": {
    "en": "Accounting controls require PostgreSQL",
    "ar": "تتطلب ضوابط المحاسبة PostgreSQL"
  },
  "Accounting cutover date": {
    "en": "Accounting cutover date",
    "ar": "تاريخ بدء المحاسبة"
  },
  "Accounting is not configured. An authorized accountant must configure it before posted reports can be used.": {
    "en": "Accounting is not configured. An authorized accountant must configure it before posted reports can be used.",
    "ar": "لم تُهيّأ المحاسبة بعد. يجب على محاسب مخوّل إعدادها قبل استخدام التقارير المُرحّلة."
  },
  "Accounting period": {
    "en": "Accounting period",
    "ar": "الفترة المحاسبية"
  },
  "Accounting period coverage is incomplete.": {
    "en": "Accounting period coverage is incomplete.",
    "ar": "تغطية الفترات المحاسبية غير مكتملة."
  },
  "Accounting period not found": {
    "en": "Accounting period not found",
    "ar": "الفترة المحاسبية غير موجودة"
  },
  "Accounting period or fiscal year not found": {
    "en": "Accounting period or fiscal year not found",
    "ar": "الفترة المحاسبية أو السنة المالية غير موجودة"
  },
  "Accounting permission denied by the current role or control policy": {
    "en": "Accounting permission denied by the current role or control policy",
    "ar": "رُفضت الصلاحية المحاسبية بموجب الدور الحالي أو سياسة الضوابط"
  },
  "Accounting reports are read-only": {
    "en": "Accounting reports are read-only",
    "ar": "التقارير المحاسبية للعرض فقط"
  },
  "Accounting reports require PostgreSQL storage": {
    "en": "Accounting reports require PostgreSQL storage",
    "ar": "تتطلب التقارير المحاسبية تخزين PostgreSQL"
  },
  "Accounting settings require PostgreSQL storage": {
    "en": "Accounting settings require PostgreSQL storage",
    "ar": "تتطلب إعدادات المحاسبة تخزين PostgreSQL"
  },
  "Accounting workspace": {
    "en": "Accounting workspace",
    "ar": "مساحة عمل المحاسبة"
  },
  "Accounts": {
    "en": "Accounts",
    "ar": "الحسابات"
  },
  "Accounts payable": {
    "en": "Accounts payable",
    "ar": "الذمم الدائنة"
  },
  "Accounts payable paid": {
    "en": "Accounts payable paid",
    "ar": "ذمم دائنة مسددة"
  },
  "Accounts receivable": {
    "en": "Accounts receivable",
    "ar": "الذمم المدينة"
  },
  "Accounts require PostgreSQL.": {
    "en": "Accounts require PostgreSQL.",
    "ar": "تتطلب الحسابات PostgreSQL."
  },
  "Actions": {
    "en": "Actions",
    "ar": "الإجراءات"
  },
  "Active": {
    "en": "Active",
    "ar": "نشط"
  },
  "Active accounting actor required": {
    "en": "Active accounting actor required",
    "ar": "يلزم منفذ محاسبي نشط"
  },
  "Active accounting administrator required": {
    "en": "Active accounting administrator required",
    "ar": "يلزم مدير محاسبة نشط"
  },
  "Active purchase approval required": {
    "en": "Active purchase approval required",
    "ar": "يلزم اعتماد مشتريات نشط"
  },
  "Active sales approval required": {
    "en": "Active sales approval required",
    "ar": "يلزم اعتماد مبيعات نشط"
  },
  "Actor": {
    "en": "Actor",
    "ar": "المنفذ"
  },
  "Add Account": {
    "en": "Add Account",
    "ar": "إضافة حساب"
  },
  "Add Bonus": {
    "en": "Add Bonus",
    "ar": "إضافة بونص"
  },
  "Add Customer": {
    "en": "Add Client",
    "ar": "إضافة عميل"
  },
  "Add Item": {
    "en": "Add Item",
    "ar": "إضافة بند"
  },
  "Add Medical Rep": {
    "en": "Add Medical Rep",
    "ar": "إضافة مندوب"
  },
  "Add Medicine": {
    "en": "Add Medicine",
    "ar": "إضافة دواء"
  },
  "Discard unsaved medicine changes? Choose Cancel to keep editing.": {
    "en": "Discard unsaved medicine changes? Choose Cancel to keep editing.",
    "ar": "هل تريد تجاهل تغييرات الدواء غير المحفوظة؟ اختر إلغاء لمتابعة التحرير."
  },
  "Discard unsaved changes? Choose Cancel to keep editing.": {
    "en": "Discard unsaved changes? Choose Cancel to keep editing.",
    "ar": "هل تريد تجاهل التغييرات غير المحفوظة؟ اختر إلغاء لمتابعة التحرير."
  },
  "Medicine batches": {
    "en": "Medicine batches",
    "ar": "تشغيلات الأدوية"
  },
  "Payable": {
    "en": "Payable",
    "ar": "المبلغ المستحق"
  },
  "Add Partner": {
    "en": "Add Partner",
    "ar": "إضافة شريك"
  },
  "Add Payment Receipt": {
    "en": "Add Payment Receipt",
    "ar": "إضافة إيصال قبض"
  },
  "Add Supplier": {
    "en": "Add Supplier",
    "ar": "إضافة مورد"
  },
  "Add Supplier Payment": {
    "en": "Add Supplier Payment",
    "ar": "إضافة دفعة للمورد"
  },
  "Add User": {
    "en": "Add User",
    "ar": "إضافة مستخدم"
  },
  "Add Vendor": {
    "en": "Add Vendor",
    "ar": "إضافة مورد خدمي"
  },
  "Add account": {
    "en": "Add account",
    "ar": "إضافة حساب"
  },
  "Add at least one invoice item.": {
    "en": "Add at least one invoice item.",
    "ar": "أضف بنداً واحداً على الأقل إلى الفاتورة."
  },
  "Add payment": {
    "en": "Add payment",
    "ar": "إضافة دفعة"
  },
  "Add product link": {
    "en": "Add product link",
    "ar": "إضافة ربط منتج"
  },
  "Address": {
    "en": "Address",
    "ar": "العنوان"
  },
  "Address:": {
    "en": "Address:",
    "ar": "العنوان:"
  },
  "Adds received quantity to stock": {
    "en": "Adds received quantity to stock",
    "ar": "يضيف الكمية المستلمة إلى المخزون"
  },
  "Adjustment (+ / -)": {
    "en": "Adjustment (+ / -)",
    "ar": "التعديل (+ / -)"
  },
  "Adjustment kind must be credit-adjustment or debit-adjustment": {
    "en": "Adjustment kind must be credit-adjustment or debit-adjustment",
    "ar": "يجب أن يكون نوع التسوية credit-adjustment أو debit-adjustment"
  },
  "Adjustment kind must be debit-adjustment or credit-adjustment": {
    "en": "Adjustment kind must be debit-adjustment or credit-adjustment",
    "ar": "يجب أن يكون نوع التسوية debit-adjustment أو credit-adjustment"
  },
  "Admin": {
    "en": "Admin",
    "ar": "مدير النظام"
  },
  "Admin controls": {
    "en": "Admin controls",
    "ar": "تحكم المدير"
  },
  "Admin features cannot be hidden": {
    "en": "Admin features cannot be hidden",
    "ar": "لا يمكن إخفاء ميزات مدير النظام"
  },
  "Admin only": {
    "en": "Admin only",
    "ar": "للمدير فقط"
  },
  "Admin override for expired batch": {
    "en": "Admin override for expired batch",
    "ar": "تجاوز إداري لتشغيلة منتهية الصلاحية"
  },
  "Advances": {
    "en": "Advances",
    "ar": "السلف"
  },
  "Age": {
    "en": "Age",
    "ar": "العمر"
  },
  "Aging Report": {
    "en": "Aging Report",
    "ar": "تقرير أعمار الديون"
  },
  "Agreement %": {
    "en": "Agreement %",
    "ar": "نسبة الاتفاق %"
  },
  "Aisle 2 - Shelf B": {
    "en": "Aisle 2 - Shelf B",
    "ar": "الممر 2 - الرف ب"
  },
  "Al Noor Printing": {
    "en": "Al Noor Printing",
    "ar": "النور للطباعة"
  },
  "Al Nouran Bank": {
    "en": "Al Nouran Bank",
    "ar": "مصرف النوران"
  },
  "Alerts": {
    "en": "Alerts",
    "ar": "التنبيهات"
  },
  "All": {
    "en": "All",
    "ar": "الكل"
  },
  "All classifications": {
    "en": "All classifications",
    "ar": "جميع التصنيفات"
  },
  "All customers": {
    "en": "All customers",
    "ar": "كل العملاء"
  },
  "All customers / companies": {
    "en": "All customers / companies",
    "ar": "كل العملاء / الشركات"
  },
  "All dates": {
    "en": "All dates",
    "ar": "كل التواريخ"
  },
  "All journals": {
    "en": "All journals",
    "ar": "جميع القيود"
  },
  "All periods": {
    "en": "All periods",
    "ar": "كل الفترات"
  },
  "All products": {
    "en": "All products",
    "ar": "كل المنتجات"
  },
  "All statuses": {
    "en": "All statuses",
    "ar": "جميع الحالات"
  },
  "All suppliers": {
    "en": "All suppliers",
    "ar": "كل الموردين"
  },
  "All time": {
    "en": "All time",
    "ar": "كل الوقت"
  },
  "All types": {
    "en": "All types",
    "ar": "جميع الأنواع"
  },
  "Allocation exceeds invoice remaining balance": {
    "en": "Allocation exceeds invoice remaining balance",
    "ar": "يتجاوز التوزيع رصيد الفاتورة المتبقي"
  },
  "Allocation exceeds payment's unallocated amount": {
    "en": "Allocation exceeds payment's unallocated amount",
    "ar": "يتجاوز التوزيع المبلغ غير الموزع من الدفعة"
  },
  "Allocation exceeds receipt's unallocated amount": {
    "en": "Allocation exceeds receipt's unallocated amount",
    "ar": "يتجاوز التوزيع المبلغ غير الموزع من المقبوض"
  },
  "Allocation invoice is missing, reversed, future-dated or belongs to another customer": {
    "en": "Allocation invoice is missing, reversed, future-dated or belongs to another customer",
    "ar": "فاتورة التوزيع غير موجودة أو معكوسة أو بتاريخ مستقبلي أو تخص عميلاً آخر"
  },
  "Allocation invoice is missing, reversed, future-dated or belongs to another supplier": {
    "en": "Allocation invoice is missing, reversed, future-dated or belongs to another supplier",
    "ar": "فاتورة التوزيع غير موجودة أو معكوسة أو بتاريخ مستقبلي أو تخص مورداً آخر"
  },
  "Allocation total exceeds payment amount": {
    "en": "Allocation total exceeds payment amount",
    "ar": "يتجاوز إجمالي التوزيع مبلغ الدفعة"
  },
  "Allocation total exceeds receipt amount": {
    "en": "Allocation total exceeds receipt amount",
    "ar": "يتجاوز إجمالي التوزيع مبلغ المقبوض"
  },
  "Alnawaa Medical Group": {
    "en": "Alnawaa Medical Group",
    "ar": "مجموعة النوى الطبية"
  },
  "Alnawaa medical group logo": {
    "en": "Alnawaa medical group logo",
    "ar": "شعار مجموعة النوى الطبية"
  },
  "Rotate the Alnawaa logo": {
    "en": "Rotate the Alnawaa logo",
    "ar": "تدوير شعار النوى"
  },
  "Drag to spin, or use the left and right arrow keys.": {
    "en": "Drag to spin, or use the left and right arrow keys.",
    "ar": "اسحب لتدوير الشعار، أو استخدم مفتاحَي السهم الأيسر والأيمن."
  },
  "Alnawaa ERP": {"en":"Alnawaa ERP","ar":"النوى ERP"},
  "AlnawaaERP": {
    "en": "AlnawaaERP",
    "ar": "النوى ERP"
  },
  "AlnawaaERP Official": {
    "en": "AlnawaaERP Official",
    "ar": "النوى ERP الرسمي"
  },
  "Alshifa Medical Supply": {
    "en": "Alshifa Medical Supply",
    "ar": "الشفاء للمستلزمات الطبية"
  },
  "Ambiguous source ownership requires review": {
    "en": "Ambiguous source ownership requires review",
    "ar": "ملكية المصدر ملتبسة وتتطلب المراجعة"
  },
  "Amount": {
    "en": "Amount",
    "ar": "المبلغ"
  },
  "Amount exceeds configured precision": {
    "en": "Amount exceeds configured precision",
    "ar": "يتجاوز المبلغ الدقة المهيأة"
  },
  "Amount must be positive": {
    "en": "Amount must be positive",
    "ar": "يجب أن يكون المبلغ موجباً"
  },
  "Amount paid": {
    "en": "Amount paid",
    "ar": "المبلغ المدفوع"
  },
  "Amount paid now": {
    "en": "Amount paid now",
    "ar": "المبلغ المدفوع الآن"
  },
  "Amount paid now cannot exceed invoice total": {
    "en": "Amount paid now cannot exceed invoice total",
    "ar": "لا يمكن أن يتجاوز المبلغ المدفوع الآن إجمالي الفاتورة"
  },
  "Amount received": {
    "en": "Amount received",
    "ar": "المبلغ المستلم"
  },
  "Amount received:": {
    "en": "Amount received:",
    "ar": "المبلغ المستلم:"
  },
  "An active Admin approval is required": {
    "en": "An active Admin approval is required",
    "ar": "يلزم اعتماد مدير نشط"
  },
  "An idempotent request may commit only one database mutation.": {
    "en": "An idempotent request may commit only one database mutation.",
    "ar": "لا يجوز للطلب المتكرر الآمن اعتماد أكثر من عملية تعديل واحدة لقاعدة البيانات."
  },
  "An identical completed request is being replayed.": {
    "en": "An identical completed request is being replayed.",
    "ar": "تُعاد نتيجة طلب مطابق مكتمل سابقاً."
  },
  "An independent Admin must approve a draft": {
    "en": "An independent Admin must approve a draft",
    "ar": "يجب أن يعتمد مدير مستقل المسودة"
  },
  "An independent Admin must approve a historical journal reference": {
    "en": "An independent Admin must approve a historical journal reference",
    "ar": "يجب أن يعتمد مدير مستقل مرجع القيد التاريخي"
  },
  "An independent Admin must approve the cash draft": {
    "en": "An independent Admin must approve the cash draft",
    "ar": "يجب أن يعتمد مدير مستقل مسودة الحركة النقدية"
  },
  "An independent Admin must approve the purchase draft": {
    "en": "An independent Admin must approve the purchase draft",
    "ar": "يجب أن يعتمد مدير مستقل مسودة المشتريات"
  },
  "An independent Admin must approve the sales draft": {
    "en": "An independent Admin must approve the sales draft",
    "ar": "يجب أن يعتمد مدير مستقل مسودة المبيعات"
  },
  "An invoice can appear only once in an allocation batch": {
    "en": "An invoice can appear only once in an allocation batch",
    "ar": "لا يجوز تكرار الفاتورة في دفعة التوزيع"
  },
  "Analgesic": {
    "en": "Analgesic",
    "ar": "مسكنات"
  },
  "Another user already has this email": {
    "en": "Another user already has this email",
    "ar": "يوجد مستخدم آخر بهذا البريد الإلكتروني بالفعل"
  },
  "Antibiotic": {
    "en": "Antibiotic",
    "ar": "مضادات حيوية"
  },
  "Antihistamine": {
    "en": "Antihistamine",
    "ar": "مضادات الحساسية"
  },
  "Apply": {
    "en": "Apply",
    "ar": "تطبيق"
  },
  "Approve inventory policy first": {
    "en": "Approve inventory policy first",
    "ar": "اعتمد سياسة المخزون أولاً"
  },
  "Approved current canonical plan required": {
    "en": "Approved current canonical plan required",
    "ar": "تلزم خطة مرجعية حالية معتمدة"
  },
  "Arabic language enabled.": {
    "en": "Arabic language enabled.",
    "ar": "تم تفعيل اللغة العربية."
  },
  "Area / Territory": {
    "en": "Area / Territory",
    "ar": "المنطقة / النطاق"
  },
  "Asset": {
    "en": "Asset",
    "ar": "أصل"
  },
  "Asset evidence changed; void and review replacement": {
    "en": "Asset evidence changed; void and review replacement",
    "ar": "تغيرت أدلة الأصل؛ ألغ المسودة وراجع البديل"
  },
  "Asset not found": {
    "en": "Asset not found",
    "ar": "لم يتم العثور على المورد"
  },
  "Asset workflow changed; reload": {
    "en": "Asset workflow changed; reload",
    "ar": "تغير مسار الأصل؛ أعد التحميل"
  },
  "Asset workflow not found": {
    "en": "Asset workflow not found",
    "ar": "مسار الأصل غير موجود"
  },
  "Assign customer": {
    "en": "Assign client",
    "ar": "تعيين عميل"
  },
  "Assign product batches after saving the partner.": {
    "en": "Assign product batches after saving the partner.",
    "ar": "اربط تشغيلات المنتجات بعد حفظ الشريك."
  },
  "Assign, remove, or transfer existing customers.": {
    "en": "Assign, remove, or transfer existing clients.",
    "ar": "تعيين العملاء الحاليين أو إزالتهم أو نقلهم."
  },
  "Assigned customers": {
    "en": "Assigned clients",
    "ar": "العملاء المعيّنون"
  },
  "At least 8 characters": {
    "en": "At least 8 characters",
    "ar": "8 أحرف على الأقل"
  },
  "At least one account field is required": {
    "en": "At least one account field is required",
    "ar": "يلزم حقل حساب واحد على الأقل"
  },
  "At least one admin account must remain": {
    "en": "At least one admin account must remain",
    "ar": "يجب الإبقاء على حساب مدير نظام واحد على الأقل"
  },
  "At least one allocation is required": {
    "en": "At least one allocation is required",
    "ar": "يلزم توزيع واحد على الأقل"
  },
  "At least one sale item is required": {
    "en": "At least one sale item is required",
    "ar": "يلزم بند بيع واحد على الأقل"
  },
  "Audit & Data": {
    "en": "Audit & Data",
    "ar": "السجل والبيانات"
  },
  "Audit metadata": {
    "en": "Audit metadata",
    "ar": "بيانات التدقيق"
  },
  "Authentication required": {
    "en": "Authentication required",
    "ar": "يلزم تسجيل الدخول"
  },
  "Automatic posting conflicts with current approval, source ownership, eligibility or immutable evidence. Reload and retry safely.": {
    "en": "Automatic posting conflicts with current approval, source ownership, eligibility or immutable evidence. Reload and retry safely.",
    "ar": "تعارض الترحيل الآلي مع الاعتماد الحالي أو ملكية المصدر أو الأهلية أو الأدلة غير القابلة للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Automatic posting requires PostgreSQL": {
    "en": "Automatic posting requires PostgreSQL",
    "ar": "يتطلب الترحيل التلقائي PostgreSQL"
  },
  "Available": {
    "en": "Available",
    "ar": "متاح"
  },
  "Back to Chart of Accounts": {
    "en": "Back to Chart of Accounts",
    "ar": "العودة إلى دليل الحسابات"
  },
  "Back to General Ledger": {
    "en": "Back to General Ledger",
    "ar": "العودة إلى دفتر الأستاذ"
  },
  "Back to Medical Reps": {
    "en": "Back to Medical Reps",
    "ar": "العودة إلى المندوبين"
  },
  "Back to journal list": {
    "en": "Back to journal list",
    "ar": "العودة إلى قائمة القيود"
  },
  "Backup collection {p0} is invalid": {
    "en": "Backup collection {p0} is invalid",
    "ar": "مجموعة النسخة الاحتياطية {p0} غير صالحة"
  },
  "Backup collection {p0} is too large": {
    "en": "Backup collection {p0} is too large",
    "ar": "مجموعة النسخة الاحتياطية {p0} كبيرة جداً"
  },
  "Backup contains duplicate record ids": {
    "en": "Backup contains duplicate record ids",
    "ar": "تحتوي النسخة الاحتياطية على معرفات سجلات مكررة"
  },
  "Backup contains invalid references or duplicate record IDs": {
    "en": "Backup contains invalid references or duplicate record IDs",
    "ar": "تحتوي النسخة الاحتياطية على مراجع غير صالحة أو معرفات سجلات مكررة"
  },
  "Backup downloaded.": {
    "en": "Backup downloaded.",
    "ar": "تم تنزيل النسخة الاحتياطية."
  },
  "Backup format is invalid": {
    "en": "Backup format is invalid",
    "ar": "تنسيق النسخة الاحتياطية غير صالح"
  },
  "Backup imported successfully.": {
    "en": "Backup imported successfully.",
    "ar": "تم استيراد النسخة الاحتياطية بنجاح."
  },
  "Backup medicine references an unknown supplier": {
    "en": "Backup medicine references an unknown supplier",
    "ar": "يشير دواء في النسخة الاحتياطية إلى مورد غير معروف"
  },
  "Backup sale is invalid": {
    "en": "Backup sale is invalid",
    "ar": "عملية البيع في النسخة الاحتياطية غير صالحة"
  },
  "Backup sale item is invalid": {
    "en": "Backup sale item is invalid",
    "ar": "بند البيع في النسخة الاحتياطية غير صالح"
  },
  "Backup signature is invalid": {
    "en": "Backup signature is invalid",
    "ar": "توقيع النسخة الاحتياطية غير صالح"
  },
  "Backup signing is not configured": {
    "en": "Backup signing is not configured",
    "ar": "لم يُهيأ توقيع النسخ الاحتياطية"
  },
  "Balance": {
    "en": "Balance",
    "ar": "الرصيد"
  },
  "Bank": {
    "en": "Bank",
    "ar": "بنك"
  },
  "Bank / cashbox": {
    "en": "Bank / cashbox",
    "ar": "البنك / الصندوق"
  },
  "Bank Transfer": {
    "en": "Bank Transfer",
    "ar": "تحويل بنكي"
  },
  "Bank account": {
    "en": "Bank account",
    "ar": "حساب بنكي"
  },
  "Bank account deleted.": {
    "en": "Bank account deleted.",
    "ar": "تم حذف الحساب البنكي."
  },
  "Bank account name": {
    "en": "Bank account name",
    "ar": "اسم الحساب البنكي"
  },
  "Bank account not found": {
    "en": "Bank account not found",
    "ar": "لم يتم العثور على الحساب البنكي"
  },
  "Bank reconciliation changed; reload": {
    "en": "Bank reconciliation changed; reload",
    "ar": "تغيرت التسوية البنكية؛ أعد التحميل"
  },
  "Bank reconciliation not found": {
    "en": "Bank reconciliation not found",
    "ar": "التسوية البنكية غير موجودة"
  },
  "Bank withdrawals": {
    "en": "Bank withdrawals",
    "ar": "مسحوبات بنكية"
  },
  "Bank/cashbox": {
    "en": "Bank/cashbox",
    "ar": "البنك / الصندوق"
  },
  "Banking": {
    "en": "Banking",
    "ar": "الصندوق والبنوك"
  },
  "Banking posting is inconsistent; reconcile it before editing": {
    "en": "Banking posting is inconsistent; reconcile it before editing",
    "ar": "الترحيل البنكي غير متسق؛ سوِّه قبل التعديل"
  },
  "Barcode": {
    "en": "Barcode",
    "ar": "الباركود"
  },
  "Base currency": {
    "en": "Base currency",
    "ar": "العملة الأساسية"
  },
  "Base salary": {
    "en": "Base salary",
    "ar": "الراتب الأساسي"
  },
  "Batch": {
    "en": "Batch",
    "ar": "التشغيلة"
  },
  "Batch number": {
    "en": "Batch number",
    "ar": "رقم التشغيلة"
  },
  "Benghazi": {
    "en": "Benghazi",
    "ar": "بنغازي"
  },
  "Bill to": {
    "en": "Bill to",
    "ar": "الفاتورة إلى"
  },
  "Blank system restored.": {
    "en": "Blank system restored.",
    "ar": "تمت استعادة النظام الفارغ."
  },
  "Bonus": {
    "en": "Bonus",
    "ar": "بونص"
  },
  "Bonus Qty": {
    "en": "Bonus Qty",
    "ar": "كمية البونص"
  },
  "Bonus Report": {
    "en": "Bonus Report",
    "ar": "تقرير البونص"
  },
  "Bonus includes an unknown medicine batch": {
    "en": "Bonus includes an unknown medicine batch",
    "ar": "يتضمن البونص تشغيلة دواء غير معروفة"
  },
  "Bonus lines on a paid or delivered invoice cannot be changed. Void the invoice and create a correction instead.": {
    "en": "Bonus lines on a paid or delivered invoice cannot be changed. Void the invoice and create a correction instead.",
    "ar": "لا يمكن تغيير بنود البونص في فاتورة مدفوعة أو مسلمة. ألغ الفاتورة وأنشئ تصحيحاً بدلاً منها."
  },
  "Bonus record not found": {
    "en": "Bonus record not found",
    "ar": "لم يتم العثور على سجل البونص"
  },
  "Bonus record not found.": {
    "en": "Bonus record not found.",
    "ar": "لم يتم العثور على سجل البونص."
  },
  "Bonuses": {
    "en": "Bonuses",
    "ar": "المكافآت"
  },
  "Bootstrap administrator credentials were already consumed. Remove ALNAWAA_BOOTSTRAP_ADMIN_EMAIL and ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD before restarting.": {
    "en": "Bootstrap administrator credentials were already consumed. Remove ALNAWAA_BOOTSTRAP_ADMIN_EMAIL and ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD before restarting.",
    "ar": "استُخدمت بيانات تهيئة المدير سابقاً. احذف ALNAWAA_BOOTSTRAP_ADMIN_EMAIL وALNAWAA_BOOTSTRAP_ADMIN_PASSWORD قبل إعادة التشغيل."
  },
  "Bootstrap administrator email does not match an existing administrator.": {
    "en": "Bootstrap administrator email does not match an existing administrator.",
    "ar": "البريد الإلكتروني لتهيئة المدير لا يطابق مديراً موجوداً."
  },
  "Bootstrap administrator must be an Admin user.": {
    "en": "Bootstrap administrator must be an Admin user.",
    "ar": "يجب أن يكون مستخدم تهيئة المدير بدور Admin."
  },
  "COGS": {
    "en": "COGS",
    "ar": "تكلفة البضاعة المباعة"
  },
  "Calendar limit must be 1–50": {
    "en": "Calendar limit must be 1–50",
    "ar": "يجب أن يكون حد التقويم بين 1 و50"
  },
  "Cancel": {
    "en": "Cancel",
    "ar": "إلغاء"
  },
  "Cancel edit": {
    "en": "Cancel edit",
    "ar": "إلغاء التعديل"
  },
  "Canonical operation not found": {
    "en": "Canonical operation not found",
    "ar": "العملية المرجعية غير موجودة"
  },
  "Canonical posting rolled back because current source, role approval, balance or period checks failed. Review and retry safely.": {
    "en": "Canonical posting rolled back because current source, role approval, balance or period checks failed. Review and retry safely.",
    "ar": "أُلغي الترحيل المرجعي لفشل فحوص المصدر الحالي أو اعتماد الدور أو التوازن أو الفترة. راجع وحاول مجدداً بأمان."
  },
  "Cardiology": {
    "en": "Cardiology",
    "ar": "أدوية القلب"
  },
  "Cash": {
    "en": "Cash",
    "ar": "نقداً"
  },
  "Cash + bank": {
    "en": "Cash + bank",
    "ar": "النقد والبنوك"
  },
  "Cash mapping not found": {
    "en": "Cash mapping not found",
    "ar": "تعيين النقدية غير موجود"
  },
  "Cash movement amount must be positive": {
    "en": "Cash movement amount must be positive",
    "ar": "يجب أن يكون مبلغ الحركة النقدية موجباً"
  },
  "Cash movement changed; reload": {
    "en": "Cash movement changed; reload",
    "ar": "تغيرت الحركة النقدية؛ أعد التحميل"
  },
  "Cash movement not found": {
    "en": "Cash movement not found",
    "ar": "الحركة النقدية غير موجودة"
  },
  "Cash or reversed purchases cannot pay the same invoice through AP": {
    "en": "Cash or reversed purchases cannot pay the same invoice through AP",
    "ar": "لا يمكن سداد فاتورة المشتريات النقدية أو المعكوسة مرة أخرى عبر الحسابات الدائنة"
  },
  "Cash or reversed sales cannot collect the same invoice through AR": {
    "en": "Cash or reversed sales cannot collect the same invoice through AR",
    "ar": "لا يمكن تحصيل فاتورة المبيعات النقدية أو المعكوسة مرة أخرى عبر الحسابات المدينة"
  },
  "Cash purchase requires mapped positive cash": {
    "en": "Cash purchase requires mapped positive cash",
    "ar": "تتطلب المشتريات النقدية مبلغاً نقدياً موجباً مرتبطاً"
  },
  "Cash recognition requires mapped positive cash": {
    "en": "Cash recognition requires mapped positive cash",
    "ar": "يتطلب الاعتراف النقدي مبلغاً نقدياً موجباً مرتبطاً"
  },
  "Cash request is already voided": {
    "en": "Cash request is already voided",
    "ar": "أُلغي الطلب النقدي بالفعل"
  },
  "Cash withdrawals": {
    "en": "Cash withdrawals",
    "ar": "مسحوبات نقدية"
  },
  "Cash-flow classifications are missing or stale.": {
    "en": "Cash-flow classifications are missing or stale.",
    "ar": "تصنيفات التدفقات النقدية مفقودة أو غير محدثة."
  },
  "Cash/bank accounting requires PostgreSQL": {
    "en": "Cash/bank accounting requires PostgreSQL",
    "ar": "تتطلب محاسبة النقد والبنوك PostgreSQL"
  },
  "Cash/bank mapping not found": {
    "en": "Cash/bank mapping not found",
    "ar": "تعيين النقدية/البنك غير موجود"
  },
  "Cash/bank operation is not authorized": {
    "en": "Cash/bank operation is not authorized",
    "ar": "عملية النقدية/البنك غير مصرح بها"
  },
  "Cash/bank source not found": {
    "en": "Cash/bank source not found",
    "ar": "مصدر النقدية/البنك غير موجود"
  },
  "Cash/bank write conflicts with approval, balance, reconciliation, source or immutable-state rules. Reload and retry safely.": {
    "en": "Cash/bank write conflicts with approval, balance, reconciliation, source or immutable-state rules. Reload and retry safely.",
    "ar": "تعارضت كتابة النقدية/البنك مع قواعد الاعتماد أو الرصيد أو التسوية أو المصدر أو الحالة غير القابلة للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Cashbook start must precede end": {
    "en": "Cashbook start must precede end",
    "ar": "يجب أن يسبق تاريخ بداية دفتر النقدية تاريخ النهاية"
  },
  "Cashbox": {
    "en": "Cashbox",
    "ar": "صندوق"
  },
  "Cashbox balance": {
    "en": "Cashbox balance",
    "ar": "رصيد الصندوق"
  },
  "Category": {
    "en": "Category",
    "ar": "الفئة"
  },
  "Change profile picture": {
    "en": "Change profile picture",
    "ar": "تغيير صورة الملف الشخصي"
  },
  "Chart of Accounts": {
    "en": "Chart of Accounts",
    "ar": "دليل الحسابات"
  },
  "Cheque": {
    "en": "Cheque",
    "ar": "شيك"
  },
  "Child accounts": {
    "en": "Child accounts",
    "ar": "الحسابات الفرعية"
  },
  "Choose a .json backup file.": {
    "en": "Choose a .json backup file.",
    "ar": "اختر ملف نسخة احتياطية بامتداد .json."
  },
  "Choose a JPEG, PNG, or WebP image smaller than 5 MB.": {
    "en": "Choose a JPEG, PNG, or WebP image smaller than 5 MB.",
    "ar": "اختر صورة JPEG أو PNG أو WebP أصغر من 5 ميغابايت."
  },
  "Choose a destination medical rep.": {
    "en": "Choose a destination medical rep.",
    "ar": "اختر المندوب المستهدف."
  },
  "Choose a different password": {
    "en": "Choose a different password",
    "ar": "اختر كلمة مرور مختلفة"
  },
  "Choose a medicine batch": {
    "en": "Choose a medicine batch",
    "ar": "اختر تشغيلة دواء"
  },
  "Choose a saved vendor or add a new vendor.": {
    "en": "Choose a saved vendor or add a new vendor.",
    "ar": "اختر مورداً خدمياً مسجلاً أو أضف مورداً خدمياً جديداً."
  },
  "Choose an account from the current Trial Balance page. Use Trial Balance pagination to see other accounts.": {
    "en": "Choose an account from the current Trial Balance page. Use Trial Balance pagination to see other accounts.",
    "ar": "اختر حساباً من صفحة ميزان المراجعة الحالية. استخدم صفحات ميزان المراجعة لعرض حسابات أخرى."
  },
  "Choose expense or inventory-clearing acquisition treatment": {
    "en": "Choose expense or inventory-clearing acquisition treatment",
    "ar": "اختر معالجة الاقتناء كمصروف أو عبر حساب تسوية المخزون"
  },
  "Classification not found": {
    "en": "Classification not found",
    "ar": "التصنيف غير موجود"
  },
  "Classify complete gross receipts/payments; internal transfers must net zero": {
    "en": "Classify complete gross receipts/payments; internal transfers must net zero",
    "ar": "صنّف إجمالي المقبوضات والمدفوعات كاملاً؛ يجب أن يكون صافي التحويلات الداخلية صفراً"
  },
  "Clear Filters": {
    "en": "Clear Filters",
    "ar": "مسح المرشحات"
  },
  "Clear Form": {
    "en": "Clear Form",
    "ar": "مسح النموذج"
  },
  "Clear filters": {
    "en": "Clear filters",
    "ar": "مسح المرشحات"
  },
  "Close account editor": {
    "en": "Close account editor",
    "ar": "إغلاق محرر الحساب"
  },
  "Close bonus editor": {
    "en": "Close bonus editor",
    "ar": "إغلاق محرر البونص"
  },
  "Close customer statement": {
    "en": "Close client statement",
    "ar": "إغلاق كشف حساب العميل"
  },
  "Close delivery form": {
    "en": "Close delivery form",
    "ar": "إغلاق نموذج التسليم"
  },
  "Close document": {
    "en": "Close document",
    "ar": "إغلاق المستند"
  },
  "Close import confirmation": {
    "en": "Close import confirmation",
    "ar": "إغلاق تأكيد الاستيراد"
  },
  "Close invoice preview": {
    "en": "Close invoice preview",
    "ar": "إغلاق معاينة الفاتورة"
  },
  "Close payment form": {
    "en": "Close payment form",
    "ar": "إغلاق نموذج الدفعة"
  },
  "Close receipt": {
    "en": "Close receipt",
    "ar": "إغلاق الإيصال"
  },
  "Close supplier payment": {
    "en": "Close supplier payment",
    "ar": "إغلاق دفعة المورد"
  },
  "Close vendor dialog": {
    "en": "Close vendor dialog",
    "ar": "إغلاق نافذة المورد الخدمي"
  },
  "Closing Balance": {
    "en": "Closing Balance",
    "ar": "الرصيد الختامي"
  },
  "Closing balances": {
    "en": "Closing balances",
    "ar": "الأرصدة الختامية"
  },
  "Closing credit": {
    "en": "Closing credit",
    "ar": "ختامي دائن"
  },
  "Closing debit": {
    "en": "Closing debit",
    "ar": "ختامي مدين"
  },
  "Closing difference": {
    "en": "Closing difference",
    "ar": "الفرق الختامي"
  },
  "Code": {
    "en": "Code",
    "ar": "الرمز"
  },
  "Collapse all": {
    "en": "Collapse all",
    "ar": "طي الكل"
  },
  "Company": {
    "en": "Company",
    "ar": "الشركة"
  },
  "Company representative": {
    "en": "Company representative",
    "ar": "ممثل الشركة"
  },
  "Company representative signature": {
    "en": "Company representative signature",
    "ar": "توقيع ممثل الشركة"
  },
  "Configure purchase accounting first": {
    "en": "Configure purchase accounting first",
    "ar": "هيئ محاسبة المشتريات أولاً"
  },
  "Configure sales accounting first": {
    "en": "Configure sales accounting first",
    "ar": "هيئ محاسبة المبيعات أولاً"
  },
  "Configure tax/currency accounting first": {
    "en": "Configure tax/currency accounting first",
    "ar": "هيئ محاسبة الضرائب/العملات أولاً"
  },
  "Configure the AP control account first": {
    "en": "Configure the AP control account first",
    "ar": "هيئ حساب مراقبة الدائنين أولاً"
  },
  "Configure the AR control account first": {
    "en": "Configure the AR control account first",
    "ar": "هيئ حساب مراقبة المدينين أولاً"
  },
  "Configured accounting service is not active": {
    "en": "Configured accounting service is not active",
    "ar": "خدمة المحاسبة المهيأة غير نشطة"
  },
  "Confirm new password": {
    "en": "Confirm new password",
    "ar": "تأكيد كلمة المرور الجديدة"
  },
  "Context ancestor": {
    "en": "Context ancestor",
    "ar": "حساب أصل لإظهار السياق"
  },
  "Conflicting posted invoice face values": {
    "en": "Conflicting posted invoice face values",
    "ar": "تعارض في القيم الاسمية المسجلة للفاتورة المُرحّلة"
  },
  "Conflicting posted invoice source evidence": {
    "en": "Conflicting posted invoice source evidence",
    "ar": "تعارض في أدلة مصدر الفاتورة المُرحّلة"
  },
  "Control request changed; reload": {
    "en": "Control request changed; reload",
    "ar": "تغير طلب الضبط؛ أعد التحميل"
  },
  "Control request not found": {
    "en": "Control request not found",
    "ar": "طلب الضبط غير موجود"
  },
  "Correct salary through Payroll": {
    "en": "Correct salary through Payroll",
    "ar": "صحح الراتب من قسم الرواتب"
  },
  "Cost price": {
    "en": "Cost price",
    "ar": "سعر التكلفة"
  },
  "Could not export backup": {
    "en": "Could not export backup",
    "ar": "تعذر تصدير النسخة الاحتياطية"
  },
  "Could not generate statement PDF": {
    "en": "Could not generate statement PDF",
    "ar": "تعذر إنشاء PDF لكشف الحساب"
  },
  "Could not load the Cairo statement font. Check the font files and try again.": {
    "en": "Could not load the Cairo statement font. Check the font files and try again.",
    "ar": "تعذر تحميل خط Cairo لكشف الحساب. تحقق من ملفات الخط وأعد المحاولة."
  },
  "Could not read the selected image.": {
    "en": "Could not read the selected image.",
    "ar": "تعذر قراءة الصورة المحددة."
  },
  "Coverage and reconciliation warnings": {
    "en": "Coverage and reconciliation warnings",
    "ar": "تنبيهات التغطية والمطابقة"
  },
  "Create invoice": {
    "en": "Create invoice",
    "ar": "إنشاء فاتورة"
  },
  "Created at": {
    "en": "Created at",
    "ar": "تاريخ الإنشاء"
  },
  "Created by": {
    "en": "Created by",
    "ar": "أنشأه"
  },
  "Creates invoice and reduces stock": {
    "en": "Creates invoice and reduces stock",
    "ar": "ينشئ فاتورة ويخفض المخزون"
  },
  "Credit": {
    "en": "Credit",
    "ar": "دائن"
  },
  "Credit / On Account": {
    "en": "Credit / On Account",
    "ar": "آجل / على الحساب"
  },
  "Credit document not found": {
    "en": "Credit document not found",
    "ar": "المستند الدائن غير موجود"
  },
  "Credit is reversed, unavailable or already invoice-bound": {
    "en": "Credit is reversed, unavailable or already invoice-bound",
    "ar": "المستند الدائن معكوس أو غير متاح أو مرتبط بالفعل بفاتورة"
  },
  "Credit limit": {
    "en": "Credit limit",
    "ar": "الحد الائتماني"
  },
  "Credit limit exceeded by {p0}": {
    "en": "Credit limit exceeded by {p0}",
    "ar": "تم تجاوز الحد الائتماني بمقدار {p0}"
  },
  "Credit limit {p0}": {
    "en": "Credit limit {p0}",
    "ar": "الحد الائتماني {p0}"
  },
  "Credit status": {
    "en": "Credit status",
    "ar": "الحالة الائتمانية"
  },
  "Credit total": {
    "en": "Credit total",
    "ar": "إجمالي الدائن"
  },
  "Critical Alert": {
    "en": "Critical Alert",
    "ar": "تنبيه حرج"
  },
  "Critical Expiry Alert": {
    "en": "Critical Expiry Alert",
    "ar": "تنبيه حرج لانتهاء الصلاحية"
  },
  "Cross-origin request denied": {
    "en": "Cross-origin request denied",
    "ar": "تم رفض الطلب من مصدر مختلف"
  },
  "Currency control mappings are immutable": {
    "en": "Currency control mappings are immutable",
    "ar": "تعيينات حسابات مراقبة العملات غير قابلة للتغيير"
  },
  "Currency precision must be 0–6": {
    "en": "Currency precision must be 0–6",
    "ar": "يجب أن تتراوح دقة العملة بين 0 و6 منازل"
  },
  "Currency:": {
    "en": "Currency:",
    "ar": "العملة:"
  },
  "Current account cannot be preserved": {
    "en": "Current account cannot be preserved",
    "ar": "لا يمكن الاحتفاظ بالحساب الحالي"
  },
  "Current administrator password is required": {
    "en": "Current administrator password is required",
    "ar": "كلمة مرور مدير النظام الحالية مطلوبة"
  },
  "Current administrator password is required.": {
    "en": "Current administrator password is required.",
    "ar": "كلمة مرور مدير النظام الحالية مطلوبة."
  },
  "Current balance": {
    "en": "Current balance",
    "ar": "الرصيد الحالي"
  },
  "Current password": {
    "en": "Current password",
    "ar": "كلمة المرور الحالية"
  },
  "Current password is incorrect": {
    "en": "Current password is incorrect",
    "ar": "كلمة المرور الحالية غير صحيحة"
  },
  "Current user": {
    "en": "Current user",
    "ar": "المستخدم الحالي"
  },
  "Current: {p0}": {
    "en": "Current: {p0}",
    "ar": "الحالي: {p0}"
  },
  "Cursor pagination": {
    "en": "Cursor pagination",
    "ar": "التنقل بالصفحات باستخدام المؤشر"
  },
  "Custom date range": {
    "en": "Custom date range",
    "ar": "نطاق تاريخ مخصص"
  },
  "Custom period": {
    "en": "Custom period",
    "ar": "فترة مخصصة"
  },
  "Customer": {
    "en": "Client",
    "ar": "العميل"
  },
  "Customer / Company": {
    "en": "Customer / Company",
    "ar": "العميل / الشركة"
  },
  "Customer / pharmacy": {
    "en": "Client / pharmacy",
    "ar": "العميل / الصيدلية"
  },
  "Customer Account Statement": {
    "en": "Client Account Statement",
    "ar": "كشف حساب العميل"
  },
  "Customer Balances": {
    "en": "Customer Balances",
    "ar": "أرصدة العملاء"
  },
  "Customer Debt Details": {
    "en": "Client Debt Details",
    "ar": "تفاصيل ديون العميل"
  },
  "Customer Debt Summary": {
    "en": "Client Debt Summary",
    "ar": "ملخص ديون العملاء"
  },
  "Customer Debts": {
    "en": "Client Debts",
    "ar": "ديون العملاء"
  },
  "Customer Invoice": {
    "en": "Client Invoice",
    "ar": "فاتورة العميل"
  },
  "Customer Payment Receipt": {
    "en": "Client Payment Receipt",
    "ar": "إيصال قبض العميل"
  },
  "Customer account statement - page {p0}": {
    "en": "Client account statement - page {p0}",
    "ar": "كشف حساب العميل - صفحة {p0}"
  },
  "Customer added.": {
    "en": "Client added.",
    "ar": "تمت إضافة العميل."
  },
  "Customer and date belong to the selected invoice and will update that invoice.": {
    "en": "Customer and date belong to the selected invoice and will update that invoice.",
    "ar": "العميل والتاريخ تابعان للفاتورة المحددة، وسيؤدي تعديلهما إلى تحديث الفاتورة."
  },
  "Customer assigned.": {
    "en": "Client assigned.",
    "ar": "تم تعيين العميل."
  },
  "Customer deleted.": {
    "en": "Client deleted.",
    "ar": "تم حذف العميل."
  },
  "Customer is now unassigned.": {
    "en": "Client is now unassigned.",
    "ar": "العميل غير معين الآن."
  },
  "Customer name": {
    "en": "Client name",
    "ar": "اسم العميل"
  },
  "Customer not found": {
    "en": "Client not found",
    "ar": "لم يتم العثور على العميل"
  },
  "Customer or pharmacy name": {
    "en": "Client or pharmacy name",
    "ar": "اسم العميل أو الصيدلية"
  },
  "Customer receipt not found": {
    "en": "Customer receipt not found",
    "ar": "إيصال العميل غير موجود"
  },
  "Customer receipts": {
    "en": "Customer receipts",
    "ar": "إيصالات العملاء"
  },
  "Customer receivables": {
    "en": "Customer receivables",
    "ar": "ذمم العملاء المدينة"
  },
  "Customer selection is invalid": {
    "en": "Client selection is invalid",
    "ar": "اختيار العملاء غير صالح"
  },
  "Customer signature": {
    "en": "Client signature",
    "ar": "توقيع العميل"
  },
  "Customer statement period": {
    "en": "Client statement period",
    "ar": "فترة كشف الحساب"
  },
  "Customer statement template must be the unchanged 4419 × 6250 refs/1.png": {
    "en": "Customer statement template must be the unchanged 4419 × 6250 refs/1.png",
    "ar": "يجب أن يظل قالب كشف العميل هو refs/1.png الأصلي بأبعاد 4419 × 6250"
  },
  "Customer type": {
    "en": "Client type",
    "ar": "نوع العميل"
  },
  "Customer updated.": {
    "en": "Client updated.",
    "ar": "تم تحديث العميل."
  },
  "Customer, phone, invoice": {
    "en": "Client, phone, invoice",
    "ar": "عميل، هاتف، فاتورة"
  },
  "Customer:": {
    "en": "Client:",
    "ar": "العميل:"
  },
  "Customers": {
    "en": "Clients",
    "ar": "العملاء"
  },
  "Cycle in source ownership": {
    "en": "Cycle in source ownership",
    "ar": "توجد دورة في ملكية المصدر"
  },
  "DATABASE_URL is not set. Create a real .env file from .env.example.": {
    "en": "DATABASE_URL is not set. Create a real .env file from .env.example.",
    "ar": "لم يُضبط DATABASE_URL. أنشئ ملف .env فعلياً من .env.example."
  },
  "DATABASE_URL is required when NODE_ENV=production.": {
    "en": "DATABASE_URL is required when NODE_ENV=production.",
    "ar": "يلزم DATABASE_URL عند التشغيل في بيئة الإنتاج."
  },
  "Dark mode enabled.": {
    "en": "Dark mode enabled.",
    "ar": "تم تفعيل الوضع الداكن."
  },
  "Dashboard": {
    "en": "Dashboard",
    "ar": "لوحة التحكم"
  },
  "Dashboard alerts": {
    "en": "Dashboard alerts",
    "ar": "تنبيهات لوحة التحكم"
  },
  "Database allocation policy differs from integer monetary policy": {
    "en": "Database allocation policy differs from integer monetary policy",
    "ar": "تختلف سياسة التوزيع في قاعدة البيانات عن سياسة الحساب النقدي بالأعداد الصحيحة"
  },
  "Database snapshot": {
    "en": "Database snapshot",
    "ar": "لقطة قاعدة البيانات"
  },
  "Date": {
    "en": "Date",
    "ar": "التاريخ"
  },
  "Date range — From": {
    "en": "Date range — From",
    "ar": "نطاق التاريخ — من"
  },
  "Date range — To": {
    "en": "Date range — To",
    "ar": "نطاق التاريخ — إلى"
  },
  "Date: {p0}": {
    "en": "Date: {p0}",
    "ar": "التاريخ: {p0}"
  },
  "Days left": {
    "en": "Days left",
    "ar": "الأيام المتبقية"
  },
  "Debit": {
    "en": "Debit",
    "ar": "مدين"
  },
  "Debit documents and legacy invoice-bound receipts cannot carry explicit allocation plans": {
    "en": "Debit documents and legacy invoice-bound receipts cannot carry explicit allocation plans",
    "ar": "لا يجوز للمستندات المدينة والمقبوضات القديمة المرتبطة بفواتير أن تتضمن خطط توزيع صريحة"
  },
  "Debit total": {
    "en": "Debit total",
    "ar": "إجمالي المدين"
  },
  "Debit/credit difference": {
    "en": "Debit/credit difference",
    "ar": "فرق المدين والدائن"
  },
  "Debits equal credits": {
    "en": "Debits equal credits",
    "ar": "إجمالي المدين يساوي إجمالي الدائن"
  },
  "Debt Filters": {
    "en": "Debt Filters",
    "ar": "مرشحات الديون"
  },
  "Debt status filters": {
    "en": "Debt status filters",
    "ar": "مرشحات حالة الدين"
  },
  "Debts": {
    "en": "Debts",
    "ar": "الديون"
  },
  "Decimal places": {
    "en": "Decimal places",
    "ar": "المنازل العشرية"
  },
  "Deductions": {
    "en": "Deductions",
    "ar": "الاستقطاعات"
  },
  "Default cashbox and bank accounts cannot be deleted.": {
    "en": "Default cashbox and bank accounts cannot be deleted.",
    "ar": "لا يمكن حذف حسابات الصندوق والبنوك الافتراضية."
  },
  "Default roots can only be seeded into an empty chart": {
    "en": "Default roots can only be seeded into an empty chart",
    "ar": "يمكن إنشاء الجذور الافتراضية فقط في دليل حسابات فارغ"
  },
  "Delete": {
    "en": "Delete",
    "ar": "حذف"
  },
  "Delete Delivery Receipt": {
    "en": "Delete Delivery Receipt",
    "ar": "حذف إيصال التسليم"
  },
  "Delete account {p0}? Accounts with active transactions cannot be removed.": {
    "en": "Delete account {p0}? Accounts with active transactions cannot be removed.",
    "ar": "هل تريد حذف الحساب {p0}؟ لا يمكن إزالة الحسابات ذات الحركات النشطة."
  },
  "Delete customer {p0}?": {
    "en": "Delete client {p0}?",
    "ar": "هل تريد حذف العميل {p0}؟"
  },
  "Delete expense": {
    "en": "Delete expense",
    "ar": "حذف المصروف"
  },
  "Delete medical rep {p0}? Assigned customers will remain and become unassigned.": {
    "en": "Delete medical rep {p0}? Assigned clients will remain and become unassigned.",
    "ar": "هل تريد حذف المندوب {p0}؟ سيبقى العملاء المعينون ويصبحون غير معينين."
  },
  "Delete partner {p0}? All linked product agreements will be removed.": {
    "en": "Delete partner {p0}? All linked product agreements will be removed.",
    "ar": "هل تريد حذف الشريك {p0}؟ ستتم إزالة جميع اتفاقيات المنتجات المرتبطة."
  },
  "Delete supplier {p0}?": {
    "en": "Delete supplier {p0}?",
    "ar": "هل تريد حذف المورد {p0}؟"
  },
  "Delete user {p0}? This removes their login access.": {
    "en": "Delete user {p0}? This removes their login access.",
    "ar": "هل تريد حذف المستخدم {p0}؟ سيؤدي هذا إلى إزالة إمكانية دخوله."
  },
  "Delete {p0}": {
    "en": "Delete {p0}",
    "ar": "حذف {p0}"
  },
  "Delete {p0} batch {p1}?": {
    "en": "Delete {p0} batch {p1}?",
    "ar": "هل تريد حذف {p0}، التشغيلة {p1}؟"
  },
  "Delete {p0} bonus unit(s) of {p1} from {p2}?": {
    "en": "Delete {p0} bonus unit(s) of {p1} from {p2}?",
    "ar": "هل تريد حذف {p0} وحدة بونص من {p1} من الفاتورة {p2}؟"
  },
  "Delivered": {
    "en": "Delivered",
    "ar": "تم التسليم"
  },
  "Delivered by: {p0}": {
    "en": "Delivered by: {p0}",
    "ar": "سلّمه: {p0}"
  },
  "Delivery": {
    "en": "Delivery",
    "ar": "التسليم"
  },
  "Delivery date": {
    "en": "Delivery date",
    "ar": "تاريخ التسليم"
  },
  "Delivery notes": {
    "en": "Delivery notes",
    "ar": "ملاحظات التسليم"
  },
  "Delivery person": {
    "en": "Delivery person",
    "ar": "مسؤول التسليم"
  },
  "Delivery receipt not found": {
    "en": "Delivery receipt not found",
    "ar": "لم يتم العثور على إيصال التسليم"
  },
  "Delivery receipt voided.": {
    "en": "Delivery receipt voided.",
    "ar": "تم إلغاء إيصال التسليم."
  },
  "Delivery status": {
    "en": "Delivery status",
    "ar": "حالة التسليم"
  },
  "Deposit to": {
    "en": "Deposit to",
    "ar": "إيداع في"
  },
  "Deposits: {p0}": {
    "en": "Deposits: {p0}",
    "ar": "الإيداعات: {p0}"
  },
  "Depreciation schedule exceeds supported date range": {
    "en": "Depreciation schedule exceeds supported date range",
    "ar": "يتجاوز جدول الإهلاك نطاق التواريخ المدعوم"
  },
  "Description": {
    "en": "Description",
    "ar": "البيان"
  },
  "Description / narration": {
    "en": "Description / narration",
    "ar": "الوصف / البيان"
  },
  "Destructive restore is disabled in production. Enable it only for a controlled maintenance window.": {
    "en": "Destructive restore is disabled in production. Enable it only for a controlled maintenance window.",
    "ar": "استعادة البيانات التي تستبدل المحتوى الحالي معطلة في الإنتاج. لا تفعلها إلا أثناء نافذة صيانة خاضعة للضبط."
  },
  "Diabetes": {
    "en": "Diabetes",
    "ar": "أدوية السكري"
  },
  "Difference": {
    "en": "Difference",
    "ar": "الفرق"
  },
  "Document": {
    "en": "Document",
    "ar": "مستند"
  },
  "Document changed or canceled": {
    "en": "Document changed or canceled",
    "ar": "تغير المستند أو أُلغي"
  },
  "Download Customer PDF": {
    "en": "Download Client PDF",
    "ar": "تنزيل PDF للعميل"
  },
  "Download Internal PDF": {
    "en": "Download Internal PDF",
    "ar": "تنزيل PDF داخلي"
  },
  "Download PDF": {
    "en": "Download PDF",
    "ar": "تنزيل PDF"
  },
  "Download backup": {
    "en": "Download backup",
    "ar": "تنزيل نسخة احتياطية"
  },
  "Due": {
    "en": "Due",
    "ar": "مستحق"
  },
  "Due date": {
    "en": "Due date",
    "ar": "تاريخ الاستحقاق"
  },
  "Due soon": {
    "en": "Due soon",
    "ar": "يستحق قريباً"
  },
  "Due {p0}": {
    "en": "Due {p0}",
    "ar": "الاستحقاق {p0}"
  },
  "Due: {p0}": {
    "en": "Due: {p0}",
    "ar": "الاستحقاق: {p0}"
  },
  "Duplicate AP filter": {
    "en": "Duplicate AP filter",
    "ar": "مرشح الذمم الدائنة مكرر"
  },
  "Duplicate AR allocation": {
    "en": "Duplicate AR allocation",
    "ar": "توزيع حسابات مدينة مكرر"
  },
  "Duplicate AR filter": {
    "en": "Duplicate AR filter",
    "ar": "مرشح الذمم المدينة مكرر"
  },
  "Duplicate accounting period": {
    "en": "Duplicate accounting period",
    "ar": "فترة محاسبية مكررة"
  },
  "Duplicate accounting report filter": {
    "en": "Duplicate accounting report filter",
    "ar": "مرشح التقرير المحاسبي مكرر"
  },
  "Duplicate automatic posting filter": {
    "en": "Duplicate automatic posting filter",
    "ar": "مرشح الترحيل التلقائي مكرر"
  },
  "Duplicate cash/bank filter": {
    "en": "Duplicate cash/bank filter",
    "ar": "مرشح النقد والبنوك مكرر"
  },
  "Duplicate control filter": {
    "en": "Duplicate control filter",
    "ar": "مرشح الضوابط مكرر"
  },
  "Duplicate expense/revenue filter": {
    "en": "Duplicate expense/revenue filter",
    "ar": "مرشح المصروفات والإيرادات مكرر"
  },
  "Duplicate financial statement filter": {
    "en": "Duplicate financial statement filter",
    "ar": "مرشح القوائم المالية مكرر"
  },
  "Duplicate fixed asset filter": {
    "en": "Duplicate fixed asset filter",
    "ar": "مرشح الأصول الثابتة مكرر"
  },
  "Duplicate inventory accounting filter": {
    "en": "Duplicate inventory accounting filter",
    "ar": "مرشح محاسبة المخزون مكرر"
  },
  "Duplicate permission denial": {
    "en": "Duplicate permission denial",
    "ar": "منع صلاحية مكرر"
  },
  "Duplicate posted invoice source claim": {
    "en": "Duplicate posted invoice source claim",
    "ar": "تكرار تسجيل مصدر الفاتورة المُرحّلة"
  },
  "Duplicate purchase accounting filter": {
    "en": "Duplicate purchase accounting filter",
    "ar": "مرشح محاسبة المشتريات مكرر"
  },
  "Duplicate sales accounting filter": {
    "en": "Duplicate sales accounting filter",
    "ar": "مرشح محاسبة المبيعات مكرر"
  },
  "Duplicate statement identity, invalid period date or zero movement": {
    "en": "Duplicate statement identity, invalid period date or zero movement",
    "ar": "هوية كشف مكررة أو تاريخ فترة غير صالح أو حركة صفرية"
  },
  "Duplicate tax/currency filter": {
    "en": "Duplicate tax/currency filter",
    "ar": "مرشح الضرائب والعملات مكرر"
  },
  "Dynamic statement text size": {
    "en": "Dynamic statement text size",
    "ar": "حجم النص الديناميكي في كشف الحساب"
  },
  "ERP actions": {
    "en": "ERP actions",
    "ar": "إجراءات النظام"
  },
  "Each page and ledger request has its own database snapshot.": {
    "en": "Each page and ledger request has its own database snapshot.",
    "ar": "لكل صفحة وطلب دفتر أستاذ لقطة مستقلة لقاعدة البيانات."
  },
  "Edit": {
    "en": "Edit",
    "ar": "تعديل"
  },
  "Edit Bonus": {
    "en": "Edit Bonus",
    "ar": "تعديل البونص"
  },
  "Edit Medical Rep": {
    "en": "Edit Medical Rep",
    "ar": "تعديل المندوب"
  },
  "Edit Medicine Batch": {
    "en": "Edit Medicine Batch",
    "ar": "تعديل تشغيلة الدواء"
  },
  "Edit expense": {
    "en": "Edit expense",
    "ar": "تعديل المصروف"
  },
  "Edit financial values": {
    "en": "Edit financial values",
    "ar": "تعديل القيم المالية"
  },
  "Edit financial values for {p0}": {
    "en": "Edit financial values for {p0}",
    "ar": "تعديل القيم المالية للحساب {p0}"
  },
  "Edit invoice": {
    "en": "Edit invoice",
    "ar": "تعديل الفاتورة"
  },
  "Edit {p0}": {
    "en": "Edit {p0}",
    "ar": "تعديل {p0}"
  },
  "Eligible source not found": {
    "en": "Eligible source not found",
    "ar": "المصدر المؤهل غير موجود"
  },
  "Email": {
    "en": "Email",
    "ar": "البريد الإلكتروني"
  },
  "Email and password": {
    "en": "Email and password",
    "ar": "البريد الإلكتروني وكلمة المرور"
  },
  "Email:": {
    "en": "Email:",
    "ar": "البريد الإلكتروني:"
  },
  "Employee": {
    "en": "Employee",
    "ar": "الموظف"
  },
  "Employee advances": {
    "en": "Employee advances",
    "ar": "سلف الموظفين"
  },
  "Employee name": {
    "en": "Employee name",
    "ar": "اسم الموظف"
  },
  "Employee name is required": {
    "en": "Employee name is required",
    "ar": "اسم الموظف مطلوب"
  },
  "Empty calendar cursor": {
    "en": "Empty calendar cursor",
    "ar": "مؤشر التقويم فارغ"
  },
  "Enabled": {
    "en": "Enabled",
    "ar": "مفعل"
  },
  "Enabled must be a boolean": {
    "en": "Enabled must be a boolean",
    "ar": "يجب أن تكون قيمة التفعيل منطقية"
  },
  "English language enabled.": {
    "en": "English language enabled.",
    "ar": "تم تفعيل اللغة الإنجليزية."
  },
  "Enter a new email or password to update your account": {
    "en": "Enter a new email or password to update your account",
    "ar": "أدخل بريداً إلكترونياً أو كلمة مرور جديدة لتحديث حسابك"
  },
  "Enter a non-zero reconciliation adjustment": {
    "en": "Enter a non-zero reconciliation adjustment",
    "ar": "أدخل تعديل تسوية غير صفري"
  },
  "Enter a valid email address": {
    "en": "Enter a valid email address",
    "ar": "أدخل عنوان بريد إلكتروني صالحاً"
  },
  "Enter a void reason of at least 3 characters.": {
    "en": "Enter a void reason of at least 3 characters.",
    "ar": "أدخل سبباً للإلغاء لا يقل عن 3 أحرف."
  },
  "Enter your current administrator password to authorize this destructive reset:": {
    "en": "Enter your current administrator password to authorize this destructive reset:",
    "ar": "أدخل كلمة مرور مدير النظام الحالية للسماح بعملية إعادة التعيين التي ستحذف البيانات:"
  },
  "Enter your current administrator password to authorize this destructive restore:": {
    "en": "Enter your current administrator password to authorize this destructive restore:",
    "ar": "أدخل كلمة مرور مدير النظام الحالية للسماح بعملية الاستعادة التي ستحل محل البيانات:"
  },
  "Equality verifies double entry; it does not prove that every operational transaction has been posted.": {
    "en": "Equality verifies double entry; it does not prove that every operational transaction has been posted.",
    "ar": "التوازن يثبت القيد المزدوج ولا يثبت ترحيل جميع العمليات التشغيلية."
  },
  "Equity": {
    "en": "Equity",
    "ar": "حقوق الملكية"
  },
  "Event": {
    "en": "Event",
    "ar": "الحدث"
  },
  "Event snapshot": {
    "en": "Event snapshot",
    "ar": "لقطة الحدث"
  },
  "Exact nonnegative decimal string required": {
    "en": "Exact nonnegative decimal string required",
    "ar": "يلزم نص عشري دقيق غير سالب"
  },
  "Exact nonzero signed cash-flow amount and category required": {
    "en": "Exact nonzero signed cash-flow amount and category required",
    "ar": "يلزم مبلغ تدفق نقدي دقيق غير صفري بإشارته مع التصنيف"
  },
  "Existing barcode found: {p0} batch {p1}.": {
    "en": "Existing barcode found: {p0} batch {p1}.",
    "ar": "تم العثور على باركود موجود: {p0}، التشغيلة {p1}."
  },
  "Expand all": {
    "en": "Expand all",
    "ar": "توسيع الكل"
  },
  "Expected exact amount": {
    "en": "Expected exact amount",
    "ar": "يلزم مبلغ دقيق"
  },
  "Expense": {
    "en": "Expense",
    "ar": "مصروف"
  },
  "Expense amount must be greater than zero": {
    "en": "Expense amount must be greater than zero",
    "ar": "يجب أن يكون مبلغ المصروف أكبر من صفر"
  },
  "Expense description is required": {
    "en": "Expense description is required",
    "ar": "وصف المصروف مطلوب"
  },
  "Expense not found": {
    "en": "Expense not found",
    "ar": "لم يتم العثور على المصروف"
  },
  "Expense notes": {
    "en": "Expense notes",
    "ar": "ملاحظات المصروف"
  },
  "Expense or revenue classification required": {
    "en": "Expense or revenue classification required",
    "ar": "يلزم تصنيف مصروف أو إيراد"
  },
  "Expense posting is inconsistent; reconcile it before editing": {
    "en": "Expense posting is inconsistent; reconcile it before editing",
    "ar": "ترحيل المصروف غير متسق؛ سوِّه قبل التعديل"
  },
  "Expense report": {
    "en": "Expense report",
    "ar": "تقرير المصروفات"
  },
  "Expense type cannot be changed": {
    "en": "Expense type cannot be changed",
    "ar": "لا يمكن تغيير نوع المصروف"
  },
  "Expense voided and account balance reversed.": {
    "en": "Expense voided and account balance reversed.",
    "ar": "تم إلغاء المصروف وعكس أثره على رصيد الحساب."
  },
  "Expense/payroll source conflicts with accounting ownership, immutable history or a concurrent accounting request. Reload and retry safely.": {
    "en": "Expense/payroll source conflicts with accounting ownership, immutable history or a concurrent accounting request. Reload and retry safely.",
    "ar": "يتعارض مصدر المصروف / الراتب مع ملكية المحاسبة أو سجل غير قابل للتغيير أو طلب محاسبي متزامن. أعد تحميل الصفحة وحاول مجدداً بأمان."
  },
  "Expense/revenue document not found": {
    "en": "Expense/revenue document not found",
    "ar": "مستند المصروفات/الإيرادات غير موجود"
  },
  "Expense/revenue request changed; reload": {
    "en": "Expense/revenue request changed; reload",
    "ar": "تغير طلب المصروفات/الإيرادات؛ أعد التحميل"
  },
  "Expense/revenue source or balance changed; replace draft": {
    "en": "Expense/revenue source or balance changed; replace draft",
    "ar": "تغير مصدر المصروفات/الإيرادات أو رصيده؛ استبدل المسودة"
  },
  "Expense/revenue workflow not found": {
    "en": "Expense/revenue workflow not found",
    "ar": "مسار المصروفات/الإيرادات غير موجود"
  },
  "Expense/revenue write conflicts with source, allocation, cash, period, approval or immutable history. Reload and retry safely.": {
    "en": "Expense/revenue write conflicts with source, allocation, cash, period, approval or immutable history. Reload and retry safely.",
    "ar": "تعارضت كتابة المصروفات/الإيرادات مع المصدر أو التوزيع أو النقدية أو الفترة أو الاعتماد أو السجل غير القابل للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Expenses": {
    "en": "Expenses",
    "ar": "المصاريف"
  },
  "Expenses — All time": {
    "en": "Expenses — All time",
    "ar": "المصروفات — كل الفترات"
  },
  "Expenses/revenue accounting requires PostgreSQL": {
    "en": "Expenses/revenue accounting requires PostgreSQL",
    "ar": "تتطلب محاسبة المصروفات والإيرادات PostgreSQL"
  },
  "Expired": {
    "en": "Expired",
    "ar": "منتهي الصلاحية"
  },
  "Expiring": {
    "en": "Expiring",
    "ar": "قرب انتهاء الصلاحية"
  },
  "Expiry": {
    "en": "Expiry",
    "ar": "انتهاء الصلاحية"
  },
  "Expiry Risk": {
    "en": "Expiry Risk",
    "ar": "مخاطر انتهاء الصلاحية"
  },
  "Expiry date": {
    "en": "Expiry date",
    "ar": "تاريخ انتهاء الصلاحية"
  },
  "Explain the verified reconciliation difference": {
    "en": "Explain the verified reconciliation difference",
    "ar": "اشرح فرق التسوية المتحقق منه"
  },
  "Explicit denial array required": {
    "en": "Explicit denial array required",
    "ar": "يلزم تقديم مصفوفة منع صريحة"
  },
  "Explicit inclusive or exclusive tax treatment required": {
    "en": "Explicit inclusive or exclusive tax treatment required",
    "ar": "تلزم معالجة ضريبية صريحة شاملة أو غير شاملة"
  },
  "Explicit incomplete-evidence acknowledgement flag required": {
    "en": "Explicit incomplete-evidence acknowledgement flag required",
    "ar": "يلزم إقرار صريح بعدم اكتمال الأدلة"
  },
  "Explicit period allocations required": {
    "en": "Explicit period allocations required",
    "ar": "تلزم توزيعات صريحة على الفترات"
  },
  "Explicit recovery parts-per-million required": {
    "en": "Explicit recovery parts-per-million required",
    "ar": "تلزم نسبة استرداد صريحة بالأجزاء من المليون"
  },
  "Explicit recurring accounting periods required": {
    "en": "Explicit recurring accounting periods required",
    "ar": "تلزم فترات محاسبية دورية صريحة"
  },
  "Explicit tax treatment required": {
    "en": "Explicit tax treatment required",
    "ar": "تلزم معالجة ضريبية صريحة"
  },
  "Explicit valid depreciation method/rate required": {
    "en": "Explicit valid depreciation method/rate required",
    "ar": "تلزم طريقة إهلاك ومعدل صريحان وصالحان"
  },
  "Export": {
    "en": "Export",
    "ar": "تصدير"
  },
  "Export CSV": {
    "en": "Export CSV",
    "ar": "تصدير CSV"
  },
  "Export backup": {
    "en": "Export backup",
    "ar": "تصدير نسخة احتياطية"
  },
  "FREE": {
    "en": "FREE",
    "ar": "مجاناً"
  },
  "Failed to read database.json without modifying it: {p0}": {
    "en": "Failed to read database.json without modifying it: {p0}",
    "ar": "تعذرت قراءة database.json دون تعديله: {p0}"
  },
  "Feature Visibility": {
    "en": "Feature Visibility",
    "ar": "إظهار وإخفاء الميزات"
  },
  "Financial Summary": {
    "en": "Financial Summary",
    "ar": "الملخص المالي"
  },
  "Financial record is invalid": {
    "en": "Financial record is invalid",
    "ar": "السجل المالي غير صالح"
  },
  "Financial role must be balanced": {
    "en": "Financial role must be balanced",
    "ar": "يجب أن يكون الدور المالي متوازناً"
  },
  "Financial role requires at least two non-zero lines": {
    "en": "Financial role requires at least two non-zero lines",
    "ar": "يتطلب الدور المالي سطرين غير صفريين على الأقل"
  },
  "Financial statement policy is unconfigured. Posted journal balances remain visible.": {
    "en": "Financial statement policy is unconfigured. Posted journal balances remain visible.",
    "ar": "سياسة القوائم المالية غير مُعدّة. تبقى أرصدة القيود المُرحّلة معروضة."
  },
  "Financial statement record not found": {
    "en": "Financial statement record not found",
    "ar": "سجل القائمة المالية غير موجود"
  },
  "Financial statement workflow conflicts with period locks, source snapshot, gross allocations, approval or immutable history. Reload and retry safely.": {
    "en": "Financial statement workflow conflicts with period locks, source snapshot, gross allocations, approval or immutable history. Reload and retry safely.",
    "ar": "تعارض مسار القائمة المالية مع إقفال الفترة أو لقطة المصدر أو التوزيعات الإجمالية أو الاعتماد أو السجل غير القابل للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Financial statement workflow not found": {
    "en": "Financial statement workflow not found",
    "ar": "مسار القائمة المالية غير موجود"
  },
  "Financial statements require PostgreSQL": {
    "en": "Financial statements require PostgreSQL",
    "ar": "تتطلب القوائم المالية PostgreSQL"
  },
  "First accounting use": {
    "en": "First accounting use",
    "ar": "أول استخدام محاسبي"
  },
  "Fiscal year": {
    "en": "Fiscal year",
    "ar": "السنة المالية"
  },
  "Fiscal year not found": {
    "en": "Fiscal year not found",
    "ar": "لم يتم العثور على السنة المالية"
  },
  "Five explicit distinct payroll account mappings required": {
    "en": "Five explicit distinct payroll account mappings required",
    "ar": "تلزم خمسة تعيينات صريحة ومختلفة لحسابات الرواتب"
  },
  "Fixed asset journal must balance": {
    "en": "Fixed asset journal must balance",
    "ar": "يجب أن يكون قيد الأصل الثابت متوازناً"
  },
  "Fixed asset workflow not found": {
    "en": "Fixed asset workflow not found",
    "ar": "مسار الأصل الثابت غير موجود"
  },
  "Fixed asset write conflicts with source, policy, period, approval, revision or immutable history. Reload and retry safely.": {
    "en": "Fixed asset write conflicts with source, policy, period, approval, revision or immutable history. Reload and retry safely.",
    "ar": "تعارضت كتابة الأصل الثابت مع المصدر أو السياسة أو الفترة أو الاعتماد أو المراجعة أو السجل غير القابل للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Fixed assets require PostgreSQL": {
    "en": "Fixed assets require PostgreSQL",
    "ar": "تتطلب الأصول الثابتة PostgreSQL"
  },
  "For expenses associated with saved vendors.": {
    "en": "For expenses associated with saved vendors.",
    "ar": "للمصروفات المرتبطة بالموردين الخدميين المسجلين."
  },
  "For regular company expenses.": {
    "en": "For regular company expenses.",
    "ar": "للمصروفات المعتادة للشركة."
  },
  "Forbidden": {
    "en": "Forbidden",
    "ar": "الوصول محظور"
  },
  "Form": {
    "en": "Form",
    "ar": "نموذج"
  },
  "From": {
    "en": "From",
    "ar": "من"
  },
  "From date": {
    "en": "From date",
    "ar": "من تاريخ"
  },
  "Full name": {
    "en": "Full name",
    "ar": "الاسم الكامل"
  },
  "Full payment from invoice": {
    "en": "Full payment from invoice",
    "ar": "سداد كامل من الفاتورة"
  },
  "Full report totals — all pages": {
    "en": "Full report totals — all pages",
    "ar": "إجمالي التقرير الكامل — جميع الصفحات"
  },
  "General Expense History": {
    "en": "General Expense History",
    "ar": "سجل المصروفات العامة"
  },
  "General Expenses": {
    "en": "General Expenses",
    "ar": "المصروفات العامة"
  },
  "General Ledger": {
    "en": "General Ledger",
    "ar": "دفتر الأستاذ"
  },
  "General expense saved.": {
    "en": "General expense saved.",
    "ar": "تم حفظ المصروف العام."
  },
  "Generate Delivery Receipt": {
    "en": "Generate Delivery Receipt",
    "ar": "إنشاء إيصال تسليم"
  },
  "Generate customer receiving receipts.": {
    "en": "Generate customer receiving receipts.",
    "ar": "إنشاء إيصالات استلام العملاء."
  },
  "Generate receipt": {
    "en": "Generate receipt",
    "ar": "إنشاء إيصال"
  },
  "Generation date": {
    "en": "Generation date",
    "ar": "تاريخ الإنشاء"
  },
  "Goods Delivery Receipt": {
    "en": "Goods Delivery Receipt",
    "ar": "إيصال تسليم البضاعة"
  },
  "Gross Profit": {
    "en": "Gross Profit",
    "ar": "إجمالي الربح"
  },
  "Gross profit": {
    "en": "Gross profit",
    "ar": "إجمالي الربح"
  },
  "Gross profit - expenses - salaries": {
    "en": "Gross profit - expenses - salaries",
    "ar": "إجمالي الربح - المصروفات - الرواتب"
  },
  "Gross profit — All time": {
    "en": "Gross profit — All time",
    "ar": "إجمالي الربح — كل الفترات"
  },
  "Group account": {
    "en": "Group account",
    "ar": "حساب تجميعي"
  },
  "HSTS must be enabled when NODE_ENV=production.": {
    "en": "HSTS must be enabled when NODE_ENV=production.",
    "ar": "يلزم تفعيل HSTS في بيئة الإنتاج."
  },
  "Hidden": {
    "en": "Hidden",
    "ar": "مخفي"
  },
  "Hide ERP sections by role": {
    "en": "Hide ERP sections by role",
    "ar": "إخفاء أقسام النظام حسب الدور"
  },
  "Historical cost evidence requires read-only inspection": {
    "en": "Historical cost evidence requires read-only inspection",
    "ar": "تتطلب أدلة التكلفة التاريخية فحصًا في وضع القراءة فقط"
  },
  "Historical import requires complete invoice and payment evidence": {
    "en": "Historical import requires complete invoice and payment evidence",
    "ar": "يتطلب استيراد البيانات التاريخية أدلة كاملة على الفواتير والمدفوعات"
  },
  "Historical invoice evidence requires review": {
    "en": "Historical invoice evidence requires review",
    "ar": "تتطلب أدلة الفاتورة التاريخية مراجعة"
  },
  "Hide password": {
    "en": "Hide password",
    "ar": "إخفاء كلمة المرور"
  },
  "Idempotent request body was not available for hashing.": {
    "en": "Idempotent request body was not available for hashing.",
    "ar": "محتوى الطلب المتكرر الآمن غير متاح لحساب بصمته."
  },
  "Idempotent write did not parse its request body before persistence.": {
    "en": "Idempotent write did not parse its request body before persistence.",
    "ar": "لم تُحلل عملية الكتابة المتكررة الآمنة محتوى الطلب قبل الحفظ."
  },
  "Immutable source snapshot": {
    "en": "Immutable source snapshot",
    "ar": "لقطة المصدر غير القابلة للتغيير"
  },
  "Import JSON backup": {
    "en": "Import JSON backup",
    "ar": "استيراد نسخة احتياطية JSON"
  },
  "Import backup": {
    "en": "Import backup",
    "ar": "استيراد نسخة احتياطية"
  },
  "Inactive": {
    "en": "Inactive",
    "ar": "غير نشط"
  },
  "Income": {
    "en": "Income",
    "ar": "إيراد"
  },
  "Independent Admin approval required": {
    "en": "Independent Admin approval required",
    "ar": "يلزم اعتماد مدير مستقل"
  },
  "Integration policy not found": {
    "en": "Integration policy not found",
    "ar": "سياسة التكامل غير موجودة"
  },
  "Internal Invoice": {
    "en": "Internal Invoice",
    "ar": "فاتورة داخلية"
  },
  "Internal Transfer": {
    "en": "Internal Transfer",
    "ar": "تحويل داخلي"
  },
  "Internal invoices are available to authorized financial users only.": {
    "en": "Internal invoices are available to authorized financial users only.",
    "ar": "الفواتير الداخلية متاحة فقط للمستخدمين الماليين المخولين."
  },
  "Internal notes:": {
    "en": "Internal notes:",
    "ar": "ملاحظات داخلية:"
  },
  "Internal purchase discount references are reserved": {
    "en": "Internal purchase discount references are reserved",
    "ar": "مراجع خصم المشتريات الداخلية محجوزة"
  },
  "Internal reference": {
    "en": "Internal reference",
    "ar": "مرجع داخلي"
  },
  "Internal sales discount references are reserved": {
    "en": "Internal sales discount references are reserved",
    "ar": "مراجع خصم المبيعات الداخلية محجوزة"
  },
  "Internal transfer not found": {
    "en": "Internal transfer not found",
    "ar": "لم يتم العثور على التحويل الداخلي"
  },
  "Internal transfer voided and both balances reversed.": {
    "en": "Internal transfer voided and both balances reversed.",
    "ar": "تم إلغاء التحويل الداخلي وعكس الأثر على الرصيدين."
  },
  "Invalid AP document kind": {
    "en": "Invalid AP document kind",
    "ar": "نوع مستند حسابات دائنة غير صالح"
  },
  "Invalid AR allocation relationship": {
    "en": "Invalid AR allocation relationship",
    "ar": "علاقة توزيع حسابات مدينة غير صالحة"
  },
  "Invalid JSON value": {
    "en": "Invalid JSON value",
    "ar": "قيمة JSON غير صالحة"
  },
  "Invalid account classification": {
    "en": "Invalid account classification",
    "ar": "تصنيف حساب غير صالح"
  },
  "Invalid account detail": {
    "en": "Invalid account detail",
    "ar": "تفاصيل الحساب غير صالحة"
  },
  "Invalid account hierarchy.": {
    "en": "Invalid account hierarchy.",
    "ar": "التسلسل الهرمي للحسابات غير صالح."
  },
  "Invalid approved role lines": {
    "en": "Invalid approved role lines",
    "ar": "سطور الدور المعتمدة غير صالحة"
  },
  "Invalid asset cost, residual value, life or convention": {
    "en": "Invalid asset cost, residual value, life or convention",
    "ar": "تكلفة الأصل أو قيمته المتبقية أو عمره أو اصطلاح إهلاكه غير صالح"
  },
  "Invalid audit filter": {
    "en": "Invalid audit filter",
    "ar": "مرشح التدقيق غير صالح"
  },
  "Invalid audit sequence cursor": {
    "en": "Invalid audit sequence cursor",
    "ar": "مؤشر تسلسل التدقيق غير صالح"
  },
  "Invalid business reference": {
    "en": "Invalid business reference",
    "ar": "مرجع العملية غير صالح"
  },
  "Invalid cash/bank record id": {
    "en": "Invalid cash/bank record id",
    "ar": "معرف سجل النقد والبنوك غير صالح"
  },
  "Invalid cash/bank source": {
    "en": "Invalid cash/bank source",
    "ar": "مصدر النقدية/البنك غير صالح"
  },
  "Invalid cashbook cursor or filters changed": {
    "en": "Invalid cashbook cursor or filters changed",
    "ar": "مؤشر دفتر النقدية غير صالح أو تغيرت المرشحات"
  },
  "Invalid counter-account classification": {
    "en": "Invalid counter-account classification",
    "ar": "تصنيف الحساب المقابل غير صالح"
  },
  "Invalid counter-account classification for this cash movement": {
    "en": "Invalid counter-account classification for this cash movement",
    "ar": "تصنيف الحساب المقابل غير صالح لهذه الحركة النقدية"
  },
  "Invalid currency code": {
    "en": "Invalid currency code",
    "ar": "رمز العملة غير صالح"
  },
  "Invalid currency filter": {
    "en": "Invalid currency filter",
    "ar": "مرشح العملة غير صالح"
  },
  "Invalid denial or protected control administration capability": {
    "en": "Invalid denial or protected control administration capability",
    "ar": "منع غير صالح أو صلاحية محمية لإدارة الضوابط"
  },
  "Invalid document kind filter": {
    "en": "Invalid document kind filter",
    "ar": "مرشح نوع المستند غير صالح"
  },
  "Invalid exact monetary value in accounting report": {
    "en": "Invalid exact monetary value in accounting report",
    "ar": "قيمة نقدية دقيقة غير صالحة في التقرير المحاسبي"
  },
  "Invalid expense/revenue workflow kind": {
    "en": "Invalid expense/revenue workflow kind",
    "ar": "نوع مسار المصروفات/الإيرادات غير صالح"
  },
  "Invalid feature visibility list": {
    "en": "Invalid feature visibility list",
    "ar": "قائمة إظهار الميزات غير صالحة"
  },
  "Invalid fiscal year": {
    "en": "Invalid fiscal year",
    "ar": "السنة المالية غير صالحة"
  },
  "Invalid fixed asset workflow kind": {
    "en": "Invalid fixed asset workflow kind",
    "ar": "نوع مسار الأصل الثابت غير صالح"
  },
  "Invalid inventory ledger cursor": {
    "en": "Invalid inventory ledger cursor",
    "ar": "مؤشر دفتر المخزون غير صالح"
  },
  "Invalid inventory movement kind": {
    "en": "Invalid inventory movement kind",
    "ar": "نوع حركة المخزون غير صالح"
  },
  "Invalid journal amount": {
    "en": "Invalid journal amount",
    "ar": "مبلغ القيد غير صالح"
  },
  "Invalid journal page": {
    "en": "Invalid journal page",
    "ar": "صفحة القيود غير صالحة"
  },
  "Invalid journal response": {
    "en": "Invalid journal response",
    "ar": "استجابة القيد غير صالحة"
  },
  "Invalid ledger account type": {
    "en": "Invalid ledger account type",
    "ar": "نوع حساب دفتر الأستاذ غير صالح"
  },
  "Invalid ledger cursor or cursor belongs to another account/period": {
    "en": "Invalid ledger cursor or cursor belongs to another account/period",
    "ar": "مؤشر دفتر الأستاذ غير صالح أو يخص حساباً أو فترة أخرى"
  },
  "Invalid line narration": {
    "en": "Invalid line narration",
    "ar": "بيان السطر غير صالح"
  },
  "Invalid login": {
    "en": "Invalid login",
    "ar": "بيانات الدخول غير صحيحة"
  },
  "Invalid or duplicate AR document": {
    "en": "Invalid or duplicate AR document",
    "ar": "مستند حسابات مدينة غير صالح أو مكرر"
  },
  "Invalid or out-of-scope accounting calendar cursor": {
    "en": "Invalid or out-of-scope accounting calendar cursor",
    "ar": "مؤشر التقويم المحاسبي غير صالح أو خارج النطاق"
  },
  "Invalid or reserved source type": {
    "en": "Invalid or reserved source type",
    "ar": "نوع المصدر غير صالح أو محجوز"
  },
  "Invalid purchase accounting kind or settlement": {
    "en": "Invalid purchase accounting kind or settlement",
    "ar": "نوع محاسبة المشتريات أو التسوية غير صالح"
  },
  "Invalid recorded sale quantity": {
    "en": "Invalid recorded sale quantity",
    "ar": "كمية البيع المسجلة غير صالحة"
  },
  "Invalid request origin": {
    "en": "Invalid request origin",
    "ar": "مصدر الطلب غير صالح"
  },
  "Invalid request path": {
    "en": "Invalid request path",
    "ar": "مسار الطلب غير صالح"
  },
  "Invalid request token": {
    "en": "Invalid request token",
    "ar": "رمز الطلب غير صالح"
  },
  "Invalid role": {
    "en": "Invalid role",
    "ar": "الدور غير صالح"
  },
  "Invalid safety-backup reason": {
    "en": "Invalid safety-backup reason",
    "ar": "سبب النسخة الاحتياطية الوقائية غير صالح"
  },
  "Invalid sales accounting kind or settlement": {
    "en": "Invalid sales accounting kind or settlement",
    "ar": "نوع محاسبة المبيعات أو التسوية غير صالح"
  },
  "Invalid source id": {
    "en": "Invalid source id",
    "ar": "معرف المصدر غير صالح"
  },
  "Invalid operational collection: {p0}": {
    "en": "Invalid operational collection: {p0}",
    "ar": "مجموعة السجلات التشغيلية غير صالحة: {p0}"
  },
  "Invalid operational collection: {p0}.{p1}": {
    "en": "Invalid operational collection: {p0}.{p1}",
    "ar": "مجموعة السجلات التشغيلية غير صالحة: {p0}.{p1}"
  },
  "Invalid operational expense categories": {
    "en": "Invalid operational expense categories",
    "ar": "فئات المصروفات التشغيلية غير صالحة"
  },
  "Invalid source snapshot": {
    "en": "Invalid source snapshot",
    "ar": "لقطة المصدر غير صالحة"
  },
  "Invalid statement cursor or changed filters": {
    "en": "Invalid statement cursor or changed filters",
    "ar": "مؤشر كشف غير صالح أو تغيرت المرشحات"
  },
  "Invalid tax reporting period": {
    "en": "Invalid tax reporting period",
    "ar": "فترة التقرير الضريبي غير صالحة"
  },
  "Invalid tax/currency action": {
    "en": "Invalid tax/currency action",
    "ar": "إجراء ضريبة/عملة غير صالح"
  },
  "Invalid user status": {
    "en": "Invalid user status",
    "ar": "حالة المستخدم غير صالحة"
  },
  "Inventory": {
    "en": "Inventory",
    "ar": "المخزون"
  },
  "Inventory accounting requires PostgreSQL": {
    "en": "Inventory accounting requires PostgreSQL",
    "ar": "تتطلب محاسبة المخزون PostgreSQL"
  },
  "Inventory evidence changed; void and review replacement": {
    "en": "Inventory evidence changed; void and review replacement",
    "ar": "تغيرت أدلة المخزون؛ ألغ المسودة وراجع البديل"
  },
  "Inventory filters": {
    "en": "Inventory filters",
    "ar": "مرشحات المخزون"
  },
  "Inventory journal must balance": {
    "en": "Inventory journal must balance",
    "ar": "يجب أن يكون قيد المخزون متوازناً"
  },
  "Inventory movement conflicts with approved quantity, source or immutable-history rules. Reload and use the inventory workflow.": {
    "en": "Inventory movement conflicts with approved quantity, source or immutable-history rules. Reload and use the inventory workflow.",
    "ar": "تعارضت حركة المخزون مع الكمية المعتمدة أو المصدر أو قواعد السجل غير القابل للتغيير. أعد التحميل واستخدم مسار المخزون."
  },
  "Inventory openings or movements require review.": {
    "en": "Inventory openings or movements require review.",
    "ar": "تتطلب أرصدة المخزون الافتتاحية أو حركاته مراجعة."
  },
  "Inventory policy and mappings are immutable": {
    "en": "Inventory policy and mappings are immutable",
    "ar": "سياسة المخزون وتعييناته غير قابلة للتغيير"
  },
  "Inventory recorded-cost plan differs from integer monetary calculation": {
    "en": "Inventory recorded-cost plan differs from integer monetary calculation",
    "ar": "تختلف خطة التكلفة المسجلة للمخزون عن الحساب النقدي بالأعداد الصحيحة"
  },
  "Inventory value": {
    "en": "Inventory value",
    "ar": "قيمة المخزون"
  },
  "Inventory workflow changed; reload": {
    "en": "Inventory workflow changed; reload",
    "ar": "تغير مسار المخزون؛ أعد التحميل"
  },
  "Inventory workflow not found": {
    "en": "Inventory workflow not found",
    "ar": "مسار المخزون غير موجود"
  },
  "Inventory write conflicts with policy, source, quantity/value, period, approval or immutable history. Reload and retry safely.": {
    "en": "Inventory write conflicts with policy, source, quantity/value, period, approval or immutable history. Reload and retry safely.",
    "ar": "تعارضت كتابة المخزون مع السياسة أو المصدر أو الكمية/القيمة أو الفترة أو الاعتماد أو السجل غير القابل للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Inventory, invoices, and expenses look stable right now.": {
    "en": "Inventory, invoices, and expenses look stable right now.",
    "ar": "المخزون والفواتير والمصروفات مستقرة حالياً."
  },
  "Invoice": {
    "en": "Invoice",
    "ar": "الفاتورة"
  },
  "Invoice Age": {
    "en": "Invoice Age",
    "ar": "عمر الفاتورة"
  },
  "Invoice Preview": {
    "en": "Invoice Preview",
    "ar": "معاينة الفاتورة"
  },
  "Invoice bonus deleted and stock restored.": {
    "en": "Invoice bonus deleted and stock restored.",
    "ar": "تم حذف بونص الفاتورة واستعادة المخزون."
  },
  "Invoice bonus updated.": {
    "en": "Invoice bonus updated.",
    "ar": "تم تحديث بونص الفاتورة."
  },
  "Invoice date": {
    "en": "Invoice date",
    "ar": "تاريخ الفاتورة"
  },
  "Invoice date must be a valid YYYY-MM-DD date": {
    "en": "Invoice date must be a valid YYYY-MM-DD date",
    "ar": "يجب أن يكون تاريخ الفاتورة تاريخاً صالحاً بالتنسيق YYYY-MM-DD"
  },
  "Invoice debt {p0} | Due {p1} | {p2}": {
    "en": "Invoice debt {p0} | Due {p1} | {p2}",
    "ar": "دين الفاتورة {p0} | الاستحقاق {p1} | {p2}"
  },
  "Invoice face value lacks exact decimal evidence": {
    "en": "Invoice face value lacks exact decimal evidence",
    "ar": "لا تتوفر أدلة تثبت القيمة الاسمية للفاتورة بدقة عشرية"
  },
  "Invoice face value must be positive": {
    "en": "Invoice face value must be positive",
    "ar": "يجب أن تكون القيمة الاسمية للفاتورة موجبة"
  },
  "Invoice has no recognized original; use existing references or recognize it first": {
    "en": "Invoice has no recognized original; use existing references or recognize it first",
    "ar": "لا يوجد أصل معترف به للفاتورة؛ استخدم المراجع الموجودة أو اعترف بها أولاً"
  },
  "Invoice is already paid.": {
    "en": "Invoice is already paid.",
    "ar": "الفاتورة مدفوعة بالفعل."
  },
  "Invoice items": {
    "en": "Invoice items",
    "ar": "بنود الفاتورة"
  },
  "Invoice marked as paid.": {
    "en": "Invoice marked as paid.",
    "ar": "تم تحديد الفاتورة كمدفوعة."
  },
  "Invoice not found": {
    "en": "Invoice not found",
    "ar": "لم يتم العثور على الفاتورة"
  },
  "Invoice not found.": {
    "en": "Invoice not found.",
    "ar": "لم يتم العثور على الفاتورة."
  },
  "Invoice notes: {p0}": {
    "en": "Invoice notes: {p0}",
    "ar": "ملاحظات الفاتورة: {p0}"
  },
  "Invoice revenue": {
    "en": "Invoice revenue",
    "ar": "إيرادات الفواتير"
  },
  "Invoice total": {
    "en": "Invoice total",
    "ar": "إجمالي الفاتورة"
  },
  "Invoice total cannot be lower than recorded payments of {p0}. Delete or adjust payments first.": {
    "en": "Invoice total cannot be lower than recorded payments of {p0}. Delete or adjust payments first.",
    "ar": "لا يمكن أن يقل إجمالي الفاتورة عن الدفعات المسجلة البالغة {p0}. احذف الدفعات أو عدلها أولاً."
  },
  "Invoice total: {p0}": {
    "en": "Invoice total: {p0}",
    "ar": "إجمالي الفاتورة: {p0}"
  },
  "Invoice: {p0}": {
    "en": "Invoice: {p0}",
    "ar": "الفاتورة: {p0}"
  },
  "Invoices": {
    "en": "Invoices",
    "ar": "الفواتير"
  },
  "Issue date:": {
    "en": "Issue date:",
    "ar": "تاريخ الإصدار:"
  },
  "Items": {
    "en": "Items",
    "ar": "البنود"
  },
  "JSON collection is too large": {
    "en": "JSON collection is too large",
    "ar": "مجموعة JSON كبيرة جداً"
  },
  "JSON fallback is forbidden when NODE_ENV=production.": {
    "en": "JSON fallback is forbidden when NODE_ENV=production.",
    "ar": "يُحظر استخدام JSON كبديل في بيئة الإنتاج."
  },
  "JSON import value validation failed ({p0} record mismatch groups, {p1} aggregate mismatches).": {
    "en": "JSON import value validation failed ({p0} record mismatch groups, {p1} aggregate mismatches).",
    "ar": "فشل التحقق من قيم استيراد JSON (مجموعات سجلات غير متطابقة: {p0}، وإجماليات غير متطابقة: {p1})."
  },
  "JSON nesting is too deep": {
    "en": "JSON nesting is too deep",
    "ar": "تداخل JSON عميق جداً"
  },
  "JSON object is too large": {
    "en": "JSON object is too large",
    "ar": "كائن JSON كبير جداً"
  },
  "Journal API reference": {
    "en": "Journal API reference",
    "ar": "مرجع API للقيد"
  },
  "Journal Entries": {
    "en": "Journal Entries",
    "ar": "القيود اليومية"
  },
  "Journal amounts must be nonnegative decimal strings with at most three decimal places": {
    "en": "Journal amounts must be nonnegative decimal strings with at most three decimal places",
    "ar": "يجب أن تكون مبالغ القيد نصوصاً عشرية غير سالبة لا تتجاوز ثلاث منازل عشرية"
  },
  "Journal author is required": {
    "en": "Journal author is required",
    "ar": "يلزم محرر القيد"
  },
  "Journal changed; reload before continuing": {
    "en": "Journal changed; reload before continuing",
    "ar": "تغير القيد؛ أعد التحميل قبل المتابعة"
  },
  "Journal conflicts with balancing, period, account, source, revision or immutable-state rules. Reload and verify the request.": {
    "en": "Journal conflicts with balancing, period, account, source, revision or immutable-state rules. Reload and verify the request.",
    "ar": "تعارض القيد مع قواعد التوازن أو الفترة أو الحساب أو المصدر أو المراجعة أو الحالة غير القابلة للتغيير. أعد التحميل وتحقق من الطلب."
  },
  "Journal details": {
    "en": "Journal details",
    "ar": "تفاصيل القيد"
  },
  "Journal details could not be loaded.": {
    "en": "Journal details could not be loaded.",
    "ar": "تعذر تحميل تفاصيل القيد."
  },
  "Journal entries could not be loaded.": {
    "en": "Journal entries could not be loaded.",
    "ar": "تعذر تحميل القيود اليومية."
  },
  "Journal is not an eligible AP original": {
    "en": "Journal is not an eligible AP original",
    "ar": "القيد ليس أصلاً مؤهلاً للحسابات الدائنة"
  },
  "Journal is not an eligible AR original": {
    "en": "Journal is not an eligible AR original",
    "ar": "القيد ليس أصلاً مؤهلاً للحسابات المدينة"
  },
  "Journal lines": {
    "en": "Journal lines",
    "ar": "سطور القيد"
  },
  "Journal navigation": {
    "en": "Journal navigation",
    "ar": "التنقل بين القيود"
  },
  "Journal not found": {
    "en": "Journal not found",
    "ar": "القيد غير موجود"
  },
  "Journal not found.": {
    "en": "Journal not found.",
    "ar": "القيد غير موجود."
  },
  "Journal number": {
    "en": "Journal number",
    "ar": "رقم القيد"
  },
  "Journal reference": {
    "en": "Journal reference",
    "ar": "مرجع القيد"
  },
  "Journal requires an array of at most 500 lines": {
    "en": "Journal requires an array of at most 500 lines",
    "ar": "يتطلب القيد مصفوفة لا تتجاوز 500 سطر"
  },
  "Journal requires at least two non-zero balanced debit and credit lines": {
    "en": "Journal requires at least two non-zero balanced debit and credit lines",
    "ar": "يتطلب القيد سطرين غير صفريين على الأقل مع توازن المدين والدائن"
  },
  "Journals require PostgreSQL storage": {
    "en": "Journals require PostgreSQL storage",
    "ar": "تتطلب القيود تخزين PostgreSQL"
  },
  "Journals require an available PostgreSQL service.": {
    "en": "Journals require an available PostgreSQL service.",
    "ar": "يتطلب عرض القيود خدمة PostgreSQL متاحة."
  },
  "Jumhouria Bank": {
    "en": "Jumhouria Bank",
    "ar": "مصرف الجمهورية"
  },
  "LYD account statement": {
    "en": "LYD account statement",
    "ar": "كشف حساب LYD"
  },
  "Leave blank to keep current": {
    "en": "Leave blank to keep current",
    "ar": "اتركه فارغاً للإبقاء على الحالي"
  },
  "Ledger": {
    "en": "Ledger",
    "ar": "دفتر الأستاذ"
  },
  "Ledger account changed; reload before deleting": {
    "en": "Ledger account changed; reload before deleting",
    "ar": "تغير حساب دفتر الأستاذ؛ أعد التحميل قبل الحذف"
  },
  "Ledger account changed; reload before editing": {
    "en": "Ledger account changed; reload before editing",
    "ar": "تغير حساب دفتر الأستاذ؛ أعد التحميل قبل التعديل"
  },
  "Ledger account conflicts with an existing code, hierarchy, reference or immutable classification. Reload and verify the request.": {
    "en": "Ledger account conflicts with an existing code, hierarchy, reference or immutable classification. Reload and verify the request.",
    "ar": "تعارض حساب دفتر الأستاذ مع رمز موجود أو التسلسل الهرمي أو مرجع أو تصنيف غير قابل للتغيير. أعد التحميل وتحقق من الطلب."
  },
  "Ledger account not found": {
    "en": "Ledger account not found",
    "ar": "حساب دفتر الأستاذ غير موجود"
  },
  "Ledger accounts require PostgreSQL storage": {
    "en": "Ledger accounts require PostgreSQL storage",
    "ar": "تتطلب حسابات الأستاذ تخزين PostgreSQL"
  },
  "Ledger cursor is outside the accounting period": {
    "en": "Ledger cursor is outside the accounting period",
    "ar": "مؤشر دفتر الأستاذ خارج الفترة المحاسبية"
  },
  "Ledger dates reversed": {
    "en": "Ledger dates reversed",
    "ar": "تواريخ دفتر المخزون معكوسة"
  },
  "Ledger navigation": {
    "en": "Ledger navigation",
    "ar": "التنقل إلى دفتر الأستاذ"
  },
  "Ledger page limit must be 1–100": {
    "en": "Ledger page limit must be 1–100",
    "ar": "يجب أن يكون حجم صفحة دفتر الأستاذ بين 1 و100"
  },
  "Legacy payment belongs to another invoice": {
    "en": "Legacy payment belongs to another invoice",
    "ar": "تخص الدفعة القديمة فاتورة أخرى"
  },
  "Legacy payment must use its mapped operational account": {
    "en": "Legacy payment must use its mapped operational account",
    "ar": "يجب أن تستخدم الدفعة القديمة حسابها التشغيلي المرتبط"
  },
  "Legacy payment not found": {
    "en": "Legacy payment not found",
    "ar": "الدفعة القديمة غير موجودة"
  },
  "Liability": {
    "en": "Liability",
    "ar": "التزام"
  },
  "Liability-increasing documents and legacy invoice-bound payments cannot carry explicit allocation plans": {
    "en": "Liability-increasing documents and legacy invoice-bound payments cannot carry explicit allocation plans",
    "ar": "لا يجوز للمستندات التي تزيد الالتزام والمدفوعات القديمة المرتبطة بفواتير أن تتضمن خطط توزيع صريحة"
  },
  "Libyan dinar": {
    "en": "Libyan dinar",
    "ar": "دينار ليبي"
  },
  "Lifecycle events": {
    "en": "Lifecycle events",
    "ar": "أحداث دورة الحياة"
  },
  "Light mode enabled.": {
    "en": "Light mode enabled.",
    "ar": "تم تفعيل الوضع الفاتح."
  },
  "Limit {p0}": {
    "en": "Limit {p0}",
    "ar": "الحد {p0}"
  },
  "Line Total": {
    "en": "Line Total",
    "ar": "إجمالي البند"
  },
  "Linked Products": {
    "en": "Linked Products",
    "ar": "المنتجات المرتبطة"
  },
  "Linked product sales": {
    "en": "Linked product sales",
    "ar": "مبيعات المنتجات المرتبطة"
  },
  "Load the customer account statement first.": {
    "en": "Load the client account statement first.",
    "ar": "حمّل كشف حساب العميل أولاً."
  },
  "Loading account details…": {
    "en": "Loading account details…",
    "ar": "جارٍ تحميل تفاصيل الحساب…"
  },
  "Loading account directory…": {
    "en": "Loading account directory…",
    "ar": "جارٍ تحميل دليل الحسابات…"
  },
  "Loading accounting calendar…": {
    "en": "Loading accounting calendar…",
    "ar": "جارٍ تحميل التقويم المحاسبي…"
  },
  "Loading accounts…": {
    "en": "Loading accounts…",
    "ar": "جارٍ تحميل الحسابات…"
  },
  "Loading customer statement…": {
    "en": "Loading client statement…",
    "ar": "جارٍ تحميل كشف الحساب…"
  },
  "Loading journal details…": {
    "en": "Loading journal details…",
    "ar": "جارٍ تحميل تفاصيل القيد…"
  },
  "Loading journal entries…": {
    "en": "Loading journal entries…",
    "ar": "جارٍ تحميل القيود اليومية…"
  },
  "Loading posted report…": {
    "en": "Loading posted report…",
    "ar": "جارٍ تحميل التقرير المحاسبي…"
  },
  "Local metadata search; all accounts loaded.": {
    "en": "Local metadata search; all accounts loaded.",
    "ar": "بحث محلي في البيانات الوصفية؛ تم تحميل جميع الحسابات."
  },
  "Local session creation requires its raw token.": {
    "en": "Local session creation requires its raw token.",
    "ar": "يتطلب إنشاء الجلسة المحلية رمزها الأصلي."
  },
  "Locked": {
    "en": "Locked",
    "ar": "مقفلة"
  },
  "Logout": {
    "en": "Logout",
    "ar": "تسجيل الخروج"
  },
  "Low Stock": {
    "en": "Low Stock",
    "ar": "مخزون منخفض"
  },
  "Low stock": {
    "en": "Low stock",
    "ar": "مخزون منخفض"
  },
  "Main Cashbox": {
    "en": "Main Cashbox",
    "ar": "الصندوق الرئيسي"
  },
  "Main cashbox": {
    "en": "Main cashbox",
    "ar": "الصندوق الرئيسي"
  },
  "Main navigation": {
    "en": "Main navigation",
    "ar": "التنقل الرئيسي"
  },
  "Manage partner agreements and profit sharing.": {
    "en": "Manage partner agreements and profit sharing.",
    "ar": "إدارة اتفاقيات الشركاء وتقاسم الأرباح."
  },
  "Manage representatives and their assigned customers.": {
    "en": "Manage representatives and their assigned clients.",
    "ar": "إدارة المندوبين والعملاء المعيّنين لهم."
  },
  "Manager": {
    "en": "Manager",
    "ar": "مدير"
  },
  "Mapped cash settlement workflow not found": {
    "en": "Mapped cash settlement workflow not found",
    "ar": "مسار التسوية النقدية المرتبط غير موجود"
  },
  "Mapped cash/bank journal not found": {
    "en": "Mapped cash/bank journal not found",
    "ar": "قيد النقدية/البنك المرتبط غير موجود"
  },
  "Mark paid": {
    "en": "Mark paid",
    "ar": "تحديد كمدفوع"
  },
  "Medical Rep": {
    "en": "Medical Rep",
    "ar": "المندوب"
  },
  "Medical Reps": {
    "en": "Medical Reps",
    "ar": "المندوبين"
  },
  "Medical rep created.": {
    "en": "Medical rep created.",
    "ar": "تم إنشاء المندوب."
  },
  "Medical rep deleted. Customers were kept and unassigned.": {
    "en": "Medical rep deleted. Clients were kept and unassigned.",
    "ar": "تم حذف المندوب. تم الاحتفاظ بالعملاء وإلغاء تعيينهم."
  },
  "Medical rep name is required": {
    "en": "Medical rep name is required",
    "ar": "اسم المندوب مطلوب"
  },
  "Medical rep not found": {
    "en": "Medical rep not found",
    "ar": "لم يتم العثور على المندوب"
  },
  "Medical rep updated.": {
    "en": "Medical rep updated.",
    "ar": "تم تحديث المندوب."
  },
  "Medicine": {
    "en": "Medicine",
    "ar": "الدواء"
  },
  "Medicine Inventory": {
    "en": "Medicine Inventory",
    "ar": "مخزون الأدوية"
  },
  "Medicine added.": {
    "en": "Medicine added.",
    "ar": "تمت إضافة الدواء."
  },
  "Medicine batch": {
    "en": "Medicine batch",
    "ar": "تشغيلة الدواء"
  },
  "Medicine batch deleted.": {
    "en": "Medicine batch deleted.",
    "ar": "تم حذف تشغيلة الدواء."
  },
  "Medicine batch not found": {
    "en": "Medicine batch not found",
    "ar": "لم يتم العثور على تشغيلة الدواء"
  },
  "Medicine name": {
    "en": "Medicine name",
    "ar": "اسم الدواء"
  },
  "Medicine not found": {
    "en": "Medicine not found",
    "ar": "لم يتم العثور على الدواء"
  },
  "Medicine updated.": {
    "en": "Medicine updated.",
    "ar": "تم تحديث الدواء."
  },
  "Medicine, batch, customer, invoice": {
    "en": "Medicine, batch, customer, invoice",
    "ar": "دواء، تشغيلة، عميل، فاتورة"
  },
  "Method": {
    "en": "Method",
    "ar": "الطريقة"
  },
  "Method not allowed": {
    "en": "Method not allowed",
    "ar": "الطريقة غير مسموح بها"
  },
  "Method: {p0}": {
    "en": "Method: {p0}",
    "ar": "الطريقة: {p0}"
  },
  "Mismatched accounting report": {
    "en": "Mismatched accounting report",
    "ar": "التقرير المحاسبي غير متطابق"
  },
  "Mismatched journal detail": {
    "en": "Mismatched journal detail",
    "ar": "تفاصيل القيد غير متطابقة"
  },
  "Mismatched ledger account": {
    "en": "Mismatched ledger account",
    "ar": "حساب الأستاذ غير متطابق"
  },
  "Missing JsonBackupSnapshot row": {
    "en": "Missing JsonBackupSnapshot row",
    "ar": "صف JsonBackupSnapshot غير موجود"
  },
  "Missing Trial Balance totals": {
    "en": "Missing Trial Balance totals",
    "ar": "إجماليات ميزان المراجعة مفقودة"
  },
  "Missing balance": {
    "en": "Missing balance",
    "ar": "الرصيد مفقود"
  },
  "Missing journal lines": {
    "en": "Missing journal lines",
    "ar": "سطور القيد غير موجودة"
  },
  "Missing prepared historical snapshot": {
    "en": "Missing prepared historical snapshot",
    "ar": "اللقطة التاريخية المُعدّة غير موجودة"
  },
  "Module not found": {
    "en": "Module not found",
    "ar": "لم يتم العثور على الوحدة"
  },
  "Modules": {
    "en": "Modules",
    "ar": "الوحدات"
  },
  "Month": {
    "en": "Month",
    "ar": "الشهر"
  },
  "Monthly expenses are high: {p0} vs {p1} sales.": {
    "en": "Monthly expenses are high: {p0} vs {p1} sales.",
    "ar": "المصروفات الشهرية مرتفعة: {p0} مقابل مبيعات بقيمة {p1}."
  },
  "Movement difference": {
    "en": "Movement difference",
    "ar": "فرق الحركة"
  },
  "My Account": {
    "en": "My Account",
    "ar": "حسابي"
  },
  "N/A": {
    "en": "N/A",
    "ar": "غير متاح"
  },
  "Name": {
    "en": "Name",
    "ar": "الاسم"
  },
  "Name and phone are required": {
    "en": "Name and phone are required",
    "ar": "الاسم والهاتف مطلوبان"
  },
  "Name, email, role, and password are required": {
    "en": "Name, email, role, and password are required",
    "ar": "الاسم والبريد الإلكتروني والدور وكلمة المرور مطلوبة"
  },
  "Narration": {
    "en": "Narration",
    "ar": "البيان"
  },
  "Near Expiry": {
    "en": "Near Expiry",
    "ar": "قرب انتهاء الصلاحية"
  },
  "Near expiry": {
    "en": "Near expiry",
    "ar": "قرب انتهاء الصلاحية"
  },
  "Nearest Due Date": {
    "en": "Nearest Due Date",
    "ar": "أقرب تاريخ استحقاق"
  },
  "Nearest due date": {
    "en": "Nearest due date",
    "ar": "أقرب تاريخ استحقاق"
  },
  "Net paid": {
    "en": "Net paid",
    "ar": "صافي المدفوع"
  },
  "Net paid amount": {
    "en": "Net paid amount",
    "ar": "صافي المبلغ المدفوع"
  },
  "Net profit estimate — All time": {
    "en": "Net profit estimate — All time",
    "ar": "صافي الربح التقديري — كل الفترات"
  },
  "Net salary amount is calculated from the approved salary components and cannot be changed by the client": {
    "en": "Net salary amount is calculated from the approved salary components and cannot be changed by the client",
    "ar": "يُحسب صافي الراتب من مكوناته المعتمدة ولا يمكن للعميل تغييره"
  },
  "Net salary amount must be greater than zero": {
    "en": "Net salary amount must be greater than zero",
    "ar": "يجب أن يكون صافي الراتب أكبر من صفر"
  },
  "New Sale": {
    "en": "New Sale",
    "ar": "بيع جديد"
  },
  "New barcode ready. Fill the medicine details and save.": {
    "en": "New barcode ready. Fill the medicine details and save.",
    "ar": "الباركود الجديد جاهز. أكمل بيانات الدواء واحفظها."
  },
  "New password": {
    "en": "New password",
    "ar": "كلمة مرور جديدة"
  },
  "New password and confirmation do not match.": {
    "en": "New password and confirmation do not match.",
    "ar": "كلمة المرور الجديدة وتأكيدها غير متطابقين."
  },
  "New sale": {
    "en": "New sale",
    "ar": "بيع جديد"
  },
  "Next": {
    "en": "Next",
    "ar": "التالي"
  },
  "Next fiscal years page": {
    "en": "Next fiscal years page",
    "ar": "صفحة السنوات المالية التالية"
  },
  "Next page": {
    "en": "Next page",
    "ar": "الصفحة التالية"
  },
  "Next periods page": {
    "en": "Next periods page",
    "ar": "صفحة الفترات التالية"
  },
  "No SKU": {
    "en": "No SKU",
    "ar": "لا يوجد رمز صنف"
  },
  "No account transactions yet.": {
    "en": "No account transactions yet.",
    "ar": "لا توجد حركات حسابات بعد."
  },
  "No accounting periods are configured for this fiscal year.": {
    "en": "No accounting periods are configured for this fiscal year.",
    "ar": "لا توجد فترات محاسبية مُعدّة لهذه السنة المالية."
  },
  "No accounts match these filters.": {
    "en": "No accounts match these filters.",
    "ar": "لا توجد حسابات تطابق هذه المرشحات."
  },
  "No accounts on this page.": {
    "en": "No accounts on this page.",
    "ar": "لا توجد حسابات في هذه الصفحة."
  },
  "No active administrator with usable credentials exists. Configure ALNAWAA_BOOTSTRAP_ADMIN_EMAIL and ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD before starting the ERP.": {
    "en": "No active administrator with usable credentials exists. Configure ALNAWAA_BOOTSTRAP_ADMIN_EMAIL and ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD before starting the ERP.",
    "ar": "لا يوجد مدير نشط ببيانات دخول قابلة للاستخدام. هيئ ALNAWAA_BOOTSTRAP_ADMIN_EMAIL وALNAWAA_BOOTSTRAP_ADMIN_PASSWORD قبل بدء النظام."
  },
  "No active alerts": {
    "en": "No active alerts",
    "ar": "لا توجد تنبيهات نشطة"
  },
  "No address": {
    "en": "No address",
    "ar": "لا يوجد عنوان"
  },
  "No audit activity yet.": {
    "en": "No audit activity yet.",
    "ar": "لا يوجد نشاط تدقيق بعد."
  },
  "No balances.": {
    "en": "No balances.",
    "ar": "لا توجد أرصدة."
  },
  "No bank accounts configured.": {
    "en": "No bank accounts configured.",
    "ar": "لا توجد حسابات بنكية مُعدّة."
  },
  "No batches expiring in the next 180 days.": {
    "en": "No batches expiring in the next 180 days.",
    "ar": "لا توجد تشغيلات تنتهي صلاحيتها خلال 180 يوماً القادمة."
  },
  "No bonus items": {
    "en": "No bonus items",
    "ar": "لا توجد أصناف بونص"
  },
  "No bonus items.": {
    "en": "No bonus items.",
    "ar": "لا توجد أصناف بونص."
  },
  "No bonus records match the selected filters.": {
    "en": "No bonus records match the selected filters.",
    "ar": "لا توجد سجلات بونص تطابق المرشحات المحددة."
  },
  "No cashbox or bank account is configured": {
    "en": "No cashbox or bank account is configured",
    "ar": "لم يتم إعداد صندوق أو حساب بنكي"
  },
  "No child accounts": {
    "en": "No child accounts",
    "ar": "لا توجد حسابات فرعية"
  },
  "No configurable features for this role.": {
    "en": "No configurable features for this role.",
    "ar": "لا توجد ميزات قابلة للتعديل لهذا الدور."
  },
  "No credit limit": {
    "en": "No credit limit",
    "ar": "لا يوجد حد ائتماني"
  },
  "No customer balances yet.": {
    "en": "No customer balances yet.",
    "ar": "لا توجد أرصدة عملاء بعد."
  },
  "No customer debts match these filters.": {
    "en": "No client debts match these filters.",
    "ar": "لا توجد ديون عملاء تطابق هذه المرشحات."
  },
  "No customers assigned to this medical rep.": {
    "en": "No clients assigned to this medical rep.",
    "ar": "لا يوجد عملاء معينون لهذا المندوب."
  },
  "No customers available": {
    "en": "No clients available",
    "ar": "لا يوجد عملاء متاحون"
  },
  "No customers match this search.": {
    "en": "No clients match this search.",
    "ar": "لا يوجد عملاء يطابقون هذا البحث."
  },
  "No delivery receipt exists for this invoice yet.": {
    "en": "No delivery receipt exists for this invoice yet.",
    "ar": "لا يوجد إيصال تسليم لهذه الفاتورة بعد."
  },
  "No email": {
    "en": "No email",
    "ar": "لا يوجد بريد إلكتروني"
  },
  "No existing customers are available.": {
    "en": "No existing clients are available.",
    "ar": "لا يوجد عملاء حاليون متاحون."
  },
  "No file selected": {
    "en": "No file selected",
    "ar": "لم يتم اختيار ملف"
  },
  "No financial transactions during this period.": {
    "en": "No financial transactions during this period.",
    "ar": "لا توجد حركات مالية خلال هذه الفترة."
  },
  "No fiscal years are configured.": {
    "en": "No fiscal years are configured.",
    "ar": "لا توجد سنوات مالية مُعدّة."
  },
  "No general expenses yet.": {
    "en": "No general expenses yet.",
    "ar": "لا توجد مصروفات عامة بعد."
  },
  "No history": {
    "en": "No history",
    "ar": "لا يوجد سجل"
  },
  "No invoices for this customer.": {
    "en": "No invoices for this client.",
    "ar": "لا توجد فواتير لهذا العميل."
  },
  "No invoices match this search.": {
    "en": "No invoices match this search.",
    "ar": "لا توجد فواتير تطابق هذا البحث."
  },
  "No journals on this page.": {
    "en": "No journals on this page.",
    "ar": "لا توجد قيود في هذه الصفحة."
  },
  "No lifecycle events returned.": {
    "en": "No lifecycle events returned.",
    "ar": "لم يُرجع الخادم أحداث دورة حياة."
  },
  "No limit": {
    "en": "No limit",
    "ar": "لا يوجد حد"
  },
  "No limit configured": {
    "en": "No limit configured",
    "ar": "لم يتم تحديد حد"
  },
  "No medical reps match this search.": {
    "en": "No medical reps match this search.",
    "ar": "لا يوجد مندوبون يطابقون هذا البحث."
  },
  "No medicine found for barcode {p0}.": {
    "en": "No medicine found for barcode {p0}.",
    "ar": "لم يتم العثور على دواء للباركود {p0}."
  },
  "No medicine found for barcode {p0}. Add it in Inventory first.": {
    "en": "No medicine found for barcode {p0}. Add it in Inventory first.",
    "ar": "لم يتم العثور على دواء للباركود {p0}. أضفه إلى المخزون أولاً."
  },
  "No medicines match this view.": {
    "en": "No medicines match this view.",
    "ar": "لا توجد أدوية تطابق هذا العرض."
  },
  "No open invoices": {
    "en": "No open invoices",
    "ar": "لا توجد فواتير مفتوحة"
  },
  "No open invoices.": {
    "en": "No open invoices.",
    "ar": "لا توجد فواتير مفتوحة."
  },
  "No other reps": {
    "en": "No other reps",
    "ar": "لا يوجد مندوبون آخرون"
  },
  "No parent": {
    "en": "No parent",
    "ar": "لا يوجد حساب أب"
  },
  "No partners match this search.": {
    "en": "No partners match this search.",
    "ar": "لا يوجد شركاء يطابقون هذا البحث."
  },
  "No payment receipts yet.": {
    "en": "No payment receipts yet.",
    "ar": "لا توجد إيصالات قبض بعد."
  },
  "No payments for this customer.": {
    "en": "No payments for this client.",
    "ar": "لا توجد دفعات لهذا العميل."
  },
  "No posted journal movements in this period. Opening balances may still exist.": {
    "en": "No posted journal movements in this period. Opening balances may still exist.",
    "ar": "لا توجد حركات قيود مُرحّلة في هذه الفترة. قد توجد أرصدة افتتاحية."
  },
  "No posting accounts are available. No balances have been estimated.": {
    "en": "No posting accounts are available. No balances have been estimated.",
    "ar": "لا توجد حسابات ترحيل متاحة. لم تُقدّر أي أرصدة."
  },
  "No posting metadata available.": {
    "en": "No posting metadata available.",
    "ar": "لا تتوفر بيانات وصفية للترحيل."
  },
  "No products linked to this partner yet.": {
    "en": "No products linked to this partner yet.",
    "ar": "لا توجد منتجات مرتبطة بهذا الشريك بعد."
  },
  "No purchase records match this search.": {
    "en": "No purchase records match this search.",
    "ar": "لا توجد سجلات مشتريات تطابق هذا البحث."
  },
  "No references": {
    "en": "No references",
    "ar": "لا توجد مراجع"
  },
  "No salary payments yet.": {
    "en": "No salary payments yet.",
    "ar": "لا توجد مدفوعات رواتب بعد."
  },
  "No sales data yet.": {
    "en": "No sales data yet.",
    "ar": "لا توجد بيانات مبيعات بعد."
  },
  "No sales match this search.": {
    "en": "No sales match this search.",
    "ar": "لا توجد مبيعات تطابق هذا البحث."
  },
  "No sales yet.": {
    "en": "No sales yet.",
    "ar": "لا توجد مبيعات بعد."
  },
  "No snapshot supplied": {
    "en": "No snapshot supplied",
    "ar": "لم تُقدم لقطة"
  },
  "No source reference": {
    "en": "No source reference",
    "ar": "لا يوجد مرجع مصدر"
  },
  "No stock alerts right now.": {
    "en": "No stock alerts right now.",
    "ar": "لا توجد تنبيهات للمخزون حالياً."
  },
  "No supplier balances yet.": {
    "en": "No supplier balances yet.",
    "ar": "لا توجد أرصدة موردين بعد."
  },
  "No suppliers match this search.": {
    "en": "No suppliers match this search.",
    "ar": "لا يوجد موردون يطابقون هذا البحث."
  },
  "No territory specified": {
    "en": "No territory specified",
    "ar": "لم تحدد منطقة"
  },
  "No transfers yet.": {
    "en": "No transfers yet.",
    "ar": "لا توجد تحويلات بعد."
  },
  "No users match this search.": {
    "en": "No users match this search.",
    "ar": "لا يوجد مستخدمون يطابقون هذا البحث."
  },
  "No vendor expenses yet.": {
    "en": "No vendor expenses yet.",
    "ar": "لا توجد مصروفات موردين خدميين بعد."
  },
  "No withdrawals yet.": {
    "en": "No withdrawals yet.",
    "ar": "لا توجد مسحوبات بعد."
  },
  "Normal side": {
    "en": "Normal side",
    "ar": "الجانب الطبيعي"
  },
  "A staged idempotent write requires PostgreSQL storage.": {"en": "A staged idempotent write requires PostgreSQL storage.", "ar": "تتطلب عملية الكتابة المحمية من التكرار تخزين PostgreSQL."},
  "Valid non-negative LYD amount required": {"en": "Valid non-negative LYD amount required", "ar": "يلزم إدخال مبلغ صالح غير سالب بالدينار الليبي."},
  "Payment date must be a valid YYYY-MM-DD date": {"en": "Payment date must be a valid YYYY-MM-DD date", "ar": "يجب إدخال تاريخ دفع صالح بتنسيق YYYY-MM-DD."},
  "Payment date belongs to a closed accounting period": {"en": "Payment date belongs to a closed accounting period", "ar": "يقع تاريخ الدفع في فترة محاسبية مغلقة."},
  "Payment has no valid recorded date": {"en": "Payment has no valid recorded date", "ar": "لا يوجد تاريخ مسجل صالح لهذه الدفعة."},
  "Accounting operation failed": {"en": "Accounting operation failed", "ar": "تعذر إكمال العملية المحاسبية."},
  "Payment date": {"en": "Payment date", "ar": "تاريخ الدفع"},
  "financial.unauthorized": {"en": "Restricted", "ar": "مقيّد"},
  "financial.ownInvoices": {"en": "Debt on your invoices", "ar": "ديون فواتيرك"},
  "financial.incomplete": {"en": "Incomplete data", "ar": "بيانات غير مكتملة"},
  "Not available": {
    "en": "Not available",
    "ar": "غير متاح"
  },
  "Notes": {
    "en": "Notes",
    "ar": "ملاحظات"
  },
  "Notes:": {
    "en": "Notes:",
    "ar": "ملاحظات:"
  },
  "Off": {
    "en": "Off",
    "ar": "متوقف"
  },
  "Office supplies": {
    "en": "Office supplies",
    "ar": "مستلزمات مكتبية"
  },
  "One or more selected customers were not found": {
    "en": "One or more selected customers were not found",
    "ar": "لم يتم العثور على عميل واحد أو أكثر من العملاء المحددين"
  },
  "Only an approved AP request can post": {
    "en": "Only an approved AP request can post",
    "ar": "يمكن ترحيل طلب الحسابات الدائنة المعتمد فقط"
  },
  "Only an approved AR request can post": {
    "en": "Only an approved AR request can post",
    "ar": "يمكن ترحيل طلب الحسابات المدينة المعتمد فقط"
  },
  "Only an authorized manager may override the configured medicine price": {
    "en": "Only an authorized manager may override the configured medicine price",
    "ar": "لا يجوز تجاوز سعر الدواء المحدد إلا بواسطة مدير مخول"
  },
  "Only an authorized manager may set or change a customer credit limit": {
    "en": "Only an authorized manager may set or change a customer credit limit",
    "ar": "لا يجوز تحديد الحد الائتماني للعميل أو تغييره إلا بواسطة مدير مخول"
  },
  "Only an unreversed posted original can be reversed": {
    "en": "Only an unreversed posted original can be reversed",
    "ar": "يمكن عكس الأصل المُرحّل الذي لم يُعكس فقط"
  },
  "Only approved asset workflows can post": {
    "en": "Only approved asset workflows can post",
    "ar": "يمكن ترحيل مسارات الأصول المعتمدة فقط"
  },
  "Only approved cash movements can post": {
    "en": "Only approved cash movements can post",
    "ar": "يمكن ترحيل الحركات النقدية المعتمدة فقط"
  },
  "Only approved expense/revenue workflows can post": {
    "en": "Only approved expense/revenue workflows can post",
    "ar": "يمكن ترحيل مسارات المصروفات/الإيرادات المعتمدة فقط"
  },
  "Only approved inventory can post": {
    "en": "Only approved inventory can post",
    "ar": "يمكن ترحيل المخزون المعتمد فقط"
  },
  "Only approved purchase requests can post": {
    "en": "Only approved purchase requests can post",
    "ar": "يمكن ترحيل طلبات المشتريات المعتمدة فقط"
  },
  "Only approved sales requests can post": {
    "en": "Only approved sales requests can post",
    "ar": "يمكن ترحيل طلبات المبيعات المعتمدة فقط"
  },
  "Only approved snapshots can seal": {
    "en": "Only approved snapshots can seal",
    "ar": "يمكن ختم اللقطات المعتمدة فقط"
  },
  "Only approved tax/FX workflows post": {
    "en": "Only approved tax/FX workflows post",
    "ar": "يمكن ترحيل مسارات الضريبة/الصرف المعتمدة فقط"
  },
  "Only explicitly approved recorded-transaction-cost is implemented; no FIFO, average or standard-cost default": {
    "en": "Only explicitly approved recorded-transaction-cost is implemented; no FIFO, average or standard-cost default",
    "ar": "تُدعم فقط تكلفة المعاملة المسجلة المعتمدة صراحةً؛ لا توجد تكلفة افتراضية وفق الوارد أولاً أو المتوسط أو المعيار"
  },
  "Only posted customer receipts can reverse": {
    "en": "Only posted customer receipts can reverse",
    "ar": "يمكن عكس إيصالات العملاء المُرحّلة فقط"
  },
  "Only posted purchase can reverse": {
    "en": "Only posted purchase can reverse",
    "ar": "يمكن عكس المشتريات المُرحّلة فقط"
  },
  "Only posted sales can reverse": {
    "en": "Only posted sales can reverse",
    "ar": "يمكن عكس المبيعات المُرحّلة فقط"
  },
  "Only posted supplier payments can reverse": {
    "en": "Only posted supplier payments can reverse",
    "ar": "يمكن عكس دفعات الموردين المُرحّلة فقط"
  },
  "Only unreversed posted actions may reverse": {
    "en": "Only unreversed posted actions may reverse",
    "ar": "يمكن عكس الإجراءات المُرحّلة التي لم تُعكس فقط"
  },
  "Only unreversed posted asset events can reverse": {
    "en": "Only unreversed posted asset events can reverse",
    "ar": "يمكن عكس أحداث الأصول المُرحّلة التي لم تُعكس فقط"
  },
  "Only unreversed posted inventory may reverse": {
    "en": "Only unreversed posted inventory may reverse",
    "ar": "يمكن عكس المخزون المُرحّل الذي لم يُعكس فقط"
  },
  "Only unreversed posted tax/FX actions reverse": {
    "en": "Only unreversed posted tax/FX actions reverse",
    "ar": "يمكن عكس إجراءات الضريبة/الصرف المُرحّلة التي لم تُعكس فقط"
  },
  "Open": {
    "en": "Open",
    "ar": "مفتوحة"
  },
  "Open General Ledger": {
    "en": "Open General Ledger",
    "ar": "فتح دفتر الأستاذ"
  },
  "Open a journal reference to view its read-only details. The selected report period and ledger page are retained.": {
    "en": "Open a journal reference to view its read-only details. The selected report period and ledger page are retained.",
    "ar": "افتح مرجع القيد لعرض تفاصيله للقراءة فقط. تبقى فترة التقرير المحددة وصفحة دفتر الأستاذ محفوظتين."
  },
  "Open an invoice first.": {
    "en": "Open an invoice first.",
    "ar": "افتح فاتورة أولاً."
  },
  "Open customer balances": {
    "en": "Open customer balances",
    "ar": "أرصدة العملاء المفتوحة"
  },
  "Open customers": {
    "en": "Open clients",
    "ar": "عملاء بأرصدة مفتوحة"
  },
  "Open inventory": {
    "en": "Open inventory",
    "ar": "فتح المخزون"
  },
  "Open invoices": {
    "en": "Open invoices",
    "ar": "فواتير مفتوحة"
  },
  "Open journal details": {
    "en": "Open journal details",
    "ar": "فتح تفاصيل القيد"
  },
  "Open supplier balances": {
    "en": "Open supplier balances",
    "ar": "أرصدة الموردين المفتوحة"
  },
  "Open user menu": {
    "en": "Open user menu",
    "ar": "فتح قائمة المستخدم"
  },
  "Opened from Chart of Accounts. Return to the chart to choose another account.": {
    "en": "Opened from Chart of Accounts. Return to the chart to choose another account.",
    "ar": "فُتح الحساب من دليل الحسابات. عُد إلى الدليل لاختيار حساب آخر."
  },
  "Opened from Chart of Accounts. You can also choose an account from the current Trial Balance page.": {
    "en": "Opened from Chart of Accounts. You can also choose an account from the current Trial Balance page.",
    "ar": "فُتح الحساب من دليل الحسابات. يمكنك أيضاً اختيار حساب من صفحة ميزان المراجعة الحالية."
  },
  "Opening Balance": {
    "en": "Opening Balance",
    "ar": "الرصيد الافتتاحي"
  },
  "Opening balance": {
    "en": "Opening balance",
    "ar": "الرصيد الافتتاحي"
  },
  "Opening balances": {
    "en": "Opening balances",
    "ar": "الأرصدة الافتتاحية"
  },
  "Opening credit": {
    "en": "Opening credit",
    "ar": "افتتاحي دائن"
  },
  "Opening debit": {
    "en": "Opening debit",
    "ar": "افتتاحي مدين"
  },
  "Opening difference": {
    "en": "Opening difference",
    "ar": "الفرق الافتتاحي"
  },
  "Opening: {p0}": {
    "en": "Opening: {p0}",
    "ar": "الافتتاحي: {p0}"
  },
  "Operating expenses": {
    "en": "Operating expenses",
    "ar": "المصروفات التشغيلية"
  },
  "Operational Summary": {
    "en": "Operational Summary",
    "ar": "الملخص التشغيلي"
  },
  "Operational bank opening summaries have not been independently reconciled.": {
    "en": "Operational bank opening summaries have not been independently reconciled.",
    "ar": "الأرصدة الافتتاحية التشغيلية للبنوك لم تُطابق بشكل مستقل."
  },
  "Operational cash source not found": {
    "en": "Operational cash source not found",
    "ar": "المصدر النقدي التشغيلي غير موجود"
  },
  "Operational cash/bank account not found": {
    "en": "Operational cash/bank account not found",
    "ar": "حساب النقدية/البنك التشغيلي غير موجود"
  },
  "Operational source changed; void this unposted request and create a reviewed replacement": {
    "en": "Operational source changed; void this unposted request and create a reviewed replacement",
    "ar": "تغير المصدر التشغيلي؛ ألغ هذا الطلب غير المُرحّل وأنشئ بديلاً مُراجعاً"
  },
  "Optional invoice note": {
    "en": "Optional invoice note",
    "ar": "ملاحظة اختيارية للفاتورة"
  },
  "Original journal": {
    "en": "Original journal",
    "ar": "القيد الأصلي"
  },
  "Original journal missing": {
    "en": "Original journal missing",
    "ar": "القيد الأصلي غير موجود"
  },
  "Other": {
    "en": "Other",
    "ar": "أخرى"
  },
  "Other withdrawals": {
    "en": "Other withdrawals",
    "ar": "مسحوبات أخرى"
  },
  "Outstanding": {
    "en": "Outstanding",
    "ar": "قائم"
  },
  "Over by {p0}": {
    "en": "Over by {p0}",
    "ar": "تجاوز بمقدار {p0}"
  },
  "Over credit limit": {
    "en": "Over credit limit",
    "ar": "تجاوز الحد الائتماني"
  },
  "Over limit by {p0}": {
    "en": "Over limit by {p0}",
    "ar": "تجاوز الحد بمقدار {p0}"
  },
  "Overdue": {
    "en": "Overdue",
    "ar": "متأخر"
  },
  "Overdue balance": {
    "en": "Overdue balance",
    "ar": "الرصيد المتأخر"
  },
  "Overdue first": {
    "en": "Overdue first",
    "ar": "المتأخر أولاً"
  },
  "Overdue invoices": {
    "en": "Overdue invoices",
    "ar": "فواتير متأخرة"
  },
  "Overview and reports": {
    "en": "Overview and reports",
    "ar": "نظرة عامة وتقارير"
  },
  "Owner withdrawals": {
    "en": "Owner withdrawals",
    "ar": "مسحوبات المالك"
  },
  "Owner/employee/cash withdrawals": {
    "en": "Owner/employee/cash withdrawals",
    "ar": "مسحوبات المالك / الموظفين / النقد"
  },
  "POST: allocation references are reserved for approved posting": {
    "en": "POST: allocation references are reserved for approved posting",
    "ar": "POST: مراجع التوزيع محجوزة للترحيل المعتمد"
  },
  "Paid": {
    "en": "Paid",
    "ar": "مدفوع"
  },
  "Paid / due": {
    "en": "Paid / due",
    "ar": "المدفوع / المستحق"
  },
  "Paid amount": {
    "en": "Paid amount",
    "ar": "المبلغ المدفوع"
  },
  "Paid amount cannot exceed purchase total": {
    "en": "Paid amount cannot exceed purchase total",
    "ar": "لا يمكن أن يتجاوز المبلغ المدفوع إجمالي المشتريات"
  },
  "Paid by": {
    "en": "Paid by",
    "ar": "الدافع"
  },
  "Paid by signature": {
    "en": "Paid by signature",
    "ar": "توقيع الدافع"
  },
  "Paid from": {
    "en": "Paid from",
    "ar": "الدفع من"
  },
  "Paid now method": {
    "en": "Paid now method",
    "ar": "طريقة الدفع الحالي"
  },
  "Paid sales": {
    "en": "Paid sales",
    "ar": "المبيعات المدفوعة"
  },
  "Paid {p0} | Due {p1}": {
    "en": "Paid {p0} | Due {p1}",
    "ar": "المدفوع {p0} | المستحق {p1}"
  },
  "Paid: {p0}": {
    "en": "Paid: {p0}",
    "ar": "المدفوع: {p0}"
  },
  "Paid: {p0} | Remaining: {p1}": {
    "en": "Paid: {p0} | Remaining: {p1}",
    "ar": "المدفوع: {p0} | المتبقي: {p1}"
  },
  "Parent account": {
    "en": "Parent account",
    "ar": "الحساب الأب"
  },
  "Parent must be an account ID or null": {
    "en": "Parent must be an account ID or null",
    "ar": "يجب أن يكون الحساب الأب معرّف حساب أو null"
  },
  "Partial": {
    "en": "Partial",
    "ar": "مدفوع جزئياً"
  },
  "Partially Paid": {
    "en": "Partially Paid",
    "ar": "مدفوع جزئياً"
  },
  "Partially paid sales": {
    "en": "Partially paid sales",
    "ar": "المبيعات المدفوعة جزئياً"
  },
  "Partner Details": {
    "en": "Partner Details",
    "ar": "تفاصيل الشريك"
  },
  "Partner Share": {
    "en": "Partner Share",
    "ar": "حصة الشريك"
  },
  "Partner added. Link a medicine batch to set its profit share.": {
    "en": "Partner added. Link a medicine batch to set its profit share.",
    "ar": "تمت إضافة الشريك. اربط تشغيلة دواء لتحديد حصته من الأرباح."
  },
  "Partner and linked product agreements deleted.": {
    "en": "Partner and linked product agreements deleted.",
    "ar": "تم حذف الشريك واتفاقيات المنتجات المرتبطة."
  },
  "Partner name": {
    "en": "Partner name",
    "ar": "اسم الشريك"
  },
  "Partner name is required": {
    "en": "Partner name is required",
    "ar": "اسم الشريك مطلوب"
  },
  "Partner not found": {
    "en": "Partner not found",
    "ar": "لم يتم العثور على الشريك"
  },
  "Partner or linked medicine": {
    "en": "Partner or linked medicine",
    "ar": "شريك أو دواء مرتبط"
  },
  "Partner percentage must be between 0 and 100": {
    "en": "Partner percentage must be between 0 and 100",
    "ar": "يجب أن تكون نسبة الشريك بين 0 و100"
  },
  "Partner product link not found": {
    "en": "Partner product link not found",
    "ar": "لم يتم العثور على ربط منتج الشريك"
  },
  "Partner share = positive gross profit × percentage. A loss-making product sale creates no share due.": {
    "en": "Partner share = positive gross profit × percentage. A loss-making product sale creates no share due.",
    "ar": "حصة الشريك = إجمالي الربح الموجب × النسبة. لا تستحق حصة عند بيع منتج بخسارة."
  },
  "Partner updated.": {
    "en": "Partner updated.",
    "ar": "تم تحديث الشريك."
  },
  "Partners": {
    "en": "Partners",
    "ar": "الشركاء"
  },
  "Password": {
    "en": "Password",
    "ar": "كلمة المرور"
  },
  "Password must be 12 to 256 characters": {
    "en": "Password must be 12 to 256 characters",
    "ar": "يجب أن يتراوح طول كلمة المرور بين 12 و256 حرفاً"
  },
  "Password must include upper-case, lower-case, and numeric characters": {
    "en": "Password must include upper-case, lower-case, and numeric characters",
    "ar": "يجب أن تتضمن كلمة المرور حروفاً كبيرة وصغيرة وأرقاماً"
  },
  "Password must not contain the email name": {
    "en": "Password must not contain the email name",
    "ar": "يجب ألا تتضمن كلمة المرور اسم البريد الإلكتروني"
  },
  "Pay": {
    "en": "Pay",
    "ar": "دفع"
  },
  "Payable source not found": {
    "en": "Payable source not found",
    "ar": "مصدر الحسابات الدائنة غير موجود"
  },
  "Payables accounting requires PostgreSQL": {
    "en": "Payables accounting requires PostgreSQL",
    "ar": "تتطلب محاسبة الذمم الدائنة PostgreSQL"
  },
  "Payment": {
    "en": "Payment",
    "ar": "الدفع"
  },
  "Payment History": {
    "en": "Payment History",
    "ar": "سجل المدفوعات"
  },
  "Payment Receipt": {
    "en": "Payment Receipt",
    "ar": "إيصال قبض"
  },
  "Payment amount must be greater than zero": {
    "en": "Payment amount must be greater than zero",
    "ar": "يجب أن يكون مبلغ الدفعة أكبر من صفر"
  },
  "Payment cannot exceed remaining balance of {p0}": {
    "en": "Payment cannot exceed remaining balance of {p0}",
    "ar": "لا يمكن أن تتجاوز الدفعة الرصيد المتبقي البالغ {p0}"
  },
  "Payment details": {
    "en": "Payment details",
    "ar": "تفاصيل الدفع"
  },
  "Payment method": {
    "en": "Payment method",
    "ar": "طريقة الدفع"
  },
  "Payment method:": {
    "en": "Payment method:",
    "ar": "طريقة الدفع:"
  },
  "Payment must explicitly allocate to this invoice": {
    "en": "Payment must explicitly allocate to this invoice",
    "ar": "يجب أن تتضمن الدفعة توزيعاً صريحاً لهذه الفاتورة"
  },
  "Payment notes": {
    "en": "Payment notes",
    "ar": "ملاحظات الدفعة"
  },
  "Payment reason": {
    "en": "Payment reason",
    "ar": "سبب الدفع"
  },
  "Payment receipt not found": {
    "en": "Payment receipt not found",
    "ar": "لم يتم العثور على إيصال القبض"
  },
  "Payment receipt voided and invoice balance updated.": {
    "en": "Payment receipt voided and invoice balance updated.",
    "ar": "تم إلغاء إيصال القبض وتحديث رصيد الفاتورة."
  },
  "Payments": {
    "en": "Payments",
    "ar": "المدفوعات"
  },
  "Payments received — All time": {
    "en": "Payments received — All time",
    "ar": "المقبوضات — كل الفترات"
  },
  "Payroll": {
    "en": "Payroll",
    "ar": "الرواتب"
  },
  "Payroll advance recovery exceeds supported outstanding advance": {
    "en": "Payroll advance recovery exceeds supported outstanding advance",
    "ar": "استرداد سلفة الراتب يتجاوز السلفة المتبقية المدعومة"
  },
  "Payroll net does not equal approved components": {
    "en": "Payroll net does not equal approved components",
    "ar": "صافي الراتب لا يساوي المكونات المعتمدة"
  },
  "Payroll paid": {
    "en": "Payroll paid",
    "ar": "الرواتب المدفوعة"
  },
  "Percentage of gross profit": {
    "en": "Percentage of gross profit",
    "ar": "النسبة من إجمالي الربح"
  },
  "Period allocations must equal the document amount exactly": {
    "en": "Period allocations must equal the document amount exactly",
    "ar": "يجب أن تساوي توزيعات الفترات مبلغ المستند تماماً"
  },
  "Period credit": {
    "en": "Period credit",
    "ar": "حركة دائنة"
  },
  "Period debit": {
    "en": "Period debit",
    "ar": "حركة مدينة"
  },
  "Period movements": {
    "en": "Period movements",
    "ar": "حركة الفترة"
  },
  "Period pagination requires a fiscal year": {
    "en": "Period pagination requires a fiscal year",
    "ar": "يتطلب ترقيم صفحات الفترات تحديد سنة مالية"
  },
  "Period status": {
    "en": "Period status",
    "ar": "حالة الفترة"
  },
  "Periods": {
    "en": "Periods",
    "ar": "فترات"
  },
  "Pharmacist": {
    "en": "Pharmacist",
    "ar": "صيدلي"
  },
  "Pharmacy, clinic, hospital": {
    "en": "Pharmacy, clinic, hospital",
    "ar": "صيدلية، عيادة، مستشفى"
  },
  "Phone": {
    "en": "Phone",
    "ar": "الهاتف"
  },
  "Phone number": {
    "en": "Phone number",
    "ar": "رقم الهاتف"
  },
  "Phone number:": {
    "en": "Phone number:",
    "ar": "رقم الهاتف:"
  },
  "Phone:": {
    "en": "Phone:",
    "ar": "الهاتف:"
  },
  "Physical stock changed or is insufficient for this inventory movement": {
    "en": "Physical stock changed or is insufficient for this inventory movement",
    "ar": "تغير المخزون الفعلي أو أصبح غير كافٍ لهذه الحركة"
  },
  "Plan changed; reload": {
    "en": "Plan changed; reload",
    "ar": "تغيرت الخطة؛ أعد التحميل"
  },
  "Plan not found": {
    "en": "Plan not found",
    "ar": "الخطة غير موجودة"
  },
  "Policy changed; reload": {
    "en": "Policy changed; reload",
    "ar": "تغيرت السياسة؛ أعد التحميل"
  },
  "Positive amount and explicit inclusive/exclusive tax treatment required": {
    "en": "Positive amount and explicit inclusive/exclusive tax treatment required",
    "ar": "يلزم مبلغ موجب ومعالجة ضريبية صريحة شاملة أو غير شاملة"
  },
  "Positive exact monetary amount required": {
    "en": "Positive exact monetary amount required",
    "ar": "يلزم مبلغ نقدي دقيق موجب"
  },
  "Positive explicit exchange rate required": {
    "en": "Positive explicit exchange rate required",
    "ar": "يلزم سعر صرف موجب وصريح"
  },
  "Positive settlement required": {
    "en": "Positive settlement required",
    "ar": "تلزم تسوية موجبة"
  },
  "Posted Accounting": {
    "en": "Posted Accounting",
    "ar": "المحاسبة المُرحّلة"
  },
  "Posted Accounting Overview": {
    "en": "Posted Accounting Overview",
    "ar": "نظرة عامة على المحاسبة المُرحّلة"
  },
  "Posted Accounting requires an available PostgreSQL accounting service.": {
    "en": "Posted Accounting requires an available PostgreSQL accounting service.",
    "ar": "تتطلب المحاسبة المُرحّلة خدمة محاسبة PostgreSQL متاحة."
  },
  "Posted actions require reversal": {
    "en": "Posted actions require reversal",
    "ar": "الإجراءات المُرحّلة تتطلب قيداً عكسياً"
  },
  "Posted and reversal journals cannot be edited or deleted": {
    "en": "Posted and reversal journals cannot be edited or deleted",
    "ar": "لا يمكن تعديل أو حذف القيود المُرحّلة والقيود العكسية"
  },
  "Posted asset workflows require reversal": {
    "en": "Posted asset workflows require reversal",
    "ar": "مسارات الأصول المُرحّلة تتطلب قيداً عكسياً"
  },
  "Posted at": {
    "en": "Posted at",
    "ar": "تاريخ الترحيل"
  },
  "Posted by": {
    "en": "Posted by",
    "ar": "رحّله"
  },
  "Posted inventory requires reversal": {
    "en": "Posted inventory requires reversal",
    "ar": "المخزون المُرحّل يتطلب قيداً عكسياً"
  },
  "Posted lines must be non-zero": {
    "en": "Posted lines must be non-zero",
    "ar": "يجب ألا تكون السطور المُرحّلة صفرية"
  },
  "Posted mapped cash journal required": {
    "en": "Posted mapped cash journal required",
    "ar": "يلزم قيد نقدي مرتبط ومُرحّل"
  },
  "Posted original canonical operation required": {
    "en": "Posted original canonical operation required",
    "ar": "تلزم العملية المرجعية الأصلية المُرحّلة"
  },
  "Posted overview, Trial Balance and General Ledger will be added in UI-01B after approval. No accounting balances are calculated here yet.": {
    "en": "Posted overview, Trial Balance and General Ledger will be added in UI-01B after approval. No accounting balances are calculated here yet.",
    "ar": "ستُضاف نظرة المحاسبة المُرحّلة وميزان المراجعة ودفتر الأستاذ في UI-01B بعد الموافقة. لا تُحتسب أرصدة محاسبية هنا بعد."
  },
  "Posted payments require the separate reversal permission and operation": {
    "en": "Posted payments require the separate reversal permission and operation",
    "ar": "تتطلب المدفوعات المُرحّلة صلاحية وعملية عكس منفصلتين"
  },
  "Posted purchase require the separate reversal operation": {
    "en": "Posted purchase require the separate reversal operation",
    "ar": "المشتريات المُرحّلة تتطلب عملية عكس منفصلة"
  },
  "Posted receipts require the separate reversal permission and operation": {
    "en": "Posted receipts require the separate reversal permission and operation",
    "ar": "تتطلب المقبوضات المُرحّلة صلاحية وعملية عكس منفصلتين"
  },
  "Posted reports require an available PostgreSQL accounting service.": {
    "en": "Posted reports require an available PostgreSQL accounting service.",
    "ar": "تتطلب التقارير المُرحّلة خدمة محاسبة PostgreSQL متاحة."
  },
  "Posted sales require the separate reversal operation": {
    "en": "Posted sales require the separate reversal operation",
    "ar": "المبيعات المُرحّلة تتطلب عملية عكس منفصلة"
  },
  "Posted tax/FX history requires reversal": {
    "en": "Posted tax/FX history requires reversal",
    "ar": "سجل الضريبة/الصرف المُرحّل يتطلب قيداً عكسياً"
  },
  "PostgreSQL import is not validated. Set ALNAWAA_ALLOW_JSON_FALLBACK=true only for an intentional local fallback.": {
    "en": "PostgreSQL import is not validated. Set ALNAWAA_ALLOW_JSON_FALLBACK=true only for an intentional local fallback.",
    "ar": "لم يُعتمد استيراد PostgreSQL. اضبط ALNAWAA_ALLOW_JSON_FALLBACK=true فقط لاستخدام بديل محلي مقصود."
  },
  "PostgreSQL is not empty; JSON import refuses to overwrite existing production data.": {
    "en": "PostgreSQL is not empty; JSON import refuses to overwrite existing production data.",
    "ar": "قاعدة PostgreSQL ليست فارغة؛ يرفض استيراد JSON الكتابة فوق بيانات الإنتاج الموجودة."
  },
  "Posting account": {
    "en": "Posting account",
    "ar": "حساب ترحيل"
  },
  "Posting date": {
    "en": "Posting date",
    "ar": "تاريخ الترحيل"
  },
  "Posting date cannot precede its source document": {
    "en": "Posting date cannot precede its source document",
    "ar": "لا يمكن أن يسبق تاريخ الترحيل تاريخ مستند المصدر"
  },
  "Preview": {
    "en": "Preview",
    "ar": "معاينة"
  },
  "Preview, print, and update payment status": {
    "en": "Preview, print, and update payment status",
    "ar": "معاينة وطباعة وتحديث حالة الدفع"
  },
  "Previous": {
    "en": "Previous",
    "ar": "السابق"
  },
  "Previous balance": {
    "en": "Previous balance",
    "ar": "الرصيد السابق"
  },
  "Previous balance:": {
    "en": "Previous balance:",
    "ar": "الرصيد السابق:"
  },
  "Previous fiscal years page": {
    "en": "Previous fiscal years page",
    "ar": "صفحة السنوات المالية السابقة"
  },
  "Previous page": {
    "en": "Previous page",
    "ar": "الصفحة السابقة"
  },
  "Previous periods page": {
    "en": "Previous periods page",
    "ar": "صفحة الفترات السابقة"
  },
  "Price": {
    "en": "Price",
    "ar": "السعر"
  },
  "Primary ERP sections": {
    "en": "Primary ERP sections",
    "ar": "أقسام النظام الرئيسية"
  },
  "Print": {
    "en": "Print",
    "ar": "طباعة"
  },
  "Print Customer Invoice": {
    "en": "Print Client Invoice",
    "ar": "طباعة فاتورة العميل"
  },
  "Print Delivery Receipt": {
    "en": "Print Delivery Receipt",
    "ar": "طباعة إيصال التسليم"
  },
  "Print Internal Invoice": {
    "en": "Print Internal Invoice",
    "ar": "طباعة الفاتورة الداخلية"
  },
  "Print Receipt": {
    "en": "Print Receipt",
    "ar": "طباعة الإيصال"
  },
  "Print receipt": {
    "en": "Print receipt",
    "ar": "طباعة الإيصال"
  },
  "Print statement": {
    "en": "Print statement",
    "ar": "طباعة كشف الحساب"
  },
  "Print view": {
    "en": "Print view",
    "ar": "معاينة الطباعة"
  },
  "Print {p0}": {
    "en": "Print {p0}",
    "ar": "طباعة {p0}"
  },
  "Printing 5,000 product boxes": {
    "en": "Printing 5,000 product boxes",
    "ar": "طباعة 5,000 علبة منتجات"
  },
  "Printing company": {
    "en": "Printing company",
    "ar": "شركة طباعة"
  },
  "Product": {
    "en": "Product",
    "ar": "المنتج"
  },
  "Product link removed.": {
    "en": "Product link removed.",
    "ar": "تمت إزالة ربط المنتج."
  },
  "Product link updated.": {
    "en": "Product link updated.",
    "ar": "تم تحديث ربط المنتج."
  },
  "Product linked to partner.": {
    "en": "Product linked to partner.",
    "ar": "تم ربط المنتج بالشريك."
  },
  "Product profit share": {
    "en": "Product profit share",
    "ar": "حصة أرباح المنتج"
  },
  "Production": {
    "en": "Production",
    "ar": "الإنتاج"
  },
  "Production ERP must bind to loopback and be served through the configured TLS reverse proxy.": {
    "en": "Production ERP must bind to loopback and be served through the configured TLS reverse proxy.",
    "ar": "يجب ربط نظام الإنتاج بعنوان محلي وتقديمه عبر الوكيل العكسي المهيأ لـ TLS."
  },
  "Production date": {
    "en": "Production date",
    "ar": "تاريخ الإنتاج"
  },
  "Products and profit-sharing performance for this partner.": {
    "en": "Products and profit-sharing performance for this partner.",
    "ar": "المنتجات وأداء تقاسم الأرباح لهذا الشريك."
  },
  "Profile picture updated.": {
    "en": "Profile picture updated.",
    "ar": "تم تحديث صورة الملف الشخصي."
  },
  "Profit": {
    "en": "Profit",
    "ar": "الربح"
  },
  "Profit and loss": {
    "en": "Profit and loss",
    "ar": "الأرباح والخسائر"
  },
  "Projected customer balance": {
    "en": "Projected customer balance",
    "ar": "الرصيد المتوقع للعميل"
  },
  "Protected system account": {
    "en": "Protected system account",
    "ar": "حساب نظام محمي"
  },
  "Purchase History": {
    "en": "Purchase History",
    "ar": "سجل المشتريات"
  },
  "Purchase accounting requires PostgreSQL": {
    "en": "Purchase accounting requires PostgreSQL",
    "ar": "تتطلب محاسبة المشتريات PostgreSQL"
  },
  "Purchase concessions debit AP with one explicit net amount": {
    "en": "Purchase concessions debit AP with one explicit net amount",
    "ar": "تُسجل تسهيلات المشتريات مدينةً لحساب الدائنين بمبلغ صافٍ صريح واحد"
  },
  "Purchase date": {
    "en": "Purchase date",
    "ar": "تاريخ الشراء"
  },
  "Purchase face value must be positive and discount cannot exceed it": {
    "en": "Purchase face value must be positive and discount cannot exceed it",
    "ar": "يجب أن تكون القيمة الاسمية للمشتريات موجبة وألا يتجاوزها الخصم"
  },
  "Purchase invoice": {
    "en": "Purchase invoice",
    "ar": "فاتورة المشتريات"
  },
  "Purchase invoice not found": {
    "en": "Purchase invoice not found",
    "ar": "لم يتم العثور على فاتورة المشتريات"
  },
  "Purchase invoice not found.": {
    "en": "Purchase invoice not found.",
    "ar": "لم يتم العثور على فاتورة المشتريات."
  },
  "Purchase journal not found": {
    "en": "Purchase journal not found",
    "ar": "قيد المشتريات غير موجود"
  },
  "Purchase mappings are immutable": {
    "en": "Purchase mappings are immutable",
    "ar": "تعيينات المشتريات غير قابلة للتغيير"
  },
  "Purchase net amount differs from its face and discount": {
    "en": "Purchase net amount differs from its face and discount",
    "ar": "يختلف صافي المشتريات عن القيمة الاسمية مطروحاً منها الخصم"
  },
  "Purchase period start must precede end": {
    "en": "Purchase period start must precede end",
    "ar": "يجب أن تسبق بداية فترة المشتريات نهايتها"
  },
  "Purchase recorded and stock updated.": {
    "en": "Purchase recorded and stock updated.",
    "ar": "تم تسجيل المشتريات وتحديث المخزون."
  },
  "Purchase request changed; reload": {
    "en": "Purchase request changed; reload",
    "ar": "تغير طلب المشتريات؛ أعد التحميل"
  },
  "Purchase total": {
    "en": "Purchase total",
    "ar": "إجمالي المشتريات"
  },
  "Purchase voided and stock/payment effects reversed.": {
    "en": "Purchase voided and stock/payment effects reversed.",
    "ar": "تم إلغاء المشتريات وعكس آثار المخزون والدفع."
  },
  "Purchase workflow not found": {
    "en": "Purchase workflow not found",
    "ar": "مسار المشتريات غير موجود"
  },
  "Purchase write conflicts with source, discount, return capacity, period, approval or immutable-state rules. Reload and retry safely.": {
    "en": "Purchase write conflicts with source, discount, return capacity, period, approval or immutable-state rules. Reload and retry safely.",
    "ar": "تعارضت كتابة المشتريات مع المصدر أو الخصم أو سعة المرتجعات أو الفترة أو الاعتماد أو الحالة غير القابلة للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Purchases": {
    "en": "Purchases",
    "ar": "المشتريات"
  },
  "Purchases report": {
    "en": "Purchases report",
    "ar": "تقرير المشتريات"
  },
  "Purchases — All time": {
    "en": "Purchases — All time",
    "ar": "المشتريات — كل الفترات"
  },
  "Qty": {
    "en": "Qty",
    "ar": "الكمية"
  },
  "Quantity": {
    "en": "Quantity",
    "ar": "الكمية"
  },
  "Quantity delivered": {
    "en": "Quantity delivered",
    "ar": "الكمية المسلمة"
  },
  "Quantity received": {
    "en": "Quantity received",
    "ar": "الكمية المستلمة"
  },
  "Read only": {
    "en": "Read only",
    "ar": "للعرض فقط"
  },
  "Read-only accounting workspace. Operational summaries remain separate from posted accounting.": {
    "en": "Read-only accounting workspace. Operational summaries remain separate from posted accounting.",
    "ar": "مساحة محاسبية للعرض فقط. تبقى الملخصات التشغيلية منفصلة عن المحاسبة المُرحّلة."
  },
  "Ready": {
    "en": "Ready",
    "ar": "جاهز"
  },
  "Reason": {
    "en": "Reason",
    "ar": "السبب"
  },
  "Receipt": {
    "en": "Receipt",
    "ar": "الإيصال"
  },
  "Receipt date:": {
    "en": "Receipt date:",
    "ar": "تاريخ الإيصال:"
  },
  "Receipt form cleared.": {
    "en": "Receipt form cleared.",
    "ar": "تم مسح نموذج الإيصال."
  },
  "Receipt number:": {
    "en": "Receipt number:",
    "ar": "رقم الإيصال:"
  },
  "Receipt saved.": {
    "en": "Receipt saved.",
    "ar": "تم حفظ الإيصال."
  },
  "Receivable source not found": {
    "en": "Receivable source not found",
    "ar": "مصدر الحسابات المدينة غير موجود"
  },
  "Receivables accounting requires PostgreSQL": {
    "en": "Receivables accounting requires PostgreSQL",
    "ar": "تتطلب محاسبة الذمم المدينة PostgreSQL"
  },
  "Received by": {
    "en": "Received by",
    "ar": "المستلم"
  },
  "Received by employee": {
    "en": "Received by employee",
    "ar": "استلمه الموظف"
  },
  "Received by signature": {
    "en": "Received by signature",
    "ar": "توقيع المستلم"
  },
  "Received from:": {
    "en": "Received from:",
    "ar": "استلمنا من:"
  },
  "Receiver details": {
    "en": "Receiver details",
    "ar": "بيانات المستلم"
  },
  "Receiver name": {
    "en": "Receiver name",
    "ar": "اسم المستلم"
  },
  "Receiver phone": {
    "en": "Receiver phone",
    "ar": "هاتف المستلم"
  },
  "Recent Account Transactions": {
    "en": "Recent Account Transactions",
    "ar": "حركات الحسابات الأخيرة"
  },
  "Recent Sales": {
    "en": "Recent Sales",
    "ar": "المبيعات الأخيرة"
  },
  "Reconcile Account": {
    "en": "Reconcile Account",
    "ar": "تسوية الحساب"
  },
  "Reconciliation reason": {
    "en": "Reconciliation reason",
    "ar": "سبب التسوية"
  },
  "Record Payment": {
    "en": "Record Payment",
    "ar": "تسجيل دفعة"
  },
  "Record Purchase": {
    "en": "Record Purchase",
    "ar": "تسجيل مشتريات"
  },
  "Reference": {
    "en": "Reference",
    "ar": "المرجع"
  },
  "Reference number:": {
    "en": "Reference number:",
    "ar": "رقم المرجع:"
  },
  "References link to the read-only journal API. The journal detail workspace is deferred to UI-01C.": {
    "en": "References link to the read-only journal API. The journal detail workspace is deferred to UI-01C.",
    "ar": "المراجع مرتبطة بواجهة عرض القيود. مساحة تفاصيل القيود مؤجلة إلى UI-01C."
  },
  "Refresh": {
    "en": "Refresh",
    "ar": "تحديث"
  },
  "Refresh journals": {
    "en": "Refresh journals",
    "ar": "تحديث القيود"
  },
  "Refresh reports": {
    "en": "Refresh reports",
    "ar": "تحديث التقارير"
  },
  "Relationships": {
    "en": "Relationships",
    "ar": "العلاقات"
  },
  "Remaining": {
    "en": "Remaining",
    "ar": "المتبقي"
  },
  "Remaining Balance": {
    "en": "Remaining Balance",
    "ar": "الرصيد المتبقي"
  },
  "Remaining amount:": {
    "en": "Remaining amount:",
    "ar": "المبلغ المتبقي:"
  },
  "Remaining balance": {
    "en": "Remaining balance",
    "ar": "الرصيد المتبقي"
  },
  "Remaining: {p0}": {
    "en": "Remaining: {p0}",
    "ar": "المتبقي: {p0}"
  },
  "Remove": {
    "en": "Remove",
    "ar": "إزالة"
  },
  "Remove {p0} from this medical rep?": {
    "en": "Remove {p0} from this medical rep?",
    "ar": "هل تريد إزالة {p0} من هذا المندوب؟"
  },
  "Remove {p0} from {p1}'s profit-sharing agreement?": {
    "en": "Remove {p0} from {p1}'s profit-sharing agreement?",
    "ar": "هل تريد إزالة {p0} من اتفاقية تقاسم الأرباح للشريك {p1}؟"
  },
  "Reorder level": {
    "en": "Reorder level",
    "ar": "حد إعادة الطلب"
  },
  "Rep name": {
    "en": "Rep name",
    "ar": "اسم المندوب"
  },
  "Rep, customer, or territory": {
    "en": "Rep, client, or territory",
    "ar": "مندوب، عميل، أو منطقة"
  },
  "Repeat new password": {
    "en": "Repeat new password",
    "ar": "كرر كلمة المرور الجديدة"
  },
  "Report": {
    "en": "Report",
    "ar": "تقرير"
  },
  "Report Filters": {
    "en": "Report Filters",
    "ar": "مرشحات التقارير"
  },
  "Reports": {
    "en": "Reports",
    "ar": "التقارير"
  },
  "Representative name": {
    "en": "Representative name",
    "ar": "اسم المندوب"
  },
  "Request body too large": {
    "en": "Request body too large",
    "ar": "حجم محتوى الطلب كبير جداً"
  },
  "Request body was interrupted": {
    "en": "Request body was interrupted",
    "ar": "انقطع استلام محتوى الطلب"
  },
  "Request failed": {
    "en": "Request failed",
    "ar": "تعذر تنفيذ الطلب"
  },
  "Reset AlnawaaERP to a blank starting system on this server?": {
    "en": "Reset AlnawaaERP to a blank starting system on this server?",
    "ar": "هل تريد إعادة النوى ERP إلى نظام فارغ على هذا الخادم؟"
  },
  "Reset empty system": {
    "en": "Reset empty system",
    "ar": "إعادة النظام فارغا"
  },
  "Retained-equity and income/expense journal treatment requires review.": {
    "en": "Retained-equity and income/expense journal treatment requires review.",
    "ar": "تتطلب معالجة قيود الأرباح المحتجزة والإيرادات والمصروفات مراجعة."
  },
  "Retry": {
    "en": "Retry",
    "ar": "إعادة المحاولة"
  },
  "Return exceeds original quantity or cost": {
    "en": "Return exceeds original quantity or cost",
    "ar": "يتجاوز المرتجع الكمية أو التكلفة الأصلية"
  },
  "Return history requires reversing dependent returns first": {
    "en": "Return history requires reversing dependent returns first",
    "ar": "يتطلب سجل المرتجعات عكس المرتجعات التابعة أولاً"
  },
  "Returns and credit notes use an explicit net concession amount": {
    "en": "Returns and credit notes use an explicit net concession amount",
    "ar": "تستخدم المرتجعات والإشعارات الدائنة مبلغ تسهيل صافياً وصريحاً"
  },
  "Returns exceed original foreign gross": {
    "en": "Returns exceed original foreign gross",
    "ar": "تتجاوز المرتجعات الإجمالي الأجنبي الأصلي"
  },
  "Revaluation differs from exact monetary calculation": {
    "en": "Revaluation differs from exact monetary calculation",
    "ar": "تختلف إعادة التقييم عن الحساب النقدي الدقيق"
  },
  "Reversal journal": {
    "en": "Reversal journal",
    "ar": "القيد العكسي"
  },
  "Reversal of original journal": {
    "en": "Reversal of original journal",
    "ar": "عكس القيد الأصلي"
  },
  "Reversal reason": {
    "en": "Reversal reason",
    "ar": "سبب العكس"
  },
  "Revision": {
    "en": "Revision",
    "ar": "رقم المراجعة"
  },
  "Role": {
    "en": "Role",
    "ar": "الدور"
  },
  "Role account required": {
    "en": "Role account required",
    "ar": "يلزم حساب للدور"
  },
  "Role line cannot contain both debit and credit": {
    "en": "Role line cannot contain both debit and credit",
    "ar": "لا يمكن أن يحتوي سطر الدور على مدين ودائن معاً"
  },
  "Role lines must be non-zero": {
    "en": "Role lines must be non-zero",
    "ar": "يجب ألا تكون سطور الدور صفرية"
  },
  "Running Balance": {
    "en": "Running Balance",
    "ar": "الرصيد الجاري"
  },
  "Running balance": {
    "en": "Running balance",
    "ar": "الرصيد الجاري"
  },
  "SKU / barcode": {
    "en": "SKU / barcode",
    "ar": "رمز الصنف / الباركود"
  },
  "SQL schedule differs from integer depreciation policy": {
    "en": "SQL schedule differs from integer depreciation policy",
    "ar": "يختلف جدول SQL عن سياسة الإهلاك بالأعداد الصحيحة"
  },
  "SQL tax calculation differs from integer monetary calculation": {
    "en": "SQL tax calculation differs from integer monetary calculation",
    "ar": "يختلف حساب الضريبة في SQL عن الحساب النقدي بالأعداد الصحيحة"
  },
  "Salaries — All time": {
    "en": "Salaries — All time",
    "ar": "الرواتب — كل الفترات"
  },
  "Salary History": {
    "en": "Salary History",
    "ar": "سجل الرواتب"
  },
  "Salary Payment": {
    "en": "Salary Payment",
    "ar": "دفع راتب"
  },
  "Salary components cannot be negative": {
    "en": "Salary components cannot be negative",
    "ar": "لا يمكن أن تكون مكونات الراتب سالبة"
  },
  "Salary month must use YYYY-MM format": {
    "en": "Salary month must use YYYY-MM format",
    "ar": "يجب أن يكون شهر الراتب بالتنسيق YYYY-MM"
  },
  "Salary notes": {
    "en": "Salary notes",
    "ar": "ملاحظات الراتب"
  },
  "Salary payment not found": {
    "en": "Salary payment not found",
    "ar": "لم يتم العثور على دفعة الراتب"
  },
  "Salary payment saved.": {
    "en": "Salary payment saved.",
    "ar": "تم حفظ دفعة الراتب."
  },
  "Salary payment voided and linked expense reversed.": {
    "en": "Salary payment voided and linked expense reversed.",
    "ar": "تم إلغاء دفعة الراتب وعكس المصروف المرتبط."
  },
  "Salary report": {
    "en": "Salary report",
    "ar": "تقرير الرواتب"
  },
  "Salary-linked expenses must be corrected through the protected payroll workflow": {
    "en": "Salary-linked expenses must be corrected through the protected payroll workflow",
    "ar": "يجب تصحيح المصروفات المرتبطة بالرواتب عبر سير عمل الرواتب المحمي"
  },
  "Sale includes an unknown medicine batch": {
    "en": "Sale includes an unknown medicine batch",
    "ar": "يتضمن البيع تشغيلة دواء غير معروفة"
  },
  "Sales": {
    "en": "Sales",
    "ar": "المبيعات"
  },
  "Sales - COGS": {
    "en": "Sales - COGS",
    "ar": "المبيعات - تكلفة البضاعة المباعة"
  },
  "Sales Register": {
    "en": "Sales Register",
    "ar": "سجل المبيعات"
  },
  "Sales accounting requires PostgreSQL": {
    "en": "Sales accounting requires PostgreSQL",
    "ar": "تتطلب محاسبة المبيعات PostgreSQL"
  },
  "Sales analytics access denied": {
    "en": "Sales analytics access denied",
    "ar": "ليس لديك صلاحية الوصول إلى تحليلات المبيعات"
  },
  "Sales by Medicine": {
    "en": "Sales by Medicine",
    "ar": "المبيعات حسب الدواء"
  },
  "Sales face value must be positive and discount cannot exceed it": {
    "en": "Sales face value must be positive and discount cannot exceed it",
    "ar": "يجب أن تكون القيمة الاسمية للمبيعات موجبة وألا يتجاوزها الخصم"
  },
  "Sales invoice not found": {
    "en": "Sales invoice not found",
    "ar": "فاتورة المبيعات غير موجودة"
  },
  "Sales journal not found": {
    "en": "Sales journal not found",
    "ar": "قيد المبيعات غير موجود"
  },
  "Sales mappings are immutable": {
    "en": "Sales mappings are immutable",
    "ar": "تعيينات المبيعات غير قابلة للتغيير"
  },
  "Sales net amount does not match its face and discount": {
    "en": "Sales net amount does not match its face and discount",
    "ar": "لا يطابق صافي المبيعات القيمة الاسمية مطروحاً منها الخصم"
  },
  "Sales period start must precede end": {
    "en": "Sales period start must precede end",
    "ar": "يجب أن تسبق بداية فترة المبيعات نهايتها"
  },
  "Sales report": {
    "en": "Sales report",
    "ar": "تقرير المبيعات"
  },
  "Sales request changed; reload": {
    "en": "Sales request changed; reload",
    "ar": "تغير طلب المبيعات؛ أعد التحميل"
  },
  "Sales workflow not found": {
    "en": "Sales workflow not found",
    "ar": "مسار المبيعات غير موجود"
  },
  "Sales write conflicts with source, discount, return capacity, period, approval or immutable-state rules. Reload and retry safely.": {
    "en": "Sales write conflicts with source, discount, return capacity, period, approval or immutable-state rules. Reload and retry safely.",
    "ar": "تعارضت كتابة المبيعات مع المصدر أو الخصم أو سعة المرتجعات أو الفترة أو الاعتماد أو الحالة غير القابلة للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Sales — All time": {
    "en": "Sales — All time",
    "ar": "المبيعات — كل الفترات"
  },
  "Save Bonus": {
    "en": "Save Bonus",
    "ar": "حفظ البونص"
  },
  "Save Changes": {
    "en": "Save Changes",
    "ar": "حفظ التغييرات"
  },
  "Save Medical Rep": {
    "en": "Save Medical Rep",
    "ar": "حفظ المندوب"
  },
  "Save Receipt": {
    "en": "Save Receipt",
    "ar": "حفظ الإيصال"
  },
  "Save account changes": {
    "en": "Save account changes",
    "ar": "حفظ تغييرات الحساب"
  },
  "Save changes": {
    "en": "Save changes",
    "ar": "حفظ التغييرات"
  },
  "Save customer": {
    "en": "Save client",
    "ar": "حفظ العميل"
  },
  "Save general expense": {
    "en": "Save general expense",
    "ar": "حفظ المصروف العام"
  },
  "Save medicine": {
    "en": "Save medicine",
    "ar": "حفظ الدواء"
  },
  "Save partner": {
    "en": "Save partner",
    "ar": "حفظ الشريك"
  },
  "Save payment receipt": {
    "en": "Save payment receipt",
    "ar": "حفظ إيصال القبض"
  },
  "Save payment voucher": {
    "en": "Save payment voucher",
    "ar": "حفظ سند الصرف"
  },
  "Save purchase": {
    "en": "Save purchase",
    "ar": "حفظ المشتريات"
  },
  "Save salary": {
    "en": "Save salary",
    "ar": "حفظ الراتب"
  },
  "Save supplier": {
    "en": "Save supplier",
    "ar": "حفظ المورد"
  },
  "Save transfer": {
    "en": "Save transfer",
    "ar": "حفظ التحويل"
  },
  "Save user": {
    "en": "Save user",
    "ar": "حفظ المستخدم"
  },
  "Save vendor": {
    "en": "Save vendor",
    "ar": "حفظ المورد الخدمي"
  },
  "Save vendor expense": {
    "en": "Save vendor expense",
    "ar": "حفظ مصروف المورد الخدمي"
  },
  "Save withdrawal": {
    "en": "Save withdrawal",
    "ar": "حفظ السحب"
  },
  "Save {p0}": {
    "en": "Save {p0}",
    "ar": "حفظ {p0}"
  },
  "Scan barcode / SKU": {
    "en": "Scan barcode / SKU",
    "ar": "مسح الباركود / الرمز"
  },
  "Scan medicine barcode here": {
    "en": "Scan medicine barcode here",
    "ar": "امسح باركود الدواء هنا"
  },
  "Scan received medicine barcode here": {
    "en": "Scan received medicine barcode here",
    "ar": "امسح باركود الدواء المستلم هنا"
  },
  "Scanned {p0} | batch {p1} | {p2}.": {
    "en": "Scanned {p0} | batch {p1} | {p2}.",
    "ar": "تم مسح {p0} | التشغيلة {p1} | {p2}."
  },
  "Scanned {p0} | batch {p1}.": {
    "en": "Scanned {p0} | batch {p1}.",
    "ar": "تم مسح {p0} | التشغيلة {p1}."
  },
  "Scheduled": {
    "en": "Scheduled",
    "ar": "مجدول"
  },
  "Scheduled depreciation remains unposted.": {
    "en": "Scheduled depreciation remains unposted.",
    "ar": "يوجد إهلاك مجدول غير مُرحّل."
  },
  "Scheduled expense/revenue allocations remain unposted.": {
    "en": "Scheduled expense/revenue allocations remain unposted.",
    "ar": "توجد توزيعات مصروفات أو إيرادات مجدولة غير مُرحّلة."
  },
  "Sealed history cannot be voided": {
    "en": "Sealed history cannot be voided",
    "ar": "لا يمكن إلغاء السجل المختوم"
  },
  "Search": {
    "en": "Search",
    "ar": "بحث"
  },
  "Search accounts": {
    "en": "Search accounts",
    "ar": "البحث في الحسابات"
  },
  "Search anything in the ERP": {
    "en": "Search anything in the ERP",
    "ar": "ابحث في النظام"
  },
  "Search customers": {
    "en": "Search clients",
    "ar": "البحث عن العملاء"
  },
  "Search medical reps": {
    "en": "Search medical reps",
    "ar": "البحث عن المندوبين"
  },
  "Search partners": {
    "en": "Search partners",
    "ar": "البحث عن الشركاء"
  },
  "Search vendor": {
    "en": "Search vendor",
    "ar": "البحث عن مورد خدمي"
  },
  "Secondary ERP actions": {
    "en": "Secondary ERP actions",
    "ar": "إجراءات النظام الثانوية"
  },
  "Secure cookies are required when NODE_ENV=production.": {
    "en": "Secure cookies are required when NODE_ENV=production.",
    "ar": "يلزم تفعيل ملفات تعريف الارتباط الآمنة في بيئة الإنتاج."
  },
  "Select a JSON backup exported from this ERP.": {
    "en": "Select a JSON backup exported from this ERP.",
    "ar": "اختر نسخة احتياطية JSON مُصدّرة من هذا النظام."
  },
  "Select a customer first.": {
    "en": "Select a customer first.",
    "ar": "اختر عميلاً أولاً."
  },
  "Select a customer to view debt details.": {
    "en": "Select a client to view debt details.",
    "ar": "اختر عميلاً لعرض تفاصيل الديون."
  },
  "Select a partner first.": {
    "en": "Select a partner first.",
    "ar": "اختر شريكاً أولاً."
  },
  "Select a partner to assign products and review profit sharing.": {
    "en": "Select a partner to assign products and review profit sharing.",
    "ar": "اختر شريكاً لربط المنتجات ومراجعة تقاسم الأرباح."
  },
  "Select a period": {
    "en": "Select a period",
    "ar": "اختر فترة"
  },
  "Select a supported legacy source type": {
    "en": "Select a supported legacy source type",
    "ar": "اختر نوع مصدر قديم مدعوماً"
  },
  "Select an account": {
    "en": "Select an account",
    "ar": "اختر حساباً"
  },
  "Select an account to view details.": {
    "en": "Select an account to view details.",
    "ar": "اختر حساباً لعرض تفاصيله."
  },
  "Select an accounting period to load posted reports.": {
    "en": "Select an accounting period to load posted reports.",
    "ar": "اختر فترة محاسبية لعرض التقارير المُرحّلة."
  },
  "Select an accounting period to open the ledger.": {
    "en": "Select an accounting period to open the ledger.",
    "ar": "اختر فترة محاسبية لفتح دفتر الأستاذ."
  },
  "Select an open invoice first.": {
    "en": "Select an open invoice first.",
    "ar": "اختر فاتورة مفتوحة أولاً."
  },
  "Select existing customers to assign them to this representative.": {
    "en": "Select existing clients to assign them to this representative.",
    "ar": "اختر العملاء الحاليين لتعيينهم لهذا المندوب."
  },
  "Select one accounting period or fiscal year": {
    "en": "Select one accounting period or fiscal year",
    "ar": "اختر فترة محاسبية واحدة أو سنة مالية واحدة"
  },
  "Select product": {
    "en": "Select product",
    "ar": "اختر منتجاً"
  },
  "Select valid explicit historical tax/FX versions": {
    "en": "Select valid explicit historical tax/FX versions",
    "ar": "اختر إصدارات تاريخية صريحة وصالحة للضريبة/الصرف"
  },
  "Selected account": {
    "en": "Selected account",
    "ar": "الحساب المحدد"
  },
  "Selected invoice not found": {
    "en": "Selected invoice not found",
    "ar": "لم يتم العثور على الفاتورة المحددة"
  },
  "Selected medical rep was not found": {
    "en": "Selected medical rep was not found",
    "ar": "لم يتم العثور على المندوب المحدد"
  },
  "Selected period": {
    "en": "Selected period",
    "ar": "الفترة المحددة"
  },
  "Selling price": {
    "en": "Selling price",
    "ar": "سعر البيع"
  },
  "Server database": {
    "en": "Server database",
    "ar": "قاعدة بيانات الخادم"
  },
  "Server error": {
    "en": "Server error",
    "ar": "خطأ في الخادم"
  },
  "Server is busy. Please retry shortly.": {
    "en": "Server is busy. Please retry shortly.",
    "ar": "الخادم مشغول. أعد المحاولة بعد قليل."
  },
  "Server journal totals": {
    "en": "Server journal totals",
    "ar": "إجماليات القيد من الخادم"
  },
  "Server totals show no opening balances and no period movements.": {
    "en": "Server totals show no opening balances and no period movements.",
    "ar": "إجماليات الخادم لا تتضمن أرصدة افتتاحية أو حركة للفترة."
  },
  "Set both ALNAWAA_BOOTSTRAP_ADMIN_EMAIL and ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD together.": {
    "en": "Set both ALNAWAA_BOOTSTRAP_ADMIN_EMAIL and ALNAWAA_BOOTSTRAP_ADMIN_PASSWORD together.",
    "ar": "اضبط ALNAWAA_BOOTSTRAP_ADMIN_EMAIL وALNAWAA_BOOTSTRAP_ADMIN_PASSWORD معاً."
  },
  "Settings": {
    "en": "Settings",
    "ar": "الإعدادات"
  },
  "Settings/Profile": {
    "en": "Settings/Profile",
    "ar": "الإعدادات / الملف الشخصي"
  },
  "Settlement differs from exact carrying value": {
    "en": "Settlement differs from exact carrying value",
    "ar": "تختلف التسوية عن القيمة الدفترية الدقيقة"
  },
  "Settlement document is reversed, unavailable or already invoice-bound": {
    "en": "Settlement document is reversed, unavailable or already invoice-bound",
    "ar": "مستند التسوية معكوس أو غير متاح أو مرتبط بالفعل بفاتورة"
  },
  "Settlement document not found": {
    "en": "Settlement document not found",
    "ar": "مستند التسوية غير موجود"
  },
  "Settlement exceeds foreign outstanding amount": {
    "en": "Settlement exceeds foreign outstanding amount",
    "ar": "تتجاوز التسوية المبلغ الأجنبي المتبقي"
  },
  "Shelf / location": {
    "en": "Shelf / location",
    "ar": "الرف / الموقع"
  },
  "Show password": {
    "en": "Show password",
    "ar": "إظهار كلمة المرور"
  },
  "Sign in": {
    "en": "Sign in",
    "ar": "تسجيل الدخول"
  },
  "Some bank accounts are unmapped; no balances were estimated.": {
    "en": "Some bank accounts are unmapped; no balances were estimated.",
    "ar": "بعض الحسابات البنكية غير مرتبطة؛ لم تُقدّر أرصدة."
  },
  "Some operational source references have no posted journals.": {
    "en": "Some operational source references have no posted journals.",
    "ar": "بعض مراجع العمليات التشغيلية بلا قيود مُرحّلة."
  },
  "Sort by": {
    "en": "Sort by",
    "ar": "ترتيب حسب"
  },
  "Source ownership depth requires review": {
    "en": "Source ownership depth requires review",
    "ar": "عمق ملكية المصدر يتطلب المراجعة"
  },
  "Source reference": {
    "en": "Source reference",
    "ar": "مرجع المصدر"
  },
  "Source snapshot": {
    "en": "Source snapshot",
    "ar": "لقطة المصدر"
  },
  "Source snapshot exceeds 64000 characters": {
    "en": "Source snapshot exceeds 64000 characters",
    "ar": "تتجاوز لقطة المصدر 64000 حرف"
  },
  "Source snapshot must be a JSON object": {
    "en": "Source snapshot must be a JSON object",
    "ar": "يجب أن تكون لقطة المصدر كائن JSON"
  },
  "Stable source type and ID required": {
    "en": "Stable source type and ID required",
    "ar": "يلزم نوع مصدر ومعرّف ثابتان"
  },
  "Stamp": {
    "en": "Stamp",
    "ar": "الختم"
  },
  "Statement": {
    "en": "Statement",
    "ar": "كشف الحساب"
  },
  "Statement PDF downloaded.": {
    "en": "Statement PDF downloaded.",
    "ar": "تم تنزيل كشف الحساب بصيغة PDF."
  },
  "Statement data": {
    "en": "Statement data",
    "ar": "بيانات كشف الحساب"
  },
  "Statement period": {
    "en": "Statement period",
    "ar": "فترة الكشف"
  },
  "Statement period:": {
    "en": "Statement period:",
    "ar": "فترة كشف الحساب:"
  },
  "Statement start must precede end": {
    "en": "Statement start must precede end",
    "ar": "يجب أن يسبق تاريخ بداية الكشف تاريخ النهاية"
  },
  "Status": {
    "en": "Status",
    "ar": "الحالة"
  },
  "Status and usage": {
    "en": "Status and usage",
    "ar": "الحالة والاستخدام"
  },
  "Status: {p0}": {
    "en": "Status: {p0}",
    "ar": "الحالة: {p0}"
  },
  "Stock": {
    "en": "Stock",
    "ar": "المخزون"
  },
  "Stock Alerts": {
    "en": "Stock Alerts",
    "ar": "تنبيهات المخزون"
  },
  "Stock quantity": {
    "en": "Stock quantity",
    "ar": "كمية المخزون"
  },
  "Stock value": {
    "en": "Stock value",
    "ar": "قيمة المخزون"
  },
  "Supply an ordered posting date range of at most 366 days": {
    "en": "Supply an ordered posting date range of at most 366 days",
    "ar": "حدّد نطاقًا لتواريخ الترحيل يبدأ في تاريخ الانتهاء أو قبله ولا يتجاوز 366 يومًا"
  },
  "Supplier": {
    "en": "Supplier",
    "ar": "المورد"
  },
  "Supplier Balances": {
    "en": "Supplier Balances",
    "ar": "أرصدة الموردين"
  },
  "Supplier Payment Voucher": {
    "en": "Supplier Payment Voucher",
    "ar": "سند صرف للمورد"
  },
  "Supplier added.": {
    "en": "Supplier added.",
    "ar": "تمت إضافة المورد."
  },
  "Supplier deleted.": {
    "en": "Supplier deleted.",
    "ar": "تم حذف المورد."
  },
  "Supplier invoices": {
    "en": "Supplier invoices",
    "ar": "فواتير الموردين"
  },
  "Supplier name": {
    "en": "Supplier name",
    "ar": "اسم المورد"
  },
  "Supplier not found": {
    "en": "Supplier not found",
    "ar": "لم يتم العثور على المورد"
  },
  "Supplier payables": {
    "en": "Supplier payables",
    "ar": "ذمم الموردين الدائنة"
  },
  "Supplier payment cannot exceed remaining purchase balance": {
    "en": "Supplier payment cannot exceed remaining purchase balance",
    "ar": "لا يمكن أن تتجاوز دفعة المورد الرصيد المتبقي للمشتريات"
  },
  "Supplier payment not found": {
    "en": "Supplier payment not found",
    "ar": "دفعة المورد غير موجودة"
  },
  "Supplier payment notes": {
    "en": "Supplier payment notes",
    "ar": "ملاحظات دفعة المورد"
  },
  "Supplier payment voided and account balance reversed.": {
    "en": "Supplier payment voided and account balance reversed.",
    "ar": "تم إلغاء دفعة المورد وعكس أثرها على رصيد الحساب."
  },
  "Supplier payment voucher not found": {
    "en": "Supplier payment voucher not found",
    "ar": "لم يتم العثور على سند صرف المورد"
  },
  "Supplier payments — All time": {
    "en": "Supplier payments — All time",
    "ar": "مدفوعات الموردين — كل الفترات"
  },
  "Supplier signature": {
    "en": "Supplier signature",
    "ar": "توقيع المورد"
  },
  "Suppliers": {
    "en": "Suppliers",
    "ar": "الموردون"
  },
  "Suspended": {
    "en": "Suspended",
    "ar": "موقوف"
  },
  "Switch language": {
    "en": "Switch language",
    "ar": "تبديل اللغة"
  },
  "Switch to Arabic": {
    "en": "Switch to Arabic",
    "ar": "التبديل إلى العربية"
  },
  "Switch to English": {
    "en": "Switch to English",
    "ar": "التبديل إلى الإنجليزية"
  },
  "Switch to dark mode": {
    "en": "Switch to dark mode",
    "ar": "التبديل إلى الوضع الداكن"
  },
  "Switch to light mode": {
    "en": "Switch to light mode",
    "ar": "التبديل إلى الوضع الفاتح"
  },
  "Table": {
    "en": "Table",
    "ar": "جدول"
  },
  "Tax document not found": {
    "en": "Tax document not found",
    "ar": "مستند الضريبة غير موجود"
  },
  "Tax workflow changed; reload": {
    "en": "Tax workflow changed; reload",
    "ar": "تغير مسار الضريبة؛ أعد التحميل"
  },
  "Tax workflow not found": {
    "en": "Tax workflow not found",
    "ar": "مسار الضريبة غير موجود"
  },
  "Tax/FX calculation mismatch": {
    "en": "Tax/FX calculation mismatch",
    "ar": "عدم تطابق في حساب الضريبة/الصرف"
  },
  "Tax/FX source or carrying state changed; replace draft": {
    "en": "Tax/FX source or carrying state changed; replace draft",
    "ar": "تغير مصدر الضريبة/الصرف أو حالته الدفترية؛ استبدل المسودة"
  },
  "Tax/currency accounting requires PostgreSQL": {
    "en": "Tax/currency accounting requires PostgreSQL",
    "ar": "تتطلب محاسبة الضرائب والعملات PostgreSQL"
  },
  "Tax/currency write conflicts with frozen rates, source, carrying balance, period, approval or immutable history. Reload and retry safely.": {
    "en": "Tax/currency write conflicts with frozen rates, source, carrying balance, period, approval or immutable history. Reload and retry safely.",
    "ar": "تعارضت كتابة الضرائب/العملات مع الأسعار المجمدة أو المصدر أو الرصيد الدفتري أو الفترة أو الاعتماد أو السجل غير القابل للتغيير. أعد التحميل وحاول مجدداً بأمان."
  },
  "Tel:": {
    "en": "Tel:",
    "ar": "هاتف:"
  },
  "Tel: {p0}": {
    "en": "Tel: {p0}",
    "ar": "هاتف: {p0}"
  },
  "Temporary password": {
    "en": "Temporary password",
    "ar": "كلمة مرور مؤقتة"
  },
  "Text contains invalid control characters": {
    "en": "Text contains invalid control characters",
    "ar": "يحتوي النص على محارف تحكم غير صالحة"
  },
  "Text size": {
    "en": "Text size",
    "ar": "حجم النص"
  },
  "Text value is invalid": {
    "en": "Text value is invalid",
    "ar": "القيمة النصية غير صالحة"
  },
  "The API request is missing its persistence context.": {
    "en": "The API request is missing its persistence context.",
    "ar": "سياق الحفظ غير متاح لطلب واجهة البرمجة."
  },
  "The API supports cursor pagination only. No search or period filters are applied.": {
    "en": "The API supports cursor pagination only. No search or period filters are applied.",
    "ar": "تدعم الواجهة التنقل باستخدام مؤشر الصفحات فقط. لا يُطبق بحث أو ترشيح حسب الفترة."
  },
  "The ERP server could not finish this request.": {
    "en": "The ERP server could not finish this request.",
    "ar": "تعذر على خادم النظام إكمال هذا الطلب."
  },
  "The accounting calendar could not be loaded.": {
    "en": "The accounting calendar could not be loaded.",
    "ar": "تعذر تحميل التقويم المحاسبي."
  },
  "The configured AP control account is immutable": {
    "en": "The configured AP control account is immutable",
    "ar": "حساب مراقبة الدائنين المهيأ غير قابل للتغيير"
  },
  "The configured AR control account is immutable": {
    "en": "The configured AR control account is immutable",
    "ar": "حساب مراقبة المدينين المهيأ غير قابل للتغيير"
  },
  "The counter account must differ from AP control": {
    "en": "The counter account must differ from AP control",
    "ar": "يجب أن يختلف الحساب المقابل عن حساب مراقبة الدائنين"
  },
  "The counter account must differ from AR control": {
    "en": "The counter account must differ from AR control",
    "ar": "يجب أن يختلف الحساب المقابل عن حساب مراقبة المدينين"
  },
  "The current system must retain an active administrator": {
    "en": "The current system must retain an active administrator",
    "ar": "يجب أن يحتفظ النظام الحالي بمدير نظام نشط"
  },
  "The data changed on another ERP instance. Reload and retry the operation.": {
    "en": "The data changed on another ERP instance. Reload and retry the operation.",
    "ar": "تغيرت البيانات على نسخة أخرى من النظام. أعد التحميل وحاول العملية مجدداً."
  },
  "The journal API lists all periods and statuses; the selected report period is retained.": {
    "en": "The journal API lists all periods and statuses; the selected report period is retained.",
    "ar": "تعرض واجهة القيود جميع الفترات والحالات؛ وتبقى فترة التقرير المحددة محفوظة."
  },
  "The journal cursor is unavailable. Reload the first page.": {
    "en": "The journal cursor is unavailable. Reload the first page.",
    "ar": "مؤشر صفحة القيود غير متاح. أعد تحميل الصفحة الأولى."
  },
  "The linked salary payment will also be removed.": {
    "en": "The linked salary payment will also be removed.",
    "ar": "ستتم إزالة دفعة الراتب المرتبطة أيضاً."
  },
  "The report could not be loaded. Previous figures have been cleared.": {
    "en": "The report could not be loaded. Previous figures have been cleared.",
    "ar": "تعذر تحميل التقرير. أُزيلت الأرقام السابقة."
  },
  "The report cursor is no longer valid. Retry from the first page.": {
    "en": "The report cursor is no longer valid. Retry from the first page.",
    "ar": "مؤشر الصفحة لم يعد صالحاً. أعد المحاولة من الصفحة الأولى."
  },
  "The report opens before the accounting cutover date.": {
    "en": "The report opens before the accounting cutover date.",
    "ar": "بداية التقرير تسبق تاريخ بدء المحاسبة."
  },
  "The request could not be completed. Details: {p0}": {
    "en": "The request could not be completed. Details: {p0}",
    "ar": "تعذر إكمال الطلب. التفاصيل: {p0}"
  },
  "The selected account or period is unavailable. Refresh the accounting calendar.": {
    "en": "The selected account or period is unavailable. Refresh the accounting calendar.",
    "ar": "الحساب أو الفترة غير متاحين. حدّث التقويم المحاسبي."
  },
  "The selected file is not a valid image.": {
    "en": "The selected file is not a valid image.",
    "ar": "الملف المحدد ليس صورة صالحة."
  },
  "The selected file is not valid JSON.": {
    "en": "The selected file is not valid JSON.",
    "ar": "الملف المحدد ليس JSON صالحاً."
  },
  "The server response does not include the statement template. Restart the server and refresh the page.": {
    "en": "The server response does not include the statement template. Restart the server and refresh the page.",
    "ar": "استجابة الخادم لا تتضمن قالب كشف الحساب. أعد تشغيل الخادم وحدّث الصفحة."
  },
  "The server returned no coverage warnings.": {
    "en": "The server returned no coverage warnings.",
    "ar": "لم يُرجع الخادم تنبيهات تغطية."
  },
  "Theme": {
    "en": "Theme",
    "ar": "السمة"
  },
  "This account has active transactions. Delete or reverse those records first.": {
    "en": "This account has active transactions. Delete or reverse those records first.",
    "ar": "لدى هذا الحساب حركات نشطة. احذف تلك السجلات أو اعكسها أولاً."
  },
  "This customer has delivery receipts. Delete those receipts first.": {
    "en": "This customer has delivery receipts. Delete those receipts first.",
    "ar": "لدى هذا العميل إيصالات تسليم. احذف تلك الإيصالات أولاً."
  },
  "This customer has invoices or payment receipts. Delete those records first.": {
    "en": "This customer has invoices or payment receipts. Delete those records first.",
    "ar": "لدى هذا العميل فواتير أو إيصالات قبض. احذف تلك السجلات أولاً."
  },
  "This feature is hidden for your role": {
    "en": "This feature is hidden for your role",
    "ar": "هذه الميزة مخفية لدورك"
  },
  "This file does not look like an AlnawaaERP backup": {
    "en": "This file does not look like an AlnawaaERP backup",
    "ar": "لا يبدو هذا الملف نسخة احتياطية للنوى ERP"
  },
  "This financial record has already been voided": {
    "en": "This financial record has already been voided",
    "ar": "تم إلغاء هذا السجل المالي بالفعل"
  },
  "This medicine batch is linked to a partner. Remove the partner link first.": {
    "en": "This medicine batch is linked to a partner. Remove the partner link first.",
    "ar": "تشغيلة الدواء مرتبطة بشريك. أزل ربط الشريك أولاً."
  },
  "This medicine batch is used in invoices or purchases. Delete those records first.": {
    "en": "This medicine batch is used in invoices or purchases. Delete those records first.",
    "ar": "تشغيلة الدواء مستخدمة في فواتير أو مشتريات. احذف تلك السجلات أولاً."
  },
  "This product is already linked to this partner": {
    "en": "This product is already linked to this partner",
    "ar": "هذا المنتج مرتبط بهذا الشريك بالفعل"
  },
  "This purchase cannot be deleted because some of its stock may already be sold.": {
    "en": "This purchase cannot be deleted because some of its stock may already be sold.",
    "ar": "لا يمكن حذف هذه المشتريات لأن جزءاً من مخزونها ربما بيع بالفعل."
  },
  "This request has an unresolved processing record and must be reconciled before it can be retried.": {
    "en": "This request has an unresolved processing record and must be reconciled before it can be retried.",
    "ar": "لهذا الطلب سجل معالجة غير محسوم؛ يجب تسويته قبل إعادة المحاولة."
  },
  "This request is already being processed. Please wait before retrying.": {
    "en": "This request is already being processed. Please wait before retrying.",
    "ar": "هذا الطلب قيد المعالجة بالفعل. يُرجى الانتظار قبل إعادة المحاولة."
  },
  "This request key cannot be reused for a different operation.": {
    "en": "This request key cannot be reused for a different operation.",
    "ar": "لا يمكن إعادة استخدام مفتاح الطلب هذا لعملية مختلفة."
  },
  "This supplier has payment vouchers. Delete those vouchers first.": {
    "en": "This supplier has payment vouchers. Delete those vouchers first.",
    "ar": "لدى هذا المورد سندات صرف. احذف تلك السندات أولاً."
  },
  "This supplier is used by medicines or purchases. Delete those records first.": {
    "en": "This supplier is used by medicines or purchases. Delete those records first.",
    "ar": "المورد مستخدم في أدوية أو مشتريات. احذف تلك السجلات أولاً."
  },
  "This vendor is inactive. Reactivate it or choose another vendor.": {
    "en": "This vendor is inactive. Reactivate it or choose another vendor.",
    "ar": "هذا المورد الخدمي غير نشط. أعد تنشيطه أو اختر مورداً خدمياً آخر."
  },
  "This will replace the ERP data on this server with the selected backup.": {
    "en": "This will replace the ERP data on this server with the selected backup.",
    "ar": "سيؤدي هذا إلى استبدال بيانات النظام على هذا الخادم بالنسخة الاحتياطية المحددة."
  },
  "Timestamp": {
    "en": "Timestamp",
    "ar": "الوقت"
  },
  "To": {
    "en": "To",
    "ar": "إلى"
  },
  "To date": {
    "en": "To date",
    "ar": "إلى تاريخ"
  },
  "Toggle theme": {
    "en": "Toggle theme",
    "ar": "تبديل السمة"
  },
  "Too many bonus items": {
    "en": "Too many bonus items",
    "ar": "عدد بنود البونص كبير جداً"
  },
  "Too many requests. Please retry shortly.": {
    "en": "Too many requests. Please retry shortly.",
    "ar": "طلبات كثيرة جداً. يُرجى المحاولة بعد قليل."
  },
  "Too many sale items": {
    "en": "Too many sale items",
    "ar": "عدد بنود البيع كبير جداً"
  },
  "Total": {
    "en": "Total",
    "ar": "الإجمالي"
  },
  "Total Bonus:": {
    "en": "Total Bonus:",
    "ar": "إجمالي البونص:"
  },
  "Total Credit": {
    "en": "Total Credit",
    "ar": "إجمالي الدائن"
  },
  "Total Debit": {
    "en": "Total Debit",
    "ar": "إجمالي المدين"
  },
  "Total Debt": {
    "en": "Total Debt",
    "ar": "إجمالي الديون"
  },
  "Total Paid": {
    "en": "Total Paid",
    "ar": "إجمالي المدفوع"
  },
  "Total amount received": {
    "en": "Total amount received",
    "ar": "إجمالي المبلغ المستلم"
  },
  "Total assigned customers": {
    "en": "Total assigned clients",
    "ar": "إجمالي العملاء المعينين"
  },
  "Total cost": {
    "en": "Total cost",
    "ar": "إجمالي التكلفة"
  },
  "Total customer debt": {
    "en": "Total client debt",
    "ar": "إجمالي ديون العملاء"
  },
  "Total debt": {
    "en": "Total debt",
    "ar": "إجمالي الدين"
  },
  "Total invoices": {
    "en": "Total invoices",
    "ar": "إجمالي الفواتير"
  },
  "Total item cost": {
    "en": "Total item cost",
    "ar": "إجمالي تكلفة البنود"
  },
  "Total journal lines": {
    "en": "Total journal lines",
    "ar": "إجمالي سطور القيود"
  },
  "Total paid": {
    "en": "Total paid",
    "ar": "إجمالي المدفوع"
  },
  "Total paid so far": {
    "en": "Total paid so far",
    "ar": "إجمالي المدفوع حتى الآن"
  },
  "Total purchases": {
    "en": "Total purchases",
    "ar": "إجمالي المشتريات"
  },
  "Total sales": {
    "en": "Total sales",
    "ar": "إجمالي المبيعات"
  },
  "Total: {p0}": {
    "en": "Total: {p0}",
    "ar": "الإجمالي: {p0}"
  },
  "Track SKU/barcode values on medicine and invoice records.": {
    "en": "Track SKU/barcode values on medicine and invoice records.",
    "ar": "تتبع رموز الأصناف / الباركود في سجلات الأدوية والفواتير."
  },
  "Track cashbox, banks, expenses, salaries, and profit.": {
    "en": "Track cashbox, banks, expenses, salaries, and profit.",
    "ar": "تتبع الصندوق والبنوك والمصروفات والرواتب والأرباح."
  },
  "Track payment receipts and customer balances.": {
    "en": "Track payment receipts and customer balances.",
    "ar": "تتبع إيصالات القبض وأرصدة العملاء."
  },
  "Transfer": {
    "en": "Transfer",
    "ar": "تحويل"
  },
  "Transfer History": {
    "en": "Transfer History",
    "ar": "سجل التحويلات"
  },
  "Transfer accounts must be different": {
    "en": "Transfer accounts must be different",
    "ar": "يجب أن يختلف حسابا التحويل"
  },
  "Transfer amount must be greater than zero": {
    "en": "Transfer amount must be greater than zero",
    "ar": "يجب أن يكون مبلغ التحويل أكبر من صفر"
  },
  "Transfer notes": {
    "en": "Transfer notes",
    "ar": "ملاحظات التحويل"
  },
  "Transfer saved.": {
    "en": "Transfer saved.",
    "ar": "تم حفظ التحويل."
  },
  "Transfer to…": {
    "en": "Transfer to…",
    "ar": "نقل إلى…"
  },
  "Transfer {p0}": {
    "en": "Transfer {p0}",
    "ar": "نقل {p0}"
  },
  "Transfer {p0} to {p1}?": {
    "en": "Transfer {p0} to {p1}?",
    "ar": "هل تريد نقل {p0} إلى {p1}؟"
  },
  "Trial": {
    "en": "Trial",
    "ar": "ميزان المراجعة"
  },
  "Trial Balance": {
    "en": "Trial Balance",
    "ar": "ميزان المراجعة"
  },
  "Tripoli": {
    "en": "Tripoli",
    "ar": "طرابلس"
  },
  "Tripoli - Ben Ashour Street": {
    "en": "Tripoli - Ben Ashour Street",
    "ar": "طرابلس - شارع بن عاشور"
  },
  "Tripoli, Benghazi...": {
    "en": "Tripoli, Benghazi...",
    "ar": "طرابلس، بنغازي..."
  },
  "Type": {
    "en": "Type",
    "ar": "النوع"
  },
  "Type / Activity": {
    "en": "Type / Activity",
    "ar": "النوع / النشاط"
  },
  "Unable to complete the action. Original detail: {detail}": {
    "en": "Unable to complete the action. Original detail: {detail}",
    "ar": "تعذر إكمال الإجراء. التفاصيل الأصلية: {detail}"
  },
  "Unassigned": {
    "en": "Unassigned",
    "ar": "غير محدد"
  },
  "Unbalanced draft": {
    "en": "Unbalanced draft",
    "ar": "مسودة غير متوازنة"
  },
  "Unexpected field: {p0}": {
    "en": "Unexpected field: {p0}",
    "ar": "حقل غير متوقع: {p0}"
  },
  "Unit Price": {
    "en": "Unit Price",
    "ar": "سعر الوحدة"
  },
  "Unit cost": {
    "en": "Unit cost",
    "ar": "تكلفة الوحدة"
  },
  "Unit price": {
    "en": "Unit price",
    "ar": "سعر الوحدة"
  },
  "Units Sold": {
    "en": "Units Sold",
    "ar": "الوحدات المباعة"
  },
  "Unknown accounting action": {
    "en": "Unknown accounting action",
    "ar": "إجراء محاسبي غير معروف"
  },
  "Unknown accounting control action": {
    "en": "Unknown accounting control action",
    "ar": "إجراء ضوابط محاسبية غير معروف"
  },
  "Unknown accounting module": {
    "en": "Unknown accounting module",
    "ar": "وحدة محاسبية غير معروفة"
  },
  "Unknown automatic posting operation": {
    "en": "Unknown automatic posting operation",
    "ar": "عملية الترحيل التلقائي غير معروفة"
  },
  "Unknown automatic posting report": {
    "en": "Unknown automatic posting report",
    "ar": "تقرير الترحيل التلقائي غير معروف"
  },
  "Unknown cash-flow cursor": {
    "en": "Unknown cash-flow cursor",
    "ar": "مؤشر تدفق نقدي غير معروف"
  },
  "Unknown cash/bank report": {
    "en": "Unknown cash/bank report",
    "ar": "تقرير النقد والبنوك غير معروف"
  },
  "Unknown control transition": {
    "en": "Unknown control transition",
    "ar": "انتقال حالة ضبط غير معروف"
  },
  "Unknown customer": {
    "en": "Unknown client",
    "ar": "عميل غير معروف"
  },
  "Unknown earnings review cursor": {
    "en": "Unknown earnings review cursor",
    "ar": "مؤشر مراجعة أرباح غير معروف"
  },
  "Unknown expense/revenue report": {
    "en": "Unknown expense/revenue report",
    "ar": "تقرير المصروفات والإيرادات غير معروف"
  },
  "Unknown financial statement": {
    "en": "Unknown financial statement",
    "ar": "قائمة مالية غير معروفة"
  },
  "Unknown financial statement report": {
    "en": "Unknown financial statement report",
    "ar": "تقرير القوائم المالية غير معروف"
  },
  "Unknown fixed asset operation": {
    "en": "Unknown fixed asset operation",
    "ar": "عملية أصل ثابت غير معروفة"
  },
  "Unknown fixed asset report": {
    "en": "Unknown fixed asset report",
    "ar": "تقرير الأصول الثابتة غير معروف"
  },
  "Unknown inventory accounting report": {
    "en": "Unknown inventory accounting report",
    "ar": "تقرير محاسبة المخزون غير معروف"
  },
  "Unknown inventory operation": {
    "en": "Unknown inventory operation",
    "ar": "عملية مخزون غير معروفة"
  },
  "Unknown inventory report": {
    "en": "Unknown inventory report",
    "ar": "تقرير مخزون غير معروف"
  },
  "Unknown medicine": {
    "en": "Unknown medicine",
    "ar": "دواء غير معروف"
  },
  "Unknown page cursor": {
    "en": "Unknown page cursor",
    "ar": "مؤشر صفحة غير معروف"
  },
  "Unknown payables report": {
    "en": "Unknown payables report",
    "ar": "تقرير الذمم الدائنة غير معروف"
  },
  "Unknown purchase accounting report": {
    "en": "Unknown purchase accounting report",
    "ar": "تقرير محاسبة المشتريات غير معروف"
  },
  "Unknown receivables report": {
    "en": "Unknown receivables report",
    "ar": "تقرير الذمم المدينة غير معروف"
  },
  "Unknown sales accounting report": {
    "en": "Unknown sales accounting report",
    "ar": "تقرير محاسبة المبيعات غير معروف"
  },
  "Unknown statement account type": {
    "en": "Unknown statement account type",
    "ar": "نوع حساب قائمة مالية غير معروف"
  },
  "Unknown statement action": {
    "en": "Unknown statement action",
    "ar": "إجراء قائمة مالية غير معروف"
  },
  "Unknown statement cursor": {
    "en": "Unknown statement cursor",
    "ar": "مؤشر كشف غير معروف"
  },
  "Unknown supplier": {
    "en": "Unknown supplier",
    "ar": "مورد غير معروف"
  },
  "Unknown tax report cursor": {
    "en": "Unknown tax report cursor",
    "ar": "مؤشر تقرير ضريبي غير معروف"
  },
  "Unknown tax/currency report": {
    "en": "Unknown tax/currency report",
    "ar": "تقرير الضرائب والعملات غير معروف"
  },
  "Unknown vendor": {
    "en": "Unknown vendor",
    "ar": "مورد خدمي غير معروف"
  },
  "Unknown workflow cursor": {
    "en": "Unknown workflow cursor",
    "ar": "مؤشر مسار غير معروف"
  },
  "Unnumbered draft": {
    "en": "Unnumbered draft",
    "ar": "مسودة دون رقم"
  },
  "Unpaid": {
    "en": "Unpaid",
    "ar": "غير مدفوع"
  },
  "Unpaid Invoice": {
    "en": "Unpaid Invoice",
    "ar": "فاتورة غير مدفوعة"
  },
  "Unpaid sales": {
    "en": "Unpaid sales",
    "ar": "المبيعات غير المدفوعة"
  },
  "Unsafe JSON property": {
    "en": "Unsafe JSON property",
    "ar": "خاصية JSON غير آمنة"
  },
  "Unsupported AP write field": {
    "en": "Unsupported AP write field",
    "ar": "حقل كتابة حسابات دائنة غير مدعوم"
  },
  "Unsupported AP write operation": {
    "en": "Unsupported AP write operation",
    "ar": "عملية كتابة الذمم الدائنة غير مدعومة"
  },
  "Unsupported AR write field": {
    "en": "Unsupported AR write field",
    "ar": "حقل كتابة حسابات مدينة غير مدعوم"
  },
  "Unsupported AR write operation": {
    "en": "Unsupported AR write operation",
    "ar": "عملية كتابة الذمم المدينة غير مدعومة"
  },
  "Unsupported accounting audit filter": {
    "en": "Unsupported accounting audit filter",
    "ar": "مرشح تدقيق محاسبي غير مدعوم"
  },
  "Unsupported accounting control field": {
    "en": "Unsupported accounting control field",
    "ar": "حقل ضوابط محاسبية غير مدعوم"
  },
  "Unsupported accounting control report": {
    "en": "Unsupported accounting control report",
    "ar": "تقرير ضوابط محاسبية غير مدعوم"
  },
  "Unsupported accounting control route": {
    "en": "Unsupported accounting control route",
    "ar": "مسار ضوابط المحاسبة غير مدعوم"
  },
  "Unsupported accounting report filter": {
    "en": "Unsupported accounting report filter",
    "ar": "مرشح تقرير محاسبي غير مدعوم"
  },
  "Unsupported accounting settings operation; reopening is unavailable": {
    "en": "Unsupported accounting settings operation; reopening is unavailable",
    "ar": "عملية إعدادات المحاسبة غير مدعومة؛ إعادة الفتح غير متاحة"
  },
  "Unsupported automatic posting operation": {
    "en": "Unsupported automatic posting operation",
    "ar": "عملية الترحيل التلقائي غير مدعومة"
  },
  "Unsupported cash settlement": {
    "en": "Unsupported cash settlement",
    "ar": "تسوية نقدية غير مدعومة"
  },
  "Unsupported cash source type": {
    "en": "Unsupported cash source type",
    "ar": "نوع مصدر نقدي غير مدعوم"
  },
  "Unsupported cash/bank field": {
    "en": "Unsupported cash/bank field",
    "ar": "حقل نقدية/بنك غير مدعوم"
  },
  "Unsupported cash/bank operation": {
    "en": "Unsupported cash/bank operation",
    "ar": "عملية النقد والبنوك غير مدعومة"
  },
  "Unsupported expense/revenue operation": {
    "en": "Unsupported expense/revenue operation",
    "ar": "عملية المصروفات والإيرادات غير مدعومة"
  },
  "Unsupported expense/revenue policy": {
    "en": "Unsupported expense/revenue policy",
    "ar": "سياسة مصروفات/إيرادات غير مدعومة"
  },
  "Unsupported financial statement operation": {
    "en": "Unsupported financial statement operation",
    "ar": "عملية القوائم المالية غير مدعومة"
  },
  "Unsupported fixed asset operation": {
    "en": "Unsupported fixed asset operation",
    "ar": "عملية الأصول الثابتة غير مدعومة"
  },
  "Unsupported inventory accounting operation": {
    "en": "Unsupported inventory accounting operation",
    "ar": "عملية محاسبة المخزون غير مدعومة"
  },
  "Unsupported journal field": {
    "en": "Unsupported journal field",
    "ar": "حقل قيد غير مدعوم"
  },
  "Unsupported journal operation": {
    "en": "Unsupported journal operation",
    "ar": "عملية القيد غير مدعومة"
  },
  "Unsupported journal route": {
    "en": "Unsupported journal route",
    "ar": "مسار القيد غير مدعوم"
  },
  "Unsupported account capability filter": {
    "en": "Unsupported account capability filter",
    "ar": "معامل تصفية غير مدعوم لصلاحيات إجراءات الحساب"
  },
  "Account capability dependency coverage is unavailable": {
    "en": "Account capability dependency coverage is unavailable",
    "ar": "تعذر التحقق من جميع ارتباطات الحساب لتحديد الإجراءات المتاحة"
  },
  "Unsupported ledger account field": {
    "en": "Unsupported ledger account field",
    "ar": "حقل حساب دفتر أستاذ غير مدعوم"
  },
  "Unsupported ledger account operation": {
    "en": "Unsupported ledger account operation",
    "ar": "عملية حساب الأستاذ غير مدعومة"
  },
  "Unsupported or duplicate calendar filter": {
    "en": "Unsupported or duplicate calendar filter",
    "ar": "مرشح التقويم غير مدعوم أو مكرر"
  },
  "Unsupported payables filter": {
    "en": "Unsupported payables filter",
    "ar": "مرشح حسابات دائنة غير مدعوم"
  },
  "Unsupported purchase accounting operation": {
    "en": "Unsupported purchase accounting operation",
    "ar": "عملية محاسبة المشتريات غير مدعومة"
  },
  "Unsupported receivables filter": {
    "en": "Unsupported receivables filter",
    "ar": "مرشح حسابات مدينة غير مدعوم"
  },
  "Unsupported reviewed automatic adapter": {
    "en": "Unsupported reviewed automatic adapter",
    "ar": "محوّل آلي مُراجع غير مدعوم"
  },
  "Unsupported sales accounting operation": {
    "en": "Unsupported sales accounting operation",
    "ar": "عملية محاسبة المبيعات غير مدعومة"
  },
  "Unsupported sales analytics filter": {
    "en": "Unsupported sales analytics filter",
    "ar": "عامل تصفية تحليلات المبيعات غير مدعوم"
  },
  "Unsupported tax/currency operation": {
    "en": "Unsupported tax/currency operation",
    "ar": "عملية الضرائب والعملات غير مدعومة"
  },
  "Unsupported workflow filter": {
    "en": "Unsupported workflow filter",
    "ar": "مرشح سير العمل غير مدعوم"
  },
  "Update Medical Rep": {
    "en": "Update Medical Rep",
    "ar": "تحديث المندوب"
  },
  "Update customer": {
    "en": "Update client",
    "ar": "تحديث العميل"
  },
  "Update invoice": {
    "en": "Update invoice",
    "ar": "تحديث الفاتورة"
  },
  "Update link": {
    "en": "Update link",
    "ar": "تحديث الربط"
  },
  "Update partner": {
    "en": "Update partner",
    "ar": "تحديث الشريك"
  },
  "Updated at": {
    "en": "Updated at",
    "ar": "تاريخ التعديل"
  },
  "Updated by": {
    "en": "Updated by",
    "ar": "عدّله"
  },
  "Use 1–100 explicit cash-flow allocations": {
    "en": "Use 1–100 explicit cash-flow allocations",
    "ar": "استخدم من 1 إلى 100 توزيع صريح للتدفق النقدي"
  },
  "Use 1–100 inventory entries": {
    "en": "Use 1–100 inventory entries",
    "ar": "استخدم من 1 إلى 100 قيد مخزون"
  },
  "Use 1–100 return movements": {
    "en": "Use 1–100 return movements",
    "ar": "استخدم من 1 إلى 100 حركة مرتجع"
  },
  "Use 1–1200 explicit accounting periods": {
    "en": "Use 1–1200 explicit accounting periods",
    "ar": "استخدم من 1 إلى 1200 فترة محاسبية صريحة"
  },
  "Use Trial Balance pages to find other accounts. Inactive accounts with history remain available.": {
    "en": "Use Trial Balance pages to find other accounts. Inactive accounts with history remain available.",
    "ar": "استخدم صفحات ميزان المراجعة للوصول إلى بقية الحسابات. تبقى الحسابات غير النشطة ذات التاريخ متاحة."
  },
  "Use a ledger page size of 1–100": {
    "en": "Use a ledger page size of 1–100",
    "ar": "استخدم حجم صفحة لدفتر الأستاذ بين 1 و100"
  },
  "Use a page limit of 1–100": {
    "en": "Use a page limit of 1–100",
    "ar": "استخدم حجم صفحة بين 1 و100"
  },
  "Use a page size of 1–100": {
    "en": "Use a page size of 1–100",
    "ar": "استخدم حجم صفحة بين 1 و100"
  },
  "Use a positive integer stock quantity": {
    "en": "Use a positive integer stock quantity",
    "ar": "استخدم كمية مخزون صحيحة موجبة"
  },
  "Use a three-letter currency code": {
    "en": "Use a three-letter currency code",
    "ar": "استخدم رمز عملة من ثلاثة أحرف"
  },
  "Use a valid period and at most 500 bank statement lines": {
    "en": "Use a valid period and at most 500 bank statement lines",
    "ar": "استخدم فترة صالحة وبحد أقصى 500 سطر لكشف البنك"
  },
  "Use an exact LYD decimal string with at most three decimal places": {
    "en": "Use an exact LYD decimal string with at most three decimal places",
    "ar": "استخدم نصاً عشرياً دقيقاً بالدينار الليبي لا يتجاوز ثلاث منازل عشرية"
  },
  "Use an exact foreign amount string": {
    "en": "Use an exact foreign amount string",
    "ar": "استخدم نص مبلغ أجنبي دقيقاً"
  },
  "Use an explicit credit or cash purchase settlement": {
    "en": "Use an explicit credit or cash purchase settlement",
    "ar": "استخدم تسوية مشتريات صريحة آجلة أو نقدية"
  },
  "Use an explicit credit or cash sales settlement": {
    "en": "Use an explicit credit or cash sales settlement",
    "ar": "استخدم تسوية مبيعات صريحة آجلة أو نقدية"
  },
  "Use at most 100 invoice allocations": {
    "en": "Use at most 100 invoice allocations",
    "ar": "استخدم بحد أقصى 100 توزيع على الفواتير"
  },
  "Use expense or revenue filter": {
    "en": "Use expense or revenue filter",
    "ar": "استخدم مرشح المصروفات أو الإيرادات"
  },
  "Use explicit document mode and kind": {
    "en": "Use explicit document mode and kind",
    "ar": "استخدم وضع المستند ونوعه صراحةً"
  },
  "Use integer parts per million between 0 and 1000000": {
    "en": "Use integer parts per million between 0 and 1000000",
    "ar": "استخدم أجزاء صحيحة من المليون بين 0 و1000000"
  },
  "Use manual or opening approval kind": {
    "en": "Use manual or opening approval kind",
    "ar": "استخدم نوع اعتماد يدوي أو افتتاحي"
  },
  "Use mappingId for the cash settlement account": {
    "en": "Use mappingId for the cash settlement account",
    "ar": "استخدم mappingId لحساب التسوية النقدية"
  },
  "Use page limit 1–100": {
    "en": "Use page limit 1–100",
    "ar": "استخدم حجم صفحة بين 1 و100"
  },
  "Use the canonical external source kind; operational, payroll and payments cannot be relabeled": {
    "en": "Use the canonical external source kind; operational, payroll and payments cannot be relabeled",
    "ar": "استخدم نوع المصدر الخارجي المرجعي؛ لا يجوز إعادة تسمية المصادر التشغيلية أو الرواتب أو المدفوعات"
  },
  "Use the canonical report route": {
    "en": "Use the canonical report route",
    "ar": "استخدم المسار المعتمد للتقرير"
  },
  "User": {
    "en": "User",
    "ar": "المستخدم"
  },
  "User Roles": {
    "en": "User Roles",
    "ar": "أدوار المستخدمين"
  },
  "User added.": {
    "en": "User added.",
    "ar": "تمت إضافة المستخدم."
  },
  "User deleted.": {
    "en": "User deleted.",
    "ar": "تم حذف المستخدم."
  },
  "User not found": {
    "en": "User not found",
    "ar": "لم يتم العثور على المستخدم"
  },
  "Users": {
    "en": "Users",
    "ar": "المستخدمون"
  },
  "Valid allocation number required": {
    "en": "Valid allocation number required",
    "ar": "يلزم رقم توزيع صالح"
  },
  "Valid bonus product is required": {
    "en": "Valid bonus product is required",
    "ar": "يلزم اختيار منتج بونص صالح"
  },
  "Valid bonus quantity is required": {
    "en": "Valid bonus quantity is required",
    "ar": "يلزم إدخال كمية بونص صالحة"
  },
  "Valid cashbox or bank account is required": {
    "en": "Valid cashbox or bank account is required",
    "ar": "يلزم اختيار صندوق أو حساب بنكي صالح"
  },
  "Valid customer / company is required": {
    "en": "Valid customer / company is required",
    "ar": "يلزم اختيار عميل / شركة صالحين"
  },
  "Valid customer is required": {
    "en": "Valid customer is required",
    "ar": "يلزم اختيار عميل صالح"
  },
  "Valid depreciation installment required": {
    "en": "Valid depreciation installment required",
    "ar": "يلزم قسط إهلاك صالح"
  },
  "Valid medicine and supplier are required": {
    "en": "Valid medicine and supplier are required",
    "ar": "يلزم اختيار دواء ومورد صالحين"
  },
  "Valid medicine is required": {
    "en": "Valid medicine is required",
    "ar": "يلزم اختيار دواء صالح"
  },
  "Valid quantity and a price greater than zero are required": {
    "en": "Valid quantity and a price greater than zero are required",
    "ar": "يلزم إدخال كمية صالحة وسعر أكبر من صفر"
  },
  "Valid quantity and unit cost are required": {
    "en": "Valid quantity and unit cost are required",
    "ar": "يلزم إدخال كمية وتكلفة وحدة صالحتين"
  },
  "Valid supplier is required": {
    "en": "Valid supplier is required",
    "ar": "يلزم اختيار مورد صالح"
  },
  "Vendor": {
    "en": "Vendor",
    "ar": "المورد الخدمي"
  },
  "Vendor Expense History": {
    "en": "Vendor Expense History",
    "ar": "سجل مصروفات الموردين الخدميين"
  },
  "Vendor Expenses": {
    "en": "Vendor Expenses",
    "ar": "مصروفات الموردين الخدميين"
  },
  "Vendor added and selected.": {
    "en": "Vendor added and selected.",
    "ar": "تمت إضافة المورد الخدمي واختياره."
  },
  "Vendor expense saved.": {
    "en": "Vendor expense saved.",
    "ar": "تم حفظ مصروف المورد الخدمي."
  },
  "Vendor is required": {
    "en": "Vendor is required",
    "ar": "المورد الخدمي مطلوب"
  },
  "Vendor name is required": {
    "en": "Vendor name is required",
    "ar": "اسم المورد الخدمي مطلوب"
  },
  "Vendor not found": {
    "en": "Vendor not found",
    "ar": "لم يتم العثور على المورد الخدمي"
  },
  "Vendor notes": {
    "en": "Vendor notes",
    "ar": "ملاحظات المورد الخدمي"
  },
  "Vendors": {
    "en": "Vendors",
    "ar": "الموردون الخدميون"
  },
  "View": {
    "en": "View",
    "ar": "عرض"
  },
  "View {p0}": {
    "en": "View {p0}",
    "ar": "عرض {p0}"
  },
  "Visible": {
    "en": "Visible",
    "ar": "ظاهر"
  },
  "Vitamins": {
    "en": "Vitamins",
    "ar": "فيتامينات"
  },
  "Void delivery receipt {p0}?": {
    "en": "Void delivery receipt {p0}?",
    "ar": "هل تريد إلغاء إيصال التسليم {p0}؟"
  },
  "Void expense {p0}? This reverses the bank/cashbox transaction.": {
    "en": "Void expense {p0}? This reverses the bank/cashbox transaction.",
    "ar": "إلغاء المصروف {p0}؟ سيعكس ذلك حركة البنك/الخزينة."
  },
  "Void expense {p0}? This reverses the bank/cashbox transaction. The linked salary payment will also be removed.": {
    "en": "Void expense {p0}? This reverses the bank/cashbox transaction. The linked salary payment will also be removed.",
    "ar": "إلغاء المصروف {p0}؟ سيعكس ذلك حركة البنك/الخزينة. ستُحذف دفعة الراتب المرتبطة أيضاً."
  },
  "Void expense {p0}? This reverses the bank/cashbox transaction.{p1}": {
    "en": "Void expense {p0}? This reverses the bank/cashbox transaction.{p1}",
    "ar": "هل تريد إلغاء المصروف {p0}؟ سيؤدي هذا إلى عكس حركة البنك / الصندوق.{p1}"
  },
  "Void payment receipt {p0}?": {
    "en": "Void payment receipt {p0}?",
    "ar": "هل تريد إلغاء إيصال القبض {p0}؟"
  },
  "Void reason (required for the financial audit trail):": {
    "en": "Void reason (required for the financial audit trail):",
    "ar": "سبب الإلغاء (مطلوب لمسار التدقيق المالي):"
  },
  "Void salary payment for {p0}? This removes the linked salary expense too.": {
    "en": "Void salary payment for {p0}? This removes the linked salary expense too.",
    "ar": "هل تريد إلغاء دفعة راتب {p0}؟ ستتم إزالة مصروف الراتب المرتبط أيضاً."
  },
  "Void supplier payment voucher {p0}?": {
    "en": "Void supplier payment voucher {p0}?",
    "ar": "هل تريد إلغاء سند صرف المورد {p0}؟"
  },
  "Void this purchase for {p0}? This reverses attached supplier payments and removes the received stock.": {
    "en": "Void this purchase for {p0}? This reverses attached supplier payments and removes the received stock.",
    "ar": "هل تريد إلغاء عملية شراء {p0}؟ سيؤدي هذا إلى عكس دفعات المورد المرتبطة وإزالة المخزون المستلم."
  },
  "Void transfer {p0}? This reverses both account movements.": {
    "en": "Void transfer {p0}? This reverses both account movements.",
    "ar": "هل تريد إلغاء التحويل {p0}؟ سيؤدي هذا إلى عكس حركتي الحسابين."
  },
  "Void withdrawal {p0}? This reverses the account movement.": {
    "en": "Void withdrawal {p0}? This reverses the account movement.",
    "ar": "هل تريد إلغاء سحب {p0}؟ سيؤدي هذا إلى عكس حركة الحساب."
  },
  "Void {p0}? This reverses the sale/invoice, receipts, and returns sold quantities to stock.": {
    "en": "Void {p0}? This reverses the sale/invoice, receipts, and returns sold quantities to stock.",
    "ar": "هل تريد إلغاء {p0}؟ سيؤدي هذا إلى عكس البيع / الفاتورة والإيصالات وإعادة الكميات المباعة إلى المخزون."
  },
  "Welcome, {p0}.": {
    "en": "Welcome, {p0}.",
    "ar": "مرحباً، {p0}."
  },
  "Withdrawal": {
    "en": "Withdrawal",
    "ar": "سحب"
  },
  "Withdrawal History": {
    "en": "Withdrawal History",
    "ar": "سجل المسحوبات"
  },
  "Withdrawal amount must be greater than zero": {
    "en": "Withdrawal amount must be greater than zero",
    "ar": "يجب أن يكون مبلغ السحب أكبر من صفر"
  },
  "Withdrawal not found": {
    "en": "Withdrawal not found",
    "ar": "لم يتم العثور على السحب"
  },
  "Withdrawal notes": {
    "en": "Withdrawal notes",
    "ar": "ملاحظات السحب"
  },
  "Withdrawal report": {
    "en": "Withdrawal report",
    "ar": "تقرير المسحوبات"
  },
  "Withdrawal saved.": {
    "en": "Withdrawal saved.",
    "ar": "تم حفظ السحب."
  },
  "Withdrawal voided and account balance reversed.": {
    "en": "Withdrawal voided and account balance reversed.",
    "ar": "تم إلغاء السحب وعكس أثره على رصيد الحساب."
  },
  "Withdrawals — All time": {
    "en": "Withdrawals — All time",
    "ar": "المسحوبات — كل الفترات"
  },
  "Withdrawals: {p0}": {
    "en": "Withdrawals: {p0}",
    "ar": "المسحوبات: {p0}"
  },
  "Withdrawn by": {
    "en": "Withdrawn by",
    "ar": "الساحب"
  },
  "Withdrawn from": {
    "en": "Withdrawn from",
    "ar": "السحب من"
  },
  "Workflow changed; reload": {
    "en": "Workflow changed; reload",
    "ar": "تغير المسار؛ أعد التحميل"
  },
  "Workspace foundation": {
    "en": "Workspace foundation",
    "ar": "أساس مساحة العمل"
  },
  "Years": {
    "en": "Years",
    "ar": "سنوات"
  },
  "You are not authorized to access this customer statement": {
    "en": "You are not authorized to access this customer statement",
    "ar": "لست مخولاً بالوصول إلى كشف حساب هذا العميل"
  },
  "You are not authorized to access this {p0}": {
    "en": "You are not authorized to access this {p0}",
    "ar": "لست مخولاً بالوصول إلى {p0}"
  },
  "You cannot delete the account you are currently using": {
    "en": "You cannot delete the account you are currently using",
    "ar": "لا يمكنك حذف الحساب الذي تستخدمه حالياً"
  },
  "You do not have permission for this action": {
    "en": "You do not have permission for this action",
    "ar": "ليس لديك صلاحية لهذا الإجراء"
  },
  "You do not have permission to view accounting configuration.": {
    "en": "You do not have permission to view accounting configuration.",
    "ar": "ليس لديك صلاحية عرض إعدادات المحاسبة."
  },
  "You do not have permission to view accounts.": {
    "en": "You do not have permission to view accounts.",
    "ar": "ليس لديك صلاحية عرض الحسابات."
  },
  "You do not have permission to view journals.": {
    "en": "You do not have permission to view journals.",
    "ar": "ليس لديك صلاحية عرض القيود."
  },
  "You do not have permission to view this accounting report.": {
    "en": "You do not have permission to view this accounting report.",
    "ar": "ليس لديك صلاحية عرض هذا التقرير المحاسبي."
  },
  "Your browser does not support loading the statement font.": {
    "en": "Your browser does not support loading the statement font.",
    "ar": "لا يدعم المتصفح تحميل خط كشف الحساب."
  },
  "Your role may record customer payments only to a cashbox account": {
    "en": "Your role may record customer payments only to a cashbox account",
    "ar": "يسمح دورك بتسجيل دفعات العملاء إلى حساب صندوق فقط"
  },
  "Your session changed. Sign in again before retrying this action.": {
    "en": "Your session changed. Sign in again before retrying this action.",
    "ar": "تغيرت جلستك. سجل الدخول مجدداً قبل إعادة محاولة هذا الإجراء."
  },
  "Zero": {
    "en": "Zero",
    "ar": "صفر"
  },
  "Zero cash-flow allocations are not allowed": {
    "en": "Zero cash-flow allocations are not allowed",
    "ar": "لا يُسمح بتوزيعات تدفق نقدي صفرية"
  },
  "Zero-value draft": {
    "en": "Zero-value draft",
    "ar": "مسودة بقيمة صفرية"
  },
  "allowNegative must be boolean": {
    "en": "allowNegative must be boolean",
    "ar": "يجب أن تكون allowNegative قيمة منطقية"
  },
  "alnawaa medical group": {
    "en": "alnawaa medical group",
    "ar": "مجموعة النوى الطبية"
  },
  "asset": {
    "en": "Asset",
    "ar": "أصل"
  },
  "batch is": {
    "en": "batch is",
    "ar": "تشغيلة"
  },
  "batches are": {
    "en": "batches are",
    "ar": "تشغيلات"
  },
  "day": {
    "en": "day",
    "ar": "يوم"
  },
  "days": {
    "en": "days",
    "ar": "أيام"
  },
  "dialog.alertTitle": {
    "en": "Notice",
    "ar": "تنبيه"
  },
  "dialog.cancel": {
    "en": "Cancel",
    "ar": "إلغاء"
  },
  "dialog.confirm": {
    "en": "Confirm",
    "ar": "تأكيد"
  },
  "dialog.confirmTitle": {
    "en": "Confirm action",
    "ar": "تأكيد الإجراء"
  },
  "dialog.ok": {
    "en": "OK",
    "ar": "موافق"
  },
  "dialog.promptTitle": {
    "en": "Input required",
    "ar": "إدخال مطلوب"
  },
  "disabled": {
    "en": "disabled",
    "ar": "معطلة"
  },
  "draft": {
    "en": "Draft",
    "ar": "مسودة"
  },
  "draft-create": {
    "en": "Draft created",
    "ar": "إنشاء مسودة"
  },
  "draft-delete": {
    "en": "Draft deleted",
    "ar": "حذف مسودة"
  },
  "draft-edit": {
    "en": "Draft edited",
    "ar": "تعديل مسودة"
  },
  "e.g. 25": {
    "en": "e.g. 25",
    "ar": "مثلاً 25"
  },
  "enabled": {
    "en": "enabled",
    "ar": "مفعلة"
  },
  "equity": {
    "en": "Equity",
    "ar": "حقوق الملكية"
  },
  "expectedRevision is required": {
    "en": "expectedRevision is required",
    "ar": "يلزم expectedRevision"
  },
  "expectedRevision required": {
    "en": "expectedRevision required",
    "ar": "يلزم expectedRevision"
  },
  "expectedVersion required": {
    "en": "expectedVersion required",
    "ar": "يلزم expectedVersion"
  },
  "expense": {
    "en": "Expense",
    "ar": "مصروف"
  },
  "income": {
    "en": "Income",
    "ar": "إيراد"
  },
  "liability": {
    "en": "Liability",
    "ar": "التزام"
  },
  "limit must be 1–100": {
    "en": "limit must be 1–100",
    "ar": "يجب أن يكون limit بين 1 و100"
  },
  "limit must be 1–200": {
    "en": "limit must be 1–200",
    "ar": "يجب أن يكون limit بين 1 و200"
  },
  "line-delete": {
    "en": "Line deleted",
    "ar": "حذف سطر"
  },
  "line-insert": {
    "en": "Line added",
    "ar": "إضافة سطر"
  },
  "line-update": {
    "en": "Line updated",
    "ar": "تعديل سطر"
  },
  "post": {
    "en": "Journal posted",
    "ar": "ترحيل القيد"
  },
  "posted": {
    "en": "Posted",
    "ar": "مُرحّل"
  },
  "product is": {
    "en": "product is",
    "ar": "منتج"
  },
  "products are": {
    "en": "products are",
    "ar": "منتجات"
  },
  "reverse": {
    "en": "Journal reversed",
    "ar": "عكس القيد"
  },
  "reversed": {
    "en": "Reversed",
    "ar": "معكوس"
  },
  "this medicine": {
    "en": "this medicine",
    "ar": "هذا الدواء"
  },
  "unit": {
    "en": "unit",
    "ar": "وحدة"
  },
  "units": {
    "en": "units",
    "ar": "وحدات"
  },
  "validation.badInput": {
    "en": "Please enter a valid value.",
    "ar": "يرجى إدخال قيمة صالحة."
  },
  "validation.customError": {
    "en": "Please check the entered value.",
    "ar": "يرجى التحقق من القيمة المدخلة."
  },
  "validation.invalid": {
    "en": "Please correct this field.",
    "ar": "يرجى تصحيح هذا الحقل."
  },
  "validation.patternMismatch": {
    "en": "Please match the requested format.",
    "ar": "يرجى مطابقة التنسيق المطلوب."
  },
  "validation.rangeOverflow": {
    "en": "The value must not exceed {max}.",
    "ar": "يجب ألا تتجاوز القيمة {max}."
  },
  "validation.rangeUnderflow": {
    "en": "The value must be at least {min}.",
    "ar": "يجب أن تكون القيمة {min} على الأقل."
  },
  "validation.stepMismatch": {
    "en": "Please enter a value that matches the step {step}.",
    "ar": "يرجى إدخال قيمة متوافقة مع الخطوة {step}."
  },
  "validation.tooLong": {
    "en": "Please use no more than {maxLength} characters.",
    "ar": "يرجى استخدام {maxLength} حرفاً كحد أقصى."
  },
  "validation.tooShort": {
    "en": "Please use at least {minLength} characters.",
    "ar": "يرجى استخدام {minLength} أحرف على الأقل."
  },
  "validation.typeMismatch": {
    "en": "Please enter a value of the required type.",
    "ar": "يرجى إدخال قيمة من النوع المطلوب."
  },
  "validation.valueMissing": {
    "en": "Please fill out this field.",
    "ar": "يرجى تعبئة هذا الحقل."
  },
  "{p0} ({p1}) FREE": {
    "en": "{p0} ({p1}) FREE",
    "ar": "{p0} ({p1}) مجاناً"
  },
  "{p0} ({p1}){p2}": {
    "en": "{p0} ({p1}){p2}",
    "ar": "{p0} ({p1}){p2}"
  },
  "{p0} FREE": {
    "en": "{p0} FREE",
    "ar": "{p0} مجاناً"
  },
  "{p0} JSON backup selected.": {
    "en": "{p0} JSON backup selected.",
    "ar": "تم اختيار نسخة احتياطية JSON بحجم {p0}."
  },
  "{p0} Tel: {p1}": {
    "en": "{p0} Tel: {p1}",
    "ar": "{p0} هاتف: {p1}"
  },
  "{p0} active alerts": {
    "en": "{p0} active alerts",
    "ar": "{p0} تنبيهات نشطة"
  },
  "{p0} available": {
    "en": "{p0} available",
    "ar": "{p0} متاح"
  },
  "{p0} batch {p1} is expired and cannot be added as a bonus": {
    "en": "{p0} batch {p1} is expired and cannot be added as a bonus",
    "ar": "{p0}، التشغيلة {p1}، منتهي الصلاحية ولا يمكن إضافته كبونص"
  },
  "{p0} batch {p1} is expired and cannot be added as a bonus without admin override": {
    "en": "{p0} batch {p1} is expired and cannot be added as a bonus without admin override",
    "ar": "{p0}، التشغيلة {p1}، منتهي الصلاحية ولا يمكن إضافته كبونص دون تجاوز إداري"
  },
  "{p0} batch {p1} is expired and cannot be sold without admin override": {
    "en": "{p0} batch {p1} is expired and cannot be sold without admin override",
    "ar": "{p0}، التشغيلة {p1}، منتهي الصلاحية ولا يمكن بيعه دون تجاوز إداري"
  },
  "{p0} batch {p1} only has {p2} units available": {
    "en": "{p0} batch {p1} only has {p2} units available",
    "ar": "{p0}، التشغيلة {p1}، لا تتوفر منه سوى {p2} وحدات"
  },
  "{p0} bought {p1}": {
    "en": "{p0} bought {p1}",
    "ar": "اشترى {p0} {p1}"
  },
  "{p0} by {p1}": {
    "en": "{p0} by {p1}",
    "ar": "{p0} بواسطة {p1}"
  },
  "{p0} confirmation is required": {
    "en": "{p0} confirmation is required",
    "ar": "يلزم تأكيد {p0}"
  },
  "{p0} created.": {
    "en": "{p0} created.",
    "ar": "تم إنشاء {p0}."
  },
  "{p0} day": {
    "en": "{p0} day",
    "ar": "{p0} يوم"
  },
  "{p0} day ago": {
    "en": "{p0} day ago",
    "ar": "منذ {p0} يوم"
  },
  "{p0} days": {
    "en": "{p0} days",
    "ar": "{p0} أيام"
  },
  "{p0} days ago": {
    "en": "{p0} days ago",
    "ar": "منذ {p0} أيام"
  },
  "{p0} exceeds credit limit by {p1}. Projected balance {p2}.": {
    "en": "{p0} exceeds credit limit by {p1}. Projected balance {p2}.",
    "ar": "تجاوز {p0} الحد الائتماني بمقدار {p1}. الرصيد المتوقع {p2}."
  },
  "{p0} expired batch is blocked from sale.": {
    "en": "{p0} expired batch is blocked from sale.",
    "ar": "يُحظر بيع {p0} تشغيلة منتهية الصلاحية."
  },
  "{p0} expired batches are blocked from sale.": {
    "en": "{p0} expired batches are blocked from sale.",
    "ar": "يُحظر بيع {p0} تشغيلات منتهية الصلاحية."
  },
  "{p0} expired {p1} blocked from sale.": {
    "en": "{p0} expired {p1} blocked from sale.",
    "ar": "{p0} {p1} منتهي الصلاحية ومحظور بيعه."
  },
  "{p0} generated.": {
    "en": "{p0} generated.",
    "ar": "تم إنشاء {p0}."
  },
  "{p0} invoices require payment.": {
    "en": "{p0} invoices require payment.",
    "ar": "{p0} فواتير تتطلب الدفع."
  },
  "{p0} invoices | Balance {p1} | Limit {p2} | {p3}: {p4}": {
    "en": "{p0} invoices | Balance {p1} | Limit {p2} | {p3}: {p4}",
    "ar": "{p0} فواتير | الرصيد {p1} | الحد {p2} | {p3}: {p4}"
  },
  "{p0} is invalid": {
    "en": "{p0} is invalid",
    "ar": "الحقل {p0} غير صالح"
  },
  "{p0} is required": {
    "en": "{p0} is required",
    "ar": "{p0} مطلوب"
  },
  "{p0} is required (maximum {p1} characters)": {
    "en": "{p0} is required (maximum {p1} characters)",
    "ar": "الحقل {p0} مطلوب (بحد أقصى {p1} حرفاً)"
  },
  "{p0} items": {
    "en": "{p0} items",
    "ar": "{p0} بنود"
  },
  "{p0} items{p1}": {
    "en": "{p0} items{p1}",
    "ar": "{p0} بنود{p1}"
  },
  "{p0} medicine batches | Payable {p1}": {
    "en": "{p0} medicine batches | Payable {p1}",
    "ar": "{p0} تشغيلات أدوية | المستحق للمورد {p1}"
  },
  "{p0} module {p1}.": {
    "en": "{p0} module {p1}.",
    "ar": "وحدة {p0} {p1}."
  },
  "{p0} must be a boolean": {
    "en": "{p0} must be a boolean",
    "ar": "يجب أن تكون {p0} قيمة منطقية"
  },
  "{p0} not found": {
    "en": "{p0} not found",
    "ar": "لم يتم العثور على {p0}"
  },
  "{p0} product is approaching expiry.": {
    "en": "{p0} product is approaching expiry.",
    "ar": "{p0} منتج يقترب من انتهاء الصلاحية."
  },
  "{p0} products are approaching expiry.": {
    "en": "{p0} products are approaching expiry.",
    "ar": "{p0} منتجات تقترب من انتهاء الصلاحية."
  },
  "{p0} products are below the minimum stock level.": {
    "en": "{p0} products are below the minimum stock level.",
    "ar": "{p0} منتجات دون الحد الأدنى للمخزون."
  },
  "{p0} records | {p1}": {
    "en": "{p0} records | {p1}",
    "ar": "{p0} سجلات | {p1}"
  },
  "{p0} to {p1}": {
    "en": "{p0} to {p1}",
    "ar": "{p0} إلى {p1}"
  },
  "{p0} unit": {
    "en": "{p0} unit",
    "ar": "{p0} وحدة"
  },
  "{p0} units": {
    "en": "{p0} units",
    "ar": "{p0} وحدات"
  },
  "{p0} updated.": {
    "en": "{p0} updated.",
    "ar": "تم تحديث {p0}."
  },
  "{p0} voided and stock restored.": {
    "en": "{p0} voided and stock restored.",
    "ar": "تم إلغاء {p0} واستعادة المخزون."
  },
  "{p0} {p1}": {
    "en": "{p0} {p1}",
    "ar": "{p0} {p1}"
  },
  "{p0} {p1} ago": {
    "en": "{p0} {p1} ago",
    "ar": "منذ {p0} {p1}"
  },
  "{p0} {p1} approaching expiry.": {
    "en": "{p0} {p1} approaching expiry.",
    "ar": "{p0} {p1} يقترب من انتهاء الصلاحية."
  },
  "{p0} {p1} {p2}.": {
    "en": "{p0} {p1} {p2}.",
    "ar": "{p0} {p1} {p2}."
  },
  "{p0} | MFG {p1} | EXP {p2}": {
    "en": "{p0} | MFG {p1} | EXP {p2}",
    "ar": "{p0} | الإنتاج {p1} | الصلاحية {p2}"
  },
  "{p0} | Receiver: {p1} {p2}": {
    "en": "{p0} | Receiver: {p1} {p2}",
    "ar": "{p0} | المستلم: {p1} {p2}"
  },
  "{p0} | batch {p1} | exp {p2} | {p3} in stock | {p4}": {
    "en": "{p0} | batch {p1} | exp {p2} | {p3} in stock | {p4}",
    "ar": "{p0} | التشغيلة {p1} | الصلاحية {p2} | {p3} في المخزون | {p4}"
  },
  "{p0} | batch {p1} | {p2}": {
    "en": "{p0} | batch {p1} | {p2}",
    "ar": "{p0} | التشغيلة {p1} | {p2}"
  },
  "{p0} | batch {p1} | {p2} in stock | {p3}": {
    "en": "{p0} | batch {p1} | {p2} in stock | {p3}",
    "ar": "{p0} | التشغيلة {p1} | {p2} في المخزون | {p3}"
  },
  "{p0} | {p1} | MFG {p2}": {
    "en": "{p0} | {p1} | MFG {p2}",
    "ar": "{p0} | {p1} | الإنتاج {p2}"
  },
  "{p0} | {p1} | due {p2}": {
    "en": "{p0} | {p1} | due {p2}",
    "ar": "{p0} | {p1} | الاستحقاق {p2}"
  },
  "{p0} — already linked": {
    "en": "{p0} — already linked",
    "ar": "{p0} — مرتبط بالفعل"
  },
  "— already linked": {
    "en": "— already linked",
    "ar": "— مرتبط بالفعل"
  },
  "← Partners": {
    "en": "← Partners",
    "ar": "← الشركاء"
  }
};
});
