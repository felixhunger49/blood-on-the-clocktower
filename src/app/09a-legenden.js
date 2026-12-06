
  // =====================================================================
  //  LEGENDEN (Fabelwesen) – Sonderregeln, die die App mitspielt
  // =====================================================================
  // Zustand liegt in game.fab (wird bei Spielbeginn zurückgesetzt).
  const fab = id => (game.fabled || []).includes("f_" + id);
  const fabState = () => (game.fab = game.fab || {});
  const fabName = i => game.seats[i] ? game.seats[i].name : "?";
  // Böse Spieler (ohne Reisende) – für den Geist aus Elfenbein
  const evilCount = () => playerSeats().filter(x => !seatGood(x)).length;
  // Rollen der aktuellen Rollenliste (nicht nur die im Spiel – sonst würde der Dschinn Rollen verraten)
  const scriptRoleIds = () => (scriptInfo() || { ids: ROLES.filter(r => r.ed === game.edition).map(r => r.id) }).ids;
  function djinnJinxes() {
    const ids = new Set(scriptRoleIds());
    return JINXES.filter(j => ids.has(j[0]) && ids.has(j[1]));
  }
  const BUDDHA_TIMER = () => ({ running: true, end: Date.now() + 120000, left: 0, rang: false, label: "🧘 Buddhist: Erfahrene schweigen", endMsg: "Die 2 Minuten sind um – jetzt dürfen alle reden." });

  // Marker „etwas Schlimmes“ für Engel und Höllenbibliothekarin
  const BAD_MARK = { k: "fab_bad", i: "⚡", l: "Etwas Schlimmes", d: "Engel/Höllenbibliothekarin: Diesem Spieler passiert etwas Schlimmes – z. B. heute Nacht vergiftet, er stirbt, oder seine Stimme zählt nicht. Du entscheidest." };
  ROLE_MARKERS.f_angel = [BAD_MARK];
  ROLE_MARKERS.f_hellslibrarian = [BAD_MARK];

  // Was die Legende für einen Spieler bedeutet (Erklärung auf dem Handy)
  const FAB_PLAYER = {
    f_toymaker: "Der Dämon muss mindestens eine Nacht niemanden angreifen. Eine Nacht ohne Tod heißt also nicht automatisch, dass jemand geschützt war.",
    f_angel: "Neue Spieler sind geschützt: Wer am meisten schuld ist, dass ein neuer Spieler stirbt, dem kann etwas Schlimmes passieren.",
    f_buddhist: "Jeden Morgen dürfen in den ersten 2 Minuten nur die neuen Spieler reden. Bist du erfahren: zuhören! Bist du neu: Jetzt ist deine Zeit.",
    f_hellslibrarian: "Bittet der Spielleiter um Ruhe, sei still – sonst kann dir etwas Schlimmes passieren.",
    f_revolutionary: "Die beiden genannten Nachbarn sind sicher im selben Team. Aber Achtung: Einer von ihnen darf einmal falsch registrieren.",
    f_sentinel: "Es kann einen Außenseiter mehr oder weniger geben als sonst – verlasst euch nicht auf die normale Anzahl.",
    f_spiritofivory: "Höchstens ein Guter kann im Spiel böse werden.",
    f_djinn: "Für diese Rollenliste gelten Sonderregeln (Jinxes). Lies sie unten nach.",
    f_duchess: "Tagsüber darfst du die Herzogin besuchen (bis zu 3 Besucher pro Tag). Nachts erfährst du, wie viele Besucher böse waren – aber einer bekommt eine falsche Zahl.",
    f_fiddler: "Einmal im Spiel kann der Dämon einen Guten zum Duell fordern. Dann stimmen alle ab, wer von beiden gewinnt – und das entscheidet das ganze Spiel!",
    f_fibbin: "Einmal im Spiel kann ein guter Spieler eine falsche Info bekommen – auch wenn er nicht vergiftet ist.",
    f_doomsayer: "Solange 4 oder mehr leben, darfst du einmal im Spiel den Unheilsprophet rufen: Dann stirbt jemand aus deinem eigenen Team – vielleicht sogar du.",
    f_ferryman: "Am letzten Tag bekommen alle Toten ihre Stimme zurück – auch wenn sie sie schon benutzt haben.",
    f_deusexfiasco: "Der Spielleiter macht mindestens einmal absichtlich einen Fehler und gibt ihn dann zu. Nicht wundern!",
    f_stormcatcher: "Eine gute Rolle ist geschützt: Sie kann nur durch Hinrichtung sterben. Die Bösen wissen aber, wer sie hat.",
    f_bootlegger: "Es gelten Hausregeln – der Spielleiter erklärt sie.",
    f_gardener: "Der Spielleiter hat die Rollen bewusst verteilt, nicht zufällig."
  };

  // Bei Spielbeginn
  function fabledGameStart() {
    const old = game.fab || {};
    game.fab = { doom: [], used: {}, ivory: evilCount(), storm: old.storm || null, revo: old.revo && old.revo[0] < game.seats.length ? [old.revo[0], (old.revo[0] + 1) % game.seats.length] : null };
    revoFix();
    game.fab.ivory = evilCount();
  }

  // Sturmfänger: Die genannte gute Rolle kann nur durch Hinrichtung sterben
  let execDeath = false;
  const stormSafe = x => fab("stormcatcher") && fabState().storm && x.role === fabState().storm && !execDeath;
  function execRule(x) { execDeath = true; try { return ventRule(x) || deathRule(x); } finally { execDeath = false; } }
  const stormHolder = () => fab("stormcatcher") && fabState().storm ? game.seats.find(s => s.role === fabState().storm) : null;

  // Spielzeugmacher: Böse bekommen ihre Start-Infos auch unter 7 Spielern
  const evilInfoAllowed = () => (playerSeats().length >= 7 || fab("toymaker")) && !lor("tor");

  // Wächter: ein Außenseiter mehr oder weniger ist erlaubt
  function sentinelExpected(exp) {
    if (!fab("sentinel")) return exp;
    const outs = [...new Set(exp.outsider.flatMap(o => [o - 1, o, o + 1]))].filter(o => o >= 0).sort((a, b) => a - b);
    const sum = exp.townsfolk[0] + exp.outsider[0];
    return { ...exp, outsider: outs, townsfolk: outs.map(o => sum - o) };
  }

  const demonRested = () => (game.acts || []).some(a => a.night > 1 && !a.undone && ROLE_BY_ID[a.step] && ROLE_BY_ID[a.step].t === "demon" && (a.skip || !(a.picks || []).length));

  // Hinweis im Nacht-Schritt
  function fabledStepNote(id) {
    const r = ROLE_BY_ID[id];
    let h = "";
    if (fab("toymaker") && r && r.t === "demon" && game.nightNo > 1)
      h += `<p class="jinxnote">🧸 <b>Spielzeugmacher:</b> Der Dämon darf heute auf den Angriff verzichten (dann „niemand“). ${demonRested() ? "Hat er schon einmal ✔" : "<b>Muss er noch mindestens einmal tun!</b>"}</p>`;
    const st = stormHolder();
    if (st && (id === "minioninfo" || id === "demoninfo")) h += `<p class="jinxnote">⛈️ <b>Sturmfänger:</b> Zeig auch, dass <b>${esc(st.name)}</b> der ${esc(roleName(st.role))} ist.</p>`;
    return h;
  }
  // Sturmfänger-Info für die Handys der Bösen
  function stormInfo() {
    const st = stormHolder();
    return st ? `${st.name} (${roleName(st.role)})` : null;
  }

  // Flunkerer: im Info-Fenster anbieten
  function fibbinHtml(i) {
    if (!fab("fibbin")) return "";
    const f = fabState(), x = game.seats[i];
    if (f.used && f.used.fibbin) return `<br><span class="small">🤥 Flunkerer ist schon verbraucht.</span>`;
    if (!x || !seatGood(x)) return "";
    return `<br><span class="mismsg">🤥 Flunkerer: Du darfst diesem Spieler einmal im Spiel eine falsche Info geben.</span> <button class="btn sm" id="fibuse">Hier falsche Info geben</button>`;
  }
  function bindFibbin(i) {
    $("#fibuse") && $("#fibuse").addEventListener("click", () => {
      const f = fabState();
      f.used = f.used || {}; f.used.fibbin = true;
      hist(`🤥 Flunkerer: ${fabName(i)} bekommt in Nacht ${game.nightNo} eine falsche Info`);
      save();
      $("#fibuse").replaceWith(Object.assign(document.createElement("b"), { textContent: "✔ vermerkt – gib jetzt eine falsche Info" }));
    });
  }

  // Tagesbeginn: Buddhist-Timer, Fährmann
  function fabledDayStart() {
    const f = fabState(), alive = playerSeats().filter(x => x.alive).length;
    if (fab("buddhist") && !(game.timer && game.timer.running)) game.timer = BUDDHA_TIMER();
    if (fab("ferryman") && !f.ferry && alive <= 3) ferryNow();
  }
  function ferryNow() {
    const f = fabState();
    f.ferry = game.nightNo;
    const back = game.seats.filter(x => !x.alive && !x.trav && !x.ghost);
    back.forEach(x => { x.ghost = true; });
    hist(`⛴️ Fährmann: Letzter Tag – alle Toten haben wieder ihre Geisterstimme${back.length ? ` (${back.map(x => x.name).join(", ")})` : ""}`, "day");
    toast("⛴️ Fährmann: Alle Toten haben wieder ihre Stimme");
  }

  // Revolutionär: Haben die beiden verschiedene Gesinnungen, vor dem ersten Morgen Rollen passend tauschen
  function revoFix() {
    const f = fabState(), S = game.seats;
    if (!f.revo) return false;
    const [a, b] = f.revo.map(i => S[i]);
    if (!a || !b || seatGood(a) === seatGood(b)) return false;
    // Einen der beiden mit einem Spieler der anderen Gesinnung tauschen (die Marionette bleibt, wo sie ist)
    const swapWith = (from, like) => from.role === "marionette" ? null : S.find((y, k) => !f.revo.includes(k) && !y.trav && y.role !== "marionette" && seatGood(y) === seatGood(like));
    let mv = b, c = swapWith(b, a);
    if (!c) { mv = a; c = swapWith(a, b); }
    if (!c) return false;
    const t = mv.role; mv.role = c.role; c.role = t;
    hist(`🤝 Revolutionär: ${mv.name} und ${c.name} haben die Rollen getauscht, damit das Paar im selben Team ist`);
    toast(`🔁 ${mv.name} und ${c.name} haben die Rollen getauscht – jetzt passt das Paar`);
    return true;
  }

  // Kompakte Liste im Grimoire: eine Zeile pro Legende, Text und Einstellungen zum Aufklappen
  function fabledBoxHtml() {
    const list = game.fabled || [];
    if (!list.length) return "";
    const f = fabState(), S = game.seats, started = S.length && game.step !== "setup";
    const all = S.map((_, i) => i);
    const check = (k, label) => `<label class="fabchk"><input type="checkbox" data-fabused="${k}" ${f.used && f.used[k] ? "checked" : ""}> ${label}</label>`;
    const rows = list.map(id => {
      const r = ROLE_BY_ID[id];
      if (!r) return "";
      const k = id.slice(2);
      let st = "", x = "", need = false;
      if (started) {
        if (k === "toymaker") { st = demonRested() ? "✔ Dämon hat verzichtet" : "⚠️ Dämon muss noch verzichten"; }
        if (k === "ferryman") st = f.ferry ? `✔ Tag ${f.ferry}` : "automatisch bei 3 Lebenden";
        if (k === "doomsayer") st = (f.doom || []).length ? `${f.doom.length}× gerufen` : "noch nicht gerufen";
        if (k === "fiddler") st = f.fiddle ? "✔ Duell war" : "noch offen";
        if (k === "buddhist") st = "Timer startet jeden Morgen";
        if (k === "revolutionary") {
          const pair = f.revo, clash = pair && S[pair[0]] && S[pair[1]] && seatGood(S[pair[0]]) !== seatGood(S[pair[1]]);
          need = !pair || clash;
          st = pair ? `${esc(fabName(pair[0]))} + ${esc(fabName(pair[1]))}${clash ? " ⚠️" : ""}` : "⚠️ Paar wählen";
          x = `${revoSelHtml()}
            ${clash ? `<p class="warnmsg">⚠️ Die beiden haben verschiedene Gesinnungen! Tipp: Wähle das Paar schon beim Verteilen (Schritt 3) – dort tauscht die App automatisch passende Rollen.</p>` : ""}
            ${check("revolutionary", "Einer hat schon einmal falsch registriert")}`;
        }
        if (k === "duchess") {
          if (game.phase === "day") { const v = today().duchess || []; st = `${v.length}/3 Besucher heute`; }
          else {
            const vis = ((game.days || {})[game.nightNo - 1] || {}).duchess || [];
            const ev = vis.filter(i => S[i] && !seatGood(S[i])).length;
            need = vis.length > 0 && game.nightNo > 1;
            st = vis.length ? `${vis.length} Besucher · ${ev} böse` : "keine Besucher";
            if (vis.length) x = `<p class="small">Weck jeden Besucher und zeig ihm, wie viele Besucher böse sind (wahr: <b>${ev}</b>). <b>Einer</b> bekommt eine falsche Zahl.</p>
              ${game.online || game.test ? `<div class="duchsend">${vis.map(i => `<div class="row wrap"><span>${esc(fabName(i))}</span><input type="number" min="0" max="3" value="${ev}" data-duchn="${i}" class="numin"><button class="btn sm" data-duchsend="${i}">🌐 senden</button></div>`).join("")}</div>` : ""}`;
          }
        }
        if (k === "spiritofivory") {
          const now = evilCount(), start = f.ivory || 0;
          need = now > start + 1;
          st = `Böse ${now} (Start ${start})${now > start + 1 ? " ⚠️ zu viele!" : now === start + 1 ? " – Limit erreicht" : ""}`;
        }
        if (k === "angel") {
          st = (f.angel || []).length ? `${f.angel.length} neue Spieler` : "neue Spieler markieren";
          x = `<div class="chips">${all.filter(i => !S[i].trav).map(i => `<button class="chip ${(f.angel || []).includes(i) ? "on" : ""}" data-angel="${i}">😇 ${esc(S[i].name)}</button>`).join("")}</div>
            <p class="small">Bei „etwas Schlimmem“: Marker ⚡ über den Spieler setzen.</p>`;
        }
        if (k === "hellslibrarian") x = `<p class="small">Wer trotz Bitte um Ruhe redet: Marker ⚡ „Etwas Schlimmes“ setzen – z. B. heute Nacht vergiften oder seine Stimme zählt nicht.</p>`;
        if (k === "fibbin") { st = f.used && f.used.fibbin ? "✔ benutzt" : "noch offen"; x = check("fibbin", "Falsche Info wurde schon gegeben") + `<p class="small">Im Info-Fenster gibt es dafür einen Knopf.</p>`; }
        if (k === "deusexfiasco") { st = f.used && f.used.deusexfiasco ? "✔ zugegeben" : "⚠️ Fehler noch offen"; x = check("deusexfiasco", "Fehler schon zugegeben"); }
        if (k === "djinn") {
          const l = djinnJinxes();
          st = l.length ? `${l.length} Jinx${l.length === 1 ? "" : "es"} – alle sehen sie` : "keine Jinxes";
          x = l.map(j => `<p class="small"><b>${esc(roleName(j[0]))} + ${esc(roleName(j[1]))}:</b> ${esc(j[2])}</p>`).join("");
        }
        if (id.startsWith("l_")) ({ st, x, need } = loricRow(k));
        if (k === "stormcatcher") {
          const holder = stormHolder();
          need = !f.storm;
          st = f.storm ? `${esc(roleName(f.storm))}${holder ? ` → ${esc(holder.name)}` : " (nicht im Spiel)"}` : "⚠️ Rolle nennen";
          x = `${stormSelHtml()}
            ${holder ? `<p class="small">⛈️ ${esc(holder.name)} kann nur durch Hinrichtung sterben (die App beachtet das). Die Bösen sehen es in ihrer Info.</p>` : ""}`;
        }
      }
      return `<details class="fabitem" ${need ? "open" : ""}><summary>${r.ic} <b>${esc(r.de)}</b>${st ? ` <span class="fabst">${st}</span>` : ""}</summary>
        <p class="small">${esc(r.a)}</p>${x}</details>`;
    });
    return `<div class="box fabbox"><h4>✨ Legenden <span class="small">(öffentlich ansagen)</span></h4>${rows.join("")}</div>`;
  }

  function revoSelHtml() {
    const S = game.seats, pair = fabState().revo;
    return `<label class="small">🤝 Revolutionär – Paar ab Platz: <select id="revosel"><option value="">– wählen –</option>${S.map((s, i) => s.trav ? "" : `<option value="${i}" ${pair && pair[0] === i ? "selected" : ""}>${esc(s.name)} + ${esc(S[(i + 1) % S.length].name)}</option>`).join("")}</select></label>`;
  }
  function stormSelHtml() {
    const f = fabState(), good = [...new Set(scriptRoleIds())].filter(rid => ROLE_BY_ID[rid] && ["townsfolk", "outsider"].includes(ROLE_BY_ID[rid].t));
    return `<label class="small">⛈️ Sturmfänger – genannte Rolle: <select id="stormsel"><option value="">– wählen –</option>${good.map(rid => `<option value="${rid}" ${f.storm === rid ? "selected" : ""}>${esc(roleName(rid))}</option>`).join("")}</select></label>`;
  }
  // Schritt 3 (Verteilen): Revolutionär-Paar und Sturmfänger-Rolle festlegen, bevor jemand seine Rolle sieht
  function fabledAssignHtml() {
    if (!fab("revolutionary") && !fab("stormcatcher") && !lor("tor")) return "";
    const f = fabState(), S = game.seats;
    const pair = f.revo, clash = pair && S[pair[0]] && S[pair[1]] && seatGood(S[pair[0]]) !== seatGood(S[pair[1]]);
    return `<div class="box fabassign"><h4>✨ Legenden vorbereiten</h4>
      ${fab("revolutionary") ? `${revoSelHtml()}<p class="small">Die App tauscht Rollen, damit die beiden im selben Team sind.${clash ? " ⚠️ Gerade passt es nicht – wähle neu oder mische neu." : ""}</p>` : ""}
      ${fab("stormcatcher") ? stormSelHtml() : ""}
      ${lor("tor") ? `<p class="warnmsg">🌫️ Tor: Zeig keine QR-Codes, Links oder Codes und gib das Handy nicht herum – das verrät die Rolle. Online sehen die Spieler ihre Rolle nicht.</p>` : ""}</div>`;
  }

  // Aktionen am Tag – im Bereich „Nominieren & Abstimmen“
  function fabledDayHtml() {
    if (!(game.fabled || []).length || game.phase !== "day" || game.vote) return "";
    const f = fabState(), S = game.seats, d = today();
    const alive = S.map((_, i) => i).filter(i => S[i].alive && !S[i].trav);
    let h = "";
    const req = f.req && f.req.day === game.nightNo ? f.req : null;
    if (req && fab("doomsayer") && !(f.doom || []).includes(req.by)) h += `<div class="box nomreq">📨 <b>${esc(fabName(req.by))}</b> ruft den Unheilsprophet. <button class="btn sm danger" data-fabgo="doomreq">☠️ Wer stirbt?</button> <button class="btn sm" data-fabgo="doomno">Ablehnen</button></div>`;
    if (fab("buddhist")) h += `<button class="btn sm" data-fabgo="buddhist">🧘 2 Min. Schweigen</button>`;
    if (fab("ferryman") && !f.ferry) h += `<button class="btn sm" data-fabgo="ferryman">⛴️ Heute ist der letzte Tag</button>`;
    if (fab("fiddler") && !f.fiddle) h += `<button class="btn sm" data-fabgo="fiddler">🎻 Geiger-Duell</button>`;
    if (fab("doomsayer")) {
      const free = alive.filter(i => !(f.doom || []).includes(i));
      if (alive.length >= 4 && free.length) h += `<span class="row nowrap"><select id="doomby">${free.map(i => `<option value="${i}">${esc(S[i].name)}</option>`).join("")}</select><button class="btn sm danger" data-fabgo="doomsayer">☠️ ruft den Unheilsprophet</button></span>`;
    }
    h += loricDayHtml();
    if (fab("duchess")) {
      const vis = d.duchess || [];
      h += `<div class="fabduch"><span class="small">💎 Besuchen heute die Herzogin (bis 3):</span><div class="chips">${alive.map(i => `<button class="chip ${vis.includes(i) ? "on" : ""}" data-duch="${i}">${esc(S[i].name)}</button>`).join("")}</div></div>`;
    }
    return h ? `<div class="box fabday"><h4>✨ Legenden</h4><div class="row wrap">${h}</div></div>` : "";
  }

  function bindFabled() {
    const f = fabState();
    $$("[data-fabused]").forEach(c => c.addEventListener("change", () => { f.used = f.used || {}; f.used[c.dataset.fabused] = c.checked; save(); renderSL(); }));
    $$("[data-duch]").forEach(b => b.addEventListener("click", () => { duchToggle(+b.dataset.duch); save(); renderSL(); }));
    $$("[data-angel]").forEach(b => b.addEventListener("click", () => {
      const i = +b.dataset.angel, a = f.angel || [];
      f.angel = a.includes(i) ? a.filter(x => x !== i) : [...a, i];
      save(); renderSL();
    }));
    $$("[data-duchsend]").forEach(b => b.addEventListener("click", () => {
      const i = +b.dataset.duchsend, n = +$(`[data-duchn="${i}"]`).value, x = game.seats[i];
      x.infos = [...(x.infos || []), { n: game.nightNo, t: `💎 Herzogin: Von den Besuchern waren ${n} böse.` }].slice(-10);
      hist(`💎 ${x.name} erfährt von der Herzogin: ${n} böse Besucher`);
      save(); renderSL(); toast(`🌐 An ${x.name} gesendet`);
    }));
    $("#revosel") && $("#revosel").addEventListener("change", e => {
      const v = e.target.value;
      f.revo = v === "" ? null : [+v, (+v + 1) % game.seats.length];
      if (f.revo) { if (game.step === "assign") revoFix(); hist(`🤝 Revolutionär: ${fabName(f.revo[0])} und ${fabName(f.revo[1])} sind im selben Team`); }
      save(); renderSL();
    });
    $("#stormsel") && $("#stormsel").addEventListener("change", e => { f.storm = e.target.value || null; save(); renderSL(); });
    $$("[data-fabgo]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.fabgo;
      if (k === "buddhist") { game.timer = BUDDHA_TIMER(); unlockAudio(); save(); renderSL(); }
      if (k === "ferryman") { ferryNow(); save(); renderSL(); }
      if (k === "doomsayer") doomDialog(+$("#doomby").value);
      if (k === "doomreq") doomDialog(f.req.by);
      if (k === "doomno") { f.req = null; save(); renderSL(); }
      if (k === "fiddler") fiddleDialog();
    }));
    bindLorics();
  }
  function duchToggle(i) {
    const d = today(), v = d.duchess || [];
    if (v.includes(i)) d.duchess = v.filter(x => x !== i);
    else if (v.length >= 3) { toast("Höchstens 3 Besucher pro Tag"); return false; }
    else d.duchess = [...v, i];
    return true;
  }

  // Nachrichten der Spieler-Handys
  function onFabledMsg(uid, msg) {
    const i = game.seats.findIndex(s => s.pid === uid);
    if (i < 0 || game.phase !== "day") return;
    const x = game.seats[i], f = fabState();
    if (msg.k === "duchess" && fab("duchess") && x.alive) {
      const v = today().duchess || [];
      if (v.includes(i)) return;
      if (!duchToggle(i)) { notice(`💎 ${x.name} wollte die Herzogin besuchen – es waren schon 3`); return; }
      hist(`💎 ${x.name} besucht die Herzogin`, "day");
      save(); refreshHostView(); notice(`💎 ${x.name} besucht die Herzogin`);
    }
    if (msg.k === "doom" && fab("doomsayer") && x.alive && !(f.doom || []).includes(i)) {
      f.req = { by: i, day: game.nightNo };
      save(); refreshHostView(); notice(`☠️ ${x.name} ruft den Unheilsprophet`);
    }
  }

  // Unheilsprophet: Der Rufer verlangt einen Tod – der Spielleiter wählt einen Lebenden seiner Gesinnung
  function doomDialog(by) {
    const S = game.seats, caller = S[by];
    if (!caller) return;
    const good = seatGood(caller);
    const same = S.map((_, i) => i).filter(i => S[i].alive && !S[i].trav && seatGood(S[i]) === good);
    openModal(`<h2>☠️ Unheilsprophet</h2>
      <p><b>${esc(caller.name)}</b> ruft den Unheilsprophet. Du wählst, wer stirbt – jemand aus dem <b>${good ? "guten" : "bösen"}</b> Team (auch der Rufer selbst ist möglich):</p>
      <div class="chips">${same.map(i => `<button class="chip" data-doomkill="${i}">${esc(S[i].name)} <small>${esc(roleName(S[i].role))}</small></button>`).join("")}</div>
      <div class="row end"><button class="btn" id="doomno">Abbrechen</button></div>`);
    $("#doomno").addEventListener("click", closeModal);
    $$("[data-doomkill]").forEach(c => c.addEventListener("click", () => {
      const t = S[+c.dataset.doomkill], f = fabState();
      f.doom = [...(f.doom || []), by];
      f.req = null;
      closeModal();
      hist(`☠️ ${caller.name} ruft den Unheilsprophet – ${t.name} stirbt`, "day");
      applyDeath(t, deathRule(t));
      save(); renderSL();
      toast(t.alive ? `☠️ ${t.name} überlebt` : `☠️ ${t.name} stirbt`);
    }));
  }

  // Geiger: Der Dämon wählt einen Gegenspieler, alle stimmen ab, wer gewinnt
  function fiddleDialog() {
    const S = game.seats;
    const dem = S.find(x => (x.alive || x.zfake) && ROLE_BY_ID[x.role].t === "demon");
    if (!dem) { toast("Kein lebender Dämon im Spiel"); return; }
    const opp = S.map((_, i) => i).filter(i => !S[i].trav && seatGood(S[i]));
    openModal(`<h2>🎻 Geiger-Duell</h2>
      <p>Der Dämon (<b>${esc(dem.name)}</b>) wählt heimlich einen guten Gegenspieler. Dann sagst du an: „Der Dämon fordert <i>diesen Spieler</i> heraus.“ – ohne zu sagen, wer der Dämon ist. Danach debattieren alle und stimmen ab, wer von beiden gewinnt.</p>
      <label>Gegenspieler: <select id="fidopp">${opp.map(i => `<option value="${i}">${esc(S[i].name)}</option>`).join("")}</select></label>
      <p class="small">Wer bekommt die Mehrheit?</p>
      <div class="row wrap"><button class="btn danger" id="fidevil">😈 Der Dämon (${esc(dem.name)})</button><button class="btn primary" id="fidgood">😇 Der Gegenspieler</button></div>
      <div class="row end"><button class="btn" id="fidno">Abbrechen</button></div>`);
    $("#fidno").addEventListener("click", closeModal);
    const done = team => {
      const o = S[+$("#fidopp").value];
      const reason = `🎻 Geiger-Duell: ${dem.name} (Dämon) gegen ${o.name} – die Mehrheit stimmt für ${team === "good" ? o.name : dem.name}.`;
      fabState().fiddle = `${dem.name} gegen ${o.name} – ${team === "good" ? "Gut" : "Böse"} gewinnt`;
      game.jinxWin = { winner: team, reason };
      hist(reason, "day");
      closeModal(); save(); renderSL();
    };
    $("#fidevil").addEventListener("click", () => done("evil"));
    $("#fidgood").addEventListener("click", () => done("good"));
  }

  // Für alle sichtbar (Handys und Marktplatz)
  function fabledPublic() {
    if (!(game.fabled || []).length) return null;
    const f = game.fab || {};
    const out = {};
    if (fab("revolutionary") && f.revo) out.revo = f.revo;
    if (lor("godofug") && f.ug !== undefined && f.ug !== null) out.ug = f.ug;
    if (fab("djinn")) out.jinx = djinnJinxes().map(j => [j[0], j[1], j[2]]);
    if (game.phase === "day" && game.days && game.seats.length) {
      // Firebase speichert keine leeren Listen – darum zusätzlich ein Schalter
      if (fab("duchess")) { out.duchOn = true; out.duch = today().duchess || []; }
      if (fab("doomsayer")) { out.doomOn = true; out.doom = f.doom || []; out.doomOk = playerSeats().filter(x => x.alive).length >= 4; }
    }
    return out;
  }
  // Legenden-Liste auf dem Handy: Name, Regel und was sie für mich bedeutet
  function fabledNetbarHtml(p, nameOf) {
    if (!p || !(p.fabled || []).length) return "";
    const x = p.fabx || {};
    let h = `<details class="nb-fab"><summary>✨ Legenden: ${p.fabled.map(id => `${(ROLE_BY_ID[id] || {}).ic || ""} ${esc(roleName(id))}`).join(", ")}</summary>
      ${p.fabled.map(id => `<p><b>${(ROLE_BY_ID[id] || {}).ic || ""} ${esc(roleName(id))}:</b> ${esc(ROLE_BY_ID[id] ? ROLE_BY_ID[id].a : "")}${FAB_PLAYER[id] ? `<br><span class="small">👉 ${esc(FAB_PLAYER[id])}</span>` : ""}</p>`).join("")}
      ${(x.jinx || []).length ? `<p class="small"><b>🧞 Jinxes dieser Rollenliste:</b></p>${x.jinx.map(j => `<p class="small"><b>${esc(roleName(j[0]))} + ${esc(roleName(j[1]))}:</b> ${esc(j[2])}</p>`).join("")}` : ""}
    </details>`;
    if (x.ug !== undefined && x.ug !== null) h += `<p class="small">🎩 Ug-Hut trägt <b>${esc(nameOf(x.ug))}</b> – nur einsilbige Wörter, stimmt doppelt.</p>`;
    if (p.tv && p.tv.vote && p.tv.vote.wig !== undefined && p.tv.vote.wig !== null) h += `<p class="small">🎤 Big Wig: Gerade darf nur <b>${esc(nameOf(p.tv.vote.wig))}</b> sprechen.</p>`;
    if (x.revo) h += `<p class="small">🤝 Revolutionär: <b>${esc(nameOf(x.revo[0]))}</b> und <b>${esc(nameOf(x.revo[1]))}</b> sind im selben Team.</p>`;
    return h;
  }
  // Knöpfe auf dem Spieler-Handy (Herzogin besuchen, Unheilsprophet rufen)
  function fabledPhoneHtml(mine) {
    const ps = pubState, x = ps && ps.fabx;
    if (!x || ps.phase !== "day" || !mine || mine.s === undefined || !store.get("botc.online", null)) return "";
    const me = (ps.seats || [])[mine.s];
    if (!me || !me.a) return "";
    let h = "";
    const duch = x.duch || [], doom = x.doom || [];
    if (x.duchOn) h += (duch.includes(mine.s) ? `<p class="small">💎 Du besuchst heute die Herzogin – nachts erfährst du eine Zahl.</p>`
      : duch.length >= 3 ? `<p class="small">💎 Die Herzogin hat heute schon 3 Besucher.</p>`
      : `<button class="btn" data-fabphone="duchess">💎 Herzogin besuchen <small>(${duch.length}/3)</small></button>`);
    if (x.doomOn && x.doomOk && !doom.includes(mine.s)) h += `<button class="btn danger" data-fabphone="doom">☠️ Unheilsprophet rufen</button><p class="small">Sag es laut – dann stirbt jemand aus <b>deinem</b> Team. Nur einmal im Spiel.</p>`;
    return h ? `<section class="panel pvote"><h2>✨ Legenden</h2><div class="row wrap">${h}</div></section>` : "";
  }
  function bindFabledPhone() {
    $$("[data-fabphone]").forEach(b => b.addEventListener("click", async () => {
      const k = b.dataset.fabphone;
      if (k === "doom" && !confirm("Wirklich den Unheilsprophet rufen? Dann stirbt jemand aus deinem Team.")) return;
      const ok = await sendToHost({ type: "fabled", k });
      toast(ok ? (k === "doom" ? "☠️ Gesendet – der Spielleiter entscheidet" : "💎 Du besuchst die Herzogin") : "Keine Verbindung – sag es am Tisch.");
    }));
  }

  // Einrichtung: passende Legenden vorschlagen
  function fabledSuggestHtml() {
    const tips = [];
    const has = id => (game.fabled || []).includes(id);
    if (game.count < 7 && !has("f_toymaker")) tips.push(["f_toymaker", `Nur ${game.count} Spieler: Ohne Spielzeugmacher erfahren die Bösen nichts voneinander.`]);
    if (djinnJinxes().length && !has("f_djinn")) tips.push(["f_djinn", `Auf der Rollenliste gibt es ${djinnJinxes().length} Jinx${djinnJinxes().length === 1 ? "" : "es"} – der Dschinn macht sie für alle bekannt.`]);
    const evilMakers = ["mezepheles", "goon", "snakecharmer", "fanggu", "pithag", "bountyhunter", "cultleader"];
    if (game.selected.some(id => evilMakers.includes(id)) && !has("f_spiritofivory")) tips.push(["f_spiritofivory", "Eine Rolle kann Gute böse machen – der Geist aus Elfenbein begrenzt das auf einen."]);
    if (!has("f_angel") && !has("f_buddhist")) tips.push(["f_buddhist", "Neulinge dabei? Der Buddhist gibt ihnen jeden Morgen 2 Minuten zum Reden (oder der Engel schützt sie)."]);
    return tips.length ? `<div class="box fabtips"><p class="small"><b>💡 Passend für eure Runde:</b></p>${tips.map(([id, t]) => `<p class="small"><button class="chip" data-fabled="${id}">${ROLE_BY_ID[id].ic} ${esc(ROLE_BY_ID[id].de)}</button> ${esc(t)}</p>`).join("")}</div>` : "";
  }
