// src/utils/validate.js — اعتبارسنجی ساده و شفاف ورودی‌ها

class ValidationError extends Error {
  constructor(errors) {
    super("اطلاعات ورودی معتبر نیست");
    this.status = 422;
    this.errors = errors; // { field: message }
  }
}

const PERSIAN_NAME = /^[\u0600-\u06FF\u0750-\u077Fa-zA-Z\s\-'.]{2,80}$/;

function str(value, { max = 500, min = 0, required = false, label = "مقدار", trim = true } = {}) {
  let v = value === undefined || value === null ? "" : String(value);
  if (trim) v = v.trim();
  if (!v) {
    if (required) return { error: `${label} الزامی است` };
    return { value: "" };
  }
  if (v.length < min) return { error: `${label} باید حداقل ${min} کاراکتر باشد` };
  if (v.length > max) return { error: `${label} باید حداکثر ${max} کاراکتر باشد` };
  return { value: v };
}

function int(value, { min = null, max = null, label = "مقدار", required = false, nullable = true } = {}) {
  if (value === "" || value === undefined || value === null) {
    if (required) return { error: `${label} الزامی است` };
    return { value: nullable ? null : 0 };
  }
  const n = Number(String(value).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  if (!Number.isFinite(n) || !Number.isInteger(n)) return { error: `${label} باید عدد صحیح باشد` };
  if (min !== null && n < min) return { error: `${label} باید بزرگ‌تر یا مساوی ${min} باشد` };
  if (max !== null && n > max) return { error: `${label} باید کوچک‌تر یا مساوی ${max} باشد` };
  return { value: n };
}

function bool(value, { required = false, label = "مقدار" } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) return { error: `${label} الزامی است` };
    return { value: false };
  }
  if (typeof value === "boolean") return { value };
  const s = String(value).toLowerCase();
  if (["1", "true", "yes", "on"].includes(s)) return { value: true };
  if (["0", "false", "no", "off"].includes(s)) return { value: false };
  return { error: `${label} نامعتبر است` };
}

function oneOf(value, allowed, { required = false, label = "مقدار" } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) return { error: `${label} الزامی است` };
    return { value: allowed[0] };
  }
  const v = String(value);
  if (!allowed.includes(v)) return { error: `${label} نامعتبر است` };
  return { value: v };
}

function date(value, { required = false, label = "تاریخ" } = {}) {
  if (!value) {
    if (required) return { error: `${label} الزامی است` };
    return { value: null };
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { error: `${label} نامعتبر است` };
  return { value: d.toISOString() };
}

function name(value, { label = "نام", required = true } = {}) {
  const r = str(value, { max: 80, min: 2, required, label });
  if (r.error) return r;
  if (r.value && !PERSIAN_NAME.test(r.value)) {
    return { error: `${label} فقط شامل حروف و فاصله باشد` };
  }
  return r;
}

/** اجرای مجموعه اعتبارسنجی‌ها؛ در صورت خطا ValidationError پرتاب می‌شود */
function validate(schema, body) {
  const result = {};
  const errors = {};
  for (const [field, fn] of Object.entries(schema)) {
    const r = fn(body[field]);
    if (r.error) errors[field] = r.error;
    else result[field] = r.value;
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return result;
}

module.exports = { ValidationError, validate, str, int, bool, oneOf, date, name };
