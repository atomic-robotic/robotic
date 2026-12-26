// src/routes/admin/index.js — روتر اصلی API پنل مدیریت
const express = require("express");
const rateLimit = require("express-rate-limit");
const { requireAdmin } = require("../../middleware/auth");
const { adminDashboard } = require("../../services/stats");
const authRouter = require("./auth");
const studentsRouter = require("./students");
const contestsRouter = require("./contests");
const contentRouter = require("./content");

const router = express.Router();

// محدودیت کلی روی تمام درخواست‌های مدیریتی (محافظت در برابر اتک خودکار)
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { ok: false, error: "درخواست‌ها بیش از حد مجاز است" },
});
router.use(apiLimiter);

// ورود/خروج بدون نیاز به احراز هویت
router.use(authRouter);

// تمام زیرمسیرها نیازمند ورود مدیر هستند
router.use(requireAdmin);
router.use(studentsRouter);
router.use("/contests", contestsRouter);
router.use(contentRouter);

router.get("/dashboard", async (req, res, next) => {
  try {
    const data = await adminDashboard();
    res.json({ ok: true, ...data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
