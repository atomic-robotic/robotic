// src/utils/date.js — تاریخ و زمان شمسی (Jalali) با استفاده از Intl مرورگر/Node

const dtFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const dtTimeFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const timeFormatter = new Intl.DateTimeFormat("fa-IR", {
  hour: "2-digit",
  minute: "2-digit",
});

/** رشته ISO فعلی (UTC) */
function nowISO() {
  return new Date().toISOString();
}

function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** «۱۴۰۴/۰۹/۰۵» */
function formatDate(value) {
  const d = toDate(value);
  if (!d) return "—";
  return dtFormatter.format(d);
}

/** «۱۴۰۴/۰۹/۰۵ ۱۲:۳۰» */
function formatDateTime(value) {
  const d = toDate(value);
  if (!d) return "—";
  return dtTimeFormatter.format(d);
}

/** فقط ساعت «۱۲:۳۰» */
function formatTime(value) {
  const d = toDate(value);
  if (!d) return "—";
  return timeFormatter.format(d);
}

/** نسبت زمانی فارسی: «۳ روز پیش» */
function relative(value) {
  const d = toDate(value);
  if (!d) return "—";
  const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
  const abs = Math.abs(diffSec);
  const suffix = diffSec >= 0 ? "پیش" : "دیگر";
  const units = [
    [31536000, "سال"],
    [2592000, "ماه"],
    [86400, "روز"],
    [3600, "ساعت"],
    [60, "دقیقه"],
  ];
  for (const [sec, label] of units) {
    if (abs >= sec) {
      const n = Math.floor(abs / sec);
      return `${toPersianDigits(n)} ${label} ${suffix}`;
    }
  }
  return "همین حالا";
}

/** تبدیل ارقام لاتین به فارسی */
function toPersianDigits(input) {
  return String(input).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

/** تبدیل ارقام فارسی/عربی به لاتین (برای پردازش ورودی) */
function toLatinDigits(input) {
  return String(input)
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/** وضعیت مسابقه بر اساس زمان (اگر status خودکار نباشد) */
function contestPhase(row) {
  if (!row) return "unknown";
  if (row.status !== "active") return row.status;
  const now = Date.now();
  const start = row.starts_at ? new Date(row.starts_at).getTime() : null;
  const end = row.ends_at ? new Date(row.ends_at).getTime() : null;
  if (start && now < start) return "upcoming";
  if (end && now > end) return "ended";
  return "running";
}

module.exports = {
  nowISO,
  formatDate,
  formatDateTime,
  formatTime,
  relative,
  toPersianDigits,
  toLatinDigits,
  contestPhase,
};
