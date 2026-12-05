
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

  // Bei Spielbeginn
  function fabledGameStart() {
    game.fab = { doom: [], used: {}, ivory: evilCount() };
  }

  // Sturmfänger: Die genannte gute Rolle kann nur durch Hinrichtung sterben
  let execDeath = false;
  const stormSafe = x => fab("stormcatcher") && fabState().storm && x.role === fabState().storm && !execDeath;
  function execRule(x) { execDeath = true; try { return deathRule(x); } finally { execDeath = false; } }

  // Spielzeugmacher: Böse bekommen ihre Start-Infos auch unter 7 Spielern
  const evilInfoAllowed = () => playerSeats().length >= 7 || fab("toymaker");

  // Wächter: ein Außenseiter mehr oder weniger ist erlaubt
  function sentinelExpected(exp) {
    if (!fab("sentinel")) return exp;
    const outs = [...new Set(exp.outsider.flatMap(o => [o - 1, o, o + 1]))].filter(o => o >= 0).sort((a, b) => a - b);
    const sum = exp.townsfolk[0] + exp.outsider[0];
    return { ...exp, outsider: outs, townsfolk: outs.map(o => sum - o) };
  }

  // Hinweis im Nacht-Schritt
  function fabledStepNote(id) {
    const r = ROLE_BY_ID[id];
    if (!r) return "";
    let h = "";
    if (fab("toymaker") && r.t === "demon" && game.nightNo > 1) {
      const rested = (game.acts || []).some(a => a.step === id && a.night > 1 && !a.undone && (a.skip || !(a.picks || []).length));
      h += `<p class="jinxnote">🧸 <b>Spielzeugmacher:</b> Der Dämon darf heute auf den Angriff verzichten (dann „niemand“). ${rested ? "Hat er schon einmal ✔" : "<b>Muss er noch mindestens einmal tun!</b>"}</p>`;
    }
    return h;
  }

  // Tagesbeginn: Buddhist-Timer, Fährmann
  function fabledDayStart() {
    const f = fabState(), alive = playerSeats().filter(x => x.alive).length;
    if (fab("buddhist") && !(game.timer && game.timer.running))
      game.timer = { running: true, end: Date.now() + 120000, left: 0, rang: false, label: "🧘 Buddhist: Erfahrene schweigen", endMsg: "Die 2 Minuten sind um – jetzt dürfen alle reden." };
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

  // Kasten im Grimoire
  function fabledBoxHtml() {
    const list = game.fabled || [];
    if (!list.length) return "";
    const f = fabState(), S = game.seats, isDay = game.phase === "day", started = S.length && game.step !== "setup";
    const opts = (idx, sel) => idx.map(i => `<option value="${i}" ${i === sel ? "selected" : ""}>${esc(S[i].name)}</option>`).join("");
    const all = S.map((_, i) => i), alive = all.filter(i => S[i].alive && !S[i].trav);
    const check = (k, label) => `<label class="fabchk"><input type="checkbox" data-fabused="${k}" ${f.used && f.used[k] ? "checked" : ""}> ${label}</label>`;
    const parts = list.map(id => {
      const r = ROLE_BY_ID[id];
      if (!r) return "";
      let x = "";
      const k = id.slice(2);
      if (started) {
        if (k === "toymaker") {
          const rested = (game.acts || []).some(a => a.night > 1 && !a.undone && ROLE_BY_ID[a.step] && ROLE_BY_ID[a.step].t === "demon" && (a.skip || !(a.picks || []).length));
          x = `<p class="small">${rested ? "✔ Der Dämon hat schon einmal verzichtet." : "⚠️ Der Dämon hat noch nicht verzichtet – das muss er mindestens einmal."}${playerSeats().length < 7 ? " Schergen- und Dämon-Info gibt es auch in dieser kleinen Runde." : ""}</p>`;
        }
        if (k === "buddhist") x = `<button class="btn sm" data-fabgo="buddhist">🧘 2 Minuten Schweigen starten</button>`;
        if (k === "ferryman") x = f.ferry ? `<p class="small">✔ An Tag ${f.ferry} haben alle Toten ihre Stimme zurückbekommen.</p>`
          : isDay ? `<p class="small">Bei 3 Lebenden passiert es automatisch. Ist heute aus anderem Grund der letzte Tag:</p><button class="btn sm" data-fabgo="ferryman">⛴️ Heute ist der letzte Tag</button>` : `<p class="small">Passiert automatisch am Tag mit 3 Lebenden.</p>`;
        if (k === "doomsayer") {
          const free = alive.filter(i => !(f.doom || []).includes(i));
          x = (f.doom || []).length ? `<p class="small">Schon gerufen: ${f.doom.map(i => esc(fabName(i))).join(", ")}</p>` : "";
          if (isDay && alive.length >= 4 && free.length) x += `<div class="row wrap"><select id="doomby">${opts(free)}</select><button class="btn sm danger" data-fabgo="doomsayer">☠️ ruft den Unheilsprophet</button></div>`;
          else if (isDay && alive.length < 4) x += `<p class="small">Nur noch ${alive.length} leben – nicht mehr möglich (erst ab 4).</p>`;
        }
        if (k === "fiddler") x = f.fiddle ? `<p class="small">✔ Duell war: ${esc(f.fiddle)}</p>` : isDay ? `<button class="btn sm" data-fabgo="fiddler">🎻 Der Dämon fordert zum Duell</button>` : "";
        if (k === "revolutionary") {
          const pair = f.revo;
          const clash = pair && S[pair[0]] && S[pair[1]] && seatGood(S[pair[0]]) !== seatGood(S[pair[1]]);
          x = `<div class="row wrap"><label class="small">Paar ab Platz: <select id="revosel"><option value="">– wählen –</option>${S.map((s, i) => `<option value="${i}" ${pair && pair[0] === i ? "selected" : ""}>${esc(s.name)} + ${esc(S[(i + 1) % S.length].name)}</option>`).join("")}</select></label></div>
            ${pair ? `<p class="small">🤝 Alle wissen: <b>${esc(fabName(pair[0]))}</b> und <b>${esc(fabName(pair[1]))}</b> sind im selben Team.</p>` : ""}
            ${clash ? `<p class="warnmsg">⚠️ Die beiden haben gerade verschiedene Gesinnungen!</p>` : ""}
            ${check("revolutionary", "Einer hat schon einmal falsch registriert")}`;
        }
        if (k === "duchess") {
          if (isDay) {
            const vis = today().duchess || [];
            x = `<p class="small">Wer besucht heute die Herzogin? (bis zu 3)</p><div class="chips">${alive.map(i => `<button class="chip ${vis.includes(i) ? "on" : ""}" data-duch="${i}">${esc(S[i].name)}</button>`).join("")}</div>`;
          } else {
            const vis = ((game.days || {})[game.nightNo - 1] || {}).duchess || [];
            const ev = vis.filter(i => S[i] && !seatGood(S[i])).length;
            x = vis.length ? `<p class="small">Besucher von gestern: <b>${vis.map(i => esc(fabName(i))).join(", ")}</b> – davon böse: <b>${ev}</b>. Weck jeden und zeig ihm die Zahl – <b>einer</b> bekommt eine falsche Zahl.</p>` : `<p class="small">Gestern hat niemand die Herzogin besucht.</p>`;
          }
        }
        if (k === "spiritofivory") {
          const now = evilCount(), start = f.ivory || 0;
          x = `<p class="small">Böse jetzt: <b>${now}</b> (zu Beginn ${start}).${now > start + 1 ? ` <span class="error">⚠️ Mehr als ein zusätzlicher Böser!</span>` : now === start + 1 ? " Kein weiterer Guter darf mehr böse werden." : ""}</p>`;
        }
        if (k === "angel") x = `<p class="small">Neue Spieler antippen:</p><div class="chips">${all.filter(i => !S[i].trav).map(i => `<button class="chip ${(f.angel || []).includes(i) ? "on" : ""}" data-angel="${i}">😇 ${esc(S[i].name)}</button>`).join("")}</div>`;
        if (k === "fibbin") x = check("fibbin", "Falsche Info wurde schon gegeben");
        if (k === "deusexfiasco") x = check("deusexfiasco", "Fehler schon zugegeben");
        if (k === "hellslibrarian") x = `<p class="small">Wer trotz Bitte um Ruhe redet, bekommt den Marker „etwas Schlimmes“ – z. B. heute Nacht vergiftet oder bei der Abstimmung ohne Stimme.</p>`;
        if (k === "djinn") {
          const l = djinnJinxes();
          x = l.length ? `<details><summary class="small">🔗 ${l.length} Jinx${l.length === 1 ? "" : "es"} dieser Rollenliste – alle sehen sie</summary>${l.map(j => `<p class="small"><b>${esc(roleName(j[0]))} + ${esc(roleName(j[1]))}:</b> ${esc(j[2])}</p>`).join("")}</details>` : `<p class="small">Auf dieser Rollenliste gibt es keine Jinxes.</p>`;
        }
        if (k === "stormcatcher") {
          const good = [...new Set(scriptRoleIds())].filter(rid => ROLE_BY_ID[rid] && ["townsfolk", "outsider"].includes(ROLE_BY_ID[rid].t));
          const holder = f.storm && S.find(s => s.role === f.storm);
          x = `<label class="small">Genannte Rolle: <select id="stormsel"><option value="">– wählen –</option>${good.map(rid => `<option value="${rid}" ${f.storm === rid ? "selected" : ""}>${esc(roleName(rid))}</option>`).join("")}</select></label>
            ${f.storm ? `<p class="small">${holder ? `⛈️ <b>${esc(holder.name)}</b> kann nur durch Hinrichtung sterben (die App beachtet das). Die Bösen erfahren in der ersten Nacht, wer es ist.` : "Die Rolle ist nicht im Spiel."}</p>` : ""}`;
        }
      }
      return `<div class="fabitem"><p>${roleChip(id)} ${esc(r.a)}</p>${x}</div>`;
    });
    return `<div class="box fabbox"><h4>✨ Legenden (öffentlich ansagen)</h4>${parts.join("")}</div>`;
  }

  function bindFabled() {
    const f = fabState();
    $$("[data-fabused]").forEach(c => c.addEventListener("change", () => { f.used = f.used || {}; f.used[c.dataset.fabused] = c.checked; save(); }));
    $$("[data-duch]").forEach(b => b.addEventListener("click", () => {
      const d = today(), i = +b.dataset.duch;
      const v = d.duchess || [];
      if (v.includes(i)) d.duchess = v.filter(x => x !== i);
      else if (v.length >= 3) { toast("Höchstens 3 Besucher pro Tag"); return; }
      else d.duchess = [...v, i];
      save(); renderSL();
    }));
    $$("[data-angel]").forEach(b => b.addEventListener("click", () => {
      const i = +b.dataset.angel, a = f.angel || [];
      f.angel = a.includes(i) ? a.filter(x => x !== i) : [...a, i];
      save(); renderSL();
    }));
    $("#revosel") && $("#revosel").addEventListener("change", e => {
      const v = e.target.value;
      f.revo = v === "" ? null : [+v, (+v + 1) % game.seats.length];
      if (f.revo) hist(`🤝 Revolutionär: ${fabName(f.revo[0])} und ${fabName(f.revo[1])} sind im selben Team`);
      save(); renderSL();
    });
    $("#stormsel") && $("#stormsel").addEventListener("change", e => { f.storm = e.target.value || null; save(); renderSL(); });
    $$("[data-fabgo]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.fabgo;
      if (k === "buddhist") {
        game.timer = { running: true, end: Date.now() + 120000, left: 0, rang: false, label: "🧘 Buddhist: Erfahrene schweigen", endMsg: "Die 2 Minuten sind um – jetzt dürfen alle reden." };
        unlockAudio(); save(); renderSL();
      }
      if (k === "ferryman") { ferryNow(); save(); renderSL(); }
      if (k === "doomsayer") doomDialog(+$("#doomby").value);
      if (k === "fiddler") fiddleDialog();
    }));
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
    if (fab("djinn")) out.jinx = djinnJinxes().map(j => [j[0], j[1], j[2]]);
    return out;
  }
  function fabledPublicHtml(p, nameOf) {
    const x = p && p.fabx;
    if (!x) return "";
    let h = "";
    if (x.revo) h += `<p class="small">🤝 Revolutionär: <b>${esc(nameOf(x.revo[0]))}</b> und <b>${esc(nameOf(x.revo[1]))}</b> sind im selben Team.</p>`;
    if ((x.jinx || []).length) h += `<details class="small"><summary>🧞 Dschinn: ${x.jinx.length} Jinx${x.jinx.length === 1 ? "" : "es"} dieser Rollenliste</summary>${x.jinx.map(j => `<p><b>${esc(roleName(j[0]))} + ${esc(roleName(j[1]))}:</b> ${esc(j[2])}</p>`).join("")}</details>`;
    return h;
  }
