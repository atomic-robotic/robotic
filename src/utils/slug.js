// src/utils/slug.js — تولید شناسه یکتا برای مسیرهای URL (عناوین فارسی/لاتین)

const { db } = require("../db");

const PERSIAN_MAP = {
  ا: "a", ب: "b", پ: "p", ت: "t", ث: "s", ج: "j", چ: "ch", ح: "h", خ: "kh",
  د: "d", ذ: "z", ر: "r", ز: "z", ژ: "zh", س: "s", ش: "sh", ص: "s", ض: "z",
  ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "q", ک: "k", گ: "g", ل: "l",
  م: "m", ن: "n", و: "v", ه: "h", ی: "y", ء: "", آ: "a", ؤ: "o", ئ: "e",
  "‌": "-", " ": "-",
};

function baseSlug(text) {
  const raw = String(text || "").trim().toLowerCase();
  let out = "";
  for (const ch of raw) {
    if (PERSIAN_MAP[ch] !== undefined) out += PERSIAN_MAP[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else if (/[\s\-_./]/.test(ch)) out += "-";
    // سایر نشانه‌ها حذف می‌شوند
  }
  out = out.replace(/-+/g, "-").replace(/^-|-$/g, "");
  return out.slice(0, 60);
}

/**
 * slug یکتا می‌سازد؛ در صورت تکرار پسوند شماره اضافه می‌کند.
 * @param {string} text عنوان
 * @param {string} table نام جدول
 * @param {number|null} excludeId رد کردن ردیف خودِ ویرایش‌شونده
 */
async function uniqueSlug(text, table, excludeId = null) {
  const base = baseSlug(text) || "item";
  let candidate = base;
  let n = 1;
  // حداکثر ۵۰ تلاش؛ در نهایت یک شناسه زمانی اضافه می‌شود
  while (n <= 50) {
    const sql = excludeId
      ? `SELECT id FROM ${table} WHERE slug = ? AND id <> ?`
      : `SELECT id FROM ${table} WHERE slug = ?`;
    const params = excludeId ? [candidate, excludeId] : [candidate];
    const row = await db.get(sql, params);
    if (!row) return candidate;
    n += 1;
    candidate = `${base}-${n}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

module.exports = { baseSlug, uniqueSlug };
