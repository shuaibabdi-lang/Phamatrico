/* Company workspaces. A company signs in with the login created in Mada Workspace.
   Its data comes from the server and every change is saved back to the server,
   so it starts empty and never sees another company's data.
   Any other login (for example MED-AFRO's own accounts) is handled by the app
   exactly as before, using this browser's storage. */
(function () {
  "use strict";

  var SESSION_KEY = "login_demo_session";   // the sign-in itself is never saved to the server
  var USERS_KEY = "login_demo_users";
  var HANDOFF = "mt_handoff";               // holds a company token for one page load only
  var handedOff = false;                    // true for the one load that opens a company workspace
  window.ncHandedOff = function () { var v = handedOff; handedOff = false; return v; };

  // The app reads its data into memory when the page loads, and fills any key that is
  // missing with its own sample data: MED-AFRO's customers, items, suppliers, invoices,
  // sales reps and a one-time inventory import. A company must start with nothing, so
  // these keys read as empty while a company workspace is open.
  var ABSENT = {
    nc_customers: "[]", nc_inventory_items: "[]", nc_suppliers_v2: "[]", nc_supplier_invoices_v2: "[]",
    nc_cash_invoices: "[]", nc_sales_invoices: "[]", nc_credit_notes: "[]", nc_goods_returned: "[]",
    nc_supplier_payments: "[]", nc_inventory_journals: "[]", nc_quotations: "[]", nc_customer_receipts: "[]",
    nc_expenses: "[]", nc_expense_accounts: "[]", nc_cashbook_accounts: "[]", nc_sales_reps: "[]",
    nc_allocations: "{}", nc_inventory_import_2026_06_15: "1"
  };

  var proto = Storage.prototype;
  var realGet = proto.getItem, realSet = proto.setItem, realRemove = proto.removeItem;
  var realKey = proto.key, realClear = proto.clear;
  var realLength = Object.getOwnPropertyDescriptor(proto, "length");

  var st = {
    on: false,            // true while a company workspace is open
    token: null,          // kept in memory only; a refresh starts at Log in
    map: Object.create(null),
    dirty: Object.create(null),
    removed: Object.create(null),
    timer: null,
    queue: Promise.resolve(),
    expired: false
  };

  function isCompanyStore(store) { return st.on && store === window.localStorage; }
  function has(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }

  /* ----- storage: while a company is open, the app reads and writes that company's copy ----- */

  proto.getItem = function (k) {
    if (!isCompanyStore(this)) return realGet.call(this, k);
    k = String(k);
    if (has(st.map, k)) return st.map[k];
    return has(ABSENT, k) ? ABSENT[k] : null;
  };
  proto.setItem = function (k, v) {
    if (!isCompanyStore(this)) return realSet.call(this, k, v);
    k = String(k);
    st.map[k] = String(v);
    if (k === SESSION_KEY) return;
    st.dirty[k] = true;
    delete st.removed[k];
    schedule();
  };
  proto.removeItem = function (k) {
    if (!isCompanyStore(this)) return realRemove.call(this, k);
    k = String(k);
    delete st.map[k];
    delete st.dirty[k];
    if (k === SESSION_KEY) return;
    st.removed[k] = true;
    schedule();
  };
  proto.key = function (i) {
    if (!isCompanyStore(this)) return realKey.call(this, i);
    var keys = Object.keys(st.map);
    return i < keys.length ? keys[i] : null;
  };
  proto.clear = function () {
    if (!isCompanyStore(this)) return realClear.call(this);
    Object.keys(st.map).forEach(function (k) { st.removed[k] = true; delete st.dirty[k]; delete st.map[k]; });
    schedule();
  };
  Object.defineProperty(proto, "length", {
    configurable: true,
    get: function () {
      if (!isCompanyStore(this)) return realLength.get.call(this);
      return Object.keys(st.map).length;
    }
  });

  /* ----- saving the company's copy to the server ----- */

  function schedule() {
    if (!st.on) return;
    clearTimeout(st.timer);
    st.timer = setTimeout(function () { flush(false); }, 300);
  }

  function flush(keepalive) {
    st.queue = st.queue.then(function () { return send(keepalive); });
    return st.queue;
  }

  async function send(keepalive) {
    if (!st.on || st.expired) return;
    var set = {}, del = [];
    Object.keys(st.dirty).forEach(function (k) { if (has(st.map, k)) set[k] = st.map[k]; });
    Object.keys(st.removed).forEach(function (k) { del.push(k); });
    st.dirty = Object.create(null);
    st.removed = Object.create(null);
    if (!Object.keys(set).length && !del.length) return;
    try {
      var res = await fetch("/api/tenant/kv", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + st.token },
        body: JSON.stringify({ set: set, del: del }),
        keepalive: !!keepalive
      });
      if (res.status === 401 || res.status === 403) {
        st.expired = true;
        banner("Your session has ended. Log out and log in again to keep saving your work.");
        return;
      }
      if (res.status === 409) {
        // For example, a staff login email that another company already uses. Tell the user; do not retry.
        var conflict = await res.json().catch(function () { return {}; });
        banner(conflict.error || "A change could not be saved. Check the email you entered.");
        return;
      }
      if (!res.ok) throw new Error("save failed");
    } catch (e) {
      // Put the changes back so the next save tries again.
      Object.keys(set).forEach(function (k) { st.dirty[k] = true; });
      del.forEach(function (k) { st.removed[k] = true; });
      clearTimeout(st.timer);
      st.timer = setTimeout(function () { flush(false); }, 5000);
    }
  }

  function banner(text) {
    var b = document.getElementById("tenantBanner");
    if (!b) {
      b = document.createElement("div");
      b.id = "tenantBanner";
      b.setAttribute("role", "alert");
      b.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:20000;padding:10px 16px;background:#7a4e2d;color:#fff4df;font:600 14px system-ui,sans-serif;text-align:center";
      document.body.appendChild(b);
    }
    b.textContent = text;
  }

  /* ----- opening a company workspace on page load ----- */

  // After a company signs in, the page reloads once carrying the company's token.
  // This runs before the app starts, so the app's first read is the company's data.
  // The token is removed at once, so a refresh returns to Log in.
  (function openHandedOff() {
    var token = null;
    try {
      token = sessionStorage.getItem(HANDOFF);
      sessionStorage.removeItem(HANDOFF);
    } catch (e) { return; }
    if (!token) return;
    try {
      // Synchronous on purpose: the app must not start before the company's data is in place.
      var xhr = new XMLHttpRequest();
      xhr.open("GET", "/api/tenant/session", false);
      xhr.setRequestHeader("Authorization", "Bearer " + token);
      xhr.send();
      if (xhr.status !== 200) return;
      var data = JSON.parse(xhr.responseText);
      st.map = Object.create(null);
      Object.keys(data.kv || {}).forEach(function (k) { st.map[k] = data.kv[k]; });
      st.map[SESSION_KEY] = JSON.stringify({ email: data.email });
      st.token = token;
      st.on = true;
      handedOff = true;
    } catch (e) {
      st.on = false;
    }
  })();

  /* ----- signing in ----- */

  function say(text, kind) {
    var m = document.getElementById("msg");
    m.textContent = text || "";
    m.className = "msg" + (kind ? " " + kind : "");
  }

  // Resolves to "local" (not a company login), "company" (token saved for the reload) or "stop" (message shown).
  async function companyLogin(email, pw) {
    var btn = document.getElementById("submit");
    btn.disabled = true;
    say("");
    try {
      var res = await fetch("/api/tenant/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email, password: pw })
      });
      if (res.status === 404) return "local";
      var data = await res.json().catch(function () { return {}; });
      if (res.status === 401) { say(data.error || "Email or password is incorrect.", "error"); return "stop"; }
      if (res.status === 403) { say(data.error || "This company's access is suspended.", "error"); return "stop"; }
      if (!res.ok) { say("Something went wrong. Try again.", "error"); return "stop"; }
      sessionStorage.setItem(HANDOFF, data.token);
      return "company";
    } catch (e) {
      say("Cannot reach the server. Check your connection and try again.", "error");
      return "stop";
    } finally {
      btn.disabled = false;
    }
  }

  // A user this browser already knows (MED-AFRO's own accounts) signs in exactly as before:
  // no server call, so it is as quick as ever and works without the server.
  function isLocalUser(email) {
    try {
      var users = JSON.parse(realGet.call(window.localStorage, USERS_KEY)) || {};
      return Object.keys(users).some(function (k) { return k.toLowerCase() === email; });
    } catch (e) { return false; }
  }

  var form = document.getElementById("form");
  var bypass = false;

  form.addEventListener("submit", function (e) {
    if (bypass) return;
    var email = (document.getElementById("email").value || "").trim().toLowerCase();
    var pw = document.getElementById("password").value || "";
    // Let the app's own checks show their messages for an empty or badly formed sign-in.
    if (!email || !pw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    if (isLocalUser(email)) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    companyLogin(email, pw).then(function (result) {
      if (result === "stop") return;
      if (result === "company") { location.reload(); return; }
      // Not a company login: the app signs in as it always has.
      bypass = true;
      try { form.requestSubmit(); } finally { bypass = false; }
    });
  }, true);

  /* Leaving a company workspace: save what is pending, then reload so the next
     sign-in starts clean and uses this browser's own storage again. */
  document.addEventListener("DOMContentLoaded", function () {
    var out = document.getElementById("logout");
    if (out) out.addEventListener("click", function () {
      if (!st.on) return;
      clearTimeout(st.timer);
      flush(true).then(function () { location.reload(); });
    });
  });

  window.addEventListener("pagehide", function () {
    if (st.on) flush(true);
  });
})();
