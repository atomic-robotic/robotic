/* ============================================================
   سامانه انجمن رباتیک — اسکریپت بخش عمومی
   • صفحه انتظار «خط مونتاژ ربات» با تایمر ۶۰ ثانیه‌ای
   • منوی موبایل، سایه هدر، شمارنده آمار، انیمیشن ظاهر شدن
   ============================================================ */
(function () {
  "use strict";

  var faDigits = function (n) {
    return String(n).replace(/\d/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹"[Number(d)]; });
  };

  /* ----------------------------------------------------------
     صفحه انتظار: تایمر ۶۰ ثانیه‌ای + متن‌های وضعیت چرخشی
     ---------------------------------------------------------- */
  var Boot = (function () {
    var TOTAL = 60;                 // ثانیه
    var MIN_SHOW = 1400;            // حداقل نمایش (میلی‌ثانیه)
    var screenEl = null;
    var secondsEl = null;
    var progressEl = null;
    var statusEl = null;
    var titleEl = null;
    var barEl = null;
    var retryEl = null;
    var remaining = TOTAL;
    var startedAt = Date.now();
    var timerId = null;
    var statusId = null;
    var hidden = false;
    var manual = false; // پنل مدیریت خودش کنترل می‌کند

    var STATUS_LINES = [
      "برقراری ارتباط امن با سرور انجمن…",
      "خواندن اطلاعات مسابقات از دیتابیس…",
      "مونتاژ بخش‌های سایت توسط بازوی رباتیک…",
      "آماده‌سازی تالار افتخارات و نتایج…",
      "همگام‌سازی پنل مدیریت و گزارش‌ها…",
      "تقریباً آماده است؛ لطفاً چند لحظه صبر کنید…"
    ];
    var statusIndex = 0;

    function setRing(ratio) {
      if (!progressEl) return;
      var C = 326.7; // محیط دایره
      progressEl.style.strokeDashoffset = String(C * Math.min(1, Math.max(0, ratio)));
    }

    function tick() {
      remaining -= 1;
      if (remaining < 0) remaining = 0;
      if (secondsEl) secondsEl.textContent = faDigits(remaining);
      setRing(1 - remaining / TOTAL);
      if (barEl) barEl.style.width = ((TOTAL - remaining) / TOTAL) * 100 + "%";

      if (remaining <= 0) {
        clearInterval(timerId);
        if (titleEl) titleEl.textContent = "سرور هنوز بیدار نشده است";
        if (statusEl) {
          statusEl.textContent =
            "شاید سرور در حال راه‌اندازی مجدد باشد. دکمه زیر را بزنید تا دوباره تلاش کنیم.";
        }
        if (retryEl) retryEl.hidden = false;
      }
    }

    function rotateStatus() {
      statusIndex = (statusIndex + 1) % STATUS_LINES.length;
      if (statusEl) statusEl.textContent = STATUS_LINES[statusIndex];
    }

    function hide() {
      if (hidden || !screenEl) return;
      hidden = true;
      clearInterval(timerId);
      clearInterval(statusId);
      setRing(1);
      screenEl.classList.add("is-hidden");
      // نمایش محتوای سایت پایان انیمیشن
      if (document.body) document.body.classList.remove("is-booting");
      setTimeout(function () {
        if (screenEl && screenEl.parentNode) screenEl.parentNode.removeChild(screenEl);
      }, 700);
    }

    function show() {
      if (!screenEl || hidden) return;
      screenEl.classList.remove("is-hidden");
      hidden = false;
    }

    function init() {
      screenEl = document.getElementById("bootScreen");
      if (!screenEl) return;

      secondsEl = document.getElementById("bootSeconds");
      progressEl = document.getElementById("bootProgress");
      statusEl = document.getElementById("bootStatus");
      titleEl = document.getElementById("bootTitle");
      barEl = document.getElementById("bootBar");
      retryEl = document.getElementById("bootRetry");
      manual = document.body && document.body.getAttribute("data-boot-manual") === "1";

      setRing(0);
      if (secondsEl) secondsEl.textContent = faDigits(TOTAL);
      timerId = setInterval(tick, 1000);
      statusId = setInterval(rotateStatus, 3600);

      if (retryEl) {
        retryEl.addEventListener("click", function () {
          retryEl.disabled = true;
          retryEl.textContent = "در حال تلاش دوباره…";
          location.reload();
        });
      }

      // اگر کنترل دستی نباشد، به‌محض لود شدن صفحه بسته می‌شود
      if (!manual) {
        var tryHide = function () {
          var elapsed = Date.now() - startedAt;
          setTimeout(hide, Math.max(0, MIN_SHOW - elapsed));
        };
        if (document.readyState === "complete") tryHide();
        else window.addEventListener("load", tryHide);

        // محافظ: در هر صورت حداکثر ۹۰ ثانیه بعد بسته شود
        setTimeout(hide, 90000);
      }
    }

    return { init: init, hide: hide, show: show };
  })();

  window.rbBoot = Boot;

  /* ----------------------------------------------------------
     حساب دانش‌آموز (ثبت‌نام) در مرورگر
     ---------------------------------------------------------- */
  var StudentSession = (function () {
    var KEY = "rb_student";
    function get() {
      try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; }
    }
    function set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
    function clear() { try { localStorage.removeItem(KEY); } catch (e) {} }
    return { get: get, set: set, clear: clear };
  })();

  function faPhone(p) { return faDigits(String(p || "")); }

  /* ----------------------------------------------------------
     صفحه ثبت‌نام
     ---------------------------------------------------------- */
  function initRegister() {
    var form = document.getElementById("registerForm");
    if (!form) return;
    var card = document.getElementById("regFormCard");
    var done = document.getElementById("regDone");
    var errBox = document.getElementById("regError");
    var submit = document.getElementById("regSubmit");
    var logout = document.getElementById("regLogout");

    function showDone(s) {
      document.getElementById("doneName").textContent = s.name;
      document.getElementById("doneSchool").textContent = s.school;
      document.getElementById("doneGrade").textContent = s.grade;
      document.getElementById("donePhone").textContent = faPhone(s.phone);
      document.getElementById("doneCode").textContent = s.code;
      if (card) card.hidden = true;
      if (done) done.hidden = false;
    }

    var saved = StudentSession.get();
    if (saved && saved.code) showDone(saved);

    if (logout) {
      logout.addEventListener("click", function () {
        StudentSession.clear();
        if (done) done.hidden = true;
        if (card) card.hidden = false;
        form.reset();
        if (errBox) {
          errBox.hidden = false;
          errBox.classList.add("is-ok");
          errBox.textContent = "خروج انجام شد؛ اطلاعات این دستگاه پاک شد.";
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (errBox) { errBox.hidden = true; errBox.classList.remove("is-ok"); }

      var payload = {
        firstName: (form.firstName.value || "").trim(),
        lastName: (form.lastName.value || "").trim(),
        school: (form.school.value || "").trim(),
        grade: (form.grade.value || "").trim(),
        phone: (form.phone.value || "").trim(),
      };
      if (!payload.firstName || !payload.lastName || !payload.school || !payload.grade || !payload.phone) {
        errBox.hidden = false;
        errBox.textContent = "لطفاً همه فیلدها را کامل پر کنید.";
        return;
      }

      submit.disabled = true;
      submit.textContent = "در حال ثبت…";
      try {
        var res = await fetch("/api/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        var data = await res.json().catch(function () { return {}; });
        if (res.ok && data.ok) {
          StudentSession.set(data.student);
          showDone(data.student);
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        errBox.hidden = false;
        errBox.textContent = data.error || "ثبت‌نام ناموفق بود؛ دوباره تلاش کنید.";
      } catch (err) {
        errBox.hidden = false;
        errBox.textContent = "ارتباط با سرور برقرار نشد؛ اینترنت را بررسی کنید.";
      } finally {
        submit.disabled = false;
        submit.textContent = "ثبت‌نام و دریافت شناسه";
      }
    });
  }

  /* ----------------------------------------------------------
     شرکت در مسابقه (فقط ثبت‌نام‌شدگان)
     ---------------------------------------------------------- */
  function initJoinContest() {
    var box = document.getElementById("joinBox");
    if (!box) return;
    var btn = document.getElementById("joinBtn");
    var msg = document.getElementById("joinMessage");
    var slug = box.getAttribute("data-slug");

    function showMsg(text, kind) {
      if (!msg) return;
      msg.hidden = false;
      msg.className = "form-alert" + (kind === "ok" ? " is-ok" : "");
      msg.textContent = text;
    }

    if (btn) {
      btn.addEventListener("click", async function () {
        var s = StudentSession.get();
        if (!s || !s.code) {
          showMsg("برای شرکت در مسابقه ابتدا باید ثبت‌نام کنید. از منوی بالا «ثبت‌نام» را بزنید.", "err");
          if (!document.getElementById("joinRegLink")) {
            var a = document.createElement("a");
            a.id = "joinRegLink";
            a.className = "btn btn-primary btn-sm";
            a.href = "/register";
            a.textContent = "رفتن به صفحه ثبت‌نام";
            a.style.marginTop = ".7rem";
            msg.insertAdjacentElement("afterend", a);
          }
          return;
        }

        btn.disabled = true;
        btn.textContent = "در حال ارسال…";
        try {
          var res = await fetch("/api/contests/" + encodeURIComponent(slug) + "/participate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: s.code }),
          });
          var data = await res.json().catch(function () { return {}; });
          if (res.ok && data.ok) {
            showMsg((data.already ? "" : "✅ ") + data.message, "ok");
            btn.textContent = "ثبت شد ✓";
            return;
          }
          if (data.needRegister) {
            StudentSession.clear();
            showMsg(data.error || "ثبت‌نام شما پیدا نشد؛ لطفاً دوباره ثبت‌نام کنید.", "err");
            return;
          }
          showMsg(data.error || "ثبت‌نام در مسابقه انجام نشد.", "err");
          btn.disabled = false;
          btn.textContent = "شرکت در مسابقه";
        } catch (err) {
          showMsg("ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.", "err");
          btn.disabled = false;
          btn.textContent = "شرکت در مسابقه";
        }
      });
    }
  }

  /* ----------------------------------------------------------
     منوی موبایل
     ---------------------------------------------------------- */
  function initNav() {
    var toggle = document.getElementById("navToggle");
    var nav = document.getElementById("mainNav");
    if (!toggle || !nav) return;
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ----------------------------------------------------------
     سایه هدر هنگام اسکرول
     ---------------------------------------------------------- */
  function initHeader() {
    var header = document.getElementById("siteHeader");
    if (!header) return;
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ----------------------------------------------------------
     شمارنده آمار (count up)
     ---------------------------------------------------------- */
  function animateCount(el) {
    var target = Number(el.getAttribute("data-countup")) || 0;
    if (target <= 0) { el.textContent = faDigits(0); return; }
    var duration = 1200;
    var start = performance.now();
    function frame(now) {
      var p = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = faDigits(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function initCounters() {
    var nodes = document.querySelectorAll("[data-countup]");
    if (!nodes.length) return;
    if (!("IntersectionObserver" in window)) {
      nodes.forEach(animateCount);
      return;
    }
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            animateCount(entry.target);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 }
    );
    nodes.forEach(function (n) { io.observe(n); });
  }

  /* ----------------------------------------------------------
     ظاهر شدن تدریجی عناصر هنگام اسکرول
     ---------------------------------------------------------- */
  function initReveal() {
    var targets = document.querySelectorAll(
      ".feature-card, .contest-card, .honor-card, .student-card, .news-item, .podium, .result-item"
    );
    if (!targets.length) return;
    if (!("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    targets.forEach(function (t) {
      t.classList.add("reveal");
      io.observe(t);
    });
  }

  /* ----------------------------------------------------------
     راه‌اندازی
     ---------------------------------------------------------- */
  function init() {
    Boot.init();
    initNav();
    initHeader();
    initCounters();
    initReveal();
    initRegister();
    initJoinContest();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
