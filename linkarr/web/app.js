/* Linkarr web app. Plain JS, no build step. Talks only to its own server. */
(function () {
  "use strict";

  // ---------- helpers ----------
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("la." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("la." + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    activity: I('<path d="M3 12h4l3-8 4 16 3-8h4"/>'),
    search: I('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
    tv: I('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M8 3l4 3 4-3"/>'),
    history: I('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'),
    settings: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    check: I('<path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="9"/>'),
    logs: I('<path d="M4 6h16M4 12h16M4 18h10"/>'),
    warn: I('<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.5"/>'),
    info: I('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    menu: I('<path d="M4 6h16M4 12h16M4 18h16"/>'),
    link: I('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    key: I('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>'),
    lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    ext: I('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  };
  // Your download site's icon: its 1-3 letter badge drawn like the line icons.
  const badgeIcon = (b) => `<span class="badge-ico" aria-hidden="true">${esc(b)}</span>`;
  // The download site's own logo when you've added one (Settings → Accounts), else its letters.
  const siteIcon = (site) => (site.logo ? `<img class="site-logo" src="${esc(site.logo)}" alt="" aria-hidden="true">` : badgeIcon(site.badge));

  // Updates el to match html, touching only the parts that changed. Replacing the whole page every
  // few seconds made it flicker, jump, restart animations and swallow clicks mid-redraw.
  function morph(el, html) {
    const next = document.createElement(el.tagName);
    next.innerHTML = html;
    morphChildren(el, next);
  }
  function morphChildren(a, b) {
    const ac = Array.from(a.childNodes), bc = Array.from(b.childNodes);
    for (let i = 0; i < bc.length; i++) {
      const o = ac[i], n = bc[i];
      if (!o) { a.appendChild(n); continue; }
      if (o.isEqualNode(n)) continue;
      if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || o.nodeType !== 1 || o.id !== n.id ||
          /^(INPUT|SELECT|TEXTAREA|DETAILS)$/.test(o.nodeName) && o.dataset.key !== n.dataset.key) {
        if (o.nodeType === 3 && n.nodeType === 3) o.nodeValue = n.nodeValue; else a.replaceChild(n, o);
        continue;
      }
      for (const at of Array.from(o.attributes)) if (!n.hasAttribute(at.name) && at.name !== "data-bound") o.removeAttribute(at.name);
      for (const at of Array.from(n.attributes)) if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(o.nodeName)) continue;  // keep what's being typed
      morphChildren(o, n);
    }
    for (let i = ac.length - 1; i >= bc.length; i--) a.removeChild(ac[i]);
  }

  function toast(text) {
    const t = $("#toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.hidden = true; }, 3800);
  }

  async function api(method, path, body, isForm) {
    const opts = { method, headers: { "X-Linkarr": "1" }, credentials: "same-origin" };
    if (body !== undefined) {
      if (isForm) opts.body = body;
      else { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    }
    const r = await fetch(path, opts);
    if (r.status === 401 && !path.startsWith("/api/auth/")) {
      state.auth = null;
      await boot();
      throw new Error("Signed out.");
    }
    const data = (r.headers.get("content-type") || "").includes("json") ? await r.json() : null;
    if (!r.ok) {
      let msg = data && data.detail;
      if (Array.isArray(msg)) msg = msg.map((d) => d.msg).join("; ");
      throw new Error(msg || "Something went wrong (" + r.status + ").");
    }
    return data;
  }

  const fmtBytes = (n) => {
    n = n || 0;
    if (n >= 1024 ** 4) return (n / 1024 ** 4).toFixed(2) + " TB";
    if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(1) + " GB";
    if (n >= 1024 ** 2) return Math.round(n / 1024 ** 2) + " MB";
    return Math.max(1, Math.round(n / 1024)) + " KB";
  };
  const fmtAgo = (ts) => {
    const s = Math.floor(Date.now() / 1000 - ts);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    return new Date(ts * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  };
  const fmtWhen = (ts) => new Date(ts * 1000).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const fmtTime = (ts) => new Date(ts * 1000).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const posterUrl = (p) => (p ? "/api/poster" + p : "");
  const badPosters = new Set();  // posters that failed once aren't asked for again on every refresh
  // No poster (yet): a title card in a muted colour picked from the name, so the same show always gets the same
  // colour. Big cards carry the whole name, small ones the first letter. The real poster covers it once it loads.
  const tint = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 8; };
  const posterEl = (p, title, cls) => {
    const u = posterUrl(p);
    const t = (title || "?").trim() || "?";
    const img = u && !badPosters.has(u) ? `<img src="${esc(u)}" alt="" loading="lazy" decoding="async">` : "";
    const named = /\b(lg|card)\b/.test(cls || "");
    const longest = Math.max(...t.split(/\s+/).map((w) => w.length));
    // The longest word sets the size, so words fit whole on the card whatever its width.
    const label = named ? `<span class="name" style="--l:${Math.max(6, longest)}">${esc(t)}</span>` : esc(t.charAt(0).toUpperCase());
    return `<div class="poster t${tint(t)} ${cls || ""}" aria-hidden="true">${label}${img}</div>`;
  };
  document.addEventListener("error", (e) => {
    const t = e.target;
    if (t && t.tagName === "IMG" && t.parentNode && t.parentNode.classList && t.parentNode.classList.contains("poster")) {
      badPosters.add(t.getAttribute("src"));
      t.remove();
    }
  }, true);
  const titleYear = (j) => `${esc(j.title)}${j.year ? ` <span class="yr">(${esc(j.year)})</span>` : ""}`;
  const STATUS = {
    draft: ["Waiting for you", "acc"], queued: ["Queued", ""], downloading: ["Downloading", "acc"], processing: ["Unpacking", "acc"],
    waiting: ["Waiting for all links", ""], needs_answer: ["Needs an answer", "warn"], needs_captcha: ["Needs captcha", "warn"], moving: ["Moving", "acc"],
    done: ["Done", "ok"], canceled: ["Canceled", ""], failed: ["Failed", "bad"],
  };
  const statusTag = (s) => { const [t, c] = STATUS[s] || [s, ""]; return `<span class="tag ${c}">${esc(t)}</span>`; };
  const LINK_STATUS = { queued: "queued", downloading: "downloading", downloaded: "unpacking", ready: "ready", moved: "moved", error: "needs you", skipped: "skipped" };
  const LINK_ALERTS = ["integrity", "dead", "error", "unpack", "novideo"];

  // ---------- state ----------
  const state = { auth: null, overview: null, settings: null, route: "", timer: null, matchInfo: {}, history: [], openDetails: new Set(), openRecent: new Set(), trackerTab: "series", find: {}, trackFind: {}, imp: null };

  function setTheme(t) {
    document.documentElement.dataset.theme = t || "dark";
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    const meta = $('meta[name="theme-color"]');
    if (meta && bg) meta.setAttribute("content", bg);
    store.set("theme", t);
  }
  setTheme(store.get("theme", "dark"));

  // ---------- boot and sign-in ----------
  async function boot() {
    try { state.auth = await api("GET", "/api/auth/state"); }
    catch (e) { $("#app").innerHTML = `<div class="auth"><div class="card">Can't reach Linkarr: ${esc(e.message)}</div></div>`; return; }
    if (state.auth.theme) setTheme(state.auth.theme);
    if (state.auth.setup_needed) return renderSetup();
    if (!state.auth.signed_in) return renderLogin();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    renderShell();
    route();
    // The menu's site link, status footer and badges come from the overview; Activity refreshes it, other pages need it once.
    if (state.route !== "") api("GET", "/api/overview").then((ov) => { state.overview = ov; sideInfo(ov); }).catch(() => {});
  }

  const brand = () => `<div class="brand"><img src="/static/mark.svg" alt=""><span class="wordmark">Link<span class="arr">arr</span></span></div>`;

  // The sign-in cookie is HTTPS-only unless LA_COOKIE_SECURE=0, so over plain http the browser
  // drops it and you land back on this form. Say so instead of failing silently.
  const HTTP_HINT = "This address is plain http, so your browser won't keep the sign-in. Open Linkarr over HTTPS " +
    "(for example through Tailscale Serve), or add the container variable LA_COOKIE_SECURE = 0 and restart it.";
  const httpBlocked = () => state.auth && state.auth.cookie_secure && location.protocol === "http:" &&
    !["localhost", "127.0.0.1"].includes(location.hostname);
  const httpHint = () => (httpBlocked() ? `<p class="err">${HTTP_HINT}</p>` : "");
  async function afterSignIn() {
    await boot();
    if (state.auth && !state.auth.signed_in && !httpBlocked() && $("#auth-err")) $("#auth-err").textContent = HTTP_HINT;
  }

  function renderSetup() {
    $("#app").innerHTML = `<div class="auth"><form class="card stack" id="setup-form">${brand()}
      <p class="muted small">First run. Linkarr wrote a setup code to its log so only you can make the account.</p>
      <ol class="howto small"><li><b>Unraid:</b> Docker tab, click the Linkarr icon, Logs.</li><li><b>Other Docker:</b> run <span class="mono">docker logs linkarr</span>.</li>
      <li>Find the line <span class="mono">use this setup code:</span> and copy the code after it.</li></ol>${httpHint()}
      <label class="f"><span>Setup code</span><input type="text" name="code" autocomplete="off" required></label>
      <label class="f"><span>Username</span><input type="text" name="username" autocomplete="username" required></label>
      <label class="f"><span>Password (10 or more characters)</span><input type="password" name="password" autocomplete="new-password" minlength="10" required></label>
      <div class="err" id="auth-err"></div>
      <button class="btn primary" style="width:100%">Create account</button></form></div>`;
    $("#setup-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      try { await api("POST", "/api/auth/setup", Object.fromEntries(f)); afterSignIn(); }
      catch (err) { $("#auth-err").textContent = err.message; }
    });
  }

  function renderLogin() {
    $("#app").innerHTML = `<div class="auth"><form class="card stack" id="login-form">${brand()}${httpHint()}
      <label class="f"><span>Username</span><input type="text" name="username" autocomplete="username" required></label>
      <label class="f"><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>
      <div class="err" id="auth-err">${state.auth.locked_for ? "Too many wrong passwords from this device. Wait a few minutes." : ""}</div>
      <button class="btn primary" style="width:100%">Sign in</button>
      <details class="help"><summary>Forgot your password?</summary><p>Run this on the server, then open Linkarr and make the account again with the setup code it prints. Your libraries, settings and history stay.</p>
      <p><code>docker exec linkarr python -m linkarr reset-password</code></p></details></form></div>`;
    $("#login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try { await api("POST", "/api/auth/login", Object.fromEntries(new FormData(e.target))); afterSignIn(); }
      catch (err) { $("#auth-err").textContent = err.message; }
    });
  }

  // ---------- shell ----------
  // Setup check, Logs and the Decoder live in Settings; on a phone History is reached from Activity and Settings.
  const NAV = [["", "Activity", "activity"], ["library", "Library", "search"], ["tracker", "Tracker", "tv"], ["history", "History", "history"], ["settings", "Settings", "settings"]];
  const navKey = (path) => ({ shows: "tracker", check: "settings", logs: "settings", decode: "settings" }[path] || path);

  function renderShell() {
    $("#app").innerHTML = `<div class="shell">
      <aside class="side" id="side">${brand()}
        <nav class="nav" id="nav">${NAV.map(([r, t, i]) => `<a href="#/${r}" data-route="${r}">${ICON[i]}<span>${t}</span>${navBadge(r)}</a>`).join("")}</nav>
        <div id="side-site"></div>
        <div class="side-foot" id="side-foot"></div>
      </aside>
      <main class="main"><div class="top"><img class="top-mark" src="/static/mark.svg" alt=""><h1 id="page-title"></h1><div class="grow"></div><div id="top-extra"></div></div>
        <form class="paste" id="paste"><label for="paste-input">link &gt;</label><input type="text" id="paste-input" placeholder="Paste a MEGA link, a whole post, or a Base64 code" autocomplete="off" spellcheck="false"><button class="btn primary">Add</button></form>
        <div id="page"></div></main>
      <nav class="tabbar" id="tabbar" aria-label="Pages"></nav></div>`;
    $("#paste").addEventListener("submit", (e) => { e.preventDefault(); addLinks($("#paste-input").value); });
    // A whole post pasted in: a one-line box would flatten it and lose which label goes with which link,
    // so the picker opens straight away with the text as it was.
    // Copied from a web page (Reddit, a forum), the links are often words like "Season 1" with the MEGA address
    // behind them: the plain text has no link at all. The page's HTML still has it, so read that too.
    $("#paste-input").addEventListener("paste", (e) => {
      const cd = e.clipboardData;
      const plain = (cd && cd.getData("text")) || "";
      const rich = cd ? linkedText(cd.getData("text/html")) : "";
      const t = rich && hiddenLinks(rich, plain) ? rich : plain;
      if (t === plain && !/\n/.test(t.trim()) && findUrls(t).length < 2) return;
      e.preventDefault();
      addLinks(t, { ask: true });
    });
    tabbar(null);
    // From the phone's Share menu or the Send to Linkarr bookmark. Opening the address never adds anything:
    // the picker shows what's in it and waits for you to press Add.
    const qs = new URLSearchParams(location.search);
    const shared = qs.get("share") || qs.get("link");
    if (shared) {
      history.replaceState(null, "", "/" + location.hash);
      addLinks(shared, { ask: true });
    }
  }

  const navBadge = (r) => (r === "" ? '<span class="count hidden" data-alerts></span>' : r === "settings" ? '<span class="dotw hidden" data-issues title="A setup check needs a look"></span>' : "");

  // The phone's bottom tabs: Activity, Library, Tracker, your download site (History when none is set), Settings.
  function tabbar(ov) {
    const bar = $("#tabbar");
    if (!bar) return;
    const site = ov && ov.site;
    const items = NAV.filter(([r]) => r !== "history" || !site);
    morph(bar, items.map(([r, t, i]) => `<a href="#/${r}" data-route="${r}" class="${navKey(state.route.split("/")[0]) === r ? "on" : ""}">${ICON[i]}<span>${t}</span>${navBadge(r)}</a>`)
      .concat(site ? [`<a href="${esc(site.url)}" target="_blank" rel="noopener noreferrer" class="site-tab">${siteIcon(site)}<span class="ellipsis">${esc(site.name)}</span></a>`] : [])
      .sort((a, b) => (a.includes("#/settings") ? 1 : 0) - (b.includes("#/settings") ? 1 : 0)).join(""));
  }

  function sideInfo(ov) {
    const site = ov.site;
    morph($("#side-site"), site ? `<a class="site-btn" href="${esc(site.url)}" target="_blank" rel="noopener noreferrer">${siteIcon(site)}<span class="ellipsis">${esc(site.name)}</span>${ICON.ext}</a>` : "");
    morph($("#side-foot"), `${quotaMeter(ov.quota)}
      <div class="acct"><span class="dot ${ov.mega || ov.quota ? "ok" : ""}"></span><span class="ellipsis">${ov.mega ? esc(ov.mega) : ov.quota ? "MEGA signed in" : "MEGA not signed in"}</span></div>
      <div class="ver">v${esc(ov.version)}${ov.free != null ? " · " + fmtBytes(ov.free) + " free" : ""}</div>`);
    tabbar(ov);
    const n = needsYou(ov).length;
    $$("[data-alerts]").forEach((c) => { c.textContent = n; c.classList.toggle("hidden", !n); });
    $$("[data-issues]").forEach((c) => c.classList.toggle("hidden", !ov.setup_issues));
  }

  // Short sizes for the sidebar meters, so a line never wraps: 207GB, 1.4TB, 12TB.
  const shortBytes = (n) => {
    n = n || 0;
    if (n >= 1024 ** 4) return (n / 1024 ** 4).toFixed(1).replace(/\.0$/, "") + "TB";
    if (n >= 1024 ** 3) return Math.round(n / 1024 ** 3) + "GB";
    return Math.max(0, Math.round(n / 1024 ** 2)) + "MB";
  };

  // MEGA storage and transfers in the sidebar: what's used, and a bar that fills up as it's used.
  function quotaMeter(q) {
    if (!q || !q.max) return "";
    const meter = (label, used, max) => {
      const pct = Math.min(100, Math.round((100 * used) / max));
      return `<div class="quota"><div class="q-name">${label}</div>
        <div class="n">${shortBytes(used)} of ${shortBytes(max)} used</div><div class="bar mono${pct >= 90 ? " low" : ""}"><i style="width:${pct}%"></i></div></div>`;
    };
    return (q.storage_max ? meter("MEGA Storage", q.storage_used, q.storage_max) : "") + meter("MEGA Transfers", q.used, q.max);
  }

  // Everything waiting on you: alerts, failed jobs (with no alert saying so already) and held captcha links.
  function needsYou(ov) {
    const active = ov.active || [];
    const drafts = new Set(active.filter((j) => j.status === "draft" || j.status === "needs_answer").map((j) => j.id));
    const alerts = (ov.alerts || []).filter((a) => !(["match", "conflict", "inbox", "recheck"].includes(a.kind) && drafts.has(a.job_id)));
    const alerted = new Set(alerts.map((a) => a.job_id));
    const failed = active.filter((j) => j.status === "failed" && !alerted.has(j.id));
    const caps = active.filter((j) => j.status === "needs_captcha");
    return [...alerts.map((a) => ({ alert: a })), ...failed.map((j) => ({ failed: j })), ...caps.map((j) => ({ captcha: j }))];
  }

  // Copied HTML as text, with each link's address written after its words ("Season 1 https://mega.nz/…"),
  // so the picker still knows which label goes with which link. The HTML is never parsed into a page or
  // put on one: it's read as tags and text, and only text comes out.
  const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
  const unentity = (t) => t.replace(/&(#\d{1,6}|#x[0-9a-f]{1,6}|[a-z]{2,6});/gi, (m, n) => {
    const k = n.toLowerCase();
    if (k in ENTITIES) return ENTITIES[k];
    if (k[0] === "#") { const c = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ""; }
    return m;
  });
  const BLOCK = new Set(["br", "p", "div", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre"]);
  function linkedText(html) {
    if (!html || !/<a\b/i.test(html)) return "";
    const out = [];
    const open = [];  // addresses of the links we're inside
    let skip = 0;     // inside <script>/<style>: not text
    for (const part of html.slice(0, 400000).split(/(<[^<>]*>)/)) {
      if (part[0] !== "<" || part[part.length - 1] !== ">") { if (!skip) out.push(unentity(part)); continue; }
      const m = /^<\s*(\/?)\s*([a-z0-9]+)/i.exec(part);
      if (!m) continue;
      const close = !!m[1], tag = m[2].toLowerCase();
      if (tag === "script" || tag === "style") { skip = Math.max(0, skip + (close ? -1 : 1)); continue; }
      if (tag === "a") {
        if (!close) {
          const h = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(part);
          open.push(h ? unentity(h[1] || h[2] || h[3] || "").trim() : "");
        } else {
          const href = open.pop() || "";
          if (/^https?:\/\//i.test(href)) out.push(" " + href + " ");
        }
        continue;
      }
      if (BLOCK.has(tag)) out.push("\n");
    }
    return out.join("").split("\n").map((l) => l.trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  // Did the HTML have links the plain text lost?
  const hiddenLinks = (rich, plain) => (rich.match(/https?:\/\/\S+/g) || []).some((u) => !plain.includes(u));

  const findUrls = (text) => (text || "").match(/(https?:\/\/(?:www\.)?mega\.(?:nz|co\.nz|io)\/[^\s<>"']+|mega:\/\/[^\s<>"']+)/gi) || [];

  async function addLinks(text, opts) {
    text = (text || "").trim();
    if (!text) return;
    let r;
    try { r = await api("POST", "/api/scan", { text }); } catch (e) { toast(e.message); return; }
    const links = r.links, caps = r.captcha || [];
    if (!links.length && !caps.length) {
      let d = { layers: [] };
      try { d = await api("POST", "/api/decode", { text }); } catch (e) { /* the plain message below is enough */ }
      toast(d.layers && d.layers.length ? `Decoded ${d.layers.length} time${d.layers.length > 1 ? "s" : ""} but found no MEGA link. Settings → System → Decoder shows what's inside.`
        : /https?:\/\/\S+/i.test(text) ? "That's a link to a page, and Linkarr doesn't open pages. Copy the post's text with its links and paste that instead."
        : "No MEGA link in that. Paste a MEGA link or a Base64 code.");
      return;
    }
    const ask = opts && opts.ask;
    const plainLink = links.length === 1 && !caps.length && findUrls(text).length === 1 && !/\s/.test(text);
    if (plainLink && !ask) {
      if (links[0].error) { toast(links[0].error); return; }
      return addPicked([links[0]], [], "");
    }
    if (!links.length && caps.length === 1 && !ask) return holdCaptcha(caps);
    openPicker(r);
  }

  // Adds what was picked. Seasons of one show become one job, so they're filed together.
  async function addPicked(items, caps, password) {
    let last = null, auto = 0, n = 0;
    const jobFor = {};
    for (const it of items) {
      const key = it.kind === "series" && it.title ? it.title.toLowerCase().replace(/[^a-z0-9]+/g, "") : "";
      const body = { url: it.url, hint: (it.label || "").slice(0, 200) };
      if (key && jobFor[key]) body.job_id = jobFor[key];
      else if (password) body.archive_password = password;
      try {
        last = await api("POST", "/api/jobs", body);
        n++;
        if (key && !jobFor[key]) jobFor[key] = last.id;
        if (last.status !== "draft") auto++;
      } catch (e) { toast(e.message); }
    }
    for (const u of caps) {
      try { await api("POST", "/api/captcha", { url: u }); n++; } catch (e) { toast(e.message); }
    }
    $("#paste-input").value = "";
    if (!n) return;
    const jobs = new Set(Object.values(jobFor)).size + items.filter((it) => !(it.kind === "series" && it.title)).length;
    if (jobs === 1 && last && !caps.length) {
      if (last.status !== "draft") { toast(`Found ${last.title}. Linkarr is sure it's right, so it started.`); goActivity(); }
      else { toast(`Found ${last.title}.`); location.hash = "#/job/" + last.id; }
      return;
    }
    toast(`Added ${n} link${n === 1 ? "" : "s"}${auto ? `, ${auto} started by themselves` : ""}.`);
    goActivity();
  }
  const goActivity = () => { if (state.route === "") refreshActivity(); else location.hash = "#/"; };

  // The link picker: every link in the post, what it is, and which ones to add. Where one title comes in
  // several qualities only the best is ticked, and ticking another one in that group unticks it.
  // The link picker: one row per title. Copies of the same title in other qualities sit on that row as a
  // toggle, so you pick the title and then the quality. What you already have, and what's already queued,
  // wait in a quiet box below, unticked. The fit line says whether what you ticked fits the MEGA
  // allowance and the disk.
  function openPicker(r) {
    const links = r.links, caps = r.captcha || [];
    const labels = new Set(links.map((l) => l.label));
    const useLabels = labels.size > 1;  // the same words next to every link say nothing
    const queued = (l) => /already in the queue/i.test(l.error || "");
    // One entry per title: a group of qualities, or a link on its own.
    const titles = [], byGroup = {};
    links.forEach((l, i) => {
      if (l.group) {
        if (!byGroup[l.group]) titles.push(byGroup[l.group] = { alts: [] });
        byGroup[l.group].alts.push(i);
      } else titles.push({ alts: [i] });
    });
    titles.forEach((t) => {
      const live = t.alts.filter((i) => !links[i].error);
      t.dead = !live.length;
      t.have = live.length > 0 && live.every((i) => links[i].have);
      t.queued = t.dead && t.alts.some((i) => queued(links[i]));
      t.pick = live.find((i) => links[i].selected) ?? live[0] ?? t.alts[0];
      t.on = !t.dead && live.some((i) => links[i].selected);
      t.quiet = t.have || t.queued;
    });
    const nameOf = (l) => {
      const raw = l.name || l.label || l.url.split("#")[0];
      // 'Season 1' on its own says nothing; show which show the files or the post named.
      return l.title && !raw.toLowerCase().includes(l.title.toLowerCase()) ? `${l.title} · ${raw}` : raw;
    };
    const row = (t, k) => {
      const l = links[t.pick];
      const name = nameOf(l);
      const bits = [l.kind === "series" ? (l.seasons.length ? (l.seasons.length > 1 ? `Seasons ${l.seasons[0]}–${l.seasons[l.seasons.length - 1]}` : `Season ${l.seasons[0]}`) : "Series") : "Movie"];
      if (t.alts.length === 1 && l.size) bits.push(fmtBytes(l.size));
      if (l.files > 1) bits.push(`${l.files} files`);
      const alts = t.alts.length > 1 ? `<div class="qseg" role="radiogroup" aria-label="Quality">${t.alts.map((i) => {
        const a = links[i];
        return `<label class="${a.error ? "dead" : ""}"><input type="radio" name="q-${k}" value="${i}" ${i === t.pick ? "checked" : ""} ${a.error ? "disabled" : ""}><span><b>${esc(a.resolution || "Other")}</b> ${a.size ? fmtBytes(a.size) : ""}</span></label>`;
      }).join("")}</div>` : "";
      const why = t.queued ? "Already in the queue." : t.dead ? l.error : "";
      // A row with a quality toggle is a div (labels can't nest); a click on it ticks the box in the click handler.
      const tag = alts ? "div" : "label";
      return `<${tag} class="pick${t.dead ? " dead" : ""}${t.on ? "" : " off"}"><input type="checkbox" data-t="${k}" aria-label="${esc(name)}" ${t.on ? "checked" : ""} ${t.dead ? "disabled" : ""}>
        <div class="grow"><div class="row" style="gap:8px"><span class="name">${esc(name)}</span>${t.alts.length === 1 && l.resolution ? `<span class="q">${esc(l.resolution)}</span>` : ""}</div>
        <div class="meta">${bits.map((b) => `<span>${esc(b)}</span>`).join("")}</div>
        ${useLabels && l.label && l.label !== name ? `<div class="muted small">In the post: ${esc(l.label)}</div>` : ""}
        ${alts}
        ${t.have ? `<div class="have-note">${ICON.check}<span>${esc(l.have)} Tick it to get it again.</span></div>` : ""}
        ${why ? `<div class="${t.queued ? "muted small" : "err"}">${esc(why)}</div>` : ""}</div></${tag}>`;
    };
    const capRow = (u, i) => `<label class="pick"><input type="checkbox" data-cap="${i}" checked><div class="grow"><div class="name">Captcha link</div>
      <div class="meta"><span>${esc(u.split("/")[2] || u)}</span></div><div class="muted small">Linkarr holds it for you to solve, then carries on with the MEGA link you paste back.</div></div></label>`;
    const d = document.createElement("dialog");
    d.className = "picker";
    const main = titles.map((t, k) => [t, k]).filter(([t]) => !t.quiet);
    const quiet = titles.map((t, k) => [t, k]).filter(([t]) => t.quiet);
    const nNew = main.filter(([t]) => !t.dead).length;
    d.innerHTML = `<div class="head"><div class="label acc">${links.length + caps.length} link${links.length + caps.length === 1 ? "" : "s"} in this post</div><h2>Pick what to add</h2>
      <div class="small muted">${titles.length} title${titles.length === 1 ? "" : "s"}${nNew !== titles.length ? `, ${nNew} new` : ""}.${titles.some((t) => t.alts.length > 1) ? " Where a title comes in more than one quality, pick the one you want." : ""}</div></div>
      <div class="body">${main.map(([t, k]) => row(t, k)).join("")}${caps.map(capRow).join("")}
        ${quiet.length ? `<div class="pick-quiet"><div class="label">Already have or already queued · ${quiet.length}</div>${quiet.map(([t, k]) => row(t, k)).join("")}</div>` : ""}
        ${r.more ? `<div class="muted small" style="padding:10px 0">${r.more} more links weren't read. Add them in a second go.</div>` : ""}</div>
      <div class="foot"><div class="fit" id="pick-fit"></div>
        <label class="f"><span>Archive password${r.password ? " (found in the post)" : ", if the files are locked"}</span>
        <input type="text" id="pick-pass" value="${esc(r.password || "")}" autocomplete="off" spellcheck="false" placeholder="Leave empty to try your saved passwords"></label>
        <div class="row"><button class="btn primary" data-pick="some">Add</button>${quiet.length && nNew ? `<button class="btn" data-pick="all">Add all new</button>` : ""}<div class="grow"></div><button class="btn ghost" data-pick="no">Cancel</button></div></div>`;
    document.body.appendChild(d);
    const boxes = () => $$("input[type=checkbox]", d);
    const chosen = (k) => { const q = $(`input[name="q-${k}"]:checked`, d); return q ? +q.value : titles[k].pick; };
    const fit = () => {
      const ov = state.overview || {};
      const size = boxes().filter((b) => b.checked && b.dataset.t != null).reduce((n, b) => n + (links[chosen(+b.dataset.t)].size || 0), 0);
      const q = ov.quota && ov.quota.max ? Math.max(0, ov.quota.max - ov.quota.used) : null;
      const parts = [`<b>${fmtBytes(size)}</b> ticked`];
      if (q != null) parts.push(`<span class="${size > q ? "bad" : ""}">${fmtBytes(q)} MEGA allowance left</span>`);
      if (ov.free != null) parts.push(`<span class="${size > ov.free ? "bad" : ""}">${fmtBytes(ov.free)} free on disk</span>`);
      const over = (q != null && size > q) || (ov.free != null && size > ov.free);
      $("#pick-fit", d).innerHTML = parts.join(`<span class="sep">·</span>`) + (size ? `<span class="${over ? "bad" : "ok"}">${over ? "Doesn't fit" : "Fits"}</span>` : "");
    };
    const count = () => {
      const n = boxes().filter((b) => b.checked).length;
      $('[data-pick="some"]', d).textContent = n ? `Add ${n}` : "Add";
      $('[data-pick="some"]', d).disabled = !n;
      boxes().forEach((b) => b.closest(".pick").classList.toggle("off", !b.checked));
      fit();
    };
    d.addEventListener("change", (e) => {
      const b = e.target;
      if (b.type === "radio") {  // picking a quality ticks the title
        const box = b.closest(".pick").querySelector("input[type=checkbox]");
        if (box) box.checked = true;
      }
      count();
    });
    const close = () => { d.close(); d.remove(); };
    d.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pick]");
      const rowDiv = e.target.closest("div.pick");
      if (!b && rowDiv && !e.target.closest(".qseg, input")) {
        const box = rowDiv.querySelector("input[type=checkbox]");
        if (box && !box.disabled) { box.checked = !box.checked; count(); }
        return;
      }
      if (!b) { if (e.target === d) close(); return; }
      if (b.dataset.pick === "no") return close();
      const all = b.dataset.pick === "all";
      // Add all new never re-downloads what you have, unless you ticked it yourself.
      const picked = boxes().filter((x) => !x.disabled && (x.checked || (all && x.dataset.t != null && !titles[+x.dataset.t].quiet)));
      const items = picked.filter((x) => x.dataset.t != null).map((x) => links[chosen(+x.dataset.t)]);
      const cs = picked.filter((x) => x.dataset.cap != null).map((x) => caps[+x.dataset.cap]);
      const pw = $("#pick-pass", d).value.trim();
      close();
      addPicked(items, cs, pw);
    });
    d.addEventListener("cancel", () => d.remove());
    count();
    d.showModal();
  }

  // A captcha link (a site listed in Settings → Downloads): held as "Needs captcha" until you paste back the MEGA link.
  async function holdCaptcha(urls) {
    let last = null;
    for (const u of urls) {
      try { last = await api("POST", "/api/captcha", { url: u }); } catch (e) { toast(e.message); }
    }
    $("#paste-input").value = "";
    if (!last) return;
    toast("Needs captcha. Open the link, solve it, then paste the MEGA link.");
    if (urls.length === 1) location.hash = "#/job/" + last.id;
    else if (state.route === "") refreshActivity(); else location.hash = "#/";
  }

  async function solveCaptcha(id, text) {
    if (!(text || "").trim()) { toast("Paste the MEGA link first."); return; }
    let r;
    try { r = await api("POST", `/api/jobs/${id}/captcha`, { text }); } catch (e) { toast(e.message); return; }
    const first = r.jobs[0];
    if (r.jobs.length === 1) { toast(`Found ${first.title}.`); location.hash = "#/job/" + first.id; return; }
    toast(`Added ${r.jobs.length} links.`);
    if (state.route === "") refreshActivity(); else location.hash = "#/";
  }

  // The link, two steps, Open link, and a box for the MEGA link. Linkarr never tries the captcha itself.
  function captchaCard(j) {
    const host = (j.hold_url.split("/")[2] || "").toLowerCase();
    return `<div class="card alert captcha"><span class="ic">${ICON.lock}</span><div class="grow">
      <div class="spread"><span class="label acc">Captcha</span><span class="when">held ${fmtAgo(j.created_at)}</span></div>
      <h3>Held link, waiting for you to solve it</h3><div class="path">${esc(j.hold_url)}</div>
      <ol class="cap-steps small"><li>Open the link and solve the captcha.</li><li>Paste the MEGA link it shows below.</li></ol>
      <form class="row" data-captcha-form="${j.id}"><a class="btn sm" href="${esc(j.hold_url)}" target="_blank" rel="noopener noreferrer">${ICON.ext}Open link</a>
        <input type="text" id="cap-${j.id}" data-key="cap-${j.id}" style="flex:1 1 200px;width:auto" placeholder="Then paste the MEGA link here" autocomplete="off" spellcheck="false"><button class="btn sm primary">Continue</button></form>
      <div class="row"><span class="muted small">One reminder if it's still here tomorrow.</span><div class="grow"></div><button class="btn sm ghost danger" data-action="drop-captcha" data-job="${j.id}">Drop it</button></div>
    </div></div>`;
  }

  // ---------- decoder (Settings → System) ----------
  async function runDecoder() {
    const out = $("#dec-out");
    const r = await api("POST", "/api/decode", { text: $("#dec-in").value });
    const caps = r.captcha || [];
    if (!r.layers.length && !r.links.length && !caps.length) { out.innerHTML = `<div class="err">That isn't Base64.</div>`; return; }
    out.innerHTML = r.layers.map((t, i) => `<div class="stack" style="margin-top:12px"><div class="spread"><b class="small">Layer ${i + 1}</b>
        <button class="btn sm ghost" data-action="copy" data-i="${i}">Copy</button></div><div class="logs" id="dec-${i}">${esc(t)}</div></div>`).join("") +
      (r.links.length ? `<div class="question" style="margin-top:12px"><b>Found ${r.links.length} MEGA link${r.links.length > 1 ? "s" : ""}.</b>
        <div class="row" style="margin-top:8px">${r.links.map((u, i) => `<button class="btn sm primary" data-action="add-decoded" data-url="${esc(u)}">Add${r.links.length > 1 ? " " + (i + 1) : ""}</button>`).join("")}</div></div>`
        : caps.length ? `<div class="question" style="margin-top:12px"><b>Found a captcha link.</b><div class="small">Linkarr can't solve captchas. It holds the link as "Needs captcha" for you.</div>
        <div class="row" style="margin-top:8px"><button class="btn sm primary" data-action="hold-captcha" data-url="${esc(caps[0])}">Hold it</button></div></div>`
        : `<div class="muted small" style="margin-top:12px">${r.done === "max_layers" ? "Stopped after 4 decodes without finding a MEGA link." : "No MEGA link in it."}</div>`);
  }

  // ---------- routing ----------
  function route() {
    clearInterval(state.timer);
    state.timer = null;
    if (!$(".main")) return;  // signed out: the sign-in page has no pages to route to
    const h = location.hash.replace(/^#\/?/, "");
    const [path, qs] = h.split("?");
    const q = new URLSearchParams(qs || "");
    state.route = path;
    $$("#nav a, #tabbar a[data-route]").forEach((a) => a.classList.toggle("on", a.dataset.route === navKey(path.split("/")[0])));
    $("#top-extra").innerHTML = "";
    // Library and History have their own search; one box at the top is enough.
    const pb = $("#paste"); if (pb) pb.hidden = ["library", "history"].includes(path.split("/")[0]);
    $(".main").classList.toggle("no-paste", navKey(path.split("/")[0]) === "settings");
    const pages = { "": renderActivity, library: renderLibrary, tracker: renderTracker, shows: renderTracker, history: renderHistory, settings: renderSettings,
      decode: () => renderSettings(new URLSearchParams("tab=system")), check: () => renderSettings(new URLSearchParams("tab=check")), logs: () => renderSettings(new URLSearchParams("tab=system")) };
    if (path.startsWith("job/")) return renderJob(parseInt(path.slice(4), 10));
    (pages[path] || renderActivity)(q);
  }
  window.addEventListener("hashchange", route);

  // One refresh timer for the whole app. Each page used to start its own and some were never
  // stopped, so a page you'd left kept redrawing itself over the one you were on.
  function every(fn, ms) {
    clearInterval(state.timer);
    state.timer = setInterval(fn, ms);
  }

  function title(t) { $("#page-title").textContent = t; document.title = t + " · Linkarr"; }
  const page = () => $("#page");
  const busy = () => { const a = document.activeElement; return a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && a.id !== "paste-input"; };

  // ---------- activity ----------
  async function renderActivity() {
    title("Activity");
    // History gets its own button here: on a phone the bottom tabs have no room for it.
    $("#top-extra").innerHTML = `<a class="btn sm" href="#/history">${ICON.history}History</a>`;
    if (!state.overview) page().innerHTML = `<div class="muted">Loading…</div>`;
    await refreshActivity();
    if (state.route === "") every(() => { if (!busy() && !document.hidden) refreshActivity(); }, 3000);
  }

  async function refreshActivity() {
    const seq = (refreshActivity.seq = (refreshActivity.seq || 0) + 1);
    let ov;
    try { ov = await api("GET", "/api/overview"); } catch (e) { return; }
    if (seq !== refreshActivity.seq) return;  // a newer refresh already started
    state.overview = ov;
    sideInfo(ov);
    if (state.route !== "") return;
    const drafts = ov.active.filter((j) => j.status === "draft" || j.status === "needs_answer");
    const running = ov.active.filter((j) => !["draft", "needs_answer", "needs_captcha", "failed"].includes(j.status));
    const needs = needsYou(ov);
    let html = "";
    if (!ov.libraries.length) {
      html += `<div class="section"><div class="card alert info"><span class="ic">${ICON.info}</span><div class="grow"><h3>Add your library folders</h3>
        <div class="msg">Tell Linkarr where your Movies, TV Shows and other folders are. Then paste a link.</div>
        <div class="row"><a class="btn sm primary" href="#/settings?tab=libraries">Set up</a></div></div></div></div>`;
    }
    const now = running.find((j) => ["downloading", "processing", "moving"].includes(j.status));
    if (now) html += heroEl(now, ov, running.indexOf(now) + 1, running.length);
    // Wide screens: what needs you and the drafts on the left, Up next and Just landed on the right.
    html += `<div class="act-cols"><div class="act-main">`;
    if (needs.length) {
      html += `<div class="section"><div class="spread"><div class="row" style="gap:10px;align-items:baseline"><h2>Needs you</h2><span class="count num" style="color:var(--accent)">${needs.length}</span></div></div>
        <div class="cards boxed">${needs.map((n) => n.alert ? alertCard(n.alert) : n.failed ? failedCard(n.failed) : captchaCard(n.captcha)).join("")}</div></div>`;
    }
    const ready = drafts.filter((j) => j.status === "draft").length;
    if (drafts.length) html += `<div class="section"><div class="spread"><div class="row" style="gap:10px;align-items:baseline"><h2>Check and start</h2><span class="count num">${drafts.length}</span></div>${ready > 1 ? `<div class="row">
      <button class="btn sm primary" data-action="start-all" data-when="now">Start all ${ready}</button><button class="btn sm" data-action="start-all" data-when="tonight">All tonight</button></div>` : ""}</div><div class="cards boxed">${drafts.map((j) => jobCard(j, ov)).join("")}</div></div>`;
    html += `</div><div class="act-side">`;
    const rest = running.filter((j) => j !== now);
    const left = rest.reduce((t, j) => t + Math.max(0, j.size - j.done_bytes), 0);
    html += `<div class="section"><div class="spread"><div class="row" style="gap:10px;align-items:baseline"><h2>${now ? "Up next" : "Downloading"}</h2>${rest.length ? `<span class="count num">${rest.length}</span>` : ""}</div>
      ${rest.length && left ? `<span class="muted small num">${fmtBytes(left)} to go</span>` : !now && ov.speed ? `<span class="muted small num">${fmtBytes(ov.speed)}/s</span>` : ""}</div>`;
    html += rest.length ? `<div class="rows">${rest.map((j) => queueRow(j, ov)).join("")}</div>`
      : `<div class="idle">${now ? "Nothing else waiting." : "Nothing downloading. Paste a link above to start."}</div>`;
    html += `</div>`;
    if (ov.recent.length) {
      html += `<div class="section"><div class="spread"><h2>Just landed</h2><a href="#/history" class="small">All history</a></div>
        <div class="list recent">${ov.recent.map(recentRow).join("")}</div></div>`;
    }
    html += `</div></div>`;
    morph(page(), html);
  }

  // A finished download: title, year and library, and where it went when you tap it.
  function recentRow(j) {
    const open = state.openRecent.has(j.id);
    const tag = plexTag(j) || statusTag(j.status);
    const m = j.moved || {};
    const libPath = j.library ? j.library.path : "";
    const folder = m.where ? m.where.split("/" + libPath + "/").pop() : "";
    return `<div class="li${open ? " open" : ""}" data-action="toggle-recent" data-job="${j.id}" role="button" tabindex="0" aria-expanded="${open}">
      ${posterEl(j.poster, j.title, "xs")}<div class="grow"><div class="r-title">${titleYear(j)}</div>
      <div class="muted small">${j.library ? esc(j.library.name) : ""}${j.finished_at ? " · " + fmtAgo(j.finished_at) : ""}</div><div class="r-tag">${tag}</div>
      ${open ? `<div class="det">
        ${j.library ? `<div class="kv"><span>Library</span><b>${esc(j.library.name)}</b></div>` : ""}
        ${folder ? `<div class="kv"><span>Folder</span><b>${esc(folder.split("/").join(" / "))}</b></div>` : ""}
        ${m.file ? `<div class="kv"><span>File</span><b>${esc(m.file)}${m.files > 1 ? ` <span class="muted">+${m.files - 1} more</span>` : ""}</b></div>` : ""}
        ${m.ts ? `<div class="kv"><span>Moved</span><b>${esc(fmtWhen(m.ts))}</b></div>` : ""}
        <div class="row">${j.plex === "missing" || j.plex === "checking" ? `<button class="btn sm primary" data-action="plex-check" data-job="${j.id}">Check Plex again</button>` : ""}
          ${m.history_id ? `<a class="btn sm" href="#/history?refile=${m.history_id}">Move to…</a>` : ""}
          ${m.where ? `<button class="btn sm" data-action="copy-path" data-path="${esc(m.where + "/" + (m.file || ""))}">Copy path</button>` : ""}
          <a class="btn sm ghost" href="#/job/${j.id}">Details</a></div></div>` : ""}</div>
      <div class="r-tag-wide">${tag}</div></div>`;
  }

  // "Moved 8 files to /media/TV Shows/Severance (2022)/Season 2", so you know it landed, not just downloaded.
  function movedLine(j) {
    const m = j.moved;
    if (!m) return "";
    return `Moved ${m.files} file${m.files === 1 ? "" : "s"} to <span class="mono">${esc(m.where)}</span>`;
  }
  const plexButtons = (id) => `<button class="btn sm primary" data-action="plex-check" data-job="${id}">Check Plex again</button>
    <button class="btn sm" data-action="plex-found" data-job="${id}">It's in Plex</button>`;
  const plexTag = (j) => ({ found: '<span class="tag ok" title="Plex has it">In Plex</span>', checking: '<span class="tag" title="Waiting for Plex to scan it">Checking Plex</span>',
    missing: '<span class="tag warn" title="Plex hasn\'t picked it up">Not in Plex yet</span>' }[j.plex] || "");

  function alertCard(a) {
    const cls = ["integrity", "dead", "error", "auth", "space", "unpack", "novideo"].includes(a.kind) ? "bad" : a.kind === "inbox" ? "info" : "";
    let buttons = "";
    if (a.link_id && LINK_ALERTS.includes(a.kind)) {
      buttons = `<button class="btn sm primary" data-action="fix" data-link="${a.link_id}">Fix it</button><button class="btn sm" data-action="skip-link" data-link="${a.link_id}">Skip file</button>`;
    } else if (a.kind === "auth") {
      buttons = `<a class="btn sm primary" href="#/settings?tab=accounts">Sign in</a>`;
    } else if (a.kind === "plex" && a.job_id) {
      buttons = plexButtons(a.job_id);
    } else if (a.job_id) {
      buttons = `<a class="btn sm primary" href="#/job/${a.job_id}">Open</a>`;
    }
    buttons += `<button class="btn sm ghost" data-action="dismiss" data-alert="${a.id}">Dismiss</button>`;
    const label = { integrity: "Damaged", dead: "Link gone", error: "Download failed", auth: "MEGA sign-in", space: "Low on space", unpack: "Couldn't unpack",
      novideo: "No video", plex: "Plex", inbox: "Inbox", match: "Same title?", conflict: "Already have it", recheck: "Check the title", show: "Which show" }[a.kind] || "Needs you";
    return `<div class="card alert ${cls}"><span class="ic">${cls === "info" ? ICON.info : ICON.warn}</span><div class="grow">
      <div class="spread"><span class="label ${cls === "bad" ? "bad" : "acc"}">${esc(label)}</span><span class="when">${fmtAgo(a.created_at)}</span></div>
      <h3>${esc(a.title)}</h3>${a.message ? `<div class="msg">${esc(a.message)}</div>` : ""}<div class="row">${buttons}</div></div></div>`;
  }

  // A job that stopped: what went wrong, and try again or let it go.
  function failedCard(j) {
    return `<div class="card alert bad"><span class="ic">${ICON.warn}</span><div class="grow">
      <div class="spread"><span class="label bad">Failed</span><span class="when">${fmtAgo(j.updated_at || j.created_at)}</span></div>
      <h3>${titleYear(j)}</h3><div class="msg">${esc(j.error || "It stopped before it was filed.")}</div>
      <div class="row"><button class="btn sm primary" data-action="start" data-job="${j.id}">Try again</button><a class="btn sm" href="#/job/${j.id}">Details</a>
      <button class="btn sm ghost danger" data-action="remove-job" data-job="${j.id}">Remove</button></div></div></div>`;
  }

  // Now downloading: the title big, its poster, where it goes, and how long it has left.
  function heroEl(j, ov, n, total) {
    const pct = j.size ? Math.min(100, Math.round((100 * j.done_bytes) / j.size)) : 0;
    const u = posterUrl(j.poster);
    const stage = { downloading: "Now downloading", processing: "Unpacking and checking", moving: "Moving to your library" }[j.status] || "Working on it";
    const leftS = ov.speed && j.status === "downloading" && j.size > j.done_bytes ? (j.size - j.done_bytes) / ov.speed : 0;
    const eta = leftS ? fmtLeft(leftS) + ", then unpack, rename, move" : j.status === "processing" ? "Unpacking, then rename and move" : j.status === "moving" ? "Almost there" : "";
    const firstFile = (j.links[0] && j.links[0].name) || "";
    return `<section class="hero" aria-label="${esc(stage)}">${u && !badPosters.has(u) ? `<div class="wash" style="background-image:url('${esc(u)}')"></div>` : ""}
<div class="in">${posterEl(j.poster, j.title, "lg")}
      <div class="body"><div class="label acc">${esc(stage)}${total > 1 ? ` · ${n} of ${total}` : ""}</div>
      <h2><a href="#/job/${j.id}">${esc(j.title)}</a>${j.year ? ` <span class="yr">${esc(j.year)}</span>` : ""}</h2>
      <div class="soft">${[j.kind === "movie" ? "Movie" : "Series " + seasonsOf(j), (j.genres || []).slice(0, 2).join(", "), fmtBytes(j.size)].filter(Boolean).map(esc).join(" · ")}</div>
      <div><div class="files-line">${esc(firstFile)}${j.links.length > 1 ? ` +${j.links.length - 1} more` : ""}</div><div class="dest">${esc(destOf(j))}</div></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="nums"><span><b>${pct}%</b>${ov.speed && j.status === "downloading" ? ` · ${fmtBytes(ov.speed)}/s` : ""}</span><span class="soft">${esc(eta)}</span></div></div></div></section>`;
  }
  const fmtLeft = (sec) => (sec < 90 ? "1 min left" : sec < 3600 ? Math.round(sec / 60) + " min left" : Math.floor(sec / 3600) + " h " + Math.round((sec % 3600) / 60) + " min left");
  const destOf = (j) => {
    if (!j.library) return "";
    const folder = ["exact", "confirmed"].includes(j.match_state) ? j.match_folder : j.folder_name;
    return `${j.library.path}/${folder}${j.kind === "series" ? "/" + seasonsOf(j) : ""}`;
  };

  // One line in the queue: small poster, what it is, where it goes, what it's waiting for.
  function queueRow(j, ov) {
    const pct = j.size ? Math.min(100, Math.round((100 * j.done_bytes) / j.size)) : 0;
    const nightLink = j.links.find((l) => l.not_before && l.status === "queued" && l.not_before * 1000 > Date.now());
    const windowLink = !nightLink && j.links.find((l) => l.window_at && l.status === "queued");
    const errs = j.links.filter((l) => l.status === "error").length;
    const state = nightLink ? "Starts " + fmtTime(nightLink.not_before) : windowLink ? "Waits for the download window, " + fmtTime(windowLink.window_at)
      : errs ? `${errs} link${errs > 1 ? "s" : ""} need${errs > 1 ? "" : "s"} you` : j.wait_all && j.status === "waiting" ? "Waiting for the other links" : (STATUS[j.status] || [j.status])[0];
    return `<div class="qrow">${posterEl(j.poster, j.title, "xs")}<div class="what"><div class="job-title"><a href="#/job/${j.id}">${titleYear(j)}</a></div>
      <div class="meta"><span>${j.kind === "movie" ? "Movie" : "Series"}</span><span>${fmtBytes(j.size)}</span>${j.links.length > 1 ? `<span>${j.links.length} links</span>` : ""}${pct && pct < 100 ? `<span>${pct}%</span>` : ""}</div></div>
      <div class="where">${esc(destOf(j))}</div><span class="state">${esc(state)}</span>
      <button class="btn sm ghost danger" data-action="cancel" data-job="${j.id}">Cancel</button></div>`;
  }

  function libChips(j, ov) {
    const libs = (ov && ov.libraries) || [];
    if (!libs.length) return `<a href="#/settings?tab=libraries" class="small">Add a library first</a>`;
    return `<label class="libpick"><span>Goes to</span><select data-lib-select data-job="${j.id}" aria-label="Library">${j.library_id ? "" : `<option value="" selected>Pick a library</option>`}${libs.map((l) => `<option value="${l.id}"${j.library_id === l.id ? " selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label>`;
  }

  function targetLine(j) {
    if (!j.library || j.show_unknown) return "";
    if (j.library.aside) return `<div class="path">${esc(j.library.path)}/<b>${esc(j.folder_name)}</b>/ <span class="tag">kept as-is, not renamed or added to Plex</span></div>`;
    const folder = ["exact", "confirmed"].includes(j.match_state) ? j.match_folder : j.folder_name;
    const note = j.match_state === "exact" || j.match_state === "confirmed" ? ' <span class="tag ok">already in your library</span>' : "";
    return `<div class="path">${esc(j.library.path)}/<b>${esc(folder)}</b>${j.kind === "series" ? "/" + esc(seasonsOf(j)) : ""}${note}</div>`;
  }
  function seasonsOf(j) {
    const s = [...new Set(j.links.map((l) => l.season).filter((x) => x != null))].sort((a, b) => a - b);
    return s.length === 1 ? `Season ${s[0]}` : s.length ? `Season ${s[0]}–${s[s.length - 1]}` : "Season …";
  }

  const noteBlock = (j) => (j.note && j.status === "draft" && !j.recheck && !j.show_unknown && j.tmdb_id ? `<div class="question small">${esc(j.note)} <a href="#/job/${j.id}">Pick the right one</a></div>` : "");

  // Linkarr couldn't tell what it is (uploaders sometimes disguise names). Search for the real title right
  // here; picking one renames the folder and files after it.
  function findBlock(j) {
    if (j.tmdb_id || j.show_unknown || !["draft", "needs_answer"].includes(j.status)) return "";
    const f = state.find[j.id] || {};
    return `<div class="question"><div>Linkarr couldn't tell what this is.</div>
      <div class="muted small">Some uploads have a made-up name. Search for the real title and Linkarr names the folder and files after it.</div>
      <form class="row" data-find-form="${j.id}"><input type="search" data-key="find-${j.id}" placeholder="Real title, like Dune 2021" value="${esc(f.q || "")}" style="flex:1 1 200px;width:auto" autocomplete="off"><button class="btn sm">Search</button></form>
      <div class="find">${f.html || ""}</div></div>`;
  }
  async function findTitle(id, q) {
    state.find[id] = { q, html: `<div class="muted small">Searching…</div>` };
    rerender();
    try {
      const hits = await api("GET", "/api/tmdb/search?q=" + encodeURIComponent(q));
      state.find[id].html = hits.length ? hits.slice(0, 6).map((h) => `<div class="hit"><div class="grow"><b>${esc(h.title)}</b> ${h.year ? `<span class="yr">${h.year}</span>` : ""}
          <span class="tag">${h.kind === "movie" ? "Movie" : "Series"}</span><div class="muted tiny desc">${esc(h.overview)}</div></div>
          <button class="btn sm" data-action="use-tmdb" data-job="${id}" data-id="${h.id}" data-kind="${h.kind}">Use this</button></div>`).join("")
        : `<div class="muted small">Nothing found. Try fewer words, or type the title in Edit details.</div>`;
    } catch (e) { state.find[id].html = `<div class="err">${esc(e.message)}</div>`; }
    rerender();
  }
  const rerender = () => (state.route === "" ? refreshActivity() : state.route.startsWith("job/") ? renderJob(parseInt(state.route.slice(4), 10), true) : null);

  // What the folder already in your library is (title, year, poster), fetched once per job and folder.
  function matchInfo(j) {
    const key = j.id + "|" + j.match_folder;
    if (!(key in state.matchInfo)) {
      state.matchInfo[key] = null;
      api("GET", `/api/jobs/${j.id}/match-info`).then((r) => {
        state.matchInfo[key] = r;
        if (state.route === "") refreshActivity(); else if (state.route === "job/" + j.id) renderJob(j.id, true);
      }).catch(() => {});
    }
    return state.matchInfo[key];
  }

  // The files inside the link with the name each one gets. Uploads often have an odd folder name, so this
  // is how you tell what a draft really is. Fetched once per job, library and choice.
  function filesBlock(j, limit) {
    if (j.show_unknown) return "";
    const key = [j.id, j.updated_at, j.library_id, j.conflict_choice, j.folder_name, j.match_state, j.links.map((l) => l.status + l.files.filter((f) => f.selected !== false).length).join(",")].join("|");
    if (!state.files) state.files = {};
    if (!(key in state.files)) {
      state.files[key] = null;
      api("GET", `/api/jobs/${j.id}/files`).then((r) => { state.files[key] = r; rerender(); }).catch(() => { state.files[key] = { files: [] }; });
    }
    const r = state.files[key];
    if (!r) return `<div class="fileprev muted small">Reading the files in the link…</div>`;
    if (!r.files.length) return "";
    const rows = limit ? r.files.slice(0, limit) : r.files;
    const more = r.files.length - rows.length;
    const multi = new Set(r.files.map((f) => f.link)).size > 1;
    return `<div class="fileprev"><div class="fp-head"><span>In the link</span><span>${r.files.length} file${r.files.length === 1 ? "" : "s"}</span></div>
      ${rows.map((f) => `<div class="fp-row${f.why ? " off" : ""}"><div class="fp-from"><span class="ellipsis" title="${esc(f.path)}">${esc(multi ? f.link + " / " + f.path : f.path)}</span><span class="muted">${fmtBytes(f.size)}</span></div>
        <div class="fp-to">${f.to ? `<span class="arr">→</span><span class="ellipsis" title="${esc(f.to)}">${esc(r.target && f.to.startsWith(r.target + "/") ? f.to.slice(r.target.length + 1) : f.to)}</span>` : `<span class="muted">${esc(f.why || "Left out, not a video")}</span>`}</div></div>`).join("")}
      ${more > 0 ? `<a class="small fp-more" href="#/job/${j.id}">+${more} more file${more === 1 ? "" : "s"}</a>` : ""}</div>`;
  }

  function questionBlock(j) {
    let html = "";
    if (j.show_unknown) {
      html += `<div class="question"><div>Which show is this?</div>
        <div class="muted small">The link name has a season but no show name.</div>
        <div class="muted small">It waits here until you pick the show.</div>
        ${state.route === "job/" + j.id ? "" : `<div class="row" style="margin-top:8px"><a class="btn sm primary" href="#/job/${j.id}">Match to show</a></div>`}</div>`;
    }
    if (j.plex === "missing") {
      html += `<div class="question"><div>Plex doesn't show this yet.</div>
        <div class="muted small">Check Plex again asks Plex to scan the library and looks for it a few more times.</div>
        <div class="muted small">If you can already see it in Plex, mark it.</div>
        <div class="row" style="margin-top:8px">${plexButtons(j.id)}</div></div>`;
    }
    if (j.recheck) {
      html += `<div class="question"><div>${esc(j.note || "Check the title before it's filed.")}</div>
        <div class="row" style="margin-top:8px"><button class="btn sm primary" data-action="recheck-ok" data-job="${j.id}">Looks right, file it</button>
        <a class="btn sm" href="#/job/${j.id}">Pick the right one</a></div></div>`;
    }
    if (j.match_state === "close") {
      const mi = matchInfo(j) || {};
      const lib = j.library ? j.library.name : "your library";
      const yrs = j.year && mi.year && Math.abs(j.year - mi.year) > 1;
      const side = (label, poster, t, y, extra) => `<div class="cmp">${posterEl(poster, t, "sm")}<div class="grow"><div class="muted tiny">${label}</div>
        <b>${esc(t)}</b>${y ? ` <span class="yr">(${esc(y)})</span>` : ""}${extra || ""}</div></div>`;
      html += `<div class="question"><div>Is this the same ${j.kind === "series" ? "show" : "movie"} as one in ${esc(lib)}?</div>
        <div class="compare">${side("This link", j.poster, j.title, j.year)}${side("Already in " + lib, mi.poster, mi.title || j.match_folder, mi.year,
          `<div class="muted tiny mono ellipsis">${esc(j.match_folder)}</div>`)}</div>
        ${yrs ? `<div class="small" style="margin-top:6px">Different years, so probably not the same.</div>` : ""}
        <div class="row" style="margin-top:8px"><button class="btn sm${yrs ? "" : " primary"}" data-action="match" data-job="${j.id}" data-choice="use">Yes, add to it</button>
        <button class="btn sm${yrs ? " primary" : ""}" data-action="match" data-job="${j.id}" data-choice="new">No, new folder</button></div></div>`;
    }
    if (j.kind === "movie" && j.conflict === "exists" && !j.conflict_choice) {
      // An upgrade puts Replace first; a worse or equal copy puts Skip first.
      const up = !j.quality || ["better", "bigger", "unknown"].includes(j.quality.verdict);
      const b = (choice, label, main) => `<button class="btn sm${main ? " primary" : ""}" data-action="conflict" data-job="${j.id}" data-choice="${choice}">${label}</button>`;
      html += `<div class="question${j.quality && j.quality.verdict === "better" ? " upgrade" : ""}"><div>${esc(j.quality_text || "You already have this movie.")} What should happen to the copy you have?</div>
        <div class="row" style="margin-top:8px">${up ? b("replace", "Replace it", true) + b("keep", "Keep both") + b("skip", "Skip this one")
          : b("skip", "Skip this one", true) + b("keep", "Keep both") + b("replace", "Replace it")}</div></div>`;
    } else if (j.conflict_choice && j.conflict === "exists") {
      html += `<div class="muted small">Already have it: ${{ replace: "the old copy goes to the recycle folder", keep: "both copies are kept", skip: "skipping" }[j.conflict_choice]}.</div>`;
    }
    return html;
  }

  // Where a download is: 1 Download, 2 Unpack and check, 3 Move to the library, 4 Done.
  // With several links, the slowest link decides (a show isn't moved until its links are ready).
  const STEPS = ["Downloading", "Unpacking and checking", "Moving to your library", "Done"];
  function stepOf(j) {
    if (j.status === "done") return 4;
    if (j.status === "moving") return 3;
    const live = j.links.filter((l) => !["skipped", "moved"].includes(l.status));
    if (live.some((l) => ["queued", "downloading", "error"].includes(l.status))) return 1;
    if (live.some((l) => l.status === "downloaded")) return 2;
    return 3;
  }
  function steps(j) {
    const at = stepOf(j);
    const stuck = j.status === "failed" || j.links.some((l) => l.status === "error") ? "bad" : j.status === "needs_answer" ? "warn" : "";
    return `<ol class="steps">${STEPS.map((t, i) => {
      const n = i + 1;
      const cls = n < at ? "done" : n === at ? "now " + stuck : "";
      return `<li class="${cls}"><span class="dot">${n < at ? "✓" : n}</span><span class="lbl">${t}</span></li>`;
    }).join("")}</ol>`;
  }

  function jobCard(j, ov) {
    const pct = j.size ? Math.min(100, Math.round((100 * j.done_bytes) / j.size)) : 0;
    const speed = ov && ov.speed && j.status === "downloading" ? ` · ${fmtBytes(ov.speed)}/s` : "";
    const nightLink = j.links.find((l) => l.not_before && l.status === "queued" && l.not_before * 1000 > Date.now());
    const windowLink = !nightLink && j.links.find((l) => l.window_at && l.status === "queued");
    const errs = j.links.filter((l) => l.status === "error").length;
    let body = `<div class="spread"><div class="job-title ellipsis"><a href="#/job/${j.id}" style="color:inherit">${titleYear(j)}</a></div>${statusTag(j.status)}</div>
      <div class="meta"><span>${j.kind === "movie" ? "Movie" : "Series"}</span><span>${fmtBytes(j.size)}</span><span>${j.links.length} link${j.links.length === 1 ? "" : "s"}</span>
      ${j.genres.includes("Documentary") ? '<span class="tag acc">Documentary</span>' : ""}${j.source === "inbox" ? '<span class="tag">From the Inbox</span>' : j.source === "sab" ? '<span class="tag">From SABnzbd</span>' : ""}</div>`;
    if (j.status === "draft" || j.status === "needs_answer") {
      body += libChips(j, ov) + targetLine(j) + noteBlock(j) + findBlock(j) + questionBlock(j) + filesBlock(j, 3);
      if (j.status === "draft") {
        body += `<div class="row"><button class="btn primary" data-action="start" data-job="${j.id}">Start</button>
          <button class="btn" data-action="tonight" data-job="${j.id}">Tonight</button>
          <a class="btn ghost" href="#/job/${j.id}">Edit details</a><div class="grow"></div>
          <button class="btn ghost danger" data-action="cancel" data-job="${j.id}">Cancel</button></div>`;
      }
    } else {
      body += targetLine(j) + steps(j);
      body += `<div class="bar"><i style="width:${pct}%"></i></div><div class="spread small muted"><span>${pct}% of ${fmtBytes(j.size)}${speed}</span>
        <span>${nightLink ? "Starts " + fmtTime(nightLink.not_before) : windowLink ? "Waits for the download window, " + fmtTime(windowLink.window_at) : errs ? `${errs} link${errs > 1 ? "s" : ""} need${errs > 1 ? "" : "s"} you` : j.wait_all && j.status === "waiting" ? "Waiting for the other links" : ""}</span></div>
        <div class="row"><a class="btn sm ghost" href="#/job/${j.id}">Details</a>${j.status !== "moving" ? `<button class="btn sm ghost danger" data-action="cancel" data-job="${j.id}">Cancel</button>` : ""}</div>`;
    }
    return `<div class="card job">${j.tmdb_id ? posterEl(j.poster, j.title, "sm") : `<div class="poster sm unknown" aria-hidden="true">?</div>`}<div class="job-body">${body}</div></div>`;
  }

  // ---------- one job ----------
  async function renderJob(id, refresh) {
    if (!refresh) title("Details");
    let j;
    try { j = await api("GET", "/api/jobs/" + id); } catch (e) { page().innerHTML = `<div class="empty"><b>Not found</b>${esc(e.message)}</div>`; return; }
    if (state.route !== "job/" + id) return;  // moved to another page meanwhile
    if (!state.overview) { try { state.overview = await api("GET", "/api/overview"); sideInfo(state.overview); } catch (e) { /* shown later */ } }
    const ov = state.overview || { libraries: [] };
    if (j.status === "needs_captcha") { title("Needs captcha"); page().innerHTML = `<div class="section">${captchaCard(j)}</div>`; return; }
    title(j.title);
    const editable = !["moving", "done", "canceled"].includes(j.status);
    const pct = j.size ? Math.min(100, Math.round((100 * j.done_bytes) / j.size)) : 0;
    let html = `<div class="job section">${posterEl(j.poster, j.title, "md")}<div class="job-body">
      <div class="spread"><div class="job-title">${titleYear(j)}</div>${statusTag(j.status)}</div>
      <div class="meta"><span>${j.kind === "movie" ? "Movie" : "Series"}</span><span>${fmtBytes(j.size)}</span>${j.genres.map((g) => `<span>${esc(g)}</span>`).join("")}</div>
      ${j.library && !j.show_unknown ? `<div class="path">${esc(destOf(j))}</div>` : ""}
      ${j.error ? `<div class="err">${esc(j.error)}</div>` : ""}
      ${!["draft", "canceled"].includes(j.status) ? steps(j) : ""}
      ${!["draft", "done", "canceled"].includes(j.status) ? `<div class="bar"><i style="width:${pct}%"></i></div><div class="muted small">${pct}% of ${fmtBytes(j.size)}</div>` : ""}
      ${j.note && j.status === "draft" && !j.recheck && !j.show_unknown && j.tmdb_id ? `<div class="question small">${esc(j.note)} Search below to pick the right one, or press Start if it is.</div>` : ""}
      ${findBlock(j)}
      ${j.moved ? `<div class="small">${movedLine(j)} ${plexTag(j)} <a href="#/history">History</a></div>` : ""}
      ${j.moved && j.kind === "series" && j.moved.history_id ? `<div class="row"><a class="btn sm" href="#/history?fixshow=${j.moved.history_id}">Fix show</a><span class="muted small">Filed under the wrong show or season?</span></div>` : ""}
      ${questionBlock(j)}</div></div>`;
    if (editable && (j.kind === "series" || j.show_unknown)) {
      html += `<details class="section card stack match-box"${j.show_unknown ? " open" : ""} data-key="mb-${j.id}"><summary><b>Match to show</b>
        <span class="muted small">Put this in a show you pick.</span></summary><div id="mb-slot-job-${j.id}"></div></details>`;
    }
    // A draft shows its details to check. Once it's saved and started they fold away until you ask for them.
    const showDetails = j.status === "draft" || state.openDetails.has(j.id);
    if (editable && !showDetails) {
      html += `<div class="section row"><button class="btn sm" data-action="show-details" data-job="${j.id}">Edit details</button>
        <span class="muted small">Title, folder, library and archive password.</span></div>`;
    }
    if (editable && showDetails) {
      const draft = j.status === "draft";
      html += `<div class="section card stack"><div class="spread"><h2>Details</h2>${draft ? "" : `<button class="btn sm ghost" data-action="hide-details" data-job="${j.id}">Hide</button>`}</div>
        <div class="grid3"><label class="f"><span>Title</span><input type="text" id="j-title" value="${esc(j.title)}"></label>
        <label class="f"><span>Year</span><input type="number" id="j-year" value="${esc(j.year || "")}"></label>
        <label class="f"><span>Type</span><select id="j-kind"><option value="movie"${j.kind === "movie" ? " selected" : ""}>Movie</option><option value="series"${j.kind === "series" ? " selected" : ""}>Series</option></select></label></div>
        <label class="f"><span>Folder name</span><input type="text" id="j-folder" value="${esc(j.folder_name)}"></label>
        <div><div class="muted small" style="margin-bottom:6px">Library</div>${libChips(j, ov)}</div>
        ${j.kind === "series" ? `<label class="check"><input type="checkbox" id="j-wait" ${j.wait_all ? "checked" : ""}><span>Wait until every link has downloaded before moving anything<br><span class="muted small">Use this when one season is split across several links.</span></span></label>` : ""}
        <label class="f"><span>Archive password (only if the download is a locked zip or rar)</span><input type="password" id="j-pass" placeholder="${j.has_password ? "Saved. Type to change it." : ""}" autocomplete="off"></label>
        <div class="row"><button class="btn primary" data-action="save-job" data-job="${j.id}" data-start="${draft ? 1 : ""}">${draft ? "Save and start" : "Save"}</button>
        ${draft ? `<button class="btn ghost" data-action="save-job" data-job="${j.id}">Save only</button>` : ""}<span class="muted small">Changing the title or year recalculates the folder.</span></div></div>`;
      if (j.tmdb_id) html += `<div class="section card stack"><h2>Wrong title?</h2><p class="muted small" style="margin:0">Pick the right one and the folder and files are named after it.</p><form class="row" id="tmdb-form"><input type="search" id="tmdb-q" placeholder="Search TMDB" value="${esc(j.title)}" style="flex:1 1 200px;width:auto"><button class="btn">Search</button></form><div id="tmdb-results"></div></div>`;
    }
    if (["draft", "needs_answer", "queued", "waiting"].includes(j.status)) html += `<div class="section"><h2>Files and the names they'll get</h2>${filesBlock(j, 0)}</div>`;
    html += `<div class="section"><div class="spread"><h2>Links</h2>${editable ? `<form class="row more-link" id="more-link"><input type="text" id="more-url" placeholder="Add another link to this ${j.kind === "series" ? "show" : "job"}"><button class="btn sm">Add</button></form>` : ""}</div><div class="cards">`;
    for (const l of j.links) {
      const lpct = l.size ? Math.min(100, Math.round((100 * l.bytes_done) / l.size)) : 0;
      const nSel = l.files.filter((f) => f.selected).length;
      html += `<div class="card stack"><div class="spread"><div class="grow"><div class="ellipsis"><b>${esc(l.name)}</b></div>
        <div class="muted small">${fmtBytes(l.size)} · ${l.files.length} file${l.files.length === 1 ? "" : "s"}${l.season != null ? " · Season " + l.season : ""} · ${esc(LINK_STATUS[l.status] || l.status)}${l.attempts > 1 ? ` · try ${l.attempts}` : ""}</div></div>
        <div class="row">${watchButton(j, l)}${l.status === "error" ? `<button class="btn sm primary" data-action="fix" data-link="${l.id}">Fix it</button>` : ""}
        ${["queued", "error"].includes(l.status) && editable ? `<button class="btn sm ghost" data-action="skip-link" data-link="${l.id}">Skip</button>` : ""}</div></div>
        ${l.status === "downloading" ? `<div class="bar"><i style="width:${lpct}%"></i></div>` : ""}
        ${l.error ? `<div class="err">${esc(l.error)}</div>` : ""}
        ${l.files.length > 1 && editable && ["queued", "downloading", "error"].includes(l.status) ? `<details><summary class="small">Choose files (${nSel} of ${l.files.length})</summary>
          <p class="muted tiny">MEGA sends the whole link; files you untick are deleted after download.</p>
          <div class="files" data-link="${l.id}">${l.files.map((f) => `<label class="check ${f.junk ? "junk" : ""}"><input type="checkbox" value="${esc(f.path)}" ${f.selected ? "checked" : ""}><span class="grow ellipsis">${esc(f.path)}</span><span class="muted">${fmtBytes(f.size)}</span></label>`).join("")}</div>
          <button class="btn sm" style="margin-top:8px" data-action="save-files" data-link="${l.id}">Save choice</button></details>` : ""}</div>`;
    }
    html += `</div></div><div class="row">`;
    if (j.status === "draft") html += `<button class="btn primary" data-action="start" data-job="${j.id}">Start now</button><button class="btn" data-action="tonight" data-job="${j.id}">Start tonight</button>`;
    if (j.status === "failed" || j.status === "canceled") html += `<button class="btn primary" data-action="start" data-job="${j.id}">Try again</button>`;
    if (editable) html += `<div class="grow"></div><button class="btn ghost danger" data-action="cancel" data-job="${j.id}">Cancel</button>`;
    if (["done", "canceled", "failed"].includes(j.status)) html += `<div class="grow"></div><button class="btn ghost danger" data-action="remove-job" data-job="${j.id}">Remove from list</button>`;
    html += `</div>`;
    if (refresh) morph(page(), html); else page().innerHTML = html;

    const slot = $(`#mb-slot-job-${j.id}`);
    if (slot && !slot.innerHTML) matchBox(slot, "job", j.id, j.library_id, j.show_unknown ? "" : j.title);
    const tf = $("#tmdb-form");
    if (tf && !tf.dataset.bound) tf.addEventListener("submit", (e) => { e.preventDefault(); tmdbSearch(j); });
    const ml = $("#more-link");
    if (tf) tf.dataset.bound = "1";
    if (ml && !ml.dataset.bound) ml.dataset.bound = "1", ml.addEventListener("submit", async (e) => {
      e.preventDefault();
      try { await api("POST", "/api/jobs", { url: $("#more-url").value, job_id: j.id }); toast("Link added."); renderJob(j.id); }
      catch (err) { toast(err.message); }
    });
    if (!refresh && ["queued", "downloading", "processing", "waiting", "moving"].includes(j.status)) {
      every(() => { if (!busy() && !document.hidden && !$("details[open]")) renderJob(id, true); }, 4000);
    }
  }

  // Folder watch: a show's folder link can be watched for new episodes (only with folder watch on).
  const isFolderLink = (u) => /\/folder\/[^#]+#[^/]+(\/folder\/[^/]+)?$|#F!/.test(u || "");
  function watchButton(j, l) {
    if (j.kind !== "series" || !isFolderLink(l.url)) return "";
    if (l.watch === "active") return `<a class="tag ok" href="#/tracker?tab=monitored">Monitored</a>`;
    if (!watchOn()) return "";
    return `<button class="btn sm" data-action="watch-add" data-link="${l.id}">Monitor this link</button>`;
  }

  async function tmdbSearch(j) {
    const box = $("#tmdb-results");
    box.innerHTML = `<div class="muted small">Searching…</div>`;
    try {
      const hits = await api("GET", "/api/tmdb/search?q=" + encodeURIComponent($("#tmdb-q").value));
      box.innerHTML = hits.length ? `<div class="list">${hits.slice(0, 8).map((h) => `<div class="li">${posterEl(h.poster, h.title, "xs")}
        <div class="grow"><div><b>${esc(h.title)}</b> ${h.year ? `<span class="muted">(${h.year})</span>` : ""} <span class="tag">${h.kind === "movie" ? "Movie" : "Series"}</span></div>
        <div class="muted tiny desc">${esc(h.overview)}</div></div><button class="btn sm" data-action="use-tmdb" data-job="${j.id}" data-id="${h.id}" data-kind="${h.kind}">Use this</button></div>`).join("")}</div>`
        : `<div class="muted small">Nothing found.</div>`;
    } catch (e) { box.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  // ---------- Match to show / Fix show ----------
  // For links like "Season 200 - The Science of Connection" that name a season but not the show. The same box
  // is Match to show on a job and Fix show on something already filed (History).
  async function matchBox(slot, target, id, libId, q) {
    const ov = state.overview || (state.overview = await api("GET", "/api/overview"));
    const libs = ov.libraries.filter((l) => l.kind === "series");
    if (!libs.length) { slot.innerHTML = `<div class="muted small">Add a TV library in Settings first.</div>`; return; }
    const cur = libs.find((l) => l.id === libId) || libs[0];
    const p = target + "-" + id;
    slot.innerHTML = `<div class="stack mb">
      <label class="f"><span>Library</span><select id="mb-lib-${p}">${libs.map((l) => `<option value="${l.id}"${l.id === cur.id ? " selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label>
      <form class="row" id="mb-form-${p}"><input type="search" id="mb-q-${p}" placeholder="Search TMDB for the show" value="${esc(q || "")}" style="flex:1"><button class="btn">Search</button></form>
      <div id="mb-hits-${p}"></div>
      <label class="f"><span>Or use a folder</span><input type="text" id="mb-folder-${p}" list="mb-list-${p}" placeholder="Pick a show you have, or type a new name" autocomplete="off"><datalist id="mb-list-${p}"></datalist></label>
      <div class="muted small">Use a folder when TMDB doesn't list the show.</div>
      <div class="muted small">Plex tags like {tvdb-362158} stay in the folder name.</div>
      <div class="row"><button class="btn sm primary" data-action="mb-use" data-target="${target}" data-id="${id}">Use this folder</button></div>
      <label class="check" id="mb-alike-${p}" hidden><input type="checkbox" id="mb-rem-${p}"><span>Do the same for every link named like this<br><span class="muted small" id="mb-count-${p}"></span></span></label>
      ${target === "history" ? `<div class="muted small">Files move to the right season folder.</div><div class="muted small">Old folders are deleted once they're empty.</div>` : ""}</div>`;
    const fill = async () => {
      try { const fs = await api("GET", `/api/libraries/${$("#mb-lib-" + p).value}/folders`); $("#mb-list-" + p).innerHTML = fs.map((f) => `<option value="${esc(f.name || f)}">`).join(""); } catch (e) { /* typing still works */ }
    };
    $("#mb-lib-" + p).addEventListener("change", fill);
    fill();
    $("#mb-form-" + p).addEventListener("submit", async (e) => {
      e.preventDefault();
      const box = $("#mb-hits-" + p);
      box.innerHTML = `<div class="muted small">Searching…</div>`;
      try {
        const hits = await api("GET", "/api/tmdb/search?kind=series&q=" + encodeURIComponent($("#mb-q-" + p).value));
        box.innerHTML = hits.length ? `<div class="list">${hits.slice(0, 8).map((h) => `<div class="li">${posterEl(h.poster, h.title, "sm")}
          <div class="grow"><div><b>${esc(h.title)}</b> ${h.year ? `<span class="muted">(${h.year})</span>` : ""}</div>
          <div class="muted tiny desc">${esc(h.overview)}</div></div><button class="btn sm" data-action="mb-use" data-target="${target}" data-id="${id}" data-tmdb="${h.id}">Use this</button></div>`).join("")}</div>`
          : `<div class="muted small">Nothing found. Use a folder instead.</div>`;
      } catch (err) { box.innerHTML = `<div class="err">${esc(err.message)}</div>`; }
    });
    try {
      const a = await api("GET", `/api/${target === "job" ? "jobs" : "history"}/${id}/alike`);
      if (a.key !== null) {
        const bits = [];
        if (a.filed) bits.push(`Also fixes ${a.filed} already filed.`);
        if (a.waiting) bits.push(`Also matches ${a.waiting} still waiting.`);
        bits.push("New links named like this go there by themselves.");
        $("#mb-count-" + p).innerHTML = bits.map(esc).join("<br>");
        $("#mb-rem-" + p).checked = a.key === "";
        $("#mb-alike-" + p).hidden = false;
      }
    } catch (e) { /* the box works without it */ }
  }

  async function useShow(d) {
    const p = d.target + "-" + d.id;
    const body = { library_id: parseInt($("#mb-lib-" + p).value, 10) };
    if (d.tmdb) body.tmdb_id = parseInt(d.tmdb, 10);
    else body.folder = $("#mb-folder-" + p).value.trim();
    if (!body.tmdb_id && !body.folder) { toast("Pick a show or type a name."); return; }
    const rem = $("#mb-rem-" + p);
    body.remember = !!(rem && rem.checked && !$("#mb-alike-" + p).hidden);
    const r = await api("POST", `/api/${d.target === "job" ? "jobs" : "history"}/${d.id}/show`, body);
    const bits = [d.target === "job" ? "Matched." : `Moved ${r.moved} file${r.moved === 1 ? "" : "s"}.`];
    if (r.filed) bits.push(`Fixed ${r.filed} more.`);
    if (r.waiting) bits.push(`Matched ${r.waiting} waiting.`);
    if (r.problems && r.problems.length) bits.push(`${r.problems.length} couldn't be moved.`);
    toast(bits.join(" "));
    state.overview = null;
    if (d.target === "job") return renderJob(parseInt(d.id, 10));
    return renderHistory();
  }

  // ---------- library ----------
  // Everything you have, filtered as you type: no network per key press. Enter (or the button under the list)
  // asks TMDB, for what isn't in your library and for a show's seasons.
  async function renderLibrary(q) {
    title("Library");
    const lib = q.get("lib") || "";
    state.libSel = lib;
    page().innerHTML = `<form class="row section lib-search" id="lib-form"><span class="lib-ico">${ICON.search}</span>
      <input type="search" id="lib-q" placeholder="Type a name: do I have it?" style="flex:1" value="${esc(q.get("q") || "")}" autocomplete="off" aria-label="Filter your library"><button class="btn">Search TMDB</button></form>
      <div class="chips section" id="lib-chips"></div><div id="lib-list"></div><div id="lib-out"></div>`;
    $("#lib-form").addEventListener("submit", (e) => { e.preventDefault(); libSearch($("#lib-q").value, $("#lib-q").value === q.get("q") ? q.get("tmdb") : ""); });
    $("#lib-q").addEventListener("input", () => { $("#lib-out").innerHTML = ""; drawLibList(); });
    if (!state.libRows) $("#lib-list").innerHTML = `<div class="muted small">Reading your libraries…</div>`;
    try { state.libRows = await api("GET", "/api/library/folders"); } catch (e) { $("#lib-list").innerHTML = `<div class="err">${esc(e.message)}</div>`; return; }
    if (state.route !== "library") return;
    drawLibList();
    if (q.get("q") && q.get("tmdb")) libSearch(q.get("q"), q.get("tmdb"));
  }

  const libKey = (r) => r.library_id + "|" + r.folder;
  function drawLibList() {
    const rows = state.libRows || [];
    const text = ($("#lib-q") || {}).value || "";
    const words = norm(text).split(" ").filter(Boolean);
    const libs = [];
    rows.forEach((r) => { if (!libs.find((l) => l.id === r.library_id)) libs.push({ id: r.library_id, name: r.library, n: 0 }); });
    const match = rows.filter((r) => { const n = norm(r.folder + " " + (r.title || "")); return words.every((w) => n.includes(w)); });
    match.forEach((r) => { libs.find((l) => l.id === r.library_id).n += 1; });
    const sel = state.libSel && libs.find((l) => String(l.id) === state.libSel) ? state.libSel : "";
    morph($("#lib-chips"), libs.length > 1 ? [`<button class="chip ${sel ? "" : "on"}" data-action="lib-chip" data-id="">All <span class="n">${match.length}</span></button>`]
      .concat(libs.map((l) => `<button class="chip ${String(l.id) === sel ? "on" : ""}" data-action="lib-chip" data-id="${l.id}">${esc(l.name)} <span class="n">${l.n}</span></button>`)).join("") : "");
    const shown = match.filter((r) => !sel || String(r.library_id) === sel);
    const cap = 150;
    if (!rows.length) { $("#lib-list").innerHTML = `<div class="empty"><b>No folders yet</b>Add your libraries in Settings, Libraries.</div>`; return; }
    const ask = text.trim() ? `<div class="row section" style="gap:10px;align-items:center"><span class="muted small">${shown.length ? "Not the one?" : `Nothing called "${esc(text.trim())}" in your library.`}</span>
      <button class="btn sm" data-action="lib-tmdb">Search TMDB for "${esc(text.trim())}"</button></div>` : "";
    $("#lib-list").innerHTML = `<div class="list have-list">${shown.slice(0, cap).map(haveRow).join("")}</div>
      ${shown.length > cap ? `<div class="muted small section">Showing ${cap} of ${shown.length}. Type a few letters to narrow it down.</div>` : ""}${ask}`;
  }
  const norm = (t) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

  function haveRow(r) {
    const tags = [];
    if (r.kind === "series" && r.seasons) tags.push(`<span class="chip static">${r.seasons} season${r.seasons === 1 ? "" : "s"}</span>`);
    if (r.tracked) tags.push(`<span class="tag ok">Tracked</span>`);
    if (r.missing) tags.push(`<span class="tag warn">${esc(r.missing)}</span>`);
    const open = state.libOpen === libKey(r);
    return `<div class="li have-row${open ? " open" : ""}">${posterEl(r.poster, r.title || r.folder.replace(/\s*\(\d{4}\)\s*$/, ""), "xs")}
      <div class="grow" style="min-width:0"><button class="have-name" data-action="lib-open" data-k="${esc(libKey(r))}" aria-expanded="${open}">
        <span class="ellipsis">${esc(r.folder)}</span><span class="muted small">${esc(r.library)}</span></button>
        ${tags.length ? `<div class="have-tags">${tags.join("")}</div>` : ""}
        ${open ? `<div class="have-more" id="lib-more">${state.libMore || `<div class="muted small">Loading…</div>`}</div>` : ""}</div></div>`;
  }

  async function libOpen(k) {
    if (state.libOpen === k) { state.libOpen = null; return drawLibList(); }
    state.libOpen = k; state.libMore = "";
    drawLibList();
    const r = (state.libRows || []).find((x) => libKey(x) === k);
    if (!r) return;
    let html;
    try {
      const d = await api("GET", `/api/library/folder?lib=${r.library_id}&name=${encodeURIComponent(r.folder)}`);
      const seasons = Object.entries(d.seasons || {});
      const name = r.title || r.folder.replace(/\s*\(\d{4}\)\s*$/, "");
      const btns = r.kind === "series"
        ? (r.tmdb_id ? `<button class="btn sm" data-action="show" data-id="${r.tmdb_id}" data-name="${esc(name)}" data-folder="${esc(r.folder)}" data-lib="${r.library_id}">Seasons and news</button>` : "")
          + `<button class="btn sm" data-action="lib-tmdb" data-q="${esc(name)}">${r.tmdb_id ? "Look on TMDB" : "Find on TMDB"}</button>`
        : `<button class="btn sm" data-action="lib-tmdb" data-q="${esc(name)}">Look on TMDB</button>`;
      html = (seasons.length ? `<div class="chips">${seasons.map(([n, c]) => `<span class="chip static have" title="${c} files">S${n} <span class="n">${c}</span></span>`).join("")}</div>`
        : r.kind === "series" ? `<div class="muted small">No episode files found.</div>` : d.size ? `<div class="muted small">${fmtBytes(d.size)}</div>` : "")
        + `<div class="row" style="gap:8px;margin-top:8px">${btns}</div>` + (r.tmdb_id ? `<div class="show-box" id="show-${r.tmdb_id}"></div>` : "");
    } catch (e) { html = `<div class="err">${esc(e.message)}</div>`; }
    if (state.libOpen !== k) return;
    state.libMore = html;
    const box = $("#lib-more"); if (box) box.innerHTML = html;
  }

  // Yours first (the show you came from in the Tracker on top, with what's missing), then other titles by
  // that name you don't have, like a show's spinoffs.
  async function libSearch(text, tmdb) {
    const out = $("#lib-out");
    if (!text.trim()) return;
    const tq = tmdb ? "&tmdb=" + encodeURIComponent(tmdb) : "";
    history.replaceState(null, "", "#/library?q=" + encodeURIComponent(text) + tq);
    out.innerHTML = `<div class="muted">Searching…</div>`;
    try {
      const rows = await api("GET", "/api/library/search?q=" + encodeURIComponent(text) + tq);
      if (!rows.length) { out.innerHTML = `<div class="empty"><b>Nothing found</b>Try a shorter name.</div>`; return; }
      const mine = rows.filter((r) => r.group !== "similar"), similar = rows.filter((r) => r.group === "similar");
      const group = (head, list) => list.length ? `<h2 class="section-head">${head}</h2><div class="results section">${list.map(resultCard).join("")}</div>` : "";
      out.innerHTML = `<h2 class="section-head">From TMDB</h2>` + (similar.length && mine.length ? group("In your library", mine) + group("Similar names you don't have", similar)
        : `<div class="results">${rows.map(resultCard).join("")}</div>`);
      out.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) { out.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  function resultCard(r) {
    const have = r.have ? `<div><span class="tag ${r.have.score >= 0.97 ? "ok" : "warn"}">${r.have.score >= 0.97 ? "In" : "Maybe in"} ${esc(r.have.library)}</span></div><div class="path">${esc(r.have.folder)}</div>` : `<div><span class="tag">Not in your library</span></div>`;
    const disk = Object.entries(r.seasons_on_disk || {});
    const seasons = disk.length ? `<div class="chips">${disk.map(([n, c]) => `<span class="chip static have" title="${c} files">S${n}</span>`).join("")}</div>` : "";
    const more = r.id && r.kind === "series" ? `<button class="btn sm" data-action="show" data-id="${r.id}" data-name="${esc(r.title)}" data-folder="${esc(r.have ? r.have.folder : "")}" data-lib="${r.have ? r.have.library_id : ""}">Seasons and news</button>`
      : r.id && r.kind === "movie" && !r.have ? `<button class="btn sm" data-action="track-movie" data-id="${r.id}">Track release</button>` : "";
    const missing = r.missing ? `<div class="small gap">${esc(r.missing)}</div>` : "";
    return `<div class="result${r.pinned ? " pinned" : ""}">${posterEl(r.poster, r.title, "md")}<div class="job-body"><div><b>${esc(r.title)}</b> ${r.year ? `<span class="yr">${r.year}</span>` : ""}</div>
      <div class="meta">${r.kind ? `<span>${r.kind === "movie" ? "Movie" : "Series"}</span>` : ""}${r.documentary ? '<span class="tag acc">Documentary</span>' : ""}</div>
      ${have}${seasons}${missing}<div class="row">${more}</div><div class="show-box" id="show-${r.id}"></div></div></div>`;
  }

  async function showBox(btn) {
    const id = btn.dataset.id;
    const box = $("#show-" + id);
    box.innerHTML = `<div class="muted small">Loading…</div>`;
    try {
      const d = await api("GET", "/api/shows/" + id);
      const card = btn.closest(".result, .have-more");
      const onDisk = new Set($$(".chip.have", card).map((c) => parseInt(c.textContent.slice(1), 10)));
      box.innerHTML = `<div class="small"><span class="tag ${d.status === "Ended" || d.status === "Canceled" ? "" : "ok"}">${esc(showStatus(d.status))}</span>
        ${d.next_air ? ` Next episode ${esc(airDate(d.next_air))}` : ""}</div>
        <div class="chips" style="margin-top:6px">${d.seasons.map((s) => `<span class="chip static ${onDisk.has(s.season) ? "have" : "miss"}" title="${s.episodes} episodes">S${s.season}</span>`).join("")}</div>
        <label class="check small"><input type="checkbox" data-action="watch" data-id="${id}" data-name="${esc(btn.dataset.name)}" data-folder="${esc(btn.dataset.folder)}" data-lib="${esc(btn.dataset.lib)}" data-poster="${esc(d.poster || "")}" ${d.watching ? "checked" : ""}>
        <span>Tell me when a season starts, a finale airs, or the show ends</span></label>`;
      btn.remove();
    } catch (e) { box.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  // ---------- tracker: series and movies ----------
  const onTracker = () => ["tracker", "shows"].includes(state.route);
  // Monitored links is always a tab; when folder watch is off (Settings → Downloads) its page says so and offers Turn on.
  const watchOn = () => !!(state.overview && state.overview.extras && state.overview.extras.watch);
  const trackerTabs = (tab) => `<nav class="tabs" aria-label="Tracker">${[["series", "Series"], ["movies", "Movies"], ["monitored", "Monitored links"]].map(([k, t]) =>
    `<a href="#/tracker?tab=${k}" class="${k === tab ? "on" : ""}">${t}</a>`).join("")}</nav>`;

  async function renderTracker(q) {
    const tab = (q && q.get("tab")) || state.trackerTab;
    state.trackerTab = tab === "watched" ? "monitored" : ["movies", "monitored"].includes(tab) ? tab : "series";
    title("Tracker");
    if (!state.overview) { try { state.overview = await api("GET", "/api/overview"); sideInfo(state.overview); } catch (e) { /* tabs only */ } }
    return state.trackerTab === "movies" ? renderMovies() : state.trackerTab === "monitored" ? renderWatched() : renderShows();
  }

  // ---------- watched folders ----------
  const WATCH_TAG = { active: ["Monitoring", "ok"], stopped: ["Stopped", ""], dead: ["Link gone", "bad"] };
  const everyText = (h) => (h === 24 ? "once a day" : h === 48 ? "every 2 days" : `every ${h} hours`);
  async function renderWatched() {
    try {
      const r = await api("GET", "/api/watches");
      if (!onTracker()) return;
      const intro = r.enabled
        ? `<p class="muted small section">Linkarr opens these MEGA folder links ${everyText(r.every)} and downloads only the new episodes.${r.stop_days ? ` A link with nothing new for ${r.stop_days} days stops by itself.` : ""} Add one with Monitor this link on a show's Details page, or send <span class="mono">/monitor</span> and the link to the bot.</p>`
        : `<div class="card alert info section"><span class="ic">${ICON.info}</span><div class="grow"><h3>Monitored links are off</h3><div class="muted small">Nothing here is checked until you turn it on.</div></div><a class="btn sm primary" href="#/settings?tab=downloads">Turn on</a></div>`;
      page().innerHTML = trackerTabs("monitored") + intro + (r.watches.length
        ? `<div class="list watched">${r.watches.map((w) => {
            const [t, c] = WATCH_TAG[w.status] || [w.status, ""];
            const why = w.status === "stopped" ? (w.stop_reason === "idle" ? "Nothing new lately" : "Stopped by you") : w.status === "dead" ? "Folder removed" : "";
            return `<div class="li">${posterEl(w.poster, w.title, "xs")}<div class="grow">
              <div class="r-title"><b>${esc(w.title)}</b>${w.year ? ` <span class="yr">(${esc(w.year)})</span>` : ""}</div>
              <div class="kv"><span>Last checked</span><b>${w.last_check ? fmtAgo(w.last_check) : "Not yet"}</b></div>
              <div class="kv"><span>Episodes</span><b>${w.episodes}</b></div>
              <div class="kv"><span>Last new</span><b>${w.last_new ? fmtAgo(w.last_new) : "Nothing yet"}</b></div>
              ${why ? `<div class="kv"><span>Why</span><b>${esc(why)}</b></div>` : ""}
              ${w.error && w.status === "active" ? `<div class="small gap">${esc(w.error)}</div>` : ""}
              <div class="row">${w.status === "active" ? `<button class="btn sm primary" data-action="watch-check" data-id="${w.id}" ${r.enabled ? "" : "disabled"}>Check now</button>
                <button class="btn sm" data-action="watch-set" data-id="${w.id}" data-on="0">Stop</button>`
                : w.status === "stopped" ? `<button class="btn sm primary" data-action="watch-set" data-id="${w.id}" data-on="1">Resume</button>` : ""}
                <button class="btn sm ghost danger" data-action="watch-del" data-id="${w.id}">Remove</button></div></div>
              <span class="tag ${c}">${t}</span></div>`;
          }).join("")}</div>`
        : `<div class="empty"><b>No monitored links yet</b>Open a show you've added, then press Monitor this link next to its folder link.</div>`);
    } catch (e) { page().innerHTML = trackerTabs("monitored") + `<div class="err">${esc(e.message)}</div>`; }
  }

  async function renderMovies() {
    try {
      const rows = await api("GET", "/api/movies");
      if (!onTracker()) return;
      page().innerHTML = trackerTabs("movies") + `<p class="muted small section">Add a movie you're waiting for. Linkarr checks once a day and tells you when it's out on Blu-ray, to buy or rent, or on a streaming service. It drops off this list once it's in your library.</p>
        <form class="row section lib-search" id="mv-form"><span class="lib-ico">${ICON.search}</span><input type="search" id="mv-q" placeholder="Find a movie to track" style="flex:1"><button class="btn">Search</button></form>
        <div id="mv-results" class="section"></div>` + (rows.length
        ? `<div class="list movies">${rows.map((m) => `<div class="li">${posterEl(m.poster, m.title, "xs")}<div class="grow">
            <div class="r-title"><b>${esc(m.title)}</b>${m.year ? ` <span class="yr">(${esc(m.year)})</span>` : ""}</div>
            ${m.lines.length ? m.lines.map((x) => `<div class="kv"><span>${esc(x.label)}</span><b class="${x.out ? "is-out" : ""}">${esc(x.value)}</b></div>`).join("")
              : `<div class="muted small">${m.checked ? "No home release dates yet." : "Not checked yet."}</div>`}</div>
            ${m.out ? '<span class="tag ok">Out</span>' : ""}<button class="btn sm ghost" data-action="untrack-movie" data-id="${m.tmdb_id}">Stop</button></div>`).join("")}</div>`
        : `<div class="empty"><b>No movies yet</b>Search above, or use “Track release” on a movie in Library.</div>`);
      $("#mv-form").addEventListener("submit", (e) => { e.preventDefault(); movieSearch($("#mv-q").value); });
    } catch (e) { page().innerHTML = trackerTabs("movies") + `<div class="err">${esc(e.message)}</div>`; }
  }

  async function movieSearch(text) {
    const box = $("#mv-results");
    if (!text.trim()) return;
    box.innerHTML = `<div class="muted small">Searching…</div>`;
    try {
      const hits = (await api("GET", "/api/tmdb/search?kind=movie&q=" + encodeURIComponent(text))).slice(0, 6);
      box.innerHTML = hits.length ? `<div class="list">${hits.map((h) => `<div class="li">${posterEl(h.poster, h.title, "xs")}<div class="grow">
          <div><b>${esc(h.title)}</b> ${h.year ? `<span class="muted">(${h.year})</span>` : ""}</div><div class="muted tiny desc">${esc(h.overview)}</div></div>
          <button class="btn sm primary" data-action="track-movie" data-id="${h.id}">Track</button></div>`).join("")}</div>` : `<div class="muted small">Nothing found.</div>`;
    } catch (e) { box.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  async function renderShows() {
    try {
      const [rows, imp] = await Promise.all([api("GET", "/api/shows"), api("GET", "/api/shows/track-all")]);
      if (!onTracker()) return;
      page().innerHTML = trackerTabs("series") + `<div class="row section" style="align-items:flex-start;gap:12px;flex-wrap:wrap"><p class="muted small" style="margin:0;flex:1 1 280px">Linkarr checks these once a day and tells you when a season starts, a finale airs, or a show ends. Anything it files into a series library is added; switch one off any time.</p>
        <button class="btn primary" data-action="track-all" ${imp.running ? "disabled" : ""}>${ICON.plus}Track all my series</button></div>
        <div id="track-all">${trackAllBox(imp)}</div>` + comingUp(rows) + (rows.length
        ? `<div class="section"><div class="spread"><div class="row" style="gap:10px;align-items:baseline"><h2>Series you track</h2><span class="count num">${rows.length}</span></div></div>` + showFilter(rows) + `<div class="list shows">${rows.filter((s) => !state.gapsOnly || s.missing).map((s) => `<div class="li"><div class="grow"><b>${esc(s.name)}</b>
          <div class="muted small">${esc(showStatus(s.status))}${s.next_air ? " · next episode " + (s.next_ep ? esc(s.next_ep) + ", " : "") + esc(airDate(s.next_air)) : ""}${s.seasons ? ` · ${s.seasons} season${s.seasons === 1 ? "" : "s"}` : ""}</div>
          ${s.missing ? `<div class="small gap">${esc(s.missing)}</div>` : s.checked ? `<div class="small have-all">You have every episode</div>` : ""}${s.monitored ? monMark(s) : ""}</div>
          ${s.missing ? `<a class="btn sm" href="#/library?q=${encodeURIComponent(s.name)}&tmdb=${s.tmdb_id}">Find</a>` : ""}
          <button class="btn sm ghost" data-action="unwatch" data-id="${s.tmdb_id}">Stop</button></div>`).join("")}</div></div>`
        : `<div class="empty"><b>No series yet</b>Press “Track all my series” to add the shows you already have, or turn it on from a search result in Library.</div>`);
      if (imp.running) every(pollTrackAll, 1500);
    } catch (e) { page().innerHTML = trackerTabs("series") + `<div class="err">${esc(e.message)}</div>`; }
  }

  // One way to write a show's dates and status everywhere: "Today", "Sun, Nov 15"; "Airing", not TMDB's "Returning Series".
  const airDate = (iso) => {
    const d = new Date(iso + "T00:00:00"); if (isNaN(d)) return iso;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const n = Math.round((d - today) / 864e5);
    if (n === 0) return "Today";
    if (n === 1) return "Tomorrow";
    if (n === -1) return "Yesterday";
    const opts = { weekday: "short", day: "numeric", month: "short" };
    if (d.getFullYear() !== today.getFullYear()) opts.year = "numeric";
    return d.toLocaleDateString(undefined, opts);
  };
  const SHOW_STATUS = { "Returning Series": "Airing", "In Production": "Coming back", Planned: "Announced", Ended: "Ended", Canceled: "Canceled", Pilot: "Pilot" };
  const s_iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const showStatus = (st) => SHOW_STATUS[st] || st || "Not checked yet";

  // The next two weeks of new episodes for shows you track, each with a small poster.
  function comingUp(rows) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const soon = rows.filter((s) => s.next_air).map((s) => ({ s, d: new Date(s.next_air + "T00:00:00") }))
      .filter((x) => !isNaN(x.d) && x.d >= today && (x.d - today) / 864e5 <= 14).sort((a, b) => a.d - b.d).slice(0, 12);
    if (!soon.length) return "";
    const when = (d) => airDate(s_iso(d)).toUpperCase();
    return `<div class="section"><div class="spread"><div class="row" style="gap:10px;align-items:baseline"><h2>Coming up</h2><span class="count num">next 14 days</span></div></div>
      <div class="coming">${soon.map(({ s, d }) => `<div class="it"><div class="pw">${posterEl(s.poster, s.name, "card")}${s.next_ep ? `<span class="ep">${esc(s.next_ep)}</span>` : ""}</div>
        <div class="when">${esc(when(d))}</div><div class="t">${esc(s.name)}</div>${monMark(s)}</div>`).join("")}</div></div>`;
  }
  // Whether a monitored link already brings this show's new episodes. "Not monitored" only shows when
  // Monitored links is switched on, since it means nothing otherwise.
  function monMark(s) {
    const m = { active: ["on", "Link monitored"], stopped: ["off", "Monitoring stopped"], dead: ["bad", "Link gone"] }[s.monitored];
    if (m) return `<a class="mon ${m[0]}" href="#/tracker?tab=monitored"><i></i>${m[1]}</a>`;
    return watchOn() ? `<span class="mon none"><i></i>Not monitored</span>` : "";
  }

  function showFilter(rows) {
    const gaps = rows.filter((r) => r.missing).length;
    if (!gaps && !state.gapsOnly) return "";
    return `<div class="chips section"><button class="chip ${state.gapsOnly ? "" : "on"}" data-action="gaps" data-v="0">All ${rows.length}</button>
      <button class="chip ${state.gapsOnly ? "on" : ""}" data-action="gaps" data-v="1">Missing episodes ${gaps}</button></div>`;
  }

  function trackAllBox(imp) {
    if (!imp || (!imp.running && !imp.total && !imp.error)) return "";
    if (imp.error) return `<div class="err section">${esc(imp.error)}</div>`;
    if (imp.running) {
      const pct = imp.total ? Math.round((imp.done / imp.total) * 100) : 0;
      return `<div class="card section stack"><div class="small">Matching your shows on TMDB… ${imp.done} of ${imp.total || "?"}</div><div class="bar"><i style="width:${pct}%"></i></div></div>`;
    }
    const miss = imp.unmatched || [];
    state.imp = imp;
    return `<div class="card section stack"><div class="small"><b>Added ${imp.added} series.</b> ${miss.length ? `${miss.length} folder${miss.length === 1 ? "" : "s"} didn't match for sure. Press Find, then Track this on the right show.` : "Every folder matched."}</div>
      ${miss.length ? `<div class="list">${miss.map((m, i) => unmatchedRow(m, i)).join("")}</div>` : ""}</div>`;
  }

  // A show folder Track all couldn't match: search TMDB for it and track the right one by hand.
  function unmatchedRow(m, i) {
    const key = m.library_id + "|" + m.folder, f = state.trackFind[key];
    const hits = f ? trackHits(key, f) : "";
    const inside = m.from_files ? `<div class="muted tiny">The files inside say <b>${esc(m.from_files)}</b></div>` : "";
    return `<div class="li" style="flex-wrap:wrap"><div class="grow" style="min-width:0"><div class="ellipsis">${esc(m.folder)} <span class="muted small">${esc(m.library)}</span></div>${inside}</div>
      ${f ? "" : `<button class="btn sm" data-action="track-find" data-key="${esc(key)}">Find</button>`}
      ${f ? `<div class="find-wrap"><form class="row" data-track-find="${esc(key)}"><input type="search" value="${esc(f.q)}" style="flex:1 1 200px;width:auto" autocomplete="off" aria-label="Show to search for"><button class="btn sm">Search</button></form>
        <div class="find">${hits}</div>
        <label class="check small"><input type="checkbox" data-action="track-rename" data-key="${esc(key)}" ${f.rename ? "checked" : ""}> Also rename the folder to the show's name</label>
        ${f.rename ? `<div class="muted tiny">Plex picks up the new name on its next scan. If Sonarr also manages this show, change its path there too.</div>` : ""}</div>` : ""}</div>`;
  }
  // Results are kept per folder (library id + folder name), never by position in the list: tracking one
  // folder takes it off the list, and a position saved before that would point at the next folder.
  async function trackFind(key, q) {
    const m = unmatchedBy(key);
    if (!m) return;
    state.trackFind[key] = { q, rename: !!(state.trackFind[key] || {}).rename, hits: null, err: "" };
    redrawTrackAll();
    try { state.trackFind[key].hits = await api("GET", "/api/tmdb/search?kind=series&q=" + encodeURIComponent(q)); }
    catch (e) { state.trackFind[key].err = e.message; }
    redrawTrackAll();
  }
  const unmatchedBy = (key) => ((state.imp && state.imp.unmatched) || []).find((m) => m.library_id + "|" + m.folder === key);
  function trackHits(key, f) {
    if (f.err) return `<div class="err">${esc(f.err)}</div>`;
    if (!f.hits) return `<div class="muted small">Searching…</div>`;
    if (!f.hits.length) return `<div class="muted small">Nothing found. Try fewer words.</div>`;
    return f.hits.slice(0, 5).map((h) => `<div class="hit">${posterEl(h.poster, h.title, "xs")}<div class="grow"><b>${esc(h.title)}</b> ${h.year ? `<span class="yr">${h.year}</span>` : ""}
      <div class="muted tiny desc">${esc(h.overview || "")}</div></div>
      <button class="btn sm primary" data-action="track-pick" data-key="${esc(key)}" data-id="${h.id}" data-name="${esc(h.title)}" data-year="${h.year || ""}" data-poster="${esc(h.poster || "")}">Track this</button></div>`).join("");
  }
  const redrawTrackAll = () => { const box = $("#track-all"); if (box && state.imp) morph(box, trackAllBox(state.imp)); };

  async function pollTrackAll() {
    if (!onTracker()) return;
    const imp = await api("GET", "/api/shows/track-all").catch(() => null);
    if (!imp) return;
    if (imp.running) { const box = $("#track-all"); if (box) morph(box, trackAllBox(imp)); return; }
    clearInterval(state.timer);
    renderShows();
  }

  // ---------- history ----------
  async function renderHistory(q) {
    title("History");
    try {
      const rows = state.history = await api("GET", "/api/history");
      page().innerHTML = rows.length ? `<div class="list">${rows.map((h) => `<div class="li" style="align-items:flex-start">${posterEl(h.poster, h.title || h.summary, "xs")}
        <div class="grow"><div class="ellipsis"><b>${esc(h.title || h.summary)}</b></div><div class="muted small">${esc(h.summary)} · ${h.moves.length} file${h.moves.length === 1 ? "" : "s"}${h.recycled.length ? ` · ${h.recycled.length} replaced` : ""} · ${fmtAgo(h.ts)}</div>
        <details class="tiny"><summary class="muted">Files</summary><div class="path">${h.moves.map((m) => esc(m.to || "")).join("<br>")}</div></details>
        ${h.undone_at ? '<span class="tag">Undone</span>' : `<div class="row" style="margin-top:6px">${!h.kind || h.kind === "series" ? `<button class="btn sm" data-action="fixshow" data-id="${h.id}">Fix show</button>` : ""}<button class="btn sm" data-action="refile" data-id="${h.id}">Move to…</button><button class="btn sm ghost" data-action="undo" data-id="${h.id}">Undo</button></div>`}</div></div>
        <div id="refile-${h.id}"></div>`).join("")}</div>`
        : `<div class="empty"><b>Nothing moved yet</b>Every move is listed here and can be undone.</div>`;
      const want = q && q.get && q.get("refile");
      const btn = want && $(`[data-action="refile"][data-id="${CSS.escape(want)}"]`);
      if (btn) { await refileBox(btn); btn.scrollIntoView({ block: "center" }); }
      const fix = q && q.get && q.get("fixshow");
      const fb = fix && $(`[data-action="fixshow"][data-id="${CSS.escape(fix)}"]`);
      if (fb) { await fixShowBox(fb); fb.scrollIntoView({ block: "center" }); }
    } catch (e) { page().innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  // "Fix show": something filed under the wrong show (like "Season 200 - …/Season 20") goes into the right one.
  async function fixShowBox(btn) {
    const id = btn.dataset.id;
    const box = $("#refile-" + id);
    if (box.dataset.mode === "fix" && box.innerHTML) { box.innerHTML = ""; return; }
    box.dataset.mode = "fix";
    const h = state.history.find((x) => String(x.id) === id) || {};
    box.innerHTML = `<div class="card stack refile"><div class="muted small">Now in <span class="mono">${esc(h.where || "")}</span></div><div id="mb-slot-h-${id}"></div></div>`;
    await matchBox($("#mb-slot-h-" + id), "history", id, null, "");
  }

  // "Move to…": re-file something that went to the wrong folder or library.
  async function refileBox(btn) {
    const id = btn.dataset.id;
    const box = $("#refile-" + id);
    if (box.dataset.mode !== "fix" && box.innerHTML) { box.innerHTML = ""; return; }
    box.dataset.mode = "move";
    const h = state.history.find((x) => String(x.id) === id) || {};
    const ov = state.overview || (state.overview = await api("GET", "/api/overview"));
    const kind = h.kind || "movie";
    const now = h.where || "";
    // Something kept aside can go to any library, and anything can be put aside.
    const fromAside = ov.libraries.some((l) => l.aside && now.includes("/" + l.path + "/"));
    const libs = ov.libraries.filter((l) => fromAside || l.aside || l.kind === kind);
    const cur = libs.find((l) => now.includes("/" + l.path + "/")) || libs[0];
    box.innerHTML = `<div class="card stack refile"><div class="muted small">Now in <span class="mono">${esc(now)}</span></div>
      <div class="grid2"><label class="f"><span>Library</span><select id="rf-lib-${id}">${libs.map((l) => `<option value="${l.id}"${cur && l.id === cur.id ? " selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label>
      <label class="f"><span>Folder (pick one or type a new name)</span><input type="text" id="rf-folder-${id}" list="rf-list-${id}" value="${esc(now.split("/").pop())}" autocomplete="off"><datalist id="rf-list-${id}"></datalist></label></div>
      <div class="row"><button class="btn sm primary" data-action="refile-go" data-id="${id}">Move</button><span class="muted small">Subtitles next to the files move too. Undo still works afterwards.</span></div></div>`;
    const fill = async () => {
      const lib = $("#rf-lib-" + id).value;
      try { const fs = await api("GET", `/api/libraries/${lib}/folders`); $("#rf-list-" + id).innerHTML = fs.map((f) => `<option value="${esc(f.name || f)}">`).join(""); } catch (e) { /* typing still works */ }
    };
    $("#rf-lib-" + id).addEventListener("change", fill);
    fill();
  }

  // ---------- settings ----------
  // Eight pages instead of eleven. Each page is sections with what it's for on the left and the fields on the
  // right, and one Save at the bottom that saves everything on the page, keys and tokens included.
  const TABS = [["check", "Setup check"], ["libraries", "Libraries"], ["accounts", "Accounts"], ["servers", "Media servers"], ["telegram", "Telegram"],
    ["downloads", "Downloads"], ["naming", "Naming"], ["system", "System"]];
  const OLD_TABS = { mega: "accounts", connections: "accounts", behaviour: "downloads", extras: "downloads", look: "system", tools: "system", logs: "system", account: "system" };
  const THEMES = [["dark", "Dark", ["#0d0d0c", "#f2a93b"]], ["light", "Light", ["#f1f0eb", "#b23a0a"]], ["auto", "Match device", ["#0d0d0c", "#f1f0eb"]]];
  const settingsTabs = (tab) => `<nav class="tabs has-select" aria-label="Settings">${TABS.map(([k, t]) => `<a href="#/settings?tab=${k}" class="${k === tab ? "on" : ""}">${t}</a>`).join("")}</nav>
    <select class="tab-select" aria-label="Settings page" data-tab-select>${TABS.map(([k, t]) => `<option value="${k}"${k === tab ? " selected" : ""}>${t}</option>`).join("")}</select>`;
  const setSec = (title, about, fields, tag) => `<section class="set"><div class="about"><h2>${title}</h2>${about ? `<p>${about}</p>` : ""}${tag || ""}</div><div class="fields">${fields}</div></section>`;
  const saveBar = () => `<div class="savebar" id="savebar"><button class="btn primary" data-action="save-all">Save changes</button><span class="note" id="save-note">Nothing changed yet.</span></div>`;

  // Download site logo: a small square picture shown in place of the icon letters.
  function siteLogoRow() {
    const site = (state.overview && state.overview.site) || null;
    const now = site && site.logo ? `<img class="site-logo lg" src="${esc(site.logo)}" alt="Current logo">` : `<span class="badge-ico lg" aria-hidden="true">${esc(site ? site.badge : "?")}</span>`;
    return `<div class="logo-row"><div class="logo-prev">${now}</div><div class="grow"><div class="lbl">Logo</div>
      <div class="muted small">A small square picture (PNG, JPEG, WebP, GIF or ICO, up to 512 KB). It replaces the icon letters.</div>
      <div class="row" style="gap:8px;margin-top:8px"><label class="btn sm file-btn">${site && site.logo ? "Change logo" : "Upload a logo"}<input type="file" id="site-logo" class="vh" accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon"></label>
      ${site && site.logo ? `<button class="btn sm" data-action="site-logo-remove">Remove</button>` : ""}</div></div></div>`;
  }
  const redrawLogo = () => { const row = $(".logo-row"); if (row) row.outerHTML = siteLogoRow(); };
  async function siteLogoUpload(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    const fd = new FormData(); fd.append("file", f);
    try {
      await api("POST", "/api/site-logo", fd, true);
      state.overview = await api("GET", "/api/overview"); sideInfo(state.overview);
      toast("Logo saved."); redrawLogo();
    } catch (e) { toast(e.message); input.value = ""; }
  }
  document.addEventListener("change", (e) => { if (e.target.id === "site-logo") siteLogoUpload(e.target); });

  async function renderSettings(q) {
    title("Settings");
    let tab = q.get("tab") || "check";
    tab = OLD_TABS[tab] || tab;
    if (tab === "check") return renderCheck();
    try { state.settings = await api("GET", "/api/settings"); } catch (e) { page().innerHTML = `<div class="err">${esc(e.message)}</div>`; return; }
    if (!state.overview) { try { state.overview = await api("GET", "/api/overview"); } catch (e) { /* the logo preview only */ } }
    const s = state.settings;
    const p = s.prefs;
    let html = settingsTabs(tab);
    const field = (k, label, type, extra) => `<label class="f"><span>${label}</span><input type="${type || "text"}" data-pref="${k}" value="${esc(Array.isArray(p[k]) ? p[k].join(", ") : p[k])}" ${extra || ""}></label>`;
    const box = (k, label, hint) => `<label class="check"><input type="checkbox" data-pref="${k}" ${p[k] ? "checked" : ""}><span>${label}${hint ? `<span class="hint">${hint}</span>` : ""}</span></label>`;
    const sel = (k, opts) => `<select data-pref="${k}">${opts.map(([v, t]) => `<option value="${v}"${String(p[k]) === String(v) ? " selected" : ""}>${t}</option>`).join("")}</select>`;
    const isSet = (n) => (s.secrets[n] ? '<span class="tag ok">Saved</span>' : '<span class="tag">Not set</span>');
    const secret = (n, label) => `<div class="row"><label class="f grow"><span>${label}</span><input type="password" data-secret="${n}" placeholder="${s.secrets[n] ? "Saved. Paste a new one to change it." : ""}" autocomplete="off"></label>
      ${s.secrets[n] ? `<button class="btn sm ghost danger" data-action="clear-secret" data-name="${n}" style="align-self:flex-end">Remove</button>` : ""}</div>`;
    let bar = true;

    if (tab === "libraries") {
      bar = false;
      html += `<p class="muted small">Folders are inside the media folder mapped into the container (<span class="mono">${esc(s.media_dir)}</span>). Mark a library as Docs and TMDB's Documentary genre picks it by itself.</p>
        <div class="lib-row head"><span>Name</span><span>Type</span><span>Folder</span><span>Plex library</span><span></span></div>
        ${s.libraries.map((l, i) => libRow(l, i, s.libraries.length)).join("")}
        <div class="section-head" style="margin-top:20px"><h2>Add a library</h2></div>${libRow({ id: "", name: "", kind: "movie", path: "", documentary: 0, plex_section: "" }, -1, 0)}
        <div class="row" style="margin-top:12px"><button class="btn sm" data-action="plex-sections">Load Plex libraries</button><span class="muted small" id="plex-list"></span></div>`;
    } else if (tab === "accounts") {
      const q2 = s.quota;
      html += setSec("MEGA", "Downloads use your account, so your transfer allowance applies. Your password goes straight to MEGA's own tool and isn't saved by Linkarr.",
        s.mega.email ? `<div class="spread"><div><div class="label ok">Signed in</div><div>${esc(s.mega.email)}</div></div><button class="btn sm" data-action="mega-logout">Sign out</button></div>
          ${q2 && q2.max ? `<div class="quota big"><div class="spread small"><span>Transfers</span><span class="num">${fmtBytes(q2.used)} of ${fmtBytes(q2.max)} used</span></div>
            <div class="bar${q2.used / q2.max >= 0.9 ? " low" : ""}"><i style="width:${Math.min(100, Math.round((100 * q2.used) / q2.max))}%"></i></div></div>` : ""}
          ${box("quota_guard", "Hold a download that would go over what's left", "It waits and starts by itself once there's room again, instead of stopping halfway.")}
          <div class="row"><button class="btn sm" data-action="quota">Check the allowance now</button></div>`
        : `${s.mega.installed ? "" : `<div class="err">MEGAcmd isn't installed in this container. Use the official Linkarr image.</div>`}
          <form class="stack" id="mega-form"><div class="grid2"><label class="f"><span>Email</span><input type="text" name="email" autocomplete="off" required></label>
          <label class="f"><span>Password</span><input type="password" name="password" autocomplete="off" required></label></div>
          <label class="f"><span>Two-factor code, if you use it</span><input type="text" name="code" inputmode="numeric" autocomplete="one-time-code"></label>
          <div class="row"><button class="btn primary">Sign in to MEGA</button></div></form>`);
      html += setSec("TMDB", "Finds the right title, year and poster. Get a free key at themoviedb.org, Settings, API. The API key or the read access token both work.",
        secret("tmdb_key", "TMDB key"), isSet("tmdb_key"));
      html += setSec("Download site", "The site you get links from. It shows in the menu and the phone's bottom bar and opens in a new tab.",
        `<div class="grid3">${field("site_name", "Name", "text", 'placeholder="My site" maxlength="40"')}${field("site_url", "Address", "url", 'placeholder="https://…"')}${field("site_badge", "Icon letters", "text", 'placeholder="MS" maxlength="3"')}</div>
        <div class="muted small">Leave the icon letters empty to use the capitals in the name.</div>
        ${siteLogoRow()}`);
      html += setSec("Send to Linkarr", "Press it on a page with MEGA links to send them here in one tap. Linkarr shows the links it found and you pick which to add.", sendToLinkarr(p));
    } else if (tab === "servers") {
      html += setSec("Plex", "Plex scans the right library when something lands, and Linkarr checks it showed up.",
        `${field("plex_url", "Plex address", "url", 'placeholder="http://192.168.0.2:32400"')}${secret("plex_token", "Plex token")}
        ${box("plex_partial", "Scan only the folder that changed", "So new things show up sooner. Falls back to the whole library when Linkarr can't work out Plex's folder.")}`, isSet("plex_token"));
      html += setSec("Jellyfin", "Jellyfin scans its libraries when something lands. Make an API key in Jellyfin: Dashboard, API Keys.",
        `${field("jellyfin_url", "Jellyfin address", "url", 'placeholder="http://192.168.0.2:8096"')}${secret("jellyfin_key", "API key")}
        <div class="row"><button class="btn sm" data-action="server-test" data-kind="jellyfin">Test</button></div>`, isSet("jellyfin_key"));
      html += setSec("Emby", "Emby scans its libraries when something lands. Make an API key in Emby: Settings, Advanced, API Keys.",
        `${field("emby_url", "Emby address", "url", 'placeholder="http://192.168.0.2:8096"')}${secret("emby_key", "API key")}
        <div class="row"><button class="btn sm" data-action="server-test" data-kind="emby">Test</button></div>`, isSet("emby_key"));
    } else if (tab === "telegram") {
      html += setSec("Bot", "Send links to your bot, answer questions with buttons, get told when things land. Make a bot with @BotFather, paste its token, then send /start to it to see your chat id.",
        `${secret("telegram_token", "Bot token")}${field("telegram_chats", "Allowed chat ids, comma separated")}
        <div class="row"><button class="btn sm" data-action="tg-test">Send a test message</button></div>`, isSet("telegram_token"));
      if (s.gateway) html += setSec("Cerberus", `Everything the bot sends also goes to the Linkarr channel of a Cerberus gateway, and messages typed there are answered there, buttons included. In Cerberus, set the Linkarr channel's webhook to <code>${esc(location.origin)}/api/gateway/message</code> with the same webhook secret.`,
        `${field("gateway_url", "Gateway address", "url", 'placeholder="http://192.168.0.2:9065"')}${secret("gateway_token", "Bot token (from the gateway)")}${secret("gateway_secret", "Webhook secret")}`, isSet("gateway_token"));
      html += setSec("Messages", "",
        `${box("notify_done", "Tell me when something lands")}${box("notify_series", "Show news", "New season dates, finales, ended or canceled.")}
        ${box("notify_movies", "Movie Tracker news", "Blu-ray, digital and streaming dates.")}
        ${box("morning_summary", "Morning summary", "One message with what came in overnight. Nothing is sent after a quiet night.")}
        <div class="grid3">${field("morning_time", "Send at", "time")}</div>
        ${box("roundup_enabled", "Weekly roundup", "What was added, which shows have new episodes in the next two weeks, and your MEGA allowance. Sent at 10:00.")}
        <div class="grid3"><label class="f"><span>On</span>${sel("roundup_day", [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]])}</label></div>
        <div class="row"><button class="btn sm ghost" data-action="morning">Send the summary now</button><button class="btn sm ghost" data-action="roundup">Send the roundup now</button></div>`);
      html += setSec("Clear the chat", "Off unless you turn it on.",
        `${box("chat_clear", "Clear the chat every night", "Each day starts with an empty chat. Pinned messages stay. Telegram only lets a bot delete messages from the last 48 hours, and in a group the bot must be an admin.")}
        <div class="grid3">${field("chat_clear_time", "Clear at", "time")}</div>
        ${box("chat_clear_keep_open", "Keep cards that still need an answer", "Captcha links, drafts and questions stay until you answer them.")}
        <div class="row"><button class="btn sm ghost" data-action="tg-clear">Clear the chat now</button></div>`);
    } else if (tab === "downloads") {
      html += setSec("Starting", "",
        `${box("auto_start", "Start new links by themselves when Linkarr is sure", "Sure means TMDB found the same name and year, there's only one title by that name, it has a library, and there's nothing to ask.")}
        <div class="grid3">${field("max_parallel", "Downloads at once", "number", 'min="1" max="4"')}${field("night_start", "“Tonight” starts at", "time")}</div>`);
      html += setSec("Archive passwords", "Tried in order on a locked zip or rar when the job has no password of its own. One per line. <code>{year}</code> becomes the title's year and <code>{title}</code> its name, so <code>{year}</code> on Dune (2021) tries 2021.",
        `<label class="f"><span>Saved passwords</span><textarea data-pref="archive_passwords" rows="5" spellcheck="false" placeholder="{year}&#10;www.example.org&#10;{title}{year}">${esc((p.archive_passwords || []).join("\n"))}</textarea></label>
        <div class="muted small">Stored on your server like the rest of the settings. The job page still takes a password for one download.</div>`);
      html += setSec("After download", "",
        `${box("unpack", "Unpack zip, rar and 7z files")}${box("clean_junk", "Delete junk", "Samples, .nfo, .txt, .url, screenshots and similar.")}${box("check_video", "Check that videos play before moving them")}
        <div class="grid3">${field("recycle_days", "Keep replaced files for (days)", "number", 'min="1" max="90"')}</div>`);
      html += setSec("Episodes and copies", "",
        `${box("gap_check", "Missing episode check", "After a show is filed, say which episodes are missing between the ones you have.")}
        ${box("dup_guard", "Duplicate guard", "Skip episodes and movies already in the library, even from a different link.")}
        ${box("auto_upgrade", "Quality upgrade", "When a link is a higher resolution than the copy you have, swap it in without asking. The old copy goes to the recycle folder.")}`);
      html += setSec("Captcha links", "Some links are protector pages that only show the MEGA link after a person solves a captcha. Linkarr never tries to get past one. It holds the link, sends it to you, and carries on once you paste back the MEGA link.",
        `${box("captcha_enabled", "Hold captcha links for me")}${field("captcha_hosts", "Captcha sites, comma separated", "text", 'placeholder="links.example.org"')}
        <div class="muted small">None are built in. Add the address of the protector page your site uses.</div>`);
      html += setSec("Download window", "So big downloads don't slow the internet during the day.",
        `${box("window_enabled", "Big downloads wait for the window", "A download that already started keeps going.")}
        <div class="grid3">${field("window_start", "Opens", "time")}${field("window_end", "Closes", "time")}${field("window_min_gb", "Big means at least (GB, 0 = all)", "number", 'min="0" max="500"')}</div>`);
      html += setSec("Monitored links", "For a MEGA folder link the uploader keeps adding to. Linkarr checks it and downloads only the new episodes.",
        `${box("watch_enabled", "Monitor show links for new episodes")}
        <div class="grid2"><label class="f"><span>Check each link</span>${sel("watch_every", [[6, "Every 6 hours"], [12, "Every 12 hours"], [24, "Once a day"], [48, "Every 2 days"]])}</label>
        ${field("watch_stop_days", "Stop after this many quiet days (0 = never)", "number", 'min="0" max="365"')}</div>`);
      html += setSec("Inbox folder", "Drop finished downloads from anywhere into this folder inside the media folder, and Linkarr names and files them like a link.",
        `${box("inbox_enabled", "Watch the Inbox folder")}<div class="grid2">${field("inbox_dir", "Inbox folder")}${field("work_dir", "Work folder (downloads in progress)")}</div>
        ${box("inbox_auto_start", "Start Inbox items without asking", "Only when Linkarr is sure. Otherwise it still asks.")}`);
      html += setSec("SABnzbd folder", "Finished Usenet downloads are named and filed like a link. Linkarr waits until SABnzbd is done: it skips the _UNPACK_ and _FAILED_ folders and anything written to in the last two minutes.",
        `${box("sab_enabled", "Watch SABnzbd's completed folder")}
        <div class="grid2">${field("sab_dir", "Completed folder, as Linkarr sees it", "text", 'placeholder="/downloads/complete" spellcheck="false"')}${field("sab_categories", "Only these category folders (optional)", "text", 'placeholder="linkarr" spellcheck="false"')}</div>
        ${box("sab_auto_start", "Start SABnzbd items without asking", "Only when Linkarr is sure. Otherwise it still asks.")}
        <div class="muted small">The folder has to be mapped into the Linkarr container, read/write (add a path in the container settings). If Sonarr or Radarr also take from SABnzbd, give Linkarr a category of its own, so the two don't grab the same download. Linkarr moves items out, and Cancel on one deletes it, same as the Inbox.</div>`);
      html += setSec("Subtitles", "After filing, save a subtitle next to the video from OpenSubtitles.com, unless one is there. Free API key at opensubtitles.com, your profile, API consumers.",
        `${box("subs_enabled", "Fetch subtitles after filing")}<div class="grid2">${field("subs_languages", "Languages, up to 3 (en, it)")}${field("opensubtitles_user", "OpenSubtitles username (optional)")}</div>
        ${secret("opensubtitles_key", "API key")}${secret("opensubtitles_password", "OpenSubtitles password (optional)")}
        <div class="row"><button class="btn sm" data-action="subs-test">Test</button></div>`, isSet("opensubtitles_key"));
    } else if (tab === "naming") {
      html += setSec("Patterns", "Use {title}, {year}, {show}, {season} and {episode}. Add :00 for two digits, like {season:00}.",
        `<div class="grid2">${field("movie_pattern", "Movie folder")}${field("show_pattern", "Show folder")}${field("season_pattern", "Season folder")}${field("episode_pattern", "Episode file")}</div>
        ${box("rename_episodes", "Rename episode files", "Off keeps the original file names inside the season folder.")}
        <div class="muted small">Example: <span class="mono">Dune Part Two (2024)/Dune Part Two (2024).mkv</span> and <span class="mono">Severance (2022)/Season 2/Severance - S02E01.mkv</span></div>`);
      const rem = await api("GET", "/api/remembered-shows").catch(() => []);
      html += setSec("Remembered shows", "Set with Match to show or Fix show. New links named like this go to that show by themselves.",
        rem.length ? `<div class="list">${rem.map((r) => `<div class="li"><div class="grow"><div><b>${esc(r.folder || r.title)}</b></div>
          <div class="muted small">${esc(r.label)} · ${esc(r.library)}</div></div><button class="btn sm ghost" data-action="forget-show" data-key="${esc(r.key)}">Forget</button></div>`).join("")}</div>` : `<div class="muted small">None yet.</div>`);
    } else if (tab === "system") {
      html += setSec("Look", "", `<div class="themes">${THEMES.map(([k, t, c]) => `<button class="theme ${p.theme === k ? "on" : ""}" data-action="theme" data-theme="${k}"><span class="sw">${c.map((x) => `<i style="background:${x}"></i>`).join("")}</span>${t}</button>`).join("")}</div>`);
      html += setSec("Password", "Forgot it? Run <code>docker exec linkarr python -m linkarr reset-password</code> on the server and make the account again.",
        `<form class="stack" id="pw-form"><div class="grid2"><label class="f"><span>Current password</span><input type="password" name="current" autocomplete="current-password" required></label>
        <label class="f"><span>New password, 10 or more characters</span><input type="password" name="password" minlength="10" autocomplete="new-password" required></label></div>
        <div class="row"><button class="btn">Change password</button><div class="grow"></div><button type="button" class="btn ghost" data-action="logout">Sign out of Linkarr</button></div></form>`);
      html += setSec("Backup", "Settings, libraries, tracked shows and history. Linkarr also keeps a daily copy of its database in the data folder.",
        `<div class="row"><a class="btn" href="/api/backup" download>Download backup</a><a class="btn ghost" href="/api/backup?secrets=1" download>Include keys, tokens and saved passwords</a></div>
        <form class="row" id="restore-form"><input type="file" name="file" accept="application/json" required style="flex:1 1 220px"><button class="btn">Restore</button></form>`);
      html += setSec("Decoder", "Paste a Base64 code to see what's inside. Linkarr decodes it up to 4 times, stopping as soon as a MEGA link appears. The box at the top does this too.",
        `<textarea id="dec-in" rows="4" placeholder="aHR0cHM6Ly9tZWdhLm56L..." spellcheck="false"></textarea>
        <div class="row"><button class="btn sm" data-action="decode">Decode</button></div><div id="dec-out"></div>`);
      html += setSec("Logs", "MEGA link keys and tokens are hidden, so it's safe to paste these when asking for help.",
        `<div class="row"><button class="btn sm" data-action="reload-logs">Show the log</button><button class="btn sm ghost" data-action="copy-logs">Copy</button></div><div id="log-slot"></div>`);
      bar = false;
    }
    if (bar) html += saveBar();
    page().innerHTML = html;
    const mf = $("#mega-form");
    if (mf) mf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const b = $("button", mf); b.disabled = true; b.textContent = "Signing in…";
      try { const r = await api("POST", "/api/mega/login", Object.fromEntries(new FormData(mf))); toast("Signed in as " + r.email); renderSettings(q); }
      catch (err) { toast(err.message); b.disabled = false; b.textContent = "Sign in to MEGA"; }
    });
    const pf = $("#pw-form");
    if (pf) pf.addEventListener("submit", async (e) => {
      e.preventDefault();
      try { await api("POST", "/api/auth/password", Object.fromEntries(new FormData(pf))); pf.reset(); toast("Password changed. Sign in again on your other devices."); }
      catch (err) { toast(err.message); }
    });
    const rf = $("#restore-form");
    if (rf) rf.addEventListener("submit", async (e) => {
      e.preventDefault();
      try { const r = await api("POST", "/api/restore", new FormData(rf), true); toast(`Restored. ${r.libraries_added} libraries added.`); }
      catch (err) { toast(err.message); }
    });
  }

  // Send to Linkarr: a bookmark that sends the links on the page you're on (and the text you selected,
  // or the page's text) to Linkarr's picker. It runs on the forum page, opens Linkarr in a new tab, and adds
  // nothing by itself. On Android the installed app is in the Share menu instead.
  function sendToLinkarr(p) {
    const hosts = (p.captcha_hosts || "").split(/[\s,]+/).filter(Boolean).map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = ["mega\\.nz", "mega\\.co\\.nz", ...hosts].join("|");
    // With text selected, only the links inside the selection go (a Reddit page also has links in its comments).
    const code = "javascript:(function(){var r=new RegExp(" + JSON.stringify(re) + ",'i'),s=getSelection(),a=document.links;"
      + "if(s.rangeCount&&!s.isCollapsed){var d=document.createElement('div');for(var i=0;i<s.rangeCount;i++)d.appendChild(s.getRangeAt(i).cloneContents());a=d.querySelectorAll('a[href]')}"
      + "var l=[].map.call(a,function(x){return x.href}).filter(function(h){return r.test(h)}).slice(0,60),"
      + "t=String(s)||document.body.innerText;window.open(" + JSON.stringify(location.origin + "/share?text=")
      + "+encodeURIComponent((l.join('\\n')+'\\n'+t).slice(0,6000)),'_blank','noopener')})()";
    state.bookmarklet = code;
    return `<div class="row"><a class="bookmarklet" href="${esc(code)}" draggable="true">${ICON.link}Send to Linkarr</a>
      <button class="btn sm ghost" data-action="copy-bookmarklet">Copy the code</button></div>
      <ol class="cap-steps small"><li>Computer: drag the button to your bookmarks bar.</li><li>Like the post on the forum so the links show, select the post if you want, then click the bookmark.</li>
      <li>Android: install Linkarr from the browser menu, then use Share, Linkarr on any page.</li><li>iPhone: add any bookmark, edit it, and paste the copied code as its address.</li></ol>
      <div class="muted small">It only sends what's on the page to your own Linkarr. Linkarr never opens or signs in to the forum.</div>`;
  }

  function libRow(l, i, n) {
    const id = l.id;
    if (l.aside) {
      // Keep aside: downloads land as-is, no type, no Plex section, no documentary switch.
      return `<div class="lib-row" data-lib-row="${id}">
      <input type="text" data-k="name" value="${esc(l.name)}" placeholder="Keep aside">
      <span class="small muted" title="Downloads land as-is: no renaming, no TMDB, no Plex">As-is</span><input type="hidden" data-k="kind" value="movie">
      <input type="text" data-k="path" value="${esc(l.path)}" placeholder="_Linkarr Hold">
      <span class="small muted">Not in Plex</span><input type="hidden" data-k="plex_section" value="">
      <div class="row" style="flex-wrap:nowrap"><button class="btn sm" data-action="save-lib" data-id="${id}">Save</button>
        <button class="btn sm ghost" data-action="move-lib" data-id="${id}" data-dir="-1" ${i === 0 ? "disabled" : ""} aria-label="Up">↑</button>
        <button class="btn sm ghost" data-action="move-lib" data-id="${id}" data-dir="1" ${i === n - 1 ? "disabled" : ""} aria-label="Down">↓</button></div></div>`;
    }
    return `<div class="lib-row" data-lib-row="${id}">
      <input type="text" data-k="name" value="${esc(l.name)}" placeholder="Movies">
      <select data-k="kind"><option value="movie"${l.kind === "movie" ? " selected" : ""}>Movies</option><option value="series"${l.kind === "series" ? " selected" : ""}>Shows</option></select>
      <input type="text" data-k="path" value="${esc(l.path)}" placeholder="Movies">
      <input type="text" data-k="plex_section" value="${esc(l.plex_section)}" placeholder="Section id" list="plex-sections">
      <div class="row" style="flex-wrap:nowrap"><label class="check small" title="Documentary library"><input type="checkbox" data-k="documentary" ${l.documentary ? "checked" : ""}><span>Docs</span></label>
      ${id ? `<button class="btn sm" data-action="save-lib" data-id="${id}">Save</button>
        <button class="btn sm ghost" data-action="move-lib" data-id="${id}" data-dir="-1" ${i === 0 ? "disabled" : ""} aria-label="Up">↑</button>
        <button class="btn sm ghost" data-action="move-lib" data-id="${id}" data-dir="1" ${i === n - 1 ? "disabled" : ""} aria-label="Down">↓</button>
        <button class="btn sm ghost danger" data-action="del-lib" data-id="${id}" aria-label="Remove">✕</button>`
        : `<button class="btn sm primary" data-action="save-lib" data-id="">Add</button>`}</div></div>`;
  }

  // Saves everything on the Settings page: the settings, and any key or token typed in. Empty key boxes leave the saved key alone.
  async function saveAll() {
    const prefs = readPrefs();
    if (Object.keys(prefs).length) state.settings.prefs = await api("PUT", "/api/settings", prefs);
    const secrets = {};
    $$("[data-secret]").forEach((i) => { if (i.value.trim()) secrets[i.dataset.secret] = i.value.trim(); });
    if (Object.keys(secrets).length) await api("PUT", "/api/secrets", secrets);
    // Other pages read switches like folder watch from the overview, so fetch it again rather than keep the old copy.
    try { state.overview = await api("GET", "/api/overview"); sideInfo(state.overview); } catch (e) { /* refreshed on the next page */ }
  }

  function readPrefs() {
    const out = {};
    $$("[data-pref]").forEach((el) => { out[el.dataset.pref] = el.type === "checkbox" ? el.checked : el.value; });
    return out;
  }

  // ---------- setup check and logs ----------
  async function renderCheck() {
    title("Settings");
    $("#top-extra").innerHTML = `<button class="btn sm" data-action="recheck">Check again</button>`;
    page().innerHTML = settingsTabs("check") + `<div class="muted">Checking…</div>`;
    try {
      const r = await api("GET", "/api/check");
      page().innerHTML = settingsTabs("check") + `<div class="card section">${r.ok ? "<b>Everything looks good.</b>" : "<b>Some things need a look.</b>"}</div>
        <div class="card list checks">${r.items.map((i) => `<div class="li ${i.ok ? "ok" : "no"}"><span class="st">${i.ok ? "✓" : "!"}</span><div class="grow"><b>${esc(i.name)}</b>
        <div class="muted small">${esc(i.detail)}</div>${i.fix ? `<div class="small">${esc(i.fix)}</div>` : ""}</div>${!i.ok && fixTab(i.name) ? `<a class="btn sm" href="#/settings?tab=${fixTab(i.name)}">Fix</a>` : ""}</div>`).join("")}</div>`;
    } catch (e) { page().innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  // Which Settings page fixes a failed check.
  const fixTab = (name) => (/^Librar/.test(name) ? "libraries" : /^MEGA|TMDB/.test(name) ? "accounts" : /Plex|Jellyfin|Emby/.test(name) ? "servers"
    : /Telegram/.test(name) ? "telegram" : /Subtitles|OpenSubtitles/.test(name) ? "downloads" : "");

  async function renderLogs() {
    const slot = $("#log-slot");
    if (!slot) return;
    try {
      const r = await api("GET", "/api/logs");
      slot.innerHTML = `<div class="logs" id="log-box" style="margin-top:10px">${esc(r.lines.join("\n")) || "Nothing logged yet."}</div>`;
      const b = $("#log-box"); b.scrollTop = b.scrollHeight;
    } catch (e) { slot.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  // ---------- actions ----------
  async function act(el) {
    const d = el.dataset;
    const job = d.job ? parseInt(d.job, 10) : null;
    const after = () => (state.route.startsWith("job/") ? renderJob(parseInt(state.route.slice(4), 10)) : state.route === "" ? refreshActivity() : route());
    switch (d.action) {
      case "toggle-recent": {
        if (state.openRecent.has(job)) state.openRecent.delete(job); else state.openRecent.add(job);
        return refreshActivity();
      }
      case "copy-path": {
        try { await navigator.clipboard.writeText(d.path); toast("Copied."); } catch (e) { toast(d.path); }
        return;
      }
      case "set-lib": await api("PATCH", `/api/jobs/${job}`, { library_id: parseInt(d.lib, 10) }); return after();
      case "start": await api("POST", `/api/jobs/${job}/start`, { when: "now" }); toast("Started."); return after();
      case "tonight": await api("POST", `/api/jobs/${job}/start`, { when: "tonight" }); toast("It'll start tonight."); return after();
      case "cancel": if (!confirm("Cancel this download? Anything half-downloaded is deleted.")) return; await api("POST", `/api/jobs/${job}/cancel`); return after();
      case "delete-job": await api("DELETE", `/api/jobs/${job}`); location.hash = "#/"; return;
      case "remove-job": await api("DELETE", `/api/jobs/${job}`); toast("Removed."); if (state.route === "") return refreshActivity(); location.hash = "#/"; return;
      case "save-all": await saveAll(); toast("Saved."); return route();
      case "clear-secret": if (!confirm("Remove this key? Linkarr stops using it.")) return; await api("PUT", "/api/secrets", { [d.name]: "" }); toast("Removed."); return route();
      case "server-test": { await saveAll(); const r = await api("POST", `/api/mediaserver/${d.kind}/test`); toast(`Connected to ${r.name || d.kind}${r.version ? " " + r.version : ""}.`); return route(); }
      case "copy-bookmarklet": try { await navigator.clipboard.writeText(state.bookmarklet); toast("Copied. Paste it as a bookmark's address."); } catch (e) { toast("Couldn't copy. Drag the button to your bookmarks instead."); } return;
      case "match": await api("POST", `/api/jobs/${job}/match`, { choice: d.choice }); return after();
      case "conflict": await api("PATCH", `/api/jobs/${job}`, { conflict_choice: d.choice }); if (d.choice === "skip") await api("POST", `/api/jobs/${job}/cancel`); return after();
      case "fix": { const r = await api("POST", `/api/links/${d.link}/retry`); toast(r && r.mode === "unpack" ? "Unpacking it again. No new download needed." : "Downloading it again from scratch."); return after(); }
      case "skip-link": await api("POST", `/api/links/${d.link}/skip`); toast("Skipped."); return after();
      case "dismiss": await api("POST", `/api/alerts/${d.alert}/dismiss`); return after();
      case "save-job": {
        const body = { title: $("#j-title").value, year: parseInt($("#j-year").value, 10) || null, kind: $("#j-kind").value, folder_name: $("#j-folder").value };
        const w = $("#j-wait"); if (w) body.wait_all = w.checked ? 1 : 0;
        const pw = $("#j-pass").value; if (pw) body.archive_password = pw;
        const saved = await api("PATCH", `/api/jobs/${job}`, body);
        if (d.start && saved.status === "draft") {
          if (!saved.library_id) { toast("Saved. Pick a library, then it can start."); return after(); }
          await api("POST", `/api/jobs/${job}/start`, { when: "now" });
          state.openDetails.delete(job);
          toast("Saved. Downloading now.");
        } else {
          state.openDetails.delete(job);
          toast("Saved.");
        }
        return after();
      }
      case "show-details": state.openDetails.add(job); return after();
      case "hide-details": state.openDetails.delete(job); return after();
      case "use-tmdb": { const u = await api("PATCH", `/api/jobs/${job}`, { tmdb_id: parseInt(d.id, 10), kind: d.kind }); delete state.find[job]; toast(`Renamed to ${u.title}${u.year ? " (" + u.year + ")" : ""}.`); return after(); }
      case "save-files": {
        const sel = $$(`.files[data-link="${d.link}"] input:checked`).map((i) => i.value);
        await api("POST", `/api/links/${d.link}/files`, { selected: sel }); toast("Saved."); return;
      }
      case "show": return showBox(el);
      case "lib-open": return libOpen(d.k);
      case "site-logo-remove": await api("DELETE", "/api/site-logo"); state.overview = await api("GET", "/api/overview"); sideInfo(state.overview); toast("Logo removed."); return redrawLogo();
      case "lib-chip": state.libSel = d.id || ""; state.libOpen = null; history.replaceState(null, "", "#/library" + (d.id ? "?lib=" + d.id : "")); return drawLibList();
      case "lib-tmdb": { const q = d.q || $("#lib-q").value; return libSearch(q, ""); }
      case "start-all": {
        const r = await api("POST", "/api/jobs/start-all", { when: d.when });
        toast(`${d.when === "tonight" ? "Scheduled" : "Started"} ${r.started}.${r.skipped ? ` ${r.skipped} still need a library.` : ""}`);
        return after();
      }
      case "decode": return runDecoder();
      case "add-decoded": return addLinks(d.url);
      case "hold-captcha": return holdCaptcha([d.url]);
      case "drop-captcha": {
        if (!confirm("Drop this captcha link? Nothing was downloaded from it.")) return;
        await api("DELETE", `/api/jobs/${job}`); toast("Dropped.");
        if (state.route === "") return refreshActivity();
        location.hash = "#/"; return;
      }
      case "copy": {
        const t = $("#dec-" + d.i).textContent;
        try { await navigator.clipboard.writeText(t); toast("Copied."); } catch (e) { toast("Couldn't copy. Select it and copy."); }
        return;
      }
      case "watch": await api("POST", `/api/shows/${d.id}/watch`, { watching: el.checked, name: d.name, folder: d.folder, library_id: d.lib ? parseInt(d.lib, 10) : null, poster: d.poster || "" }); toast(el.checked ? "You'll get news about this show." : "Stopped."); return;
      case "gaps": state.gapsOnly = d.v === "1"; return renderShows();
      case "track-movie": {
        const m = await api("POST", "/api/movies", { tmdb_id: parseInt(d.id, 10) });
        toast(`Tracking ${m.title}.`);
        return onTracker() ? renderMovies() : (el.outerHTML = '<span class="tag ok">Tracking</span>');
      }
      case "untrack-movie": await api("DELETE", `/api/movies/${d.id}`); return renderMovies();
      case "watch-add": { const w = await api("POST", "/api/watches", { link_id: parseInt(d.link, 10) }); toast(`Monitoring ${w.title} for new episodes.`); return after(); }
      case "watch-check": {
        const r = await api("POST", `/api/watches/${d.id}/check`);
        toast(r.watch.status === "dead" ? "That link is gone, so monitoring stopped." : r.new ? `Found ${r.new} new episode${r.new === 1 ? "" : "s"}.` : "Nothing new yet.");
        return renderWatched();
      }
      case "watch-set": await api("POST", `/api/watches/${d.id}`, { active: d.on === "1" }); toast(d.on === "1" ? "Monitoring again." : "Stopped monitoring."); return renderWatched();
      case "watch-del": if (!confirm("Stop monitoring this link and remove it from the list? Nothing in your library changes.")) return; await api("DELETE", `/api/watches/${d.id}`); return renderWatched();
      case "morning": { await saveAll(); const r = await api("POST", "/api/morning/send"); toast(r.sent ? "Sent the morning summary." : "Nothing came in since the last one, so nothing was sent."); return; }
      case "track-find": { const m = unmatchedBy(d.key); return m ? trackFind(d.key, m.query || m.folder) : null; }
      case "track-pick": {
        const m = unmatchedBy(d.key);
        if (!m) { toast("That folder is no longer on the list."); return renderShows(); }
        const f = state.trackFind[m.library_id + "|" + m.folder] || {};
        const r = await api("POST", `/api/shows/${d.id}/watch`, { watching: true, name: d.name, folder: m.folder, library_id: m.library_id,
          poster: d.poster || "", rename: !!f.rename, year: d.year ? parseInt(d.year, 10) : null });
        toast(r.note ? `Tracking ${d.name}. ${r.note}` : r.folder && r.folder !== m.folder ? `Tracking ${d.name}. Folder renamed to ${r.folder}.` : `Tracking ${d.name}.`);
        delete state.trackFind[m.library_id + "|" + m.folder];
        return renderShows();
      }
      case "track-rename": { const f = state.trackFind[d.key]; if (f) { f.rename = el.checked; redrawTrackAll(); } return; }
      case "track-all": el.disabled = true; await api("POST", "/api/shows/track-all"); return renderShows();
      case "unwatch": await api("POST", `/api/shows/${d.id}/watch`, { watching: false }); return renderShows();
      case "refile": return refileBox(el);
      case "fixshow": return fixShowBox(el);
      case "mb-use": return useShow(d);
      case "forget-show": await api("DELETE", "/api/remembered-shows?key=" + encodeURIComponent(d.key)); toast("Forgotten."); return route();
      case "refile-go": {
        const id = d.id;
        const r = await api("POST", `/api/history/${id}/move`, { library_id: parseInt($("#rf-lib-" + id).value, 10), folder: $("#rf-folder-" + id).value });
        toast(`Moved ${r.moved} file${r.moved === 1 ? "" : "s"}.${r.problems.length ? ` ${r.problems.length} couldn't be moved.` : ""}`);
        state.overview = null;
        return renderHistory();
      }
      case "plex-check": {
        el.disabled = true;
        const r = await api("POST", `/api/jobs/${job}/plex`, { action: "check" });
        toast(r.plex === "found" ? "Plex has it." : "Plex is scanning. Linkarr will keep looking.");
        return after();
      }
      case "plex-found": await api("POST", `/api/jobs/${job}/plex`, { action: "found" }); toast("Marked as in Plex."); return after();
      case "recheck-ok": await api("PATCH", `/api/jobs/${job}`, { recheck: 0 }); toast("Filing it."); return after();
      case "roundup": await saveAll(); await api("POST", "/api/roundup/send"); toast("Sent the roundup."); return;
      case "quota": { const r = await api("POST", "/api/mega/quota"); toast(`${fmtBytes(Math.max(0, r.quota.max - r.quota.used))} of transfer left.` + (r.quota.storage_max ? ` Storage: ${fmtBytes(r.quota.storage_used)} of ${fmtBytes(r.quota.storage_max)} used.` : "")); return route(); }
      case "undo": {
        if (!confirm("Undo this move? Files go back to the work folder and anything replaced comes back from the recycle folder.")) return;
        const r = await api("POST", `/api/history/${d.id}/undo`);
        toast(r.problems.length ? `Undone, with ${r.problems.length} problem(s). See Logs.` : "Undone.");
        return renderHistory();
      }

      case "tg-clear": { await saveAll(); const r = await api("POST", "/api/telegram/clear"); toast(r.deleted ? `Cleared ${r.deleted} message${r.deleted === 1 ? "" : "s"}.${r.kept ? ` Kept ${r.kept}.` : ""}` : r.kept ? `Nothing to clear. Kept ${r.kept}.` : "Nothing to clear."); return; }
      case "tg-test": { await saveAll(); const r = await api("POST", "/api/telegram/test"); toast(r.sent ? `@${r.bot} sent you a message.` : `@${r.bot} works. Add your chat id to get messages.`); return; }
      case "subs-test": await saveAll(); await api("POST", "/api/subs/test"); toast("OpenSubtitles works."); return;
      case "theme": await api("PUT", "/api/settings", { theme: d.theme }); setTheme(d.theme); return route();
      case "mega-logout": await api("POST", "/api/mega/logout"); toast("Signed out of MEGA."); return route();
      case "save-lib": {
        const row = el.closest("[data-lib-row]");
        const body = {};
        $$("[data-k]", row).forEach((i) => { body[i.dataset.k] = i.type === "checkbox" ? i.checked : i.value; });
        if (d.id) await api("PUT", `/api/libraries/${d.id}`, body); else await api("POST", "/api/libraries", body);
        toast("Saved."); state.overview = null; return route();
      }
      case "del-lib": if (!confirm("Remove this library from Linkarr? Your files aren't touched.")) return; await api("DELETE", `/api/libraries/${d.id}`); return route();
      case "move-lib": {
        const ids = state.settings.libraries.map((l) => l.id);
        const i = ids.indexOf(parseInt(d.id, 10)); const k = i + parseInt(d.dir, 10);
        [ids[i], ids[k]] = [ids[k], ids[i]];
        await api("POST", "/api/libraries/order", ids); return route();
      }
      case "plex-sections": {
        const secs = await api("GET", "/api/plex/sections");
        $("#plex-list").innerHTML = secs.map((s) => `${esc(s.title)} = <b>${esc(s.id)}</b>`).join(" · ") +
          `<datalist id="plex-sections">${secs.map((s) => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join("")}</datalist>`;
        return;
      }
      case "logout": await api("POST", "/api/auth/logout"); state.auth = null; return boot();
      case "recheck": return renderCheck();
      case "reload-logs": return renderLogs();
      case "copy-logs": {
        const text = $("#log-box").textContent;
        try { await navigator.clipboard.writeText(text); toast("Copied."); }
        catch (e) { const r = document.createRange(); r.selectNodeContents($("#log-box")); getSelection().removeAllRanges(); getSelection().addRange(r); toast("Selected. Press copy."); }
        return;
      }
      default:
    }
  }

  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || (el.tagName === "INPUT" && el.type === "checkbox" && e.type === "click" && !["watch", "track-rename"].includes(el.dataset.action))) return;
    if (el.tagName === "A") return;
    const a = e.target.closest("a");
    if (a && el.contains(a)) return;  // a link inside a tappable row goes where it says
    if (el.tagName !== "INPUT") e.preventDefault();
    el.disabled = true;
    try { await act(el); }
    catch (err) { if (err.message !== "Signed out.") toast(err.message); }
    finally { el.disabled = false; }
  });

  document.addEventListener("submit", (e) => {
    const t = e.target.closest && e.target.closest("[data-track-find]");
    if (t) { e.preventDefault(); const q = $("input", t).value.trim(); if (q) trackFind(t.dataset.trackFind, q); return; }
    const f = e.target.closest && e.target.closest("[data-find-form]");
    if (!f) return;
    e.preventDefault();
    const q = $("input", f).value.trim();
    if (q) findTitle(parseInt(f.dataset.findForm, 10), q);
  });
  // Settings: say so once something on the page has changed.
  const markDirty = (e) => {
    const sb = $("#savebar");
    if (!sb || !e.target.matches || !e.target.matches("[data-pref], [data-secret]")) return;
    sb.classList.add("dirty");
    $("#save-note").textContent = "Unsaved changes.";
  };
  document.addEventListener("input", markDirty);
  document.addEventListener("change", markDirty);
  // A draft's library drop-down.
  document.addEventListener("change", async (e) => {
    const sel = e.target.closest && e.target.closest("[data-lib-select]");
    if (!sel || !sel.value) return;
    const id = parseInt(sel.dataset.job, 10);
    try { await api("PATCH", `/api/jobs/${id}`, { library_id: parseInt(sel.value, 10) }); } catch (err) { toast(err.message); }
    sel.blur();
    rerender();
  });
  // The phone's Settings page picker.
  document.addEventListener("change", (e) => {
    if (e.target.matches && e.target.matches("[data-tab-select]")) location.hash = "#/settings?tab=" + e.target.value;
  });

  // The MEGA link box on a captcha card.
  document.addEventListener("submit", (e) => {
    const f = e.target.closest && e.target.closest("[data-captcha-form]");
    if (!f) return;
    e.preventDefault();
    const b = $("button", f); b.disabled = true;
    solveCaptcha(f.dataset.captchaForm, $("input", f).value).finally(() => { b.disabled = false; });
  });

  // Rows you tap (Recently finished) open with Enter or Space too.
  document.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches('[role="button"][data-action]')) { e.preventDefault(); e.target.click(); }
  });

  boot();
})();
