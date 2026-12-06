
  // =====================================================================
  //  LORICS – Sonderregeln für ein ganzes Spiel (wie Legenden, Kennung l_…)
  // =====================================================================
  const lor = id => (game.fabled || []).includes("l_" + id);

  Object.assign(FAB_PLAYER, {
    l_bigwig: "Wirst du nominiert, wählst du einen Spieler: Nur er darf bis zur Abstimmung reden – und muss überzeugt sein, dass du gut bist, sonst kann er sterben.",
    l_pope: "Manche guten Rollen gibt es doppelt. Zwei Spieler, die dieselbe gute Rolle behaupten, können also beide die Wahrheit sagen.",
    l_hindu: "Die ersten 4, die sterben, kommen sofort als Reisende zurück – mit derselben Gesinnung.",
    l_zenomancer: "Manche Spieler bekommen ein geheimes Ziel. Wer es erreicht, bekommt eine wahre Info.",
    l_ventriloquist: "Bist du bei deiner Nominierung überzeugend verrückt, eine andere Rolle zu sein, überlebst du eine Hinrichtung heute vielleicht.",
    l_tor: "Du kennst deine Rolle und dein Team nicht! Du erfährst sie erst, wenn du stirbst. Achte darauf, wann du geweckt wirst.",
    l_godofug: "Wer den Ug-Hut trägt, darf nur einsilbige Wörter sagen, stimmt aber doppelt. Wer sich verspricht, gibt den Hut weiter.",
    l_knaves: "Es gibt 2 Spielleiter: Einer lügt bei Infos, einer sagt die Wahrheit. Einmal im Spiel können sie tauschen."
  });

  // Tor: Lebende Spieler kennen ihre Rolle nicht – keine Schergen-/Dämon-Info
  const torHidden = seat => lor("tor") && seat && seat.alive && !seat.trav;
  function torCardHtml(info, newInfoHtml, oldInfoHtml, madHtml) {
    return `<div class="rolecard tor">
        <div class="rc-head">
          ${info.n ? `<div class="rc-for">Für: ${esc(info.n)}</div>` : ""}
          <div class="rc-icon">🌫️</div>
          <div class="rc-name">Unbekannt</div>
          <div class="rc-team">Tor: Du kennst deine Rolle und dein Team nicht</div>
        </div>
        <div class="rc-body">${madHtml}${newInfoHtml}
          <div class="box ability"><h4>Was du tun kannst</h4><p>Deine Fähigkeit wirkt trotzdem – der Spielleiter weckt dich, wenn du etwas tun sollst. Achte darauf, wann das passiert: Das verrät dir, wer du sein könntest. Wenn du stirbst, erfährst du deine Rolle.</p></div>
          ${oldInfoHtml}</div></div>`;
  }

  // Gott von Ug: Der Hutträger stimmt doppelt
  const ugWeight = i => lor("godofug") && fabState().ug === i ? 2 : 1;

  // Bauchredner: Heute überlebt dieser Spieler eine Hinrichtung
  function ventRule(x) {
    if (!lor("ventriloquist") || game.phase !== "day") return null;
    const d = today(), i = game.seats.indexOf(x);
    return d.vent === i && i >= 0 ? { dies: false, why: "🗣️ Bauchredner – war bei seiner Nominierung verrückt als neue Rolle und überlebt" } : null;
  }

  // Hindu: Die ersten 4 Toten werden als Reisende wiedergeboren
  function hinduNote(x) {
    if (!lor("hindu") || !x || x.alive || x.trav) return;
    const f = fabState(), i = game.seats.indexOf(x), l = f.hindu || [];
    if (i < 0 || l.length >= 4 || l.some(h => h.i === i)) return;
    f.hindu = [...l, { i, done: false }];
    toast(`♻️ Hindu: ${x.name} wird als Reisender wiedergeboren – Rolle im Kasten „Legenden“ wählen`);
  }
  function hinduDialog(i) {
    const x = game.seats[i];
    if (!x) return;
    const good = seatGood(x);
    const trav = ROLES.filter(r => r.t === "traveller");
    openModal(`<h2>♻️ ${esc(x.name)} wird wiedergeboren</h2>
      <p>Als Reisender – <b>${good ? "gut" : "böse"}</b> wie vorher (war ${esc(roleName(x.role))}).</p>
      <label>Reisenden-Rolle: <select id="hindurole">${trav.map(r => `<option value="${r.id}">${r.ic} ${esc(r.de)}</option>`).join("")}</select></label>
      <p class="small" id="hindutext"></p>
      <div class="row end"><button class="btn" id="hinduno">Abbrechen</button><button class="btn primary" id="hinduok">♻️ Wiedergeboren</button></div>`);
    const txt = () => { const r = ROLE_BY_ID[$("#hindurole").value]; $("#hindutext").textContent = r ? r.a : ""; };
    $("#hindurole").addEventListener("change", txt); txt();
    $("#hinduno").addEventListener("click", closeModal);
    $("#hinduok").addEventListener("click", () => {
      const r = $("#hindurole").value, f = fabState();
      x.prevRole = x.role; x.role = r; x.trav = true; x.align = good ? "g" : "e"; x.alive = true; x.ghost = true; x.marks = [];
      (f.hindu || []).forEach(h => { if (h.i === i) h.done = true; });
      hist(`♻️ Hindu: ${x.name} ist als ${roleName(r)} (${good ? "gut" : "böse"}) wiedergeboren`);
      closeModal(); save(); renderSL();
    });
  }

  // Zeilen im Legenden-Kasten
  function loricRow(k) {
    const f = fabState(), S = game.seats;
    let st = "", x = "", need = false;
    if (k === "godofug") {
      st = f.ug !== undefined && f.ug !== null && S[f.ug] ? `🎩 ${esc(fabName(f.ug))}` : "⚠️ Hut vergeben";
      need = !(f.ug !== undefined && f.ug !== null);
      x = `<label class="small">🎩 Ug-Hut trägt: <select id="ugsel"><option value="">– niemand –</option>${S.map((s, i) => `<option value="${i}" ${f.ug === i ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
        <p class="small">Die App zählt seine Stimme doppelt. Verspricht er sich, wähl hier den neuen Träger.</p>`;
    }
    if (k === "hindu") {
      const l = f.hindu || [], open = l.filter(h => !h.done);
      need = open.length > 0;
      st = `${l.length - open.length}/4 wiedergeboren${open.length ? ` · ⚠️ ${open.length} offen` : ""}`;
      x = l.length ? l.map(h => `<p class="small">${h.done ? "✔" : "⚠️"} ${esc(fabName(h.i))}${h.done ? ` ist jetzt ${esc(roleName(S[h.i].role))}` : ` <button class="btn sm primary" data-hindu="${h.i}">♻️ als Reisender zurück</button>`}</p>`).join("") : `<p class="small">Die App merkt sich die ersten 4 Toten.</p>`;
    }
    if (k === "zenomancer") {
      const l = f.zeno || [];
      st = l.length ? `${l.filter(z => z.done).length}/${l.length} Ziele erreicht` : "⚠️ Ziele vergeben";
      need = !l.length;
      x = l.map((z, n) => `<p class="small">${z.done ? "✔" : "🎯"} <b>${esc(fabName(z.i))}:</b> ${esc(z.goal)} ${z.done ? "" : `<button class="btn sm" data-zenodone="${n}">erreicht → Info</button>`}</p>`).join("")
        + `<div class="row wrap"><select id="zenoi">${S.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join("")}</select><input id="zenogoal" placeholder="Ziel, z. B. „Nominiere eine Frau“"><button class="btn sm" id="zenoadd">🎯 Ziel geben</button></div>
        <p class="small">Online geht das Ziel gleich aufs Handy des Spielers.</p>`;
    }
    if (k === "knaves") {
      st = f.used && f.used.knaves ? "✔ haben getauscht" : "noch nicht getauscht";
      x = `<p class="small">Bei Infos aus Fähigkeiten wählt jeder Spieler, welcher Spielleiter sie gibt. Regeln, Nominierungen und Schergen-Info sind immer wahr.</p>
        <label class="fabchk"><input type="checkbox" data-fabused="knaves" ${f.used && f.used.knaves ? "checked" : ""}> Die Spielleiter haben in der Abenddämmerung getauscht</label>`;
    }
    if (k === "pope") {
      const dup = [...new Set(game.selected.filter((id, n) => game.selected.indexOf(id) !== n))];
      st = dup.length ? `doppelt: ${dup.map(id => esc(roleName(id))).join(", ")}` : "keine doppelte Rolle";
      x = `<p class="small">Doppelte Rollen legst du in Schritt 2 fest. Bluffs dürfen hier auch Rollen sein, die im Spiel sind.</p>`;
    }
    if (k === "tor") {
      st = "Rollen verdeckt";
      x = `<p class="small">Keine Schergen- und Dämon-Info. Online sehen lebende Spieler ihre Rolle nicht – erst wenn sie sterben. Ohne Handy: Wer heute Nacht stirbt, dem zeigst du „DU BIST“, seine Rolle und Daumen hoch (gut) oder runter (böse).</p>`;
    }
    if (k === "ventriloquist") {
      const v = game.phase === "day" ? today().vent : undefined;
      st = v !== undefined && v !== null && S[v] ? `heute geschützt: ${esc(fabName(v))}` : "";
      x = `<p class="small">Am Tag kannst du bei „Nominieren &amp; Abstimmen“ festlegen, wer heute eine Hinrichtung überlebt.</p>`;
    }
    if (k === "bigwig") {
      st = "Sprecher bei jeder Abstimmung";
      x = `<p class="small">Bei jeder Abstimmung wählst du den Sprecher. Ist er nicht überzeugend, kann er sterben – Knopf in der Abstimmung.</p>`;
    }
    if (k === "gardener") st = "du verteilst die Rollen";
    if (k === "bootlegger") st = "Hausregeln";
    return { st, x, need };
  }

  // Am Tag (Bauchredner)
  function loricDayHtml() {
    if (!lor("ventriloquist")) return "";
    const S = game.seats, d = today();
    return `<span class="row nowrap"><label class="small">🗣️ Bauchredner – überlebt heute eine Hinrichtung: <select id="ventsel"><option value="">– niemand –</option>${S.map((s, i) => s.alive ? `<option value="${i}" ${d.vent === i ? "selected" : ""}>${esc(s.name)}</option>` : "").join("")}</select></label></span>`;
  }
  // Während einer Abstimmung (Big Wig)
  function loricVoteHtml() {
    const v = game.vote;
    if (!v || !lor("bigwig")) return "";
    const S = game.seats;
    return `<div class="box fabday"><h4>🎤 Big Wig</h4>
      <label class="small">${esc(S[v.on].name)} wählt, wer sprechen darf: <select id="wigsel"><option value="">– wählen –</option>${S.map((s, i) => i === v.on ? "" : `<option value="${i}" ${v.wig === i ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
      ${v.wig !== undefined && v.wig !== null && S[v.wig] ? `<p class="small">Nur <b>${esc(S[v.wig].name)}</b> spricht – und muss überzeugt sein, dass ${esc(S[v.on].name)} gut ist.</p>
        <button class="btn sm danger" id="wigkill">💀 War nicht überzeugend → ${esc(S[v.wig].name)} stirbt</button>` : ""}</div>`;
  }

  function bindLorics() {
    const f = fabState();
    $("#ugsel") && $("#ugsel").addEventListener("change", e => {
      const v = e.target.value;
      f.ug = v === "" ? null : +v;
      if (f.ug !== null) hist(`🎩 Ug-Hut: ${fabName(f.ug)} trägt jetzt den Hut`);
      save(); renderSL();
    });
    $$("[data-hindu]").forEach(b => b.addEventListener("click", () => hinduDialog(+b.dataset.hindu)));
    $("#zenoadd") && $("#zenoadd").addEventListener("click", () => {
      const i = +$("#zenoi").value, goal = $("#zenogoal").value.trim(), x = game.seats[i];
      if (!goal) { toast("Bitte ein Ziel eintragen"); return; }
      f.zeno = [...(f.zeno || []), { i, goal, done: false }];
      x.infos = [...(x.infos || []), { n: game.nightNo, t: `🎯 Zenomant – dein Ziel: ${goal}. Erreichst du es, bekommst du eine wahre Info.` }].slice(-10);
      hist(`🎯 Zenomant: ${x.name} bekommt das Ziel „${goal}“`);
      save(); renderSL();
    });
    $$("[data-zenodone]").forEach(b => b.addEventListener("click", () => {
      const z = f.zeno[+b.dataset.zenodone], x = game.seats[z.i];
      openModal(`<h2>🎯 ${esc(x.name)} hat das Ziel erreicht</h2><p class="small">Ziel: ${esc(z.goal)}</p>
        <label>Welche wahre Info bekommt ${esc(x.name)}?<textarea id="zenoinfo" rows="3"></textarea></label>
        <div class="row end"><button class="btn" id="zenono">Abbrechen</button><button class="btn primary" id="zenook">✔ Info geben</button></div>`);
      $("#zenono").addEventListener("click", closeModal);
      $("#zenook").addEventListener("click", () => {
        const t = $("#zenoinfo").value.trim();
        z.done = true;
        if (t) x.infos = [...(x.infos || []), { n: game.nightNo, t: `🎯 Ziel erreicht – wahre Info: ${t}` }].slice(-10);
        hist(`🎯 Zenomant: ${x.name} hat das Ziel erreicht${t ? ` – Info: ${t}` : ""}`);
        closeModal(); save(); renderSL();
      });
    }));
    $("#ventsel") && $("#ventsel").addEventListener("change", e => {
      const v = e.target.value, d = today();
      d.vent = v === "" ? null : +v;
      if (d.vent !== null) hist(`🗣️ Bauchredner: ${fabName(d.vent)} überlebt heute eine Hinrichtung`, "day");
      save(); renderSL();
    });
    $("#wigsel") && $("#wigsel").addEventListener("change", e => { const v = e.target.value; game.vote.wig = v === "" ? null : +v; save(); renderSL(); });
    $("#wigkill") && $("#wigkill").addEventListener("click", () => {
      const t = game.seats[game.vote.wig];
      hist(`🎤 Big Wig: ${t.name} war nicht überzeugend und stirbt`, "day");
      applyDeath(t, deathRule(t)); save(); renderSL();
    });
    // Papst: doppelte gute Rolle in Schritt 2
    $("#popeadd") && $("#popeadd").addEventListener("click", () => {
      const id = $("#popesel").value;
      if (!id) return;
      game.selected = [...game.selected, id]; refreshHidden(); save(); renderSL();
      toast(`➕ ${roleName(id)} ist jetzt doppelt – nimm dafür eine andere Rolle heraus`);
    });
    $$("[data-popedel]").forEach(b => b.addEventListener("click", () => {
      const id = b.dataset.popedel, k = game.selected.lastIndexOf(id);
      if (k >= 0) game.selected.splice(k, 1);
      save(); renderSL();
    }));
  }

  // Schritt 2: Papst – doppelte gute Rollen
  function popeSetupHtml() {
    if (!lor("pope")) return "";
    const good = [...new Set(game.selected)].filter(id => ROLE_BY_ID[id] && ["townsfolk", "outsider"].includes(ROLE_BY_ID[id].t));
    const dup = [...new Set(game.selected.filter((id, n) => game.selected.indexOf(id) !== n))];
    return `<div class="box fabassign"><h4>⛪ Papst: doppelte gute Rollen</h4>
      ${dup.length ? `<p class="small">Doppelt: ${dup.map(id => `<button class="chip on" data-popedel="${id}">${esc(roleName(id))} ✕</button>`).join(" ")}</p>` : ""}
      ${good.length ? `<div class="row wrap"><select id="popesel">${good.map(id => `<option value="${id}">${esc(roleName(id))}</option>`).join("")}</select><button class="btn sm" id="popeadd">➕ doppelt ins Spiel</button></div>` : `<p class="small">Wähle erst gute Rollen aus.</p>`}
      <p class="small">Eine doppelte Rolle zählt wie eine zusätzliche Rolle – nimm dafür eine andere heraus.</p></div>`;
  }
