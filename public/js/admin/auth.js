/* public/js/admin/auth.js — ورود به پنل مدیریت */
(function () {
  "use strict";
  var form = document.getElementById("loginForm");
  if (!form) return;
  var btn = document.getElementById("loginBtn");
  var errBox = document.getElementById("loginError");
  var originalBtnText = btn ? btn.textContent : "";

  function showError(msg) {
    if (!errBox) return;
    errBox.hidden = false;
    errBox.textContent = msg;
  }

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (errBox) errBox.hidden = true;

    var code = (form.code.value || "").trim();
    if (!code) {
      showError("کد ورود را وارد کنید.");
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = "در حال بررسی…";
    }

    try {
      var res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code }),
      });
      var data = await res.json().catch(function () { return {}; });

      if (res.ok && data.ok) {
        btn.textContent = "خوش آمدید ✓";
        // صفحه انتظار را برای انتقال به پنل نشان می‌دهیم
        if (window.rbBoot) window.rbBoot.show();
        setTimeout(function () { location.href = "/admin"; }, 350);
        return;
      }
      showError(data.error || "ورود ناموفق بود؛ دوباره تلاش کنید.");
    } catch (err) {
      showError("ارتباط با سرور برقرار نشد؛ اینترنت یا وضعیت سرور را بررسی کنید.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = originalBtnText;
      }
    }
  });
})();
