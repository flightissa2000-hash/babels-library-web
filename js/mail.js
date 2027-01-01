/* The Mail tab (Android): Gmail's own home-screen widget (or any other app's), hosted right here. They're the real
   widgets, drawn by Gmail itself, so your inbox shows in the tab and tapping an email opens it in the Gmail app.
   Add one for each of your accounts (Gmail asks which account and folder). The phone draws them over the framed space
   below the header (Widgets.java); the page only says where. The iPhone web app has no Mail tab.
   One inbox at a time (2026-12-27): a tab for each, named by you (Babel can't tell which account one is for);
   the phone shows only the one asked for (`only` in widgetsShow -> Comfort.oneWidget). */
(() => {
  if (typeof A === "undefined" || !A || !A.widgetsShow || (typeof WEB !== "undefined" && WEB)) {
    window.MailTab = null;
    const t = document.querySelector('#tabs [data-tab="mail"]'); if (t) t.remove();
    return;
  }
  const GMAIL = "com.google.android.gm";
  const M = { picking: false, arranging: false, others: false };
  const K = Object.assign({ on: 0, names: {} }, load("mail-tabs.json", null) || {}), keepK = () => store("mail-tabs.json", K);
  const nameOf = (w, i) => K.names[w.id] || `Inbox ${i + 1}`;
  const mine = () => { try { return JSON.parse(A.widgetList()); } catch (e) { return []; } };
  const gmailApp = () => { try { return (window.AddOns ? AddOns.apps() : JSON.parse(A.apps())).find((a) => a.pkg === GMAIL); } catch (e) { return null; } };

  // where the widgets go: the framed space under the header, down to the bottom of the room
  function place() {
    const dock = $("#mlDock");
    if (S.tab !== "mail" || !dock || M.picking || M.arranging || M.asking || document.body.classList.contains("nav-open") || (window.Pull && Pull.covers()) || Reader.open || (window.Remote && Remote.on) || (window.Sleep && Sleep.up) || !$("#sheet").hidden) { A.widgetsHide(); return; }
    const room = browserRect(), r = dock.getBoundingClientRect();
    const h = Math.max(120, room.y + room.h - r.top - 10);
    dock.style.height = h + "px";
    const pad = 4;       // (the theme's frame shows around them)
    A.widgetsShow(JSON.stringify({ x: r.left + pad, y: r.top + pad, w: Math.min(r.width - pad * 2, (window.Pull && Pull.on() ? innerWidth - 26 : innerWidth) - r.left - pad), h: h - pad * 2, radius: 12, only: K.on }));
  }
  addEventListener("resize", () => { if (S.tab === "mail") place(); });

  function render(v) {
    const list = mine(), g = gmailApp();
    $("#view").scrollTop = 0;
    if (list.length && !list.some((w) => w.id === K.on)) { K.on = list[0].id; keepK(); }
    const top = `<header class="mb-top"><h2>Mail</h2>${M.picking ? "" : M.arranging ? `<button class="btn primary" data-ml-arrange type="button">Done</button>`
      : `${list.length ? `<button class="mb-more" data-ml-arrange type="button" aria-label="Your inboxes">⋯</button>` : ""}<button class="mb-pen" data-ml-write type="button" aria-label="Write an email"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z"/></svg></button>`}</header>`;
    if (M.picking) { v.innerHTML = `<div class="ml">${top}${pickerHtml()}</div>`; return A.widgetsHide(); }
    if (M.arranging) {
      v.innerHTML = `<div class="ml">${top}<div class="ml-arr">${list.map((w, i) => `<div class="ml-arow"><button class="mb-name" data-ml-name="${w.id}" type="button"><b>${esc(nameOf(w, i))}</b><small>${esc(w.app)} · tap to rename</small></button>
          ${i ? `<button class="ml-small" data-ml-up="${w.id}" type="button" aria-label="Move ${esc(nameOf(w, i))} up">↑</button>` : ""}<button class="ml-small" data-ml-drop="${w.id}" type="button" aria-label="Remove ${esc(nameOf(w, i))}">✕</button></div>`).join("")}</div>
        <button class="btn ml-add" data-ml-pick type="button">＋ Add another inbox</button>${gmailApp() ? `<button class="btn ml-add" data-ml-gmail type="button">Open Gmail</button>` : ""}<p class="hint ml-tip">Removing an inbox here doesn't touch your email.</p></div>`;
      return A.widgetsHide();
    }
    if (!list.length) {
      v.innerHTML = `<div class="ml">${top}<div class="ml-empty"><span class="ml-big">✉</span><p>Put Gmail's inbox widget here: your emails show on this tab, and tapping one opens it in the Gmail app.</p>
        <button class="btn primary" data-ml-pick type="button">＋ Add the Gmail widget</button>
        <p class="hint">Got more than one account? Add the widget once for each: every inbox gets a tab of its own.</p>${g ? "" : `<p class="hint">The Gmail app isn't on this phone; other apps' widgets work too.</p>`}</div></div>`;
      return A.widgetsHide();
    }
    const tabs = list.length > 1 ? `<div class="mb-tabs" role="tablist">${list.map((w, i) => `<button role="tab" aria-selected="${w.id === K.on}" data-ml-tab="${w.id}" type="button">${esc(nameOf(w, i))}</button>`).join("")}</div>` : "";
    v.innerHTML = `<div class="ml mb${tabs ? " many" : ""}">${top}${tabs}<div class="ml-dock" id="mlDock"></div></div>`;
    v.querySelector(".mb-tabs [aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
    requestAnimationFrame(place);
  }

  function pickerHtml() {
    let all = []; try { all = JSON.parse(A.widgetProviders()); } catch (e) {}
    const gm = all.filter((p) => p.pkg === GMAIL), rest = all.filter((p) => p.pkg !== GMAIL);
    const row = (p) => `<button class="ml-prov" data-ml-add="${esc(p.pkg)}|${esc(p.cls)}" type="button"><span class="ml-prev"><img alt="" loading="lazy" src="/widgetpreview?${new URLSearchParams({ p: p.pkg, c: p.cls })}" onerror="this.remove()"></span><span class="ml-t"><b>${esc(p.label)}</b><small>${esc(p.app)}</small></span></button>`;
    return `<div class="ml-pick"><div class="ml-pickh"><b>Add a widget</b><button class="btn sm" data-ml-cancel type="button">Cancel</button></div>
      ${gm.length ? `<h3 class="ao-h">Gmail</h3>${gm.map(row).join("")}` : `<p class="hint">Gmail has no widgets on this phone (is the Gmail app installed?).</p>`}
      ${rest.length ? `<button class="linkish ml-others" data-ml-others type="button">${M.others ? "Hide" : "Show"} other apps' widgets (${rest.length})</button>${M.others ? rest.map(row).join("") : ""}` : ""}
      <p class="hint ml-tip">The first time, Android asks you to let Babel show widgets: tap Create (or Allow). Then Gmail asks which account and folder.</p></div>`;
  }

  document.addEventListener("click", (e) => {
    const t = e.target;
    const tb = t.closest?.("[data-ml-tab]"); if (tb) { K.on = Number(tb.dataset.mlTab); keepK(); return render($("#view")); }
    if (t.closest?.("[data-ml-write]")) { location.href = "mailto:"; return; }        // (Android opens the mail app's own "new email")
    const nm = t.closest?.("[data-ml-name]"); if (nm) return void rename(Number(nm.dataset.mlName));
    if (t.closest?.("[data-ml-pick]")) { M.picking = true; M.arranging = false; return render($("#view")); }
    if (t.closest?.("[data-ml-cancel]")) { M.picking = false; return render($("#view")); }
    if (t.closest?.("[data-ml-others]")) { M.others = !M.others; return render($("#view")); }
    const ad = t.closest?.("[data-ml-add]");
    if (ad) { const [pkg, cls] = ad.dataset.mlAdd.split("|"); M.picking = false; render($("#view")); A.widgetAdd(pkg, cls); return; }
    if (t.closest?.("[data-ml-arrange]")) { M.arranging = !M.arranging; M.picking = false; return render($("#view")); }
    const up = t.closest?.("[data-ml-up]"); if (up) { A.widgetUp(Number(up.dataset.mlUp)); return setTimeout(() => render($("#view")), 80); }
    const dr = t.closest?.("[data-ml-drop]");
    if (dr) return void askYes("Take this widget off the Mail tab?", "Your email isn't touched.", "Take it off").then((y) => { if (y) { A.widgetRemove(Number(dr.dataset.mlDrop)); delete K.names[dr.dataset.mlDrop]; keepK(); setTimeout(() => { if (!mine().length) M.arranging = false; render($("#view")); }, 80); } });
    if (t.closest?.("[data-ml-gmail]")) { const g = gmailApp(); if (g) A.launchApp(g.pkg, g.cls); }
  });
  // a widget added (or Android's question answered "no"): the tab shows what there is now
  async function rename(id) {
    const l = mine(), i = l.findIndex((w) => w.id === id); if (i < 0) return;
    M.asking = true; A.widgetsHide();
    const n = await askText("Name this inbox", "It's what its tab says", K.names[id] || "", "Save");
    M.asking = false; if (n) { K.names[id] = n.slice(0, 24); keepK(); }
    if (S.tab === "mail") render($("#view"));
  }
  let had = mine().map((w) => w.id);
  window.Native.widgetsChanged = () => {
    const l = mine(), fresh = l.find((w) => !had.includes(w.id)); had = l.map((w) => w.id);
    if (fresh) { K.on = fresh.id; keepK(); M.arranging = false; if (l.length > 1 && S.tab === "mail") { render($("#view")); return void rename(fresh.id); } } if (S.tab === "mail") render($("#view")); };
  window.MailTab = { render, place };
})();
