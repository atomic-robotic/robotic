/* public/js/admin/api.js — کلاینت API پنل مدیریت */
export async function api(path, options = {}) {
  const opts = {
    method: options.method || "GET",
    headers: { Accept: "application/json" },
    credentials: "same-origin",
    ...options,
  };

  if (opts.body && typeof opts.body !== "string") {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(opts.body);
  }

  let res;
  try {
    res = await fetch(path, opts);
  } catch (err) {
    throw { status: 0, message: "ارتباط با سرور برقرار نشد؛ وضعیت اینترنت را بررسی کنید." };
  }

  if (res.status === 401) {
    const isAuthPath = path.indexOf("/api/admin/login") === 0 || path === "/api/admin/me";
    if (!isAuthPath) {
      location.href = "/admin/login";
      throw { status: 401, message: "نشست شما منقضی شده است." };
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw { status: res.status, message: data.error || "خطای ناشناخته", errors: data.errors || null };
  }
  return data;
}

export const get = (path) => api(path);
export const post = (path, body) => api(path, { method: "POST", body });
export const put = (path, body) => api(path, { method: "PUT", body });
export const del = (path) => api(path, { method: "DELETE" });
