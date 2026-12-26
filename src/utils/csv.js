// src/utils/csv.js — خروجی CSV سازگار با اکسل (با BOM فارسی)

function escapeCell(v) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * ساخت بدنه CSV
 * @param {string[]} headers برچسب‌های ستون‌ها (فارسی)
 * @param {(string|number|null)[][]} rows
 */
function toCsv(headers, rows) {
  const lines = [];
  lines.push(headers.map(escapeCell).join(","));
  for (const row of rows) lines.push(row.map(escapeCell).join(","));
  // BOM برای شناسایی درست UTF-8 در اکسل ویندوز
  return "\uFEFF" + lines.join("\r\n");
}

function sendCsv(res, filename, headers, rows) {
  const csv = toCsv(headers, rows);
  const encoded = encodeURIComponent(filename).replace(/['()]/g, escape);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encoded}`);
  res.send(csv);
}

module.exports = { toCsv, sendCsv };
