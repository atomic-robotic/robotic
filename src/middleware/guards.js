// src/middleware/guards.js — هدرهای امنیتی، مدیریت خطا و لاگ درخواست‌ها
const config = require("../config");
const { ValidationError } = require("../utils/validate");

/** هدرهای امنیتی پایه (بدون وابستگی خارجی) */
function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  if (config.nodeEnv === "production") {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }
  next();
}

/** نام‌گذاری منابع استاتیک با هش نسخه برای کش بهتر */
function assetVersion(req, res, next) {
  res.locals.assetVersion = process.env.RENDER_GIT_COMMIT
    ? String(process.env.RENDER_GIT_COMMIT).slice(0, 7)
    : String(Date.now()).slice(0, 8);
  next();
}

function notFound(req, res) {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ ok: false, error: "موردی یافت نشد" });
  }
  res.status(404).render("404", { title: "صفحه یافت نشد", active: "" });
}

/* eslint-disable no-unused-vars */
function errorHandler(err, req, res, next) {
  if (err instanceof ValidationError) {
    if (req.path.startsWith("/api/")) {
      return res.status(422).json({ ok: false, errors: err.errors, error: "اطلاعات ورودی نامعتبر است" });
    }
    req.sessionErrors = err.errors;
    return res.redirect("back");
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({ ok: false, error: "حجم درخواست بیش از حد مجاز است" });
  }

  console.error("[error]", req.method, req.originalUrl, err);
  if (req.path.startsWith("/api/")) {
    return res.status(500).json({ ok: false, error: "خطای داخلی سرور" });
  }
  try {
    res.status(500).render("500", { title: "خطای سرور", active: "" });
  } catch (_) {
    res.status(500).send("خطای داخلی سرور");
  }
}

module.exports = { securityHeaders, assetVersion, notFound, errorHandler };
