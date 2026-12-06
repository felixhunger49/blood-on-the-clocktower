
  // =====================================================================
  //  MARKTPLATZ – großer Bildschirm (Fernseher/Tablet) zeigt nur Öffentliches
  // =====================================================================
  // Aufruf über #tv=RAUMCODE. Das Gerät ist nur Zuschauer: Es liest rooms/<CODE>/public, nie Rollen.
  let tvCode = null, tvState = null, tvUnsub = null, tvErr = "";
  const tvUrl = code => appUrl() + "#tv=" + code;

  async function tvConnect() {
    tvErr = "";
    try {
      const api = await Net.init();
      const meta = await api.get(`rooms/${tvCode}/meta`);
      if (!meta) { tvErr = `Raum ${tvCode} nicht gefunden – stimmt der Code? Läuft das Online-Spiel noch?`; renderTV(); return; }
      if (tvUnsub) tvUnsub();
      tvUnsub = api.listen(`rooms/${tvCode}/public`, v => {
        tvState = v;
        if (v && v.hb) registerHomebrew(v.hb);
        renderTV();
      });
      keepAwake();
    } catch (e) { tvErr = "Keine Verbindung: " + (e.message || e); renderTV(); }
  }

  // Sitzkreis mit Namen, Toten, Geisterstimmen und erhobenen Händen
  function tvCircle(v) {
    const S = v.seats || [], n = S.length;
    if (!n) return "";
    const tv = v.tv || {}, nv = tv.vote;
    const d = Math.min(18, 0.92 * 2 * 41 * Math.sin(Math.PI / n)).toFixed(1);
    return `<div class="tvcircle" style="--d:${d}">${S.map((x, i) => {
      const a = (i / n) * 2 * Math.PI, up = nv && (nv.hands || []).includes(i);
      const cls = [x.a ? "" : "dead", up ? "up" : "", nv && nv.on === i ? "nominee" : "", nv && nv.by === i ? "nominator" : "", x.t ? "trav" : ""].join(" ");
      const ug = v.fabx && v.fabx.ug === i, wig = nv && nv.wig === i;
      return `<div class="tvseat ${cls}" style="left:${50 + 41 * Math.sin(a)}%;top:${50 - 41 * Math.cos(a)}%">
        <span class="tv-name">${esc(String(x.n).replace(/^🤖\s*/, ""))}</span>
        <span class="tv-st">${ug ? "🎩" : ""}${wig ? "🎤" : ""}${up ? "✋" : ""}${x.a ? "" : x.g ? "💀👻" : "💀"}${x.t ? "🧳" : ""}</span></div>`;
    }).join("")}
      <div class="tv-mid">${tvMiddle(v)}</div></div>`;
  }
  function tvMiddle(v) {
    const S = v.seats || [], tv = v.tv || {};
    const alive = S.filter(x => x.a && !x.t).length, all = S.filter(x => !x.t).length;
    const nm = k => S[k] ? esc(String(S[k].n).replace(/^🤖\s*/, "")) : "?";
    if (v.phase !== "day") return `<div class="tv-moon">🌙</div><div class="tv-big">Nacht ${v.nightNo || 1}</div><div class="tv-sub">Alle schlafen …</div>`;
    let h = `<div class="tv-big">☀️ Tag ${v.nightNo || 1}</div>
      <div class="tv-sub">${alive} von ${all} leben · <b>${tv.need || "?"}</b> Stimmen nötig</div>`;
    if (v.timer && (v.timer.running || v.timer.left > 0)) h += `<div class="tv-timer"><span class="tv-tlabel">${esc(v.timer.label || "⏱️")}</span> <b class="tv-tval">–:––</b></div>`;
    if (tv.vote) h += `<div class="tv-vote">⚖️ <b>${nm(tv.vote.by)}</b> nominiert <b>${nm(tv.vote.on)}</b><div class="tv-hands">✋ ${(tv.vote.hands || []).length}</div>${tv.vote.wig !== undefined && tv.vote.wig !== null ? `<div class="tv-sub">🎤 Nur <b>${nm(tv.vote.wig)}</b> darf sprechen</div>` : ""}</div>`;
    else if (tv.exec && tv.exec !== "none") h += `<div class="tv-vote">⚔️ <b>${nm(tv.exec)}</b> wurde hingerichtet</div>`;
    else if (tv.exec === "none") h += `<div class="tv-vote">🕊️ Heute keine Hinrichtung</div>`;
    else if (tv.block) h += `<div class="tv-vote small">Auf dem Block: <b>${tv.block.tie ? "niemand (Gleichstand)" : nm(tv.block.on)}</b></div>`;
    return h;
  }
  function tvHtml() {
    const v = tvState;
    const bar = `<div class="tv-bar"><span>📺 Marktplatz · Raum ${esc(tvCode || "")}</span>
      <span class="row"><button class="btn sm" id="tvmusic">${Mood.on ? "🔇 Musik aus" : "🎵 Musik hier"}</button><button class="btn sm" id="tvfull">⛶ Vollbild</button><button class="btn sm" id="tvexit">✕</button></span></div>`;
    if (tvErr) return bar + `<div class="tv-center"><p class="error">${esc(tvErr)}</p><button class="btn primary" id="tvretry">Nochmal versuchen</button></div>`;
    if (!v) return bar + `<div class="tv-center"><div class="tv-big">⏳</div><p>Verbinde mit Raum <b>${esc(tvCode || "")}</b> …</p></div>`;
    if (!v.started) return bar + `<div class="tv-center"><div class="tv-big">🏰 Blood on the Clocktower</div><p class="tv-sub">Der Spielleiter verteilt gleich die Rollen …</p></div>`;
    if (v.winner) {
      const w = v.winner, good = w.team === "good";
      return bar + `<div class="tv-end ${w.team}"><div class="tv-moon">${good ? "😇" : "😈"}</div><div class="tv-big">${good ? "Gut gewinnt!" : "Böse gewinnt!"}</div>
        <p class="tv-sub">${esc(w.reason)}</p>
        <div class="tv-reveal">${(w.reveal || []).map(x => { const r = ROLE_BY_ID[x.r] || {}; return `<div class="${x.good ? "al-good" : "al-evil"} ${x.a ? "" : "dead"}"><b>${esc(String(x.n).replace(/^🤖\s*/, ""))}</b><span>${r.ic || ""} ${esc(r.de || "?")}</span></div>`; }).join("")}</div></div>`;
    }
    const tv = v.tv || {}, S = v.seats || [];
    const nm = k => S[k] ? esc(String(S[k].n).replace(/^🤖\s*/, "")) : "?";
    const died = v.phase === "day" && v.dawn && v.dawn.n === v.nightNo ? (v.dawn.died || []) : null;
    const foot = v.phase === "day" ? `<div class="tv-foot">
        ${died ? `<span>🌅 Heute Nacht ${died.length ? `gestorben: <b>${died.map(x => esc(String(x).replace(/^🤖\s*/, ""))).join(", ")}</b>` : "ist <b>niemand</b> gestorben"}</span>` : ""}
        ${(tv.noms || []).length ? `<span>Nominierungen heute: ${tv.noms.map(x => `${nm(x.by)} → ${nm(x.on)}${x.c !== null && x.c !== undefined ? ` (✋${x.c})` : ""}`).join(" · ")}</span>` : ""}
      </div>` : "";
    const fabs = (v.fabled || []).length ? `<div class="tv-foot tv-fab">✨ ${v.fabled.map(id => `<b>${(ROLE_BY_ID[id] || {}).ic || ""} ${esc(roleName(id))}</b>`).join(" · ")}
        ${v.fabx && v.fabx.revo ? `<span>🤝 ${nm(v.fabx.revo[0])} und ${nm(v.fabx.revo[1])} sind im selben Team</span>` : ""}</div>` : "";
    return bar + tvCircle(v) + foot + fabs;
  }
  function renderTV() {
    document.body.classList.add("tvmode");
    view.innerHTML = `<div class="tvwrap">${tvHtml()}</div>`;
    tvTick();
    $("#tvexit") && $("#tvexit").addEventListener("click", () => {
      if (tvUnsub) tvUnsub(); tvUnsub = null; tvCode = null; tvState = null;
      if (Mood.on) Mood.toggle(false);
      document.body.classList.remove("tvmode"); store.del("botc.tv");
      location.hash = "#/anleitung";
    });
    $("#tvretry") && $("#tvretry").addEventListener("click", tvConnect);
    $("#tvmusic") && $("#tvmusic").addEventListener("click", () => { Mood.toggle(!Mood.on); renderTV(); });
    $("#tvfull") && $("#tvfull").addEventListener("click", () => {
      const el = document.documentElement;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (el.requestFullscreen) el.requestFullscreen().catch(() => toast("Vollbild ist auf diesem Gerät nicht möglich"));
    });
  }
  // Timer auf dem Marktplatz jede Sekunde weiterzählen
  function tvTick() {
    const t = tvState && tvState.timer, el = $(".tv-tval");
    if (!el || !t) return;
    const left = timerLeft(t);
    el.textContent = fmtTime(left);
    el.classList.toggle("over", left !== null && left <= 0);
  }
  setInterval(() => { if (tvCode) tvTick(); }, 1000);

  // Spielleiter: QR-Code und Link für den großen Bildschirm
  function tvDialog() {
    if (!game.online) { toast("Der Marktplatz braucht ein Online-Spiel"); return; }
    const url = tvUrl(game.online.code);
    openModal(`<h2>📺 Marktplatz auf dem großen Bildschirm</h2>
      <p>Öffne diesen Link auf dem Fernseher, Tablet oder Laptop – oder scanne den QR-Code. Der Bildschirm zeigt nur Öffentliches: Sitzkreis, Tote, Geisterstimmen, Timer und Abstimmungen.</p>
      <div class="qr">${qrSvg(url)}</div>
      <p class="center"><code class="tvlink">${esc(url)}</code></p>
      <div class="row center wrap"><button class="btn" id="tvcopy">📋 Link kopieren</button><button class="btn primary" id="tvok">Fertig</button></div>
      <p class="small">Tipp: Am zuverlässigsten mit einem Tablet oder einem Laptop am Fernseher. Dort kannst du auch „🎵 Musik hier“ einschalten – dann läuft die Musik über die großen Lautsprecher (am Spielleiter-Handy dann ausschalten).</p>`);
    $("#tvcopy").addEventListener("click", () => { (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast("📋 Link kopiert"), () => toast(url)); });
    $("#tvok").addEventListener("click", closeModal);
  }
