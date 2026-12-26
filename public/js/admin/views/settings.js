/* views/settings.js — تنظیمات سایت، مهندسان برتر ماه و امنیت حساب مدیر */
import { get, put } from "../api.js";
import { esc, toast, showFieldErrors, clearFieldErrors } from "../ui.js";

const title = "تنظیمات";

const FIELDS = [
  { key: "site_name", label: "نام سایت / انجمن", span: 2 },
  { key: "site_tagline", label: "شعار (زیرعنوان سایت)", span: 2 },
  { key: "contact_address", label: "آدرس", span: 2 },
  { key: "contact_hours", label: "ساعات کاری", span: 1 },
  { key: "contact_phone", label: "تلفن", span: 1 },
  { key: "contact_email", label: "ایمیل", span: 1 },
  { key: "about_text", label: "متن «درباره انجمن»", span: 1, textarea: true, rows: 5 },
];

const ENGINEERS = [
  { id: "tech", key: "eng_tech", icon: "🔧", label: "فنی‌ترین مهندس ماه", hint: "دانش‌آموزی که در این ماه فنی‌ترین عملکرد را داشته است" },
  { id: "active", key: "eng_active", icon: "⚡", label: "فعال‌ترین مهندس ماه", hint: "دانش‌آموزی که در این ماه فعال‌ترین حضور را داشته است" },
];

function engineerCardHTML(cfg, s, students) {
  const opts = students
    .map(
      (st) =>
        `<option value="${esc(st.code)}" ${s[cfg.key + "_id"] === st.code ? "selected" : ""}>${esc(
          st.name
        )} — ${esc(st.code)}</option>`
    )
    .join("");
  const photo = s[cfg.key + "_photo"] || "";
  return `
    <section class="panel">
      <header class="panel-head"><div><h3>${cfg.icon} ${cfg.label}</h3><p>${cfg.hint}</p></div></header>
      <div class="panel-body">
        <form id="engForm_${cfg.id}" novalidate>
          <label class="field"><span>انتخاب دانش‌آموز</span>
            <select name="student" id="engStudent_${cfg.id}">
              <option value="">— بدون نمایش —</option>
              ${opts}
            </select>
          </label>
          <label class="field"><span>توضیح مدیر (زیر نام نمایش داده می‌شود)</span>
            <textarea name="note" rows="3" placeholder="مثال: پیاده‌سازی تمیز مدار کنترل و مستندسازی کامل">${esc(
              s[cfg.key + "_note"] || ""
            )}</textarea>
          </label>
          <label class="field"><span>عکس (اختیاری)</span>
            <input type="file" name="photoFile" accept="image/*" data-role="photo-input">
          </label>
          <div class="eng-photo-preview" data-role="photo-preview" ${photo ? "" : "hidden"}>
            <img src="${esc(photo)}" alt="عکس مهندس ماه" data-role="photo-img">
            <button type="button" class="btn btn-ghost btn-sm" data-role="photo-remove">حذف عکس</button>
          </div>
          <div class="form-actions">
            <button class="btn btn-primary btn-sm" type="submit">ذخیره ${cfg.label}</button>
          </div>
        </form>
      </div>
    </section>`;
}

async function render(container) {
  const [data, listData] = await Promise.all([
    get("/api/admin/settings"),
    get("/api/admin/students?limit=100&sort=name").catch(() => ({ items: [] })),
  ]);
  const s = data.settings || {};
  const students = listData.items || [];

  container.innerHTML = `
    <div class="page-tools">
      <div>
        <h2>تنظیمات سامانه</h2>
        <p class="muted">اطلاعات عمومی سایت، مهندسان برتر ماه و امنیت حساب مدیر</p>
      </div>
    </div>

    <div class="settings-grid">
      <section class="panel">
        <header class="panel-head"><div><h3>🌐 اطلاعات عمومی سایت</h3><p>در هدر، فوتر و صفحه درباره انجمن نمایش داده می‌شود</p></div></header>
        <div class="panel-body">
          <form id="settingsForm" novalidate>
            <div class="form-grid">
              ${FIELDS.map(
                (f) => `<label class="field ${f.span === 2 ? "span-2" : ""}">
                  <span>${esc(f.label)}</span>
                  ${
                    f.textarea
                      ? `<textarea name="${f.key}" rows="${f.rows || 4}">${esc(s[f.key] || "")}</textarea>`
                      : `<input name="${f.key}" value="${esc(s[f.key] || "")}">`
                  }
                </label>`
              ).join("")}
            </div>
            <div class="form-actions">
              <button class="btn btn-primary btn-sm" type="submit">ذخیره تنظیمات</button>
            </div>
          </form>
        </div>
      </section>

      ${ENGINEERS.map((c) => engineerCardHTML(c, s, students)).join("")}

      <section class="panel">
        <header class="panel-head"><div><h3>🔐 امنیت حساب مدیر</h3><p>ورود به پنل فقط با کد ورود انجام می‌شود</p></div></header>
        <div class="panel-body">
          <div class="info-box">
            <b>ℹ️ نکات امنیتی</b>
            <ul>
              <li>ورود به پنل با کد اختصاصی مدیر انجام می‌شود (بدون نام کاربری).</li>
              <li>نشست شما ۱۲ ساعت اعتبار دارد و در کوکی امن (HttpOnly) نگهداری می‌شود.</li>
              <li>تلاش ناموفق بیش از ۱۰ بار در ۱۰ دقیقه موقتاً مسدود می‌شود.</li>
              <li>برای تغییر کد ورود، متغیر محیطی <code>ADMIN_CODE</code> را در Render تنظیم کنید.</li>
            </ul>
          </div>
        </div>
      </section>
    </div>`;

  const settingsForm = container.querySelector("#settingsForm");
  settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFieldErrors(settingsForm);
    const fd = new FormData(settingsForm);
    const payload = {};
    FIELDS.forEach((f) => (payload[f.key] = fd.get(f.key) || ""));
    try {
      await put("/api/admin/settings", payload);
      toast("تنظیمات ذخیره شد.");
    } catch (err) {
      if (!(err.errors && showFieldErrors(settingsForm, err.errors))) toast(err.message, "error");
    }
  });

  // کارت‌های مهندس ماه
  for (const cfg of ENGINEERS) {
    const form = container.querySelector(`#engForm_${cfg.id}`);
    if (!form) continue;
    const fileInput = form.querySelector('[data-role="photo-input"]');
    const preview = form.querySelector('[data-role="photo-preview"]');
    const img = form.querySelector('[data-role="photo-img"]');
    const removeBtn = form.querySelector('[data-role="photo-remove"]');
    let photo = s[cfg.key + "_photo"] || "";

    fileInput.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) { toast("فایل انتخاب‌شده باید عکس باشد.", "error"); return; }
      if (file.size > 2 * 1024 * 1024) { toast("حجم عکس نباید بیش از ۲ مگابایت باشد.", "error"); return; }
      const reader = new FileReader();
      reader.onload = () => {
        photo = String(reader.result);
        img.src = photo;
        preview.hidden = false;
      };
      reader.readAsDataURL(file);
    });

    removeBtn.addEventListener("click", () => {
      photo = "";
      preview.hidden = true;
      fileInput.value = "";
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        [cfg.key + "_id"]: form.student.value || "",
        [cfg.key + "_note"]: (form.note.value || "").trim(),
        [cfg.key + "_photo"]: photo,
      };
      try {
        await put("/api/admin/settings", payload);
        s[cfg.key + "_id"] = payload[cfg.key + "_id"];
        s[cfg.key + "_note"] = payload[cfg.key + "_note"];
        s[cfg.key + "_photo"] = photo;
        toast(`${cfg.label} ذخیره شد.`);
      } catch (err) {
        if (!(err.errors && showFieldErrors(form, err.errors))) toast(err.message, "error");
      }
    });
  }
}

export default { title, render };
