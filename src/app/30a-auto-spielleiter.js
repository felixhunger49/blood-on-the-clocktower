  // =====================================================================
  //  AUTO-SPIELLEITER (Trouble Brewing): Die App leitet das Spiel selbst,
  //  der Spielleiter kann mitspielen. Das Spielleiter-Gerät zeigt dabei nichts Geheimes.
  // =====================================================================
  // Skripte, die der Auto-Spielleiter kann
  const AUTO_EDS = ["tb", "bmr"];
  const autoEd = () => (game.auto && AUTO_EDS.includes(game.auto.ed) ? game.auto.ed : "tb");
  const autoEdName = () => EDITIONS[autoEd()].name;
  const edHas = (ed, id) => !!(ROLE_BY_ID[id] && ROLE_BY_ID[id].ed === ed);
  const AUTO_CFG = { talk: 5, noms: 5, vote: 20 };
  const autoOn = () => !!(game.auto && game.auto.on);
  // Läuft gerade ein automatisches Spiel?
  const autoRun = () => autoOn() && !!game.online && game.step === "grim" && game.seats.length > 0 && !game.winner;
  const autoNight = () => autoRun() && game.phase === "night";
  // Spielleiter-Ansicht gesperrt (außer der Spielleiter will ausdrücklich ins Grimoire schauen)
  const autoLocked = () => autoOn() && !game.auto.peek;
  const autoCfg = () => Object.assign({}, AUTO_CFG, (game.auto && game.auto.cfg) || {});
  const humanSeats = () => game.seats.map((x, i) => i).filter(i => game.seats[i].pid && !isBot(game.seats[i]));
  const readyNeed = () => Math.floor(Math.max(1, humanSeats().length) / 2) + 1;

  // Öffentliche Ansagen (alle Handys sehen sie)
  function autoNews(text, quiet) {
    const A = game.auto;
    A.nid = (A.nid || 0) + 1;
    A.news = [...(A.news || []), { id: A.nid, t: text, ...(quiet ? { q: 1 } : {}) }].slice(-30);
    hist("📢 " + text);
  }

  // Was die Handys vom Auto-Spielleiter wissen dürfen
  function autoPublic() {
    if (!autoOn()) return null;
    const A = game.auto, D = A.day;
    return {
      ph: autoRun() ? (game.phase === "day" && D ? D.phase : "night") : game.winner ? "end" : "lobby",
      until: D && D.phase !== "vote" ? D.until || 0 : 0,
      vu: D && D.voteUntil ? D.voteUntil : 0,
      rdy: D ? D.ready || [] : [],
      need: readyNeed(),
      hum: humanSeats(),
      slay: game.seats.map((x, i) => i).filter(i => game.seats[i].slayTried),
      news: (A.news || []).slice(-12),
      pause: !!A.paused,
      ed: autoEd(),
      gos: D ? D.gos || [] : []
    };
  }

  // ---------- Spiel starten ----------
  function autoEnable() {
    game = newGame();
    game.auto = { on: true, bots: 0, cfg: {}, news: [], ed: "tb" };
    game.edition = autoEd();
    game.step = "setup";
    save(); renderSL();
  }
  function autoStartGame() {
    const A = game.auto, order = lobbyOrder(), bots = Math.max(0, A.bots || 0);
    const n = order.length + bots;
    if (n < 5) { toast("Für den Auto-Spielleiter braucht es mindestens 5 Spieler (zum Ausprobieren mit Bots auffüllen)."); return; }
    if (n > 15) { toast("Höchstens 15 Spieler – entferne jemanden oder nimm weniger Bots."); return; }
    game.edition = autoEd();
    game.count = n;
    game.names = [...order.map(id => lobby[id].name), ...BOT_NAMES.slice(0, bots).map(x => "🤖 " + x)];
    game.pids = [...order, ...BOT_NAMES.slice(0, bots).map((x, k) => "bot-" + k)];
    game.fabled = [];
    // Für Tests: feste Rollen in Sitzreihenfolge (window.__botcForce)
    const forced = Array.isArray(window.__botcForce) && window.__botcForce.length === n ? window.__botcForce.slice() : null;
    game.selected = forced || randomSetup();
    refreshHidden();
    assignSeats();
    if (forced) game.seats.forEach((x, i) => { x.role = forced[i]; });
    // Wahrsager: ein zufälliger guter Spieler gilt für ihn als Dämon (Ablenker)
    if (game.seats.some(x => x.role === "fortuneteller")) {
      const good = game.seats.filter(x => seatGood(x));
      const h = good[randInt(good.length)];
      if (h) { h.marks = [...new Set([...(h.marks || []), "herring"])]; hist(`🐟 Ablenker des Wahrsagers: ${h.name}`, "night"); }
    }
    game.step = "grim";
    game.nightActions = true; game.phoneVote = true; game.evilInfo = true; game.suggest = true;
    game.test = false;
    A.round = null; A.day = null; A.news = []; A.peek = false; A.paused = null;
    autoNews(`🎬 Das Spiel beginnt: ${autoEdName()} mit ${n} Spielern. Schaut euch eure Rolle an – gleich wird es Nacht.`);
    save();
    autoNightBegin();
    renderSL();
  }

  // ---------- Nacht ----------
  function autoNightBegin() {
    const A = game.auto;
    // Die Scharlachrote Frau erfährt sofort, dass sie jetzt der Dämon ist (steht auf ihrer Karte)
    game.seats.forEach(x => {
      if (!x.swPending) return;
      x.swPending = false;
      x.infos = [...(x.infos || []), { n: game.nightNo, r: [x.role], t: "💋 Der Dämon ist gestorben – du bist jetzt der Dämon!" }].slice(-10);
      hist(`💋 ${x.name} erfährt: Du bist ${roleName(x.role)}`, "night");
    });
    game.asks = {}; game.wakes = {}; game.seq = null; game.tableNight = null;
    const S = game.seats;
    // Wer ist heute (am Tag) gestorben? (Pate, Zombuul)
    A.diedToday = game.nightNo > 1 ? (A.aliveAtDay || []).filter(k => S[k] && !S[k].alive) : [];
    A.aliveAtNight = S.map((x, k) => k).filter(k => S[k].alive);
    // Klatschbase: War die Behauptung wahr, stirbt heute Nacht ein Spieler (sonst wählt ihn der Spielleiter – hier der Zufall)
    const pd = (game.days || {})[game.nightNo - 1], gi = S.findIndex(y => y.role === "gossip");
    if (pd && pd.gossipTrue && gi >= 0 && !(game.acts || []).some(a => a.night === game.nightNo && a.step === "gossip")) {
      const k = rnd(S.map((x, j) => j).filter(j => S[j].alive));
      if (k !== null) {
        game.acts = [...(game.acts || []), { night: game.nightNo, i: gi, step: "gossip", picks: [k], skip: false }];
        hist(`🗣️ Die Behauptung der Klatschbase war wahr – heute Nacht stirbt ${S[k].name}`, "night");
      }
    }
    A.day = null;
    autoNews(game.nightNo === 1 ? "🌙 Erste Nacht – alle Augen zu. Tippt auf euer Handy, sobald es euch etwas zeigt." : `🌙 Nacht ${game.nightNo} – alle Augen zu.`, true);
    autoRound("choose");
  }

  // Eine Runde: Jeder lebende Spieler bekommt eine Aufgabe – eine echte oder eine Schein-Auswahl.
  // choose = Ziele wählen (Giftmischer, Mönch, Imp, Wahrsager, Butler)
  // result = Infos (Waschfrau … Totengräber, Spion) und der getötete Rabenhüter wählt
  function autoRound(kind) {
    const S = game.seats, A = game.auto, n = game.nightNo;
    const order = n === 1 ? NIGHT_FIRST : NIGHT_OTHER;
    const plan = {};
    if (kind === "choose") {
      const died = A.diedToday || [];
      order.forEach(step => {
        if (ACTS_WHEN_DEAD.includes(step)) return;
        // Pate: nur wenn heute ein Außenseiter gestorben ist (in der ersten Nacht bekommt er nur seine Info)
        if (step === "godfather" && (n === 1 || !died.some(k => ROLE_BY_ID[S[k].role].t === "outsider"))) return;
        // Zombuul: nur wenn heute niemand gestorben ist
        if (step === "zombuul" && died.length) return;
        actorsFor(step).forEach(i => { if (!plan[i]) plan[i] = { ask: step }; });
      });
    } else {
      order.forEach(step => {
        if (step === "ravenkeeper") {
          stepHolders(step).forEach(([x, i]) => { if (!plan[i] && x.pid && deathTriggered(x, step) && !lastAct(i, step)) plan[i] = { ask: step }; });
          return;
        }
        if (step === "spy") {
          S.forEach((x, i) => {
            if (plan[i] || x.role !== "spy" || !x.alive || killedBefore(x, "spy")) return;
            x.grim = grimSnapshot(impaired(x));
            hist(`📖 ${x.name} (Spion) sieht das Grimoire${impaired(x) ? " (verfälscht)" : ""}`, "night");
            plan[i] = { wake: { step: "spy", r: [], t: "Das Grimoire:" } };
          });
          return;
        }
        if (!INFO_ROLES.includes(step)) return;
        // Zimmermädchen: zählt, wer heute wegen seiner Fähigkeit wach war
        if (step === "chambermaid") autoWoke = new Set([...(game.acts || []).filter(a => a.night === n && !a.undone).map(a => a.i),
          ...Object.keys(plan).map(Number).filter(k => plan[k].wake)]);
        stepHolders(step).forEach(([x, i]) => {
          if (plan[i] || !x.alive || killedBefore(x, step)) return;
          const inf = autoInfo(step, i);
          if (!inf) return;
          autoStoreInfo(i, step, inf);
          plan[i] = { wake: { step, r: inf.r, t: inf.t } };
        });
      });
      // Erste Nacht: Schergen und Dämon erfahren, wer zu ihrem Team gehört (ab 7 Spielern, wie im Regelheft)
      if (n === 1) S.forEach((x, i) => {
        if (!x.pid || !x.alive) return;
        const ev = evilInfoFor(x);
        if (!ev || ev.tr) return;
        const demonLike = x.role === "lunatic" || ROLE_BY_ID[x.role].t === "demon";
        const parts = [];
        if (ev.d) parts.push(`😈 Dein Dämon: ${ev.d}.`);
        if (demonLike) parts.push((ev.m || []).length ? `🦹 Deine Schergen: ${ev.m.join(", ")}.` : "Du hast keine Schergen.");
        else parts.push((ev.m || []).length ? `🦹 Deine Mitschergen: ${ev.m.join(", ")}.` : "Du bist der einzige Scherge.");
        if (ev.l) parts.push(`🤪 Der Wahnsinnige ist ${ev.l} – er glaubt, er sei der Dämon.`);
        if ((ev.b || []).length) parts.push("🎭 Die Rollen oben sind nicht im Spiel – gut zum Bluffen.");
        const t = "Dein Team: " + parts.join(" ");
        if (plan[i] && plan[i].wake) { plan[i].wake.t = t + " · " + plan[i].wake.t; plan[i].wake.r = [...(ev.b || []), ...(plan[i].wake.r || [])]; }
        else if (!plan[i]) plan[i] = { wake: { step: shownRole(x.role), r: ev.b || [], t } };
      });
      // Der Dämon erfährt, wen der Wahnsinnige gewählt hat und ob der Exorzist ihn gefunden hat
      S.forEach((x, d) => {
        if (!x.pid || ROLE_BY_ID[x.role].t !== "demon" || !(x.alive || x.zfake)) return;
        const lines = [];
        (game.acts || []).filter(a => a.night === n && !a.skip && !a.undone && S[a.i] && S[a.i].role === "lunatic" && (a.picks || []).length)
          .forEach(a => lines.push(`🤪 Der Wahnsinnige ${S[a.i].name} glaubt, er sei der Dämon, und hat ${a.picks.map(k => S[k].name).join(", ")} gewählt.`));
        (game.acts || []).filter(a => a.night === n && a.step === "exorcist" && !a.skip && !a.undone && S[a.i] && S[a.i].role === "exorcist" && !impaired(S[a.i]) && (a.picks || [])[0] === d)
          .forEach(a => lines.push(`✝️ Der Exorzist ${S[a.i].name} hat dich gewählt – du tötest heute Nacht niemanden.`));
        if (!lines.length) return;
        const inf = { r: [], t: lines.join(" ") };
        autoStoreInfo(d, x.role, inf);
        if (plan[d] && plan[d].wake) plan[d].wake.t += " · " + inf.t;
        else if (!plan[d]) plan[d] = { wake: { step: x.role, r: [], t: inf.t } };
      });
    }
    A.rid = (A.rid || 0) + 1;
    // Eine einzige Weck-Runde pro Nacht: Schein-Auswahlen, die noch offen sind, laufen weiter;
    // wer eine Info bekommt, sieht sie direkt nach seiner Wahl. Niemand wird ein zweites Mal geweckt.
    const keep = {};
    if (kind === "result") Object.entries(game.asks || {}).forEach(([k, a]) => { if (a && a.sleep && !a.done && a.night === n) keep[k] = a; });
    A.round = { kind, n, id: A.rid, at: Date.now(), seats: Object.keys(keep).map(Number) };
    game.asks = keep; game.wakes = {};
    S.forEach((x, i) => {
      if (!x.pid || !(x.alive || plan[i])) return;
      const p = plan[i];
      if (kind === "result" && !p) return;
      if (!A.round.seats.includes(i)) A.round.seats.push(i);
      if (p && p.wake) game.wakes[i] = { id: `w${n}-${i}-${randInt(1e6)}`, night: n, step: p.wake.step, r: p.wake.r || [], t: p.wake.t || "", at: Date.now() };
      else askSeat(i, !(p && p.ask), p && p.ask, A.rid);
    });
    save();
  }

  let autoWoke = new Set();
  // Info speichern: steht danach auch auf der Rollenkarte
  function autoStoreInfo(i, step, inf) {
    const s = game.seats[i];
    s.infos = [...(s.infos || []), { n: game.nightNo, r: inf.r || [], t: inf.t || "" }].slice(-10);
    hist(`📨 Info an ${s.name} (${roleName(step)}): ${[(inf.r || []).map(roleName).join(" / "), inf.t].filter(Boolean).join(" – ")}${inf.lie ? " (falsch – vergiftet/betrunken)" : ""}`, "night");
    const d = game.done[game.nightNo] || [];
    if (!d.includes(step)) game.done[game.nightNo] = [...d, step];
  }

  // ---------- Infos ausrechnen ----------
  // Spion und Einsiedler „registrieren“ manchmal falsch – sonst entscheidet das der Spielleiter, hier der Zufall.
  const MISREG = 0.35;
  // Säufer und vergiftete Spieler bekommen immer eine falsche Info
  const LIE = 1;
  function fakeRole(t, not) {
    const pool = ROLES.filter(r => inEd(r, autoEd()) && r.t === t && !(not || []).includes(r.id));
    const free = pool.filter(r => !game.seats.some(y => y.role === r.id));
    const r = rnd(free.length ? free : pool);
    return r ? r.id : null;
  }
  function regOf(k, cache) {
    if (cache[k]) return cache[k];
    const x = game.seats[k];
    let r = { good: seatGood(x), type: ROLE_BY_ID[x.role].t, role: x.role };
    if (!impaired(x) && Math.random() < MISREG) {
      if (x.role === "spy") { const t = Math.random() < 0.7 ? "townsfolk" : "outsider"; r = { good: true, type: t, role: fakeRole(t) }; }
      else if (x.role === "recluse") { const t = Math.random() < 0.6 ? "minion" : "demon"; r = { good: false, type: t, role: fakeRole(t) }; }
    }
    return cache[k] = r;
  }
  const otherNum = (truth, max) => { const o = []; for (let v = 0; v <= Math.max(max, 1); v++) if (v !== truth) o.push(v); return rnd(o); };
  function autoInfo(step, i) {
    const S = game.seats, me = S[i], cache = {};
    const others = S.map((x, k) => k).filter(k => k !== i);
    const lie = impaired(me) && Math.random() < LIE;
    const nm = k => S[k].name;
    const anyType = () => ["townsfolk", "outsider", "minion", "demon"][randInt(4)];
    switch (step) {
      case "washerwoman": case "librarian": case "investigator": {
        const T = { washerwoman: "townsfolk", librarian: "outsider", investigator: "minion" }[step];
        let right, role;
        if (lie) {
          // Falsch: eine Rolle, die keiner der beiden gezeigten Spieler hat
          role = fakeRole(T);
          const p = shuffle(others.filter(k => S[k].role !== role)).slice(0, 2);
          return { r: [role], t: `einer von: ${p.map(nm).join(", ")}`, lie };
        }
        else {
          const c = others.filter(k => regOf(k, cache).type === T);
          if (!c.length) return { r: [], t: "0 – keiner der Mitspieler hat eine solche Rolle." };
          right = rnd(c); role = regOf(right, cache).role;
        }
        const p = shuffle([right, rnd(others.filter(k => k !== right))].filter(v => v !== null && v !== undefined));
        return { r: [role], t: `einer von: ${p.map(nm).join(", ")}`, lie };
      }
      case "chef": {
        const N = S.length;
        let c = 0;
        for (let k = 0; k < N; k++) if (!regOf(k, cache).good && !regOf((k + 1) % N, cache).good) c++;
        const evil = S.filter((x, k) => !regOf(k, cache).good).length;
        const v = lie ? otherNum(c, Math.min(2, evil)) : c;
        return { r: [], t: `${v} Paar(e) böser Spieler sitzen nebeneinander.`, lie };
      }
      case "empath": {
        const nb = aliveNeighbours(i), c = nb.filter(k => !regOf(k, cache).good).length;
        const v = lie ? otherNum(c, nb.length) : c;
        return { r: [], t: `${v} deiner beiden lebenden Nachbarn ${v === 1 ? "ist" : "sind"} böse.`, lie };
      }
      case "fortuneteller": {
        const a = lastAct(i, "fortuneteller");
        if (!a || a.skip || (a.picks || []).length < 2) return null;
        let yes = a.picks.some(k => regOf(k, cache).type === "demon" || (S[k].marks || []).includes("herring"));
        if (lie) yes = !yes;
        return { r: [], t: `${a.picks.map(nm).join(" & ")}: ${yes ? "JA – einer davon ist der Dämon." : "NEIN – keiner davon ist der Dämon."}`, lie };
      }
      case "undertaker": {
        const d = (game.days || {})[game.nightNo - 1];
        if (!d || !d.exec || d.exec === "none" || !S[d.exec.seat] || d.exec.survived) return null;
        const k = d.exec.seat;
        const role = lie ? fakeRole(anyType(), [S[k].role]) : regOf(k, cache).role;
        return { r: [role], t: `${nm(k)} wurde heute hingerichtet und war:`, lie };
      }
      case "ravenkeeper": {
        const a = lastAct(i, "ravenkeeper");
        if (!a || a.skip || !(a.picks || []).length) return null;
        const k = a.picks[0];
        const role = lie ? fakeRole(anyType(), [S[k].role]) : regOf(k, cache).role;
        return { r: [role], t: `${nm(k)} ist:`, lie };
      }
      case "grandmother": {
        if (game.nightNo > 1) return null;
        const good = others.filter(k => seatGood(S[k]));
        const k = lie ? rnd(others) : rnd(good);
        if (k === null) return null;
        if (!lie && !impaired(me)) S[k].marks = [...new Set([...(S[k].marks || []), "grandchild"])];
        const role = lie ? fakeRole(Math.random() < 0.75 ? "townsfolk" : "outsider", [S[k].role]) : S[k].role;
        return { r: [role], t: `Dein Enkelkind ist ${nm(k)}.`, lie };
      }
      case "godfather": {
        if (game.nightNo > 1) return null;
        let outs = [...new Set(S.filter(x => ROLE_BY_ID[x.role].t === "outsider").map(x => x.role))];
        if (lie) outs = [...new Set([fakeRole("outsider", outs), Math.random() < 0.5 ? fakeRole("outsider", outs) : null].filter(Boolean))];
        return outs.length ? { r: outs, t: "Diese Außenseiter sind im Spiel:", lie } : { r: [], t: "Es sind keine Außenseiter im Spiel.", lie };
      }
      case "chambermaid": {
        const a = lastAct(i, "chambermaid");
        if (!a || a.skip || (a.picks || []).length < 2) return null;
        const c = a.picks.filter(k => autoWoke.has(k)).length;
        const v = lie ? otherNum(c, 2) : c;
        return { r: [], t: `${a.picks.map(nm).join(" & ")}: ${v} davon ${v === 1 ? "ist" : "sind"} heute Nacht wegen ${v === 1 ? "seiner" : "ihrer"} Fähigkeit aufgewacht.`, lie };
      }
      default: {
        // Andere Info-Rollen (falls doch im Spiel): der Vorschlag der App
        const sg = suggestInfo(step, i, null);
        return sg && (sg.t || sg.r) ? { r: sg.r || [], t: sg.p ? `${sg.t ? sg.t + " · " : ""}${sg.p.map(nm).join(", ")}` : sg.t || "" } : null;
      }
    }
  }

  // Wie weit ist die Runde? realOpen = echte Aufgaben/Infos offen, fakeOpen = Schein-Auswahlen offen
  function autoRoundOpen() {
    const R = game.auto.round;
    let realOpen = 0, fakeOpen = 0;
    if (!R) return { realOpen, fakeOpen };
    R.seats.forEach(i => {
      const x = game.seats[i];
      if (!reachable(x)) return;
      const a = (game.asks || {})[i], w = (game.wakes || {})[i];
      if (a && !a.done) { if (a.sleep) fakeOpen++; else realOpen++; }
      if (w && !w.done) realOpen++;
    });
    return { realOpen, fakeOpen };
  }

  function autoNightTick() {
    const A = game.auto, R = A.round, now = Date.now();
    if (!R || R.n !== game.nightNo) { autoRound("choose"); return; }
    // Bots: Infos „lesen“ und Aufgaben beantworten (auch nach einem Neustart der App)
    R.seats.forEach(i => {
      const x = game.seats[i];
      if (!isBot(x)) return;
      const w = (game.wakes || {})[i], a = (game.asks || {})[i];
      if (w && !w.done && now - (w.at || R.at) > 1800 + (i * 377) % 1500) { w.done = true; save(); }
      if (a && !a.done && now - R.at > 6000 && !a.botRetry) { a.botRetry = true; botAnswer(i, a.id); }
    });
    // Rabenhüter hat gewählt -> sofort seine Info
    if (R.kind === "result") R.seats.forEach(i => {
      const a = (game.asks || {})[i];
      if (!a || !a.done || a.step !== "ravenkeeper" || (game.wakes || {})[i]) return;
      const inf = autoInfo("ravenkeeper", i);
      if (!inf) return;
      autoStoreInfo(i, "ravenkeeper", inf);
      game.wakes[i] = { id: `w${game.nightNo}-${i}-${randInt(1e6)}`, night: game.nightNo, step: "ravenkeeper", r: inf.r, t: inf.t, at: now };
      save();
    });
    const dp = game.drunkPick;
    if (dp && dp.night === game.nightNo && !dp.rnd) { dp.rnd = 1; if (Math.random() < 0.5) swapDrunk(); else save(); }
    const o = autoRoundOpen();
    // Alle echten Wahlen da -> sofort Infos ausrechnen (die Schein-Auswahlen laufen weiter)
    if (R.kind === "choose") { if (!o.realOpen || A.skipWait) autoRound("result"); return; }
    if (o.realOpen && !A.skipWait) { R.realDone = null; return; }
    if (!R.realDone) { R.realDone = now; save(); }
    // Schein-Auswahlen: kurz warten, damit niemand am Tempo erkennt, wer wirklich wach war
    if (o.fakeOpen && now - R.realDone < 40000 && !A.skipWait) return;
    if (now - R.at < 3500) return;
    A.skipWait = false;
    autoDawn();
  }

  // ---------- Morgen ----------
  function autoDawn() {
    const S = game.seats, A = game.auto;
    A.round = null;
    game.asks = {}; game.wakes = {};
    const kills = nightKills();
    const die = new Set(kills.filter(x => x.dies).map(x => x.k));
    // Bürgermeister: Stirbt er nachts, stirbt vielleicht ein anderer an seiner Stelle
    kills.slice().forEach(e => {
      const x = S[e.k];
      if (!die.has(e.k) || x.role !== "mayor" || impaired(x) || Math.random() >= 0.35) return;
      const alt = S.map((y, k) => k).filter(k => S[k].alive && k !== e.k && !die.has(k) && seatGood(S[k])
        && !(S[k].marks || []).includes("protect") && !(S[k].role === "soldier" && !impaired(S[k])));
      const k = rnd(alt);
      if (k === null) return;
      die.delete(e.k); die.add(k);
      kills.push({ k, dies: true, why: "Bürgermeister lenkt den Tod um", step: e.step });
      hist(`🏛️ Der Bürgermeister ${x.name} überlebt – stattdessen stirbt ${S[k].name}`, "night");
    });
    // Tüftler: kann jederzeit sterben – hier mit kleiner Wahrscheinlichkeit pro Nacht
    S.forEach((x, k) => {
      if (x.role !== "tinker" || !x.alive || impaired(x) || die.has(k) || Math.random() >= 0.1) return;
      die.add(k); kills.push({ k, dies: true, why: "🔧 Tüftler – stirbt einfach so", step: "tinker" });
      hist(`🔧 ${x.name} (Tüftler) stirbt heute Nacht`, "night");
    });
    // Großmutter: Tötet der Dämon ihr Enkelkind, stirbt sie mit
    kills.slice().forEach(e => {
      if (!die.has(e.k) || !(S[e.k].marks || []).includes("grandchild") || !e.step || !ROLE_BY_ID[e.step] || ROLE_BY_ID[e.step].t !== "demon") return;
      S.forEach((g, k) => {
        if (g.role !== "grandmother" || !g.alive || impaired(g) || die.has(k)) return;
        die.add(k); kills.push({ k, dies: true, why: "👵 Großmutter – stirbt mit ihrem Enkelkind", step: "grandmother" });
        hist(`👵 ${g.name} (Großmutter) stirbt mit ihrem Enkelkind ${S[e.k].name}`, "night");
      });
    });
    applyDawn(kills, die, true);
    // Professor: Wiederbelebte verkünden
    S.forEach((x, k) => { if (x.alive && !(A.aliveAtNight || []).includes(k) && !x.zfake) autoNews(`✨ ${x.name} lebt wieder!`); });
    if (autoCheckEnd()) return;
    autoDayBegin();
  }
  // Sternenwechsel ohne Fenster: ein zufälliger lebender Scherge wird der neue Dämon
  function autoStarpass(dead) {
    const S = game.seats;
    if (S.some(y => (y.alive || y.zfake) && ROLE_BY_ID[y.role].t === "demon")) return;
    const mins = S.filter(y => y.alive && ROLE_BY_ID[y.role].t === "minion");
    const m = rnd(mins);
    if (!m) return;
    hist(`⭐ Sternenwechsel: ${m.name} (${roleName(m.role)}) ist jetzt ${roleName(dead.role)}`, "night");
    m.role = dead.role; delete m.align;
    m.marks = [...new Set([...(m.marks || []), "isdemon"])];
    m.infos = [...(m.infos || []), { n: game.nightNo, r: [dead.role], t: "⭐ Der Dämon hat sich selbst getötet – du bist jetzt der Dämon!" }].slice(-10);
    game.ignoreEnd = null; game.endPopped = null;
  }

  // ---------- Tag ----------
  function autoDayBegin() {
    const A = game.auto, c = autoCfg();
    A.day = { phase: "talk", until: Date.now() + c.talk * 60000, ready: [], botNoms: 0, gos: [] };
    A.aliveAtDay = game.seats.map((x, k) => k).filter(k => game.seats[k].alive);
    autoNews(`💬 Tag ${game.nightNo}: Redet miteinander – ${c.talk} Minuten. Mit „Weiter“ geht es früher zu den Nominierungen.`, true);
    save();
  }
  function autoDayTick() {
    const A = game.auto, D = A.day, now = Date.now(), c = autoCfg();
    if (!D) { autoDayBegin(); return; }
    // Bots, die als Mondkind gestorben sind, wählen
    game.seats.forEach((x, k) => {
      if (!isBot(x) || !x.mcPending || Math.random() > 0.3) return;
      const on = rnd(game.seats.map((y, j) => j).filter(j => j !== k && game.seats[j].alive));
      if (on !== null) autoMoon(k, on);
    });
    if (D.phase === "moon") {
      if (game.seats.some(x => x.mcPending) && now < D.until) return;
      game.seats.forEach(x => { if (x.mcPending) { x.mcPending = false; hist(`🌙 ${x.name} (Mondkind) hat niemanden gewählt`); } });
      save();
      if (!autoCheckEnd()) autoNightAfterDay();
      return;
    }
    const ready = (D.ready || []).filter(i => humanSeats().includes(i)).length;
    if (D.phase === "talk") {
      if (now >= D.until || ready >= readyNeed()) {
        D.phase = "noms"; D.until = now + c.noms * 60000; D.ready = [];
        autoNews(`⚖️ Nominierungen: Wer jemanden hinrichten lassen will, nominiert ihn auf dem Handy (${c.noms} Minuten). „Tag beenden“ beendet den Tag früher.`);
        save();
      }
      return;
    }
    if (D.phase === "vote") {
      if (!game.vote) { D.phase = "noms"; D.until = now + (D.left || 60000); save(); return; }
      if (now >= D.voteUntil) autoCloseVote();
      return;
    }
    // Nominierungen
    if (now >= D.until || ready >= readyNeed()) { autoEndDay(); return; }
    autoBotNominate();
    autoBotSlay();
  }
  // Ein Bot, der Dämonenjäger ist (oder sich dafür hält), schießt irgendwann
  function autoBotSlay() {
    const S = game.seats;
    if (game.vote || Math.random() > 0.02) return;
    const by = rnd(S.map((x, k) => k).filter(k => S[k].alive && isBot(S[k]) && !S[k].slayTried && actingRole(S[k]) === "slayer"));
    if (by === null) return;
    const on = rnd(S.map((x, k) => k).filter(k => k !== by && S[k].alive));
    if (on !== null) autoSlay(by, on);
  }

  // Nominierung vom Handy: wird sofort geprüft und zugelassen
  function autoNominate(by, on) {
    const S = game.seats, D = game.auto.day, day = today();
    if (!D || D.phase !== "noms" || game.vote) return;
    const x = S[by], t = S[on];
    if (!x || !t || by === on) return;
    if (!x.alive) { autoNews(`❌ ${x.name} ist tot und darf nicht nominieren.`); save(); return; }
    if (day.noms.some(n => n.by === by)) { autoNews(`❌ ${x.name} hat heute schon nominiert.`); save(); return; }
    if (day.noms.some(n => n.on === on)) { autoNews(`❌ ${t.name} wurde heute schon nominiert.`); save(); return; }
    beginVote(by, on, true);
    if (!game.vote) {
      // Jungfrau hat ausgelöst: sofortige Hinrichtung, keine Abstimmung
      const ex = day.exec && day.exec !== "none" ? S[day.exec.seat] : null;
      autoNews(ex ? `👰 ${x.name} nominiert ${t.name} – ${ex.name} wird sofort hingerichtet!` : `🗳️ ${x.name} nominiert ${t.name}.`);
      save();
      if (ex && !autoCheckEnd()) autoNightAfterDay();
      return;
    }
    const c = autoCfg();
    D.left = Math.max(30000, D.until - Date.now());
    D.phase = "vote"; D.voteUntil = Date.now() + c.vote * 1000;
    autoNews(`🗳️ ${x.name} nominiert ${t.name}. Abstimmung läuft (${c.vote} Sekunden) – Hand heben, wer für die Hinrichtung ist. Nötig: ${votesNeeded()} Stimmen.`);
    // Bots entscheiden sich
    S.forEach((y, k) => { if (isBot(y) && (y.alive || y.ghost) && botWantsVote(k, on)) game.vote.hands = [...new Set([...game.vote.hands, k])]; });
    save();
  }
  function autoCloseVote() {
    const v = game.vote, D = game.auto.day, day = today();
    if (!v) return;
    const hands = validHands(v.hands);
    const cnt = hands.reduce((c, i) => c + voteWeight(i), 0);
    hands.forEach(i => { const s = game.seats[i]; if (!s.alive && !s.banshee) s.ghost = false; });
    day.noms.push({ by: v.by, on: v.on, count: cnt, needed: votesNeeded(), hands });
    hist(`🗳️ ${game.seats[v.by].name} nominiert ${game.seats[v.on].name}: ${cnt} Stimme(n)`, "day");
    game.vote = null;
    const b = block(day);
    const who = game.seats[v.on].name;
    autoNews(`🗳️ ${who}: ${cnt} Stimme(n) (nötig ${votesNeeded()}). ${b && !b.tie ? `Auf dem Block: ${game.seats[b.on].name} (${b.count}).` : b && b.tie ? `Gleichstand mit ${b.count} – niemand ist auf dem Block.` : "Niemand ist auf dem Block."}`);
    D.phase = "noms"; D.until = Date.now() + (D.left || 60000); D.ready = [];
    save();
  }
  function autoEndDay() {
    if (game.vote) autoCloseVote();
    const day = today(), b = block(day);
    const S = game.seats;
    if (b && !b.tie && !day.exec) {
      const s = S[b.on];
      const da = S.find(y => y.role === "devilsadvocate" && y.alive);
      let rule = !s.alive ? null : (s.marks || []).includes("survives") && da && !impaired(da)
        ? { dies: false, why: "⚖️ Advokat des Teufels – überlebt diese Hinrichtung" } : execRule(s);
      // Pazifist: Gute können eine Hinrichtung überleben – hier entscheidet der Zufall
      const pa = S.find(y => y.role === "pacifist" && y.alive && !impaired(y));
      if (s.alive && pa && seatGood(s) && !(rule && !rule.dies) && Math.random() < 0.5) rule = { dies: false, why: "🕊️ Pazifist – der gute Spieler überlebt die Hinrichtung" };
      doExecute(b, s, ROLE_BY_ID[s.role], rule);
      autoNews(`⚔️ ${s.name} wird hingerichtet${s.alive ? " – überlebt aber!" : "."}`);
      if (s.role === "moonchild" && !s.alive && !s.mcUsed && !impaired(s)) { s.mcUsed = true; s.mcPending = true; }
    } else if (!day.exec) {
      day.exec = "none";
      hist("🕊️ Heute wurde niemand hingerichtet", "day");
      if (game.mastermind && !game.mmResult && game.mastermind.day < game.nightNo) { game.mmResult = "good"; hist("🎭 Drahtzieher-Tag ohne Hinrichtung – Gut gewinnt", "day"); }
      autoNews("🕊️ Heute wird niemand hingerichtet.");
    }
    save();
    if (autoCheckEnd()) return;
    // Mondkind: darf vor der Nacht noch öffentlich jemanden wählen
    if (S.some(x => x.mcPending)) {
      const D = game.auto.day;
      D.phase = "moon"; D.until = Date.now() + 45000; D.ready = [];
      autoNews("🌙 Das Mondkind darf jetzt öffentlich einen lebenden Spieler wählen (45 Sekunden).");
      save();
      return;
    }
    autoNightAfterDay();
  }
  function autoNightAfterDay() {
    beginNextNight();
    autoNightBegin();
  }

  // Bots nominieren ab und zu (Böse eher Gute, Gute raten)
  function autoBotNominate() {
    const S = game.seats, D = game.auto.day, day = today();
    if (game.vote || D.botNoms >= 2 || Math.random() > 0.06) return;
    const by = rnd(S.map((x, k) => k).filter(k => S[k].alive && isBot(S[k]) && !day.noms.some(n => n.by === k)));
    if (by === null) return;
    let cands = S.map((x, k) => k).filter(k => k !== by && S[k].alive && !day.noms.some(n => n.on === k));
    if (!seatGood(S[by])) { const good = cands.filter(k => seatGood(S[k])); if (good.length) cands = good; }
    const on = rnd(cands);
    if (on === null) return;
    D.botNoms++;
    autoNominate(by, on);
  }

  // Dämonenjäger: Jeder darf es einmal behaupten und schießen – nur der echte (gesunde) trifft.
  function autoSlay(by, on) {
    const S = game.seats, D = game.auto.day, x = S[by], t = S[on];
    if (!D || !["talk", "noms"].includes(D.phase) || game.vote || !x || !t || !x.alive || x.slayTried || by === on || !t.alive) return;
    x.slayTried = true;
    const real = x.role === "slayer" && !impaired(x) && !x.used;
    if (x.role === "slayer") { x.used = true; x.usedNight = game.nightNo; }
    let hit = real && ROLE_BY_ID[t.role].t === "demon";
    if (real && !hit && t.role === "recluse" && !impaired(t) && Math.random() < 0.5) hit = true;
    if (hit) {
      hist(`🏹 ${x.name} (Dämonenjäger) schießt auf ${t.name} – Treffer!`, "day");
      swMsg = null;
      applyDeath(t, deathRule(t));
      autoNews(`🏹 ${x.name} schießt als Dämonenjäger auf ${t.name} – ${t.alive ? "Treffer, aber " + t.name + " überlebt!" : t.name + " stirbt!"}`);
    } else {
      hist(`🏹 ${x.name} schießt auf ${t.name} – nichts passiert`, "day");
      if (x.role === "slayer" && !real && ROLE_BY_ID[t.role].t === "demon") abn(x, "Dämonenjäger trifft den Dämon, ist aber vergiftet/betrunken");
      autoNews(`🏹 ${x.name} schießt als Dämonenjäger auf ${t.name} – nichts passiert.`);
    }
    game.ignoreEnd = null;
    save();
    autoCheckEnd();
  }

  // Mondkind: wählt nach seinem Tod öffentlich einen Spieler – ist der gut, stirbt er in der Nacht
  function autoMoon(by, on) {
    const S = game.seats, x = S[by], t = S[on];
    if (!x || !x.mcPending || !t || !t.alive || by === on) return;
    x.mcPending = false;
    t.marks = [...new Set([...(t.marks || []), "mc_chosen"])];
    if (seatGood(t)) game.moonKill = { night: game.phase === "day" ? game.nightNo + 1 : game.nightNo, k: on };
    hist(`🌙 ${x.name} (Mondkind) wählt ${t.name} – ${seatGood(t) ? "gut, stirbt heute Nacht" : "böse, nichts passiert"}`);
    autoNews(`🌙 ${x.name} war das Mondkind und wählt ${t.name}.`);
    save();
  }
  // Klatschbase: Jeder darf einmal am Tag etwas „als Klatschbase“ behaupten – nur die echte zählt.
  const GOSSIP = { demon: "ist der Dämon", minion: "ist ein Scherge", outsider: "ist ein Außenseiter", townsfolk: "ist ein Dorfbewohner", evil: "ist böse", good: "ist gut", role: "ist …" };
  function autoGossip(by, msg) {
    const S = game.seats, D = game.auto.day, x = S[by], k = +msg.on, t = S[k];
    if (!D || !["talk", "noms"].includes(D.phase) || !x || !x.alive || !t || !GOSSIP[msg.c] || (D.gos || []).includes(by)) return;
    const role = msg.c === "role" && ROLE_BY_ID[msg.role] ? msg.role : null;
    if (msg.c === "role" && !role) return;
    D.gos = [...(D.gos || []), by];
    const reg = regOf(k, {});
    const truth = { demon: reg.type === "demon", minion: reg.type === "minion", outsider: reg.type === "outsider", townsfolk: reg.type === "townsfolk",
      evil: !reg.good, good: reg.good, role: reg.role === role }[msg.c];
    const text = `${t.name} ${role ? "ist " + roleName(role) : GOSSIP[msg.c]}`;
    autoNews(`🗣️ ${x.name} behauptet: „${text}.“`);
    const real = x.role === "gossip" && !impaired(x);
    if (real && truth) { today().gossipTrue = true; hist(`🗣️ ${x.name} (Klatschbase): „${text}“ – wahr! Heute Nacht stirbt jemand`, "day"); }
    else hist(`🗣️ ${x.name}${x.role === "gossip" ? " (Klatschbase)" : ""}: „${text}“ – ${real ? "falsch" : "keine Wirkung"}`, "day");
    save();
  }

  // Nachrichten der Handys an den Auto-Spielleiter
  function autoMsg(uid, msg) {
    const i = game.seats.findIndex(s => s.pid === uid);
    if (i < 0 || !autoRun() || game.phase !== "day") return;
    const D = game.auto.day;
    if (msg.type === "ready" && D) {
      const r = D.ready || [];
      D.ready = msg.on === false ? r.filter(k => k !== i) : [...new Set([...r, i])];
      save();
    }
    if (msg.type === "slay") autoSlay(i, +msg.on);
    if (msg.type === "moon") autoMoon(i, +msg.on);
    if (msg.type === "gossip") autoGossip(i, msg);
  }

  // ---------- Spielende ----------
  function autoCheckEnd() {
    const e = detectEnd();
    if (!e) return false;
    game.winner = { team: e.winner, reason: e.reason };
    hist(`🏆 ${e.winner === "good" ? "Gut" : "Böse"} gewinnt – ${e.reason}`);
    autoNews(`🏆 ${e.winner === "good" ? "Gut" : "Böse"} gewinnt! ${e.reason}`);
    game.auto.round = null; game.auto.day = null;
    game.asks = {}; game.wakes = {}; game.vote = null;
    recordStats();
    save();
    return true;
  }

  // ---------- Takt: jede Sekunde nachsehen, ob es weitergeht ----------
  function autoTick() {
    if (!autoRun() || game.auto.paused) return;
    try {
      if (game.phase === "night") autoNightTick(); else autoDayTick();
    } catch (e) { logError("Auto-Spielleiter: " + (e && e.message), e && e.stack); }
  }
  const autoTickQuiet = hush(autoTick);
  // Spielleiter-Bildschirm nur neu zeichnen, wenn sich etwas geändert hat (sonst gehen Tipps verloren)
  let autoSig = "";
  setInterval(() => {
    if (!autoRun()) return;
    autoTickQuiet();
    const o = game.phase === "night" ? autoRoundOpen() : null;
    const sig = JSON.stringify([game.phase, game.nightNo, game.auto.paused, game.auto.day && game.auto.day.phase, (game.auto.day || {}).ready, game.vote && game.vote.hands, (game.auto.news || []).length, o, game.seats.map(x => [x.alive, x.ghost, reachable(x)])]);
    if (sig !== autoSig) { autoSig = sig; refreshHostView(); }
  }, 1000);

  function autoPause(on) {
    const A = game.auto, now = Date.now();
    if (on && !A.paused) { A.paused = now; autoNews("⏸️ Das Spiel ist pausiert."); }
    else if (!on && A.paused) {
      const d = now - A.paused;
      A.paused = null;
      if (A.day) { if (A.day.until) A.day.until += d; if (A.day.voteUntil) A.day.voteUntil += d; }
      autoNews("▶️ Weiter geht's.");
    }
    save(); renderSL();
  }

  // ---------- Spielleiter-Bildschirm (zeigt nur Öffentliches) ----------
  function renderAutoSL() {
    view.innerHTML = autoSLHtml();
    bindAutoSL();
  }
  const autoTimeLeft = until => until ? fmtTime(until - Date.now()) : "";
  function autoStatusLine() {
    if (game.auto.paused) return "⏸️ Pausiert";
    if (game.phase === "night") {
      const R = game.auto.round, o = autoRoundOpen();
      return `🌙 ${game.nightNo === 1 ? "Erste Nacht" : `Nacht ${game.nightNo}`} · ${R && R.kind === "result" ? "Infos" : "Wahlen"} · ${o.realOpen + o.fakeOpen ? `warte auf ${o.realOpen + o.fakeOpen} Handy(s)` : "gleich geht's weiter"}`;
    }
    const D = game.auto.day;
    if (!D) return `☀️ Tag ${game.nightNo}`;
    if (D.phase === "moon") return `🌙 Das Mondkind wählt … · noch <b class="autotime" data-until="${D.until}">${autoTimeLeft(D.until)}</b>`;
    if (D.phase === "talk") return `💬 Tag ${game.nightNo} · Diskussion · noch <b class="autotime" data-until="${D.until}">${autoTimeLeft(D.until)}</b>`;
    if (D.phase === "vote" && game.vote) return `🗳️ ${esc(game.seats[game.vote.by].name)} nominiert ${esc(game.seats[game.vote.on].name)} · noch <b class="autotime" data-until="${D.voteUntil}">${autoTimeLeft(D.voteUntil)}</b> · ✋ ${game.vote.hands.length}`;
    return `⚖️ Tag ${game.nightNo} · Nominierungen · noch <b class="autotime" data-until="${D.until}">${autoTimeLeft(D.until)}</b>`;
  }
  function autoSLHtml() {
    const A = game.auto, c = autoCfg();
    const myUid = Net.uidNow ? Net.uidNow() : null;
    const iPlay = !!(store.get("botc.online", null) && game.online && store.get("botc.online", null).code === game.online.code);
    const head = `<section class="panel autohead"><h2>🤖 Auto-Spielleiter <span class="small">· ${esc(autoEdName())}</span></h2>
      <p class="small">Die App verteilt die Rollen, weckt nachts die Handys, gibt die Infos, führt durch den Tag und zählt die Stimmen. Dieses Gerät zeigt dabei <b>nichts Geheimes</b> – du kannst mitspielen.</p></section>`;
    if (game.winner) {
      return head + `<section class="panel endbanner ${game.winner.team}">
        <h2>${game.winner.team === "good" ? "😇 Gut hat gewonnen" : "😈 Böse hat gewonnen"}</h2><p>${esc(game.winner.reason)}</p>
        <div class="row wrap"><button class="btn primary" id="autoend">🏆 Auflösung ansehen</button><button class="btn" id="autoagain">🔄 Neue Runde mit denselben Spielern</button></div></section>
        <section class="panel muted"><div class="row wrap"><button class="btn danger" id="autooff">Auto-Spielleiter verlassen</button></div></section>`;
    }
    if (!autoRun()) {
      if (!game.online) return head + `<section class="panel"><h3>1 · Raum öffnen</h3>
        <p class="small">Alle Mitspieler treten mit ihrem Handy bei (QR-Code oder Raum-Code). Das braucht Internet.</p>
        <button class="btn primary" id="autoroom">🌐 Raum öffnen</button></section>
        <section class="panel muted"><div class="row wrap"><button class="btn" id="autooff">Zurück zum normalen Spielleiter</button></div></section>`;
      const order = lobbyOrder(), bots = A.bots || 0, total = order.length + bots;
      return head + `<section class="panel online">
        <h3>2 · Mitspieler treten bei</h3>
        <p>Raum-Code: <code class="code big">${esc(game.online.code)}</code></p>
        <div class="qr small-qr">${qrSvg(joinUrl(game.online.code))}</div>
        ${iPlay ? `<p class="okmsg">✅ Du spielst auf diesem Handy mit (als ${esc(store.get("botc.online", {}).name)}).</p>`
          : `<div class="box"><h4>🙋 Spielst du auf diesem Handy mit?</h4>
            <form id="autojoin" class="joinform" autocomplete="off"><input id="autoname" maxlength="20" placeholder="Dein Name" value="${esc(store.get("botc.myname", ""))}"><button class="btn primary" type="submit">Mitspielen</button></form>
            <p class="small">Deine Rolle siehst du dann unten unter „Meine Rolle“ – hier im Spielleiter-Bereich steht nichts Geheimes.</p></div>`}
        <h4>Im Raum (${order.length}) – in Sitzreihenfolge sortieren</h4>
        <ol class="lobby">${order.map((id, k) => `<li><span>${esc(lobby[id].name)}${id === myUid ? " (du)" : ""}</span>
          <button class="btn sm" data-lmove="${k}" data-dir="-1" ${k ? "" : "disabled"}>↑</button>
          <button class="btn sm" data-lmove="${k}" data-dir="1" ${k < order.length - 1 ? "" : "disabled"}>↓</button>
          <button class="btn sm danger" data-lkick="${id}">✕</button></li>`).join("") || "<li class='small'>Noch niemand beigetreten …</li>"}</ol>
        <div class="box"><h4>🤖 Mit Bots auffüllen <span class="small">(zum Ausprobieren)</span></h4>
          <div class="counter"><button class="btn round" id="autobotm">−</button><span class="count">${bots}</span><button class="btn round" id="autobotp">+</button></div>
          <p class="small">Bots sitzen nach den echten Spielern, wählen nachts selbst, nominieren und stimmen ab.</p></div>
      </section>
      <section class="panel"><h3>3 · Skript und Zeiten</h3>
        <div class="field"><span>📜 Skript:</span><div class="chips">${AUTO_EDS.map(e => `<button class="chip ${autoEd() === e ? "on" : ""}" data-aed="${e}">${esc(EDITIONS[e].name)}</button>`).join("")}</div></div>
        <p class="small">${esc(EDITIONS[autoEd()].desc)}</p>
        <div class="field"><span>💬 Diskussion am Tag:</span><div class="chips">${[2, 3, 5, 8, 10].map(m => `<button class="chip ${c.talk === m ? "on" : ""}" data-acfg="talk" data-v="${m}">${m} min</button>`).join("")}</div></div>
        <div class="field"><span>⚖️ Zeit für Nominierungen:</span><div class="chips">${[3, 5, 8].map(m => `<button class="chip ${c.noms === m ? "on" : ""}" data-acfg="noms" data-v="${m}">${m} min</button>`).join("")}</div></div>
        <div class="field"><span>🗳️ Abstimmung:</span><div class="chips">${[15, 20, 30].map(m => `<button class="chip ${c.vote === m ? "on" : ""}" data-acfg="vote" data-v="${m}">${m} s</button>`).join("")}</div></div>
        <p class="small">Mit „Weiter“ bzw. „Tag beenden“ auf den Handys geht es früher weiter, sobald mehr als die Hälfte der Spieler das will.</p>
      </section>
      <section class="panel"><h3>4 · Los geht's</h3>
        <p class="small">${total} Spieler${total >= 5 ? ` · ${setupLine(Math.min(15, total))}` : " – mindestens 5 nötig"}. Die Rollen werden zufällig und ausgewogen gewählt.</p>
        <div class="row wrap"><button class="btn primary big" id="autostart" ${total >= 5 && total <= 15 ? "" : "disabled"}>▶️ Spiel starten</button></div></section>
      <section class="panel muted"><div class="row wrap"><button class="btn danger" id="stoponline">Raum schließen</button><button class="btn" id="autooff">Zurück zum normalen Spielleiter</button></div></section>`;
    }
    const S = game.seats, news = (A.news || []).slice(-8).reverse();
    const o = game.phase === "night" ? autoRoundOpen() : null;
    return head + `<section class="panel"><h3 class="autostatus">${autoStatusLine()}</h3>
        ${game.phase === "day" && A.day && A.day.phase !== "vote" ? `<p class="small">„Weiter“ gedrückt: ${(A.day.ready || []).length} von ${readyNeed()} nötig</p>` : ""}
        <div class="row wrap">
          ${iPlay ? `<a class="btn primary" href="#/rolle">👤 Zu meiner Rolle</a>` : ""}
          <button class="btn" id="autopause">${A.paused ? "▶️ Weiter" : "⏸️ Pause"}</button>
          ${o && o.realOpen + o.fakeOpen ? `<button class="btn" id="autoskip" title="Wenn ein Handy hängt">⏭️ Nicht länger warten</button>` : ""}
          ${game.phase === "day" && A.day && A.day.phase === "talk" ? `<button class="btn" id="autotonoms">⚖️ Zu den Nominierungen</button>` : ""}
          ${game.phase === "day" && A.day && A.day.phase === "noms" ? `<button class="btn" id="autoendday">🌙 Tag beenden</button>` : ""}
          <button class="btn" id="tvbtn">📺 Marktplatz</button>
        </div></section>
      <section class="panel"><h3>Mitspieler</h3>
        <ul class="autoseats">${S.map(x => `<li class="${x.alive ? "" : "dead"}">${esc(x.name)} ${x.alive ? "❤️" : x.ghost ? "💀 👻" : "💀"}${reachable(x) ? "" : " <small>⚪ nicht verbunden</small>"}</li>`).join("")}</ul></section>
      <section class="panel"><h3>📢 Ansagen</h3><ul class="autonews">${news.map(nw => `<li>${esc(nw.t)}</li>`).join("")}</ul></section>
      <section class="panel muted"><details><summary>⚠️ Notfall</summary>
        <p class="small">Nur wenn du <b>nicht</b> mitspielst oder etwas schiefgeht: Das Grimoire zeigt alle Rollen.</p>
        <div class="row wrap"><button class="btn" id="autopeek">📖 Grimoire ansehen</button><button class="btn danger" id="autostop">🛑 Auto-Spielleiter beenden</button></div>
      </details></section>`;
  }
  function bindAutoSL() {
    bindOnlineHost();
    $("#autoroom") && $("#autoroom").addEventListener("click", async () => { game.edition = autoEd(); save(); await startOnline(); });
    $("#autooff") && $("#autooff").addEventListener("click", () => { game.auto = null; game.step = "setup"; save(); renderSL(); });
    $("#autojoin") && $("#autojoin").addEventListener("submit", async e => {
      e.preventDefault();
      const name = $("#autoname").value.trim();
      if (!name) { toast("Bitte deinen Namen eingeben."); return; }
      try { await joinRoom(game.online.code, name); toast(`🙋 Du spielst mit als ${name}`); } catch (ex) { toast("Beitreten hat nicht geklappt – bist du online?"); }
      renderSL();
    });
    $("#autobotm") && $("#autobotm").addEventListener("click", () => { game.auto.bots = Math.max(0, (game.auto.bots || 0) - 1); save(); renderSL(); });
    $("#autobotp") && $("#autobotp").addEventListener("click", () => { game.auto.bots = Math.min(BOT_NAMES.length, 15 - lobbyOrder().length, (game.auto.bots || 0) + 1); save(); renderSL(); });
    $$("[data-aed]").forEach(b => b.addEventListener("click", () => { game.auto.ed = b.dataset.aed; game.edition = autoEd(); save(); renderSL(); }));
    $$("[data-acfg]").forEach(b => b.addEventListener("click", () => { game.auto.cfg = { ...(game.auto.cfg || {}), [b.dataset.acfg]: +b.dataset.v }; save(); renderSL(); }));
    $("#autostart") && $("#autostart").addEventListener("click", hush(autoStartGame));
    $("#autopause") && $("#autopause").addEventListener("click", () => autoPause(!game.auto.paused));
    $("#autoskip") && $("#autoskip").addEventListener("click", () => {
      if (!confirm("Nicht länger auf die Handys warten? Wer noch nicht gewählt hat, verpasst seine Aktion.")) return;
      game.auto.skipWait = true; save(); autoTickQuiet(); renderSL();
    });
    $("#autotonoms") && $("#autotonoms").addEventListener("click", () => { game.auto.day.until = Date.now(); save(); autoTickQuiet(); renderSL(); });
    $("#autoendday") && $("#autoendday").addEventListener("click", () => {
      if (!confirm("Tag jetzt beenden? Wer auf dem Block liegt, wird hingerichtet.")) return;
      game.auto.day.until = Date.now(); save(); autoTickQuiet(); renderSL();
    });
    $("#tvbtn") && $("#tvbtn").addEventListener("click", tvDialog);
    $("#autopeek") && $("#autopeek").addEventListener("click", () => {
      if (!confirm("Grimoire ansehen? Du siehst dann ALLE Rollen – spielst du mit, ist das Spiel für dich verdorben.")) return;
      game.auto.peek = true; save(); renderSL();
    });
    $("#autostop") && $("#autostop").addEventListener("click", () => {
      if (!confirm("Auto-Spielleiter beenden? Das Spiel bleibt erhalten, du leitest es dann selbst weiter (das Grimoire zeigt alle Rollen).")) return;
      game.auto.on = false; game.auto.peek = false; save(); renderSL();
    });
    $("#autoend") && $("#autoend").addEventListener("click", () => { game.auto.peek = false; showEnd(); });
    $("#autoagain") && $("#autoagain").addEventListener("click", () => {
      const keep = { online: game.online, lobbyOrder: game.lobbyOrder, auto: { on: true, bots: game.auto.bots || 0, cfg: game.auto.cfg || {}, news: [], ed: autoEd() } };
      game = Object.assign(newGame(), keep, { edition: autoEd() });
      save(); renderSL();
    });
    // Countdown weiterzählen
    clearInterval(autoClock);
    autoClock = setInterval(() => { $$(".autotime").forEach(el => { el.textContent = autoTimeLeft(+el.dataset.until); }); }, 1000);
  }
  let autoClock = null;
  // Im normalen Grimoire (Notfall-Ansicht) ein Hinweis, dass der Auto-Spielleiter weiterläuft
  function autoPeekBanner() {
    if (!autoOn() || !game.auto.peek) return "";
    return `<section class="panel warnbox"><p>🤖 Der Auto-Spielleiter läuft weiter. Du siehst gerade das Grimoire.</p>
      <div class="row wrap"><button class="btn primary" id="autounpeek">🙈 Wieder verbergen</button></div></section>`;
  }

  // ---------- Einstieg auf der Startseite des Spielleiters ----------
  function autoEntryPanel() {
    if (!Net.configured() || game.online || game.test) return "";
    return `<section class="panel autoentry"><h2>🤖 Auto-Spielleiter <span class="badge">neu</span></h2>
      <p class="small">Die App leitet das Spiel selbst – so kannst du mitspielen. Alle brauchen ein Handy und Internet. Mit <b>Trouble Brewing</b> oder <b>Bad Moon Rising</b>.</p>
      <button class="btn primary" id="autoenable">🤖 Auto-Spiel einrichten</button></section>`;
  }

  // ---------- Handy: Tagesablauf, Weiter, Dämonenjäger ----------
  function autoPhoneHtml(mine) {
    const ps = pubState, a = ps && ps.auto;
    if (!a || !mine || mine.s === undefined || !(ps.seats || [])[mine.s]) return "";
    const me = ps.seats[mine.s], S = ps.seats;
    const news = (a.news || []).slice(-4).reverse();
    const newsHtml = news.length ? `<ul class="autonews small">${news.map(nw => `<li>${esc(nw.t)}</li>`).join("")}</ul>` : "";
    if (a.ph === "night") return `<section class="panel autophone"><h3>🌙 Nacht</h3><p class="small">Das Handy zeigt dir gleich etwas – dann antippen.</p>${newsHtml}</section>`;
    const alive = S.map((x, k) => k).filter(k => S[k].a && k !== mine.s);
    const moonBox = mine.mc && ["talk", "noms", "moon"].includes(a.ph) ? `<div class="box warnbox"><h4>🌙 Du warst das Mondkind</h4>
      <p class="small">Wähle jetzt öffentlich einen lebenden Spieler. Ist er gut, stirbt er in der Nacht.</p>
      <div class="row wrap"><select id="automoonon">${alive.map(k => `<option value="${k}">${esc(S[k].n)}</option>`).join("")}</select><button class="btn primary" id="automoongo">🌙 Wählen</button></div></div>` : "";
    if (a.ph === "moon") return `<section class="panel autophone"><h3>🌙 Das Mondkind wählt …${t0(a.until)}</h3>${moonBox}${newsHtml}</section>`;
    if (!["talk", "noms", "vote"].includes(a.ph)) return newsHtml ? `<section class="panel autophone">${newsHtml}</section>` : "";
    const ready = (a.rdy || []).includes(mine.s), human = (a.hum || []).includes(mine.s);
    const t = a.ph === "vote" ? a.vu : a.until;
    const canSlay = edHas(a.ed, "slayer") && me.a && !(a.slay || []).includes(mine.s) && a.ph !== "vote";
    const canGos = edHas(a.ed, "gossip") && me.a && !(a.gos || []).includes(mine.s) && a.ph !== "vote";
    const edRoles = ROLES.filter(r => r.ed === a.ed && r.t !== "traveller");
    return `<section class="panel autophone">
      <h3>${a.ph === "talk" ? "💬 Diskussion" : a.ph === "vote" ? "🗳️ Abstimmung" : "⚖️ Nominierungen"}${a.pause ? " · ⏸️ Pause" : t ? ` · <b class="autotime" data-until="${t}">${autoTimeLeft(t)}</b>` : ""}</h3>
      ${a.ph !== "vote" && human ? `<div class="row wrap"><button class="btn ${ready ? "used" : "primary"}" id="autoready">${ready ? "✔ " : ""}${a.ph === "talk" ? "⏩ Weiter zu den Nominierungen" : "🌙 Tag beenden"}</button><span class="small">${(a.rdy || []).length} von ${a.need}</span></div>` : ""}
      ${canSlay ? `<details class="autoslay"><summary>🏹 Als Dämonenjäger schießen …</summary>
        <p class="small">Einmal im Spiel darfst du öffentlich auf jemanden schießen. Nur der echte Dämonenjäger trifft – alle sehen, was passiert.</p>
        <div class="row wrap"><select id="autoslayon">${S.map((x, k) => k !== mine.s && x.a ? `<option value="${k}">${esc(x.n)}</option>` : "").join("")}</select><button class="btn danger" id="autoslaygo">🏹 Schießen</button></div></details>` : ""}
      ${canGos ? `<details class="autogos"><summary>🗣️ Als Klatschbase etwas behaupten …</summary>
        <p class="small">Einmal am Tag darf jeder öffentlich etwas behaupten. Ist es die echte Klatschbase und stimmt die Behauptung, stirbt heute Nacht ein Spieler.</p>
        <div class="row wrap"><select id="autogosp">${S.map((x, k) => `<option value="${k}">${esc(x.n)}</option>`).join("")}</select>
          <select id="autogosc">${Object.entries(GOSSIP).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select>
          <select id="autogosr" class="hidden">${edRoles.map(r => `<option value="${r.id}">${esc(r.de)}</option>`).join("")}</select>
          <button class="btn" id="autogosgo">🗣️ Behaupten</button></div></details>` : ""}
      ${moonBox}
      ${newsHtml}
    </section>`;
  }
  const t0 = until => until ? ` · <b class="autotime" data-until="${until}">${autoTimeLeft(until)}</b>` : "";
  function bindAutoPhone() {
    $("#autogosc") && $("#autogosc").addEventListener("change", () => $("#autogosr").classList.toggle("hidden", $("#autogosc").value !== "role"));
    $("#autogosgo") && $("#autogosgo").addEventListener("click", async () => {
      const on = +$("#autogosp").value, c = $("#autogosc").value, role = c === "role" ? $("#autogosr").value : null;
      const txt = `${((pubState.seats || [])[on] || {}).n} ${role ? "ist " + roleName(role) : GOSSIP[c]}`;
      if (!confirm(`Öffentlich behaupten: „${txt}“? Das geht nur einmal am Tag.`)) return;
      const ok = await sendToHost({ type: "gossip", on, c, role });
      toast(ok ? "🗣️ Behauptung gesendet" : "Keine Verbindung");
    });
    $("#automoongo") && $("#automoongo").addEventListener("click", async () => {
      const on = +$("#automoonon").value;
      if (!confirm(`Als Mondkind öffentlich ${((pubState.seats || [])[on] || {}).n} wählen?`)) return;
      const ok = await sendToHost({ type: "moon", on });
      toast(ok ? "🌙 Gewählt" : "Keine Verbindung");
    });
    $("#autoready") && $("#autoready").addEventListener("click", async () => {
      const a = pubState && pubState.auto, mine = store.get("botc.myrole", null);
      const on = !(a && mine && (a.rdy || []).includes(mine.s));
      const ok = await sendToHost({ type: "ready", on });
      toast(ok ? (on ? "✔ Du willst weiter" : "Zurückgenommen") : "Keine Verbindung");
    });
    $("#autoslaygo") && $("#autoslaygo").addEventListener("click", async () => {
      const on = +$("#autoslayon").value;
      if (!confirm(`Wirklich öffentlich als Dämonenjäger auf ${((pubState.seats || [])[on] || {}).n} schießen? Das geht nur einmal.`)) return;
      const ok = await sendToHost({ type: "slay", on });
      toast(ok ? "🏹 Geschossen – schau auf die Ansagen" : "Keine Verbindung");
    });
  }
  // Countdown auf dem Handy
  setInterval(() => { if (pubState && pubState.auto) $$(".autophone .autotime, .pvote .autotime").forEach(el => { el.textContent = autoTimeLeft(+el.dataset.until); }); }, 1000);
  // Neue Ansagen als Hinweis zeigen
  let autoNewsSeen = 0;
  function autoNewsNotice(before, v) {
    const news = (v && v.auto && v.auto.news) || [];
    const last = news.length ? news[news.length - 1].id : 0;
    if (!autoNewsSeen) autoNewsSeen = ((before && before.auto && before.auto.news) || []).reduce((m, n) => Math.max(m, n.id), 0) || last;
    const fresh = news.filter(n => n.id > autoNewsSeen && !n.q);
    autoNewsSeen = Math.max(autoNewsSeen, last);
    if (fresh.length && !(v && v.winner)) notice("📢 " + fresh.map(n => n.t).join(" · "));
  }
  // Für Tests im Browser
  window.__botcAuto = { game: () => game, tick: () => autoTickQuiet() };
