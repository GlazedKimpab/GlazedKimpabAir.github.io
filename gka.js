/* GlazedKimpabAir - shared script.
   Accounts and bookings are kept in the visitor's own browser (localStorage).
   There is no server, so this is only for show. */

// ---- small helpers ----
var AIRPORTS = {
  ICN: { city: "Seoul", off: 540 }, CJU: { city: "Jeju", off: 540 }, HND: { city: "Tokyo", off: 540 },
  SIN: { city: "Singapore", off: 480 }, CPH: { city: "Copenhagen", off: 60 }
};
var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function $(id) { return document.getElementById(id); }
function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function money(n) { return "\u20A9" + n.toLocaleString("en-US"); }
function dur(min) { return Math.floor(min / 60) + "h " + (min % 60 < 10 ? "0" : "") + (min % 60) + "m"; }

// Copenhagen uses summer time from the last Sunday of March to the last Sunday of October
function lastSun(y, m) { var d = new Date(Date.UTC(y, m + 1, 0)); return d.getUTCDate() - d.getUTCDay(); }
function offset(code, ms) {
  if (code !== "CPH") return AIRPORTS[code].off;
  var y = new Date(ms).getUTCFullYear();
  return ms >= Date.UTC(y, 2, lastSun(y, 2), 1) && ms < Date.UTC(y, 9, lastSun(y, 9), 1) ? 120 : 60;
}
function local(code, utc) { return new Date(utc + offset(code, utc) * 60000); }
function hhmm(d) { return ("0" + d.getUTCHours()).slice(-2) + ":" + ("0" + d.getUTCMinutes()).slice(-2); }
function dayLabel(d) { return DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()]; }

function legHtml(l) {
  var a = local(l.from, l.dep), b = local(l.to, l.arr);
  var plus = b.getUTCDate() !== a.getUTCDate() ? " (" + dayLabel(b) + ")" : "";
  return '<div class="leg"><b>' + hhmm(a) + " " + l.from + " \u2192 " + hhmm(b) + " " + l.to + "</b>" + plus +
    ' <span>' + l.no + " \u00B7 " + l.plane + " \u00B7 " + dur(l.mins) + "</span></div>";
}
function itinHtml(it) {
  var h = legHtml(it[0]);
  if (it[1]) h += '<div class="stop">Change in Seoul (ICN), ' + dur(Math.round((it[1].dep - it[0].arr) / 60000)) + ' layover</div>' + legHtml(it[1]);
  return h;
}

// ---- accounts ----
var GKA = (function () {
  function read(k, fallback) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function write(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  }
  function clean(u) { return String(u || "").trim().toLowerCase(); }

  function hash(user, pass) {
    var text = "gka:" + user + ":" + pass;
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
      });
    }
    var h = 5381;
    for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return Promise.resolve("x" + h);
  }

  return {
    current: function () { return read("gka-session", ""); },

    register: function (user, pass) {
      user = clean(user);
      if (!/^[a-z0-9._-]{3,20}$/.test(user)) return Promise.resolve({ ok: false, msg: "Username: 3-20 letters, numbers, dots, dashes or underscores." });
      if (String(pass).length < 6) return Promise.resolve({ ok: false, msg: "Password needs at least 6 characters." });
      var users = read("gka-users", {});
      if (users[user]) return Promise.resolve({ ok: false, msg: "That username is taken." });
      return hash(user, pass).then(function (h) {
        users[user] = { hash: h };
        if (!write("gka-users", users)) return { ok: false, msg: "Couldn't save the account. Is browser storage turned off?" };
        write("gka-session", user);
        return { ok: true };
      });
    },

    login: function (user, pass) {
      user = clean(user);
      var users = read("gka-users", {});
      if (!users[user]) return Promise.resolve({ ok: false, msg: "Wrong username or password." });
      return hash(user, pass).then(function (h) {
        if (h !== users[user].hash) return { ok: false, msg: "Wrong username or password." };
        write("gka-session", user);
        return { ok: true };
      });
    },

    logout: function () { write("gka-session", ""); },

    bookings: function () {
      var u = this.current();
      return u ? read("gka-bookings-" + u, []) : [];
    },
    addBooking: function (b) {
      var u = this.current();
      if (!u) return false;
      var list = read("gka-bookings-" + u, []);
      list.push(b);
      return write("gka-bookings-" + u, list);
    },
    removeBooking: function (ref) {
      var u = this.current();
      if (!u) return;
      var list = read("gka-bookings-" + u, []).filter(function (b) { return b.ref !== ref; });
      write("gka-bookings-" + u, list);
    }
  };
})();

// navbar link: "Log in" or the user's name
function updateNav() {
  var a = $("accountLink");
  if (a) a.textContent = GKA.current() ? "My account (" + GKA.current() + ")" : "Log in";
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", updateNav);
else updateNav();
