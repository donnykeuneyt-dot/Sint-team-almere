/* =========================================================
   Sint Team Nederland — boekingssysteem

   INSTELLINGEN
   - API_URL: de link van jullie Google Spreadsheet-koppeling
     (zie de uitleg in Code.gs). Leeg = testmodus: boekingen
     worden dan alleen in de eigen browser bewaard en de mail
     gaat via Formspree.
   ========================================================= */
const API_URL = "https://script.google.com/macros/s/AKfycbyR_lFo8HzFeK9_iOtAU6tfNHT7gUZhikNCMwx_EtGJdX6ty6XcGAkD1cw_dJ0UZgd8VA/exec";
const FORMSPREE_URL = "https://formspree.io/f/mrbnkbgd";
const LOCAL_PIN = "1234";                 // alleen voor de testmodus
const TEST_CODE = "0108";                 // testcode: boeken uitproberen terwijl het nog dicht is (leeg = uit)
const STORE_KEY = "sta-boekingen-v4";


// ==CORE START== (deze regels worden ook gebruikt in Code.gs; pas ze op beide plekken gelijk aan)
const pad = n => String(n).padStart(2, "0");
const parseDate = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMin = t => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
const toTime = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const PARTS = { ochtend: "Ochtend", middag: "Middag", avond: "Avond" };
const PART_TIMES = { ochtend: ["09:30", "12:00"], middag: ["13:00", "17:00"], avond: ["17:30", "20:30"] };
const REGIONS = ["Almere Stad", "Almere Haven", "Almere Buiten", "Almere Poort", "Almere Hout", "Almere Pampus"];
// Steden waar we komen. Per dag zijn we in één stad (in Beheer aan te passen).
const CITIES = ["Almere", "Lelystad", "Amsterdam", "Hoorn"];
const CITY_CENTERS = { Almere: [52.370, 5.215], Lelystad: [52.509, 5.475], Amsterdam: [52.370, 4.895], Hoorn: [52.643, 5.060] };
// Standaardplanning per seizoen: dag in de maand december/november -> stad
const DEFAULT_CITY_DAYS = { "12-01": "Hoorn", "12-02": "Amsterdam", "12-03": "Lelystad", "12-04": "Almere", "12-05": "Almere" };
const REGION_CENTERS = {
  "Almere Stad": [52.372, 5.218], "Almere Haven": [52.337, 5.218], "Almere Buiten": [52.396, 5.268],
  "Almere Poort": [52.348, 5.158], "Almere Hout": [52.352, 5.300], "Almere Pampus": [52.408, 5.190]
};
const DEFAULT_SETTINGS = { buffer: 15, nearKm: 2, leadHours: 2, maxKids: { 20: 5, 30: 8, 40: 12 } };

function km(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Regio: in Almere het stadsdeel (uit de wijk-/buurtnaam, anders het dichtstbijzijnde), in de andere steden de stad zelf
function stadsdeel(wijk, buurt, lat, lon, city) {
  if (city && city !== "Almere") return city;
  const s = ((wijk || "") + " " + (buurt || "")).toLowerCase();
  const names = { haven: "Almere Haven", buiten: "Almere Buiten", poort: "Almere Poort", hout: "Almere Hout", pampus: "Almere Pampus",
    oosterwold: "Almere Hout", duin: "Almere Poort", stad: "Almere Stad" };
  for (const k in names) if (s.indexOf(k) >= 0) return names[k];
  if (lat == null) return "Almere Stad";
  let best = "Almere Stad", bestD = Infinity;
  for (const name in REGION_CENTERS) {
    const d = km({ lat, lon }, { lat: REGION_CENTERS[name][0], lon: REGION_CENTERS[name][1] });
    if (d < bestD) { bestD = d; best = name; }
  }
  return best;
}
// Seizoen: 28 november t/m 5 december, boeken kan vanaf 1 september.
// FIRST_SEASON: het eerste seizoen waarvoor online geboekt kan worden.
const FIRST_SEASON = 2027;
function seasonInfo(now) {
  let y = +now.date.slice(0, 4);
  if (now.date > `${y}-12-05`) y++;
  if (y < FIRST_SEASON) y = FIRST_SEASON;
  return { year: y, opens: `${y}-09-01`, from: `${y}-11-28`, to: `${y}-12-05`, open: now.date >= `${y}-09-01` };
}
function defaultAvailability(season) {
  const out = [];
  for (let d = parseDate(season.from); d <= parseDate(season.to); d.setDate(d.getDate() + 1)) {
    const city = DEFAULT_CITY_DAYS[dateKey(d).slice(5)];
    if (!city) continue;
    for (const part in PARTS) out.push({ date: dateKey(d), city, part, start: PART_TIMES[part][0], end: PART_TIMES[part][1], region: "auto" });
  }
  return out;
}
// In welke stad zijn we op een dag? (oude gegevens zonder stad = Almere)
function cityOn(db, date) {
  const a = db.availability.find(x => x.date === date);
  return a ? (a.city || "Almere") : null;
}
function busyOn(db, date) {
  const b = db.bookings.filter(x => x.date === date).map(x => ({ start: toMin(x.start), end: toMin(x.start) + +x.dur, lat: x.lat, lon: x.lon }));
  const bl = db.blocks.filter(x => x.date === date).map(x => ({ start: toMin(x.start), end: toMin(x.end), lat: x.lat == null ? null : x.lat, lon: x.lon == null ? null : x.lon }));
  return b.concat(bl).sort((a, z) => a.start - z.start);
}
/* Welk stadsdeel hoort bij een dagdeel? Vastgezet door het team, anders het stadsdeel
   van de eerste boeking (of tijdvak met adres) in dat dagdeel, anders nog open. */
function partRegion(db, date, win) {
  if (win.region && win.region !== "auto") return { region: win.region, fixed: true };
  const s = toMin(win.start), e = toMin(win.end);
  const inPart = db.bookings.filter(b => b.date === date).map(b => ({ t: toMin(b.start), deel: b.deel }))
    .concat(db.blocks.filter(b => b.date === date && b.deel).map(b => ({ t: toMin(b.start), deel: b.deel })))
    .filter(x => x.t >= s && x.t < e).sort((a, z) => a.t - z.t);
  return inPart.length ? { region: inPart[0].deel, fixed: false } : { region: null, fixed: false };
}
/* Mogelijke begintijden per dagdeel:
   - het hele bezoek valt binnen het dagdeel
   - het dagdeel is nog vrij of hoort bij hetzelfde stadsdeel als het adres
   - minimaal `buffer` minuten tussen dit bezoek en elk ander bezoek/tijdvak
   - ⭐ (route) als het direct aansluit op een bezoek dichtbij */
function partsFor(db, date, dur, loc, now) {
  const st = db.settings, buffer = +st.buffer, nearKm = +st.nearKm;
  if (date < now.date) return [];
  const earliest = date === now.date ? now.min + st.leadHours * 60 : -1;
  const busy = busyOn(db, date);
  const windows = db.availability.filter(a => a.date === date).sort((a, z) => toMin(a.start) - toMin(z.start));
  const city = cityOn(db, date);
  return windows.map(w => {
    const pr = partRegion(db, date, w);
    const res = { part: w.part, label: PARTS[w.part] || "Tijdvak", start: w.start, end: w.end, region: pr.region, fixed: pr.fixed, city, slots: [], otherRegion: false, otherCity: false };
    if (loc && loc.city && city && loc.city !== city) { res.otherCity = true; return res; }
    if (pr.region && loc && loc.deel && pr.region !== loc.deel) { res.otherRegion = true; return res; }
    const ws = toMin(w.start), we = toMin(w.end), out = [];
    for (let s = ws; s + dur <= we; s += 5) {
      if (s < earliest) continue;
      const e = s + dur;
      let ok = true, prev = null, next = null;
      for (const b of busy) {
        if (s < b.end + buffer && e + buffer > b.start) { ok = false; break; }
        if (b.end <= s) prev = b;
        if (b.start >= e && !next) next = b;
      }
      if (!ok) continue;
      const snugPrev = prev && s === prev.end + buffer, snugNext = next && e + buffer === next.start;
      const near = b => { const d = km(b, loc); return d != null && d <= nearKm; };
      out.push({ start: s, route: !!((snugPrev && near(prev)) || (snugNext && near(next))), snug: !!(snugPrev || snugNext) });
    }
    const seen = {};
    res.slots = out.filter(o => (o.start % 15 === 0 || o.snug) && !seen[o.start] && (seen[o.start] = true));
    return res;
  });
}
function slotsFor(db, date, dur, loc, now) { return partsFor(db, date, dur, loc, now).reduce((a, p) => a.concat(p.slots), []); }
// ==CORE END==


(() => {
  const root = document.querySelector(".boek");
  if (!root) return;

  /* ---------- hulpjes ---------- */
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const DAYS = ["zo", "ma", "di", "wo", "do", "vr", "za"];
  const LONGDAYS = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  const LONGMONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
  const niceDate = k => { const d = parseDate(k); return `${LONGDAYS[d.getDay()]} ${d.getDate()} ${LONGMONTHS[d.getMonth()]}`; };
  const nowInfo = () => { const d = new Date(); return { date: dateKey(d), min: d.getHours() * 60 + d.getMinutes() }; };
  function toast(msg) { const t = $("b-toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 2800); }
  const party = n => window.staConfetti && window.staConfetti(n);

  /* =========================================================
     OPSLAG: Google Spreadsheet (API_URL) of testmodus (browser)
     ========================================================= */
  const LIVE = !!API_URL;
  let db = { settings: { ...DEFAULT_SETTINGS }, availability: [], bookings: [], blocks: [], requests: [] };
  let adminPin = null;

  async function api(body) {
    // text/plain voorkomt een extra controle-verzoek; Google Apps Script leest de JSON gewoon
    let res;
    try { res = await fetch(API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }); }
    catch { throw new Error("Apps Script niet bereikbaar (geen verbinding)."); }
    const text = await res.text();
    try { return JSON.parse(text); }
    catch { throw new Error("Apps Script gaf een foutpagina terug (status " + res.status + "). Kijk in Apps Script bij Uitvoeringen wat er misging."); }
  }
  function localLoad() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(STORE_KEY)); } catch {}
    return d || { settings: { ...DEFAULT_SETTINGS }, availability: [], bookings: [], blocks: [], requests: [] };
  }
  function localSave() { try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch {} }
  function ensureSeason() {
    // nieuw seizoen? dan automatisch de standaard dagdelen voor dat seizoen
    const season = seasonInfo(nowInfo());
    const latest = db.availability.reduce((m, a) => a.date > m ? a.date : m, "");
    if (!db.availability.length || latest < season.from || db.availability.some(a => !a.city)) { db.availability = defaultAvailability(season); return true; }
    return false;
  }
  async function loadPublic() {
    if (!LIVE) { db = localLoad(); if (ensureSeason()) localSave(); return; }
    let res, text;
    try { res = await fetch(API_URL + "?action=public", { cache: "no-store" }); text = await res.text(); }
    catch (e) { throw new Error("Het boekingssysteem (Google Apps Script) is niet bereikbaar. Controleer bij Implementaties beheren of 'Wie heeft toegang' op 'Iedereen' staat en of de link in boeken.js (API_URL) klopt."); }
    let data;
    try { data = JSON.parse(text); }
    catch { throw new Error("Google stuurde geen agenda terug maar een webpagina (status " + res.status + "). Meestal staat 'Wie heeft toegang' niet op 'Iedereen', of hoort er een nieuwe link in API_URL."); }
    if (data.ok === false || data.error) throw new Error("Fout in Code.gs: " + (data.error || "onbekend"));
    db = { settings: data.settings, availability: data.availability, bookings: data.bookings, blocks: data.blocks, requests: [] };
  }

  /* =========================================================
     ADRES ZOEKEN (PDOK, alleen in onze steden)
     ========================================================= */
  const PDOK = "https://api.pdok.nl/bzk/locatieserver/search/v3_1";
  function addressSearch(input, box, onPick) {
    let timer, items = [], hl = -1;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      const q = input.value.trim();
      onPick(null);
      if (q.length < 3) { box.classList.remove("open"); return; }
      timer = setTimeout(async () => {
        try {
          const fq = encodeURIComponent(`gemeentenaam:(${CITIES.join(" OR ")})`);
          const res = await fetch(`${PDOK}/suggest?q=${encodeURIComponent(q)}&fq=type:adres&fq=${fq}&rows=6`);
          items = (await res.json()).response.docs;
          hl = -1;
          box.innerHTML = items.length ? items.map((d, i) => `<button type="button" data-i="${i}">${esc(d.weergavenaam)}</button>`).join("")
            : `<button type="button" disabled>Geen adres gevonden in ${CITIES.slice(0, -1).join(", ")} of ${CITIES[CITIES.length - 1]}</button>`;
        } catch { box.innerHTML = `<button type="button" disabled>Adressen zoeken lukt nu niet. Controleer je internet.</button>`; }
        box.classList.add("open");
      }, 220);
    });
    input.addEventListener("keydown", e => {
      const btns = [...box.querySelectorAll("button[data-i]")];
      if (!btns.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); hl = (hl + (e.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length;
        btns.forEach((b, i) => b.classList.toggle("hl", i === hl));
      } else if (e.key === "Enter" && hl >= 0) { e.preventDefault(); btns[hl].click(); }
    });
    box.addEventListener("click", async e => {
      const b = e.target.closest("button[data-i]"); if (!b) return;
      const doc = items[b.dataset.i];
      box.classList.remove("open");
      input.value = doc.weergavenaam;
      try {
        const d = (await (await fetch(`${PDOK}/lookup?id=${encodeURIComponent(doc.id)}&fl=*`)).json()).response.docs[0];
        if (!d || CITIES.indexOf(d.gemeentenaam) < 0) { onPick(null, `Hier komen we helaas niet. We komen in ${CITIES.slice(0, -1).join(", ")} en ${CITIES[CITIES.length - 1]}.`); return; }
        if (!d.huisnummer) { onPick(null, "Kies een adres mét huisnummer."); return; }
        const m = /POINT\(([\d.]+) ([\d.]+)\)/.exec(d.centroide_ll || "");
        const lat = m ? +m[2] : null, lon = m ? +m[1] : null;
        onPick({ address: d.weergavenaam, postcode: d.postcode, city: d.gemeentenaam, lat, lon, wijk: d.wijknaam || "", buurt: d.buurtnaam || "", deel: stadsdeel(d.wijknaam, d.buurtnaam, lat, lon, d.gemeentenaam) });
      } catch { onPick(null, "Adres ophalen lukt nu niet. Probeer het nog eens."); }
    });
    document.addEventListener("click", e => { if (!box.contains(e.target) && e.target !== input) box.classList.remove("open"); });
  }

  /* =========================================================
     BOEKINGSFLOW
     ========================================================= */
  const state = { step: 1, loc: null, kids: [{ name: "", age: "", proud: "", better: "" }], dur: null, request: false, date: null, start: null };
  const flow = root.querySelector(".b-flow");

  function goto(step) {
    state.step = step;
    flow.querySelectorAll(".b-step").forEach(s => s.classList.toggle("active", +s.dataset.step === step));
    root.querySelectorAll(".b-steps span").forEach((s, i) => s.classList.toggle("done", i < Math.min(step, 5)));
    if (step === 3) renderDurations();
    if (step === 4) renderWhen();
    if (step === 5) renderSummary();
    const top = root.getBoundingClientRect().top + window.scrollY - 100;
    if (Math.abs(window.scrollY - top) > 150) window.scrollTo({ top, behavior: "smooth" });
  }
  flow.querySelectorAll("[data-prev]").forEach(b => b.addEventListener("click", () => goto(+b.dataset.prev - 1)));
  flow.querySelectorAll("[data-next]").forEach(b => b.addEventListener("click", () => {
    const n = +b.dataset.next;
    if (n === 2 && !validKids()) return;
    if (n === 4 && !validWhen()) return;
    goto(n + 1);
  }));

  // Stap 1: adres
  addressSearch($("b-addr"), $("b-suggest"), (loc, err) => {
    state.loc = loc;
    $("b-addr-err").textContent = err || "";
    $("b-addr-ok").classList.toggle("show", !!loc);
    $("b-next1").disabled = !loc;
    if (loc) {
      $("b-addr-text").textContent = loc.address;
      const days = db.availability.filter((a, i, arr) => (a.city || "Almere") === loc.city && arr.findIndex(x => x.date === a.date) === i && a.date >= nowInfo().date).map(a => niceDate(a.date));
      $("b-addr-wijk").textContent = [loc.deel, loc.buurt].filter(Boolean).join(" · ") + (days.length ? ` — wij zijn in ${loc.city} op ${days.join(" en ")}` : "");
    }
  });

  // Stap 2: kinderen
  function renderKids() {
    $("b-kid-count").textContent = state.kids.length;
    $("b-kid-min").disabled = state.kids.length <= 1;
    $("b-kid-plus").disabled = state.kids.length >= 25;
    const box = $("b-kids");
    while (box.children.length > state.kids.length) box.lastElementChild.remove();
    for (let i = box.children.length; i < state.kids.length; i++) {
      const k = state.kids[i], el = document.createElement("div");
      el.className = "b-kid";
      el.innerHTML = `
        <div class="b-kid-head"><span class="num">${i + 1}</span> Kind ${i + 1}</div>
        <div class="b-row b-row-kid">
          <div class="field"><label>Voornaam</label><input data-k="name" maxlength="30"></div>
          <div class="field"><label>Leeftijd</label><input data-k="age" type="number" min="0" max="18"></div>
        </div>
        <div class="field"><label>Waar is ${i ? "dit kind" : "je kind"} trots op? Wat ging er goed dit jaar?</label><textarea data-k="proud" maxlength="300" placeholder="Bijv. leren fietsen, zwemdiploma A, goed helpen met opruimen"></textarea></div>
        <div class="field" style="margin-bottom:0"><label>Waar mag de Sint een tip over geven? <small>(optioneel)</small></label><textarea data-k="better" maxlength="300" placeholder="Bijv. op tijd naar bed gaan, groente eten"></textarea></div>`;
      el.querySelectorAll("[data-k]").forEach(inp => {
        inp.value = k[inp.dataset.k] || "";
        inp.addEventListener("input", () => { state.kids[i][inp.dataset.k] = inp.value.trim(); $("b-kids-err").textContent = ""; });
      });
      box.appendChild(el);
    }
  }
  $("b-kid-plus").addEventListener("click", () => { state.kids.push({ name: "", age: "", proud: "", better: "" }); renderKids(); });
  $("b-kid-min").addEventListener("click", () => { state.kids.pop(); renderKids(); });
  function validKids() {
    const missing = state.kids.findIndex(k => !k.name);
    $("b-kids-err").textContent = missing >= 0 ? `Vul de voornaam van kind ${missing + 1} in.` : "";
    return missing < 0;
  }

  // Stap 3: duur
  function renderDurations() {
    const n = state.kids.length, mk = db.settings.maxKids;
    $("b-dur-sub").textContent = `Voor ${n} ${n === 1 ? "kind" : "kinderen"} kun je kiezen uit:`;
    const best = [20, 30, 40].find(d => n <= mk[d]);
    if (state.dur && n > mk[state.dur]) state.dur = null;
    if (!state.dur && !state.request && best) state.dur = best;
    if (!best) { state.dur = null; state.request = true; }
    $("b-durations").innerHTML = [20, 30, 40].map(d => `
      <div class="b-dur ${n > mk[d] ? "off" : ""} ${state.dur === d && !state.request ? "sel" : ""}" data-d="${d}" role="button" tabindex="0">
        <b>${d}</b><span>minuten</span><small>tot ${mk[d]} kinderen</small></div>`).join("");
    $("b-durations").querySelectorAll(".b-dur").forEach(el => el.addEventListener("click", () => {
      if (el.classList.contains("off")) return;
      state.dur = +el.dataset.d; state.request = false; renderDurations();
    }));
    $("b-request-opt").classList.toggle("sel", state.request);
    $("b-next3").disabled = !state.dur && !state.request;
  }
  $("b-request-opt").addEventListener("click", () => { state.request = true; state.dur = null; renderDurations(); });

  // Stap 4: dag en tijd
  function bookableDates() {
    const today = nowInfo().date;
    const city = state.loc && state.loc.city;
    return [...new Set(db.availability.filter(a => !city || (a.city || "Almere") === city).map(a => a.date))].sort().filter(d => d >= today);
  }
  function renderWhen() {
    $("b-when-slots").hidden = state.request;
    $("b-when-request").hidden = !state.request;
    $("b-when-err").textContent = "";
    if (state.request) return;
    const now = nowInfo(), dates = bookableDates();
    const counts = Object.fromEntries(dates.map(d => [d, slotsFor(db, d, state.dur, state.loc, now).length]));
    if (!state.date || !(state.date in counts)) state.date = dates.find(d => counts[d]) || dates[0] || null;
    $("b-days").innerHTML = dates.map(d => {
      const dt = parseDate(d), c = counts[d];
      return `<div class="b-day ${c ? "" : "full"} ${d === state.date ? "sel" : ""}" data-d="${d}" role="button" tabindex="0">
        <div class="dname">${DAYS[dt.getDay()]}</div><b>${dt.getDate()} ${MONTHS[dt.getMonth()]}</b><div class="dcity">📍 ${esc(cityOn(db, d))}</div>
        <div class="free">${c ? c + " tijden" : "vol"}</div></div>`;
    }).join("");
    $("b-days").querySelectorAll(".b-day").forEach(el => el.addEventListener("click", () => { state.date = el.dataset.d; state.start = null; renderWhen(); }));
    renderSlots();
  }
  function renderSlots() {
    const area = $("b-slot-area");
    if (!state.date) { area.innerHTML = `<div class="b-note">Er zijn op dit moment geen dagen dat we in ${esc(state.loc ? state.loc.city : "jullie stad")} zijn. Kies "Op aanvraag" bij de vorige stap, dan zoeken we samen een moment.</div>`; return; }
    const parts = partsFor(db, state.date, state.dur, state.loc, nowInfo());
    if (!parts.length) { area.innerHTML = `<div class="b-note">Op deze dag komen we niet langs. Kies een andere dag.</div>`; return; }
    area.innerHTML = parts.map(p => {
      const head = `<h4>${p.label} <span class="part-time">${p.start} – ${p.end}</span>${p.region ? ` <span class="part-region ${p.otherRegion ? "other" : "same"}">📍 ${esc(p.region)}</span>` : ""}</h4>`;
      if (p.otherCity) return `<div class="b-slot-group off">${head}<p class="b-note">Op deze dag zijn we in ${esc(p.city)}.</p></div>`;
      if (p.otherRegion) return `<div class="b-slot-group off">${head}<p class="b-note">In dit dagdeel zijn we in ${esc(p.region)}. Kies een ander dagdeel.</p></div>`;
      if (!p.slots.length) return `<div class="b-slot-group off">${head}<p class="b-note">Vol of al voorbij.</p></div>`;
      return `<div class="b-slot-group">${head}<div class="b-slots">${p.slots.map(s =>
        `<button type="button" class="b-slot ${s.route ? "route" : ""} ${state.start === s.start ? "sel" : ""}" data-s="${s.start}" title="${s.route ? "Past mooi in onze route" : ""}">${toTime(s.start)}</button>`).join("")}</div></div>`;
    }).join("");
    area.querySelectorAll(".b-slot").forEach(b => b.addEventListener("click", () => {
      state.start = +b.dataset.s;
      area.querySelectorAll(".b-slot").forEach(x => x.classList.toggle("sel", x === b));
      $("b-when-err").textContent = "";
    }));
  }
  function validWhen() {
    if (state.request) {
      if (!$("b-req-date").value && !$("b-req-time").value) { $("b-when-err").textContent = "Vul een gewenste datum of tijd in."; return false; }
      return true;
    }
    if (state.start == null) { $("b-when-err").textContent = "Kies een begintijd."; return false; }
    return true;
  }

  // Stap 5: overzicht en versturen
  function renderSummary() {
    const rows = [
      ["Adres", state.loc.address],
      ["Stad", state.loc.city],
      ["Wijk", [state.loc.deel !== state.loc.city ? state.loc.deel : "", state.loc.buurt].filter(Boolean).join(" · ") || "-"],
      ["Kinderen", state.kids.map(k => k.name + (k.age ? ` (${k.age})` : "")).join(", ")],
      state.request ? ["Soort", `Op aanvraag: ${$("b-req-type").value}, ${$("b-req-length").value}`] : ["Duur", `${state.dur} minuten`],
      state.request ? ["Wens", [$("b-req-date").value && niceDate($("b-req-date").value), $("b-req-time").value].filter(Boolean).join(", ")]
        : ["Wanneer", `${niceDate(state.date)}, ${toTime(state.start)} – ${toTime(state.start + state.dur)}`]
    ];
    $("b-summary").innerHTML = rows.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("");
  }
  const kidsText = kids => kids.map((k, i) => `${i + 1}. ${k.name}${k.age ? ` (${k.age} jaar)` : ""}\n   Trots op: ${k.proud || "-"}\n   Tip: ${k.better || "-"}`).join("\n\n");
  async function formspree(fields) {
    try {
      const res = await fetch(FORMSPREE_URL, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(fields) });
      return res.ok;
    } catch { return false; }
  }

  $("b-submit").addEventListener("click", async () => {
    const parent = $("b-p-name").value.trim(), email = $("b-p-email").value.trim(), phone = $("b-p-phone").value.trim();
    if (!parent || !email || !phone) { $("b-p-err").textContent = "Vul je naam, e-mailadres en telefoonnummer in."; return; }
    if (!/^\S+@\S+\.\S+$/.test(email)) { $("b-p-err").textContent = "Dit e-mailadres klopt niet helemaal."; return; }
    if (!$("b-p-ok").checked) { $("b-p-err").textContent = "Vink het akkoord aan."; return; }
    $("b-p-err").textContent = "";
    const btn = $("b-submit"); btn.disabled = true; btn.textContent = "Versturen…";
    const base = { parent, email, phone, notes: $("b-p-notes").value.trim(), kids: state.kids.map(k => ({ ...k })), ...state.loc };
    let record, ok = false, taken = false, mailError = "";

    if (state.request) {
      record = { id: uid(), created: new Date().toISOString(), type: $("b-req-type").value, length: $("b-req-length").value,
        wishDate: $("b-req-date").value, wishTime: $("b-req-time").value, handled: false, ...base };
    } else {
      record = { id: uid(), created: new Date().toISOString(), date: state.date, start: toTime(state.start), dur: state.dur, ...base };
    }

    try {
      if (LIVE) {
        const res = await api({ action: state.request ? "request" : "book", record, testCode });
        ok = res.ok; taken = res.error === "taken"; mailError = res.mailError || "";
        if (!ok && !taken) throw new Error(res.error || "fout");
      } else {
        if (!state.request) {
          db = localLoad();
          if (!slotsFor(db, state.date, state.dur, state.loc, nowInfo()).some(s => s.start === state.start)) taken = true;
        }
        if (!taken) {
          (state.request ? db.requests : db.bookings).push(record); localSave();
          ok = await formspree(Object.assign(state.request ? {
            _subject: `Nieuwe aanvraag: ${parent} (${state.kids.length} kinderen)`, Soort: "AANVRAAG", "Type bezoek": record.type,
            "Gewenste duur": record.length, "Gewenste datum": record.wishDate ? niceDate(record.wishDate) : "-", "Gewenste tijd": record.wishTime || "-"
          } : {
            _subject: `Nieuwe boeking: ${niceDate(record.date)} ${record.start} – ${parent}`, Soort: "BOEKING", Datum: niceDate(record.date),
            Tijd: `${record.start} – ${toTime(state.start + state.dur)}`, Duur: `${state.dur} minuten`
          }, {
            Naam: parent, email, Telefoon: phone, Adres: base.address, Stad: base.city, Stadsdeel: base.deel, Buurt: base.buurt || "-",
            "Aantal kinderen": state.kids.length, Kinderen: kidsText(base.kids), Opmerkingen: base.notes || "-",
            "Route (Google Maps)": base.lat ? `https://www.google.com/maps/search/?api=1&query=${base.lat},${base.lon}` : "-"
          }));
          ok = true; // opgeslagen; mailstatus staat hieronder apart
        }
      }
    } catch (err) {
      btn.disabled = false; btn.textContent = "🎁 Verstuur";
      $("b-p-err").textContent = "Er ging iets mis met versturen. Probeer het zo nog eens, of neem contact met ons op."
        + (testCode ? " 🧪 Voor het team: " + (err && err.message || err) : "");
      return;
    }
    btn.disabled = false; btn.textContent = "🎁 Verstuur";
    if (taken) {
      toast("Oei, dit tijdstip is net door iemand anders geboekt. Kies een ander moment.");
      await loadPublic(); state.start = null; goto(4); return;
    }
    $("b-done-title").textContent = (testCode ? "🧪 Test: " : "") + (state.request ? "Aanvraag verstuurd!" : "Het bezoek is geboekt!");
    $("b-done-text").textContent = state.request
      ? "We nemen zo snel mogelijk contact met jullie op om het bezoek in te plannen."
      : `De Sint komt op ${niceDate(record.date)} om ${record.start} uur bij jullie langs. Tot dan!`;
    $("b-mail-status").textContent = testCode && mailError
      ? `De boeking staat in de spreadsheet, maar de mail lukte niet: ${mailError}`
      : testCode
      ? `Kijk in de mailbox van ${record.email}: daar staat de bevestiging die ouders krijgen (met [TEST] in het onderwerp). Het team krijgt ook een mail.`
      : (LIVE ? "Je krijgt ook een bevestiging per e-mail." : "");
    $("b-ics").hidden = state.request;
    $("b-ics").onclick = () => downloadIcs(record);
    goto(6);
    party(100);
  });

  function downloadIcs(b) {
    const d = b.date.replace(/-/g, ""), s = b.start.replace(":", "") + "00", e = toTime(toMin(b.start) + b.dur).replace(":", "") + "00";
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sint Team Nederland//NL", "BEGIN:VEVENT", `UID:${b.id}@sintteamalmere.nl`,
      `DTSTART;TZID=Europe/Amsterdam:${d}T${s}`, `DTEND;TZID=Europe/Amsterdam:${d}T${e}`, "SUMMARY:Bezoek van Sinterklaas 🎁",
      `LOCATION:${b.address}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "bezoek-sinterklaas.ics"; a.click();
  }
  $("b-again").addEventListener("click", () => location.reload());

  /* =========================================================
     GESLOTEN: boeken kan pas vanaf 1 september
     (met de testcode kan het team het toch uitproberen)
     ========================================================= */
  let testCode = null;
  $("b-test-form").addEventListener("submit", async e => {
    e.preventDefault();
    const v = $("b-test-input").value.trim();
    if (!TEST_CODE || v !== TEST_CODE) { $("b-test-err").textContent = "Deze code klopt niet."; return; }
    testCode = v;
    $("b-test-err").textContent = "";
    root.classList.remove("closed");
    $("b-test-banner").hidden = false;
    try { await loadPublic(); } catch (err) { showOffline(err); return; }
    goto(1);
    window.staConfetti && window.staConfetti(40);
  });
  /* Snelle test: alleen een e-mailadres, de rest is voorbeelddata */
  $("b-quick").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("b-quick-email").value.trim(), msg = $("b-quick-msg"), btn = $("b-quick-book");
    if (!/^\S+@\S+\.\S+$/.test(email)) { msg.textContent = "Vul een geldig e-mailadres in."; return; }
    btn.disabled = true; msg.textContent = "Versturen…";
    const loc = { address: "Stadhuisplein 1, 1315HR Almere", city: "Almere", deel: "Almere Stad", buurt: "Centrum Almere Stad", wijk: "Almere Stad", lat: 52.3709, lon: 5.2214 };
    const base = { parent: "Test Ouder", email, phone: "0612345678", notes: "Dit is een snelle testboeking.",
      kids: [{ name: "Emma", age: "6", proud: "Ze kan fietsen zonder zijwieltjes", better: "Beter opruimen" }, { name: "Daan", age: "4", proud: "Hij helpt goed met koken", better: "" }], ...loc };
    // eerste vrije tijd op een Almere-dag
    let date = null, start = null;
    for (const d of [...new Set(db.availability.filter(a => (a.city || "Almere") === "Almere").map(a => a.date))].sort()) {
      const sl = slotsFor(db, d, 30, loc, nowInfo()); if (sl.length) { date = d; start = sl[0].start; break; }
    }
    try {
      let res;
      if (date) res = await api({ action: "book", testCode, record: { id: uid(), created: new Date().toISOString(), date, start: toTime(start), dur: 30, ...base } });
      if (!res || (!res.ok && /september/.test(res.error || ""))) {
        // oud script op Google? dan in elk geval een aanvraag-mail testen
        const res2 = await api({ action: "request", testCode, record: { id: uid(), created: new Date().toISOString(), type: "Huisbezoek", length: "30 minuten", wishDate: "", wishTime: "", ...base } });
        if (!res2.ok) throw new Error(res2.error || "fout");
        msg.textContent = "⚠️ Een boeking lukte niet (Google draait nog een oude versie van Code.gs). Wel een AANVRAAG verstuurd: kijk in je mailbox (" + email + ")." + (res2.mailError ? " Mailfout: " + res2.mailError : "");
      } else if (!res.ok) throw new Error(res.error || "fout");
      else msg.textContent = res.mailError ? "Boeking opgeslagen, maar de mail lukte niet: " + res.mailError
        : "✅ Verstuurd! Kijk in je mailbox (" + email + ") – ook even in Spam. Onderwerp begint met [TEST].";
    } catch (err) { msg.textContent = "❌ " + (err && err.message || err); }
    btn.disabled = false;
  });
  function showOffline(err) {
    root.classList.add("offline");
    const d = $("b-offline-detail");
    if (d && testCode) { d.hidden = false; d.textContent = "🧪 Voor het team: " + (err && err.message || err); }
  }
  function showClosed(season) {
    root.classList.add("closed");
    const opens = parseDate(season.opens);
    $("b-open-date").textContent = `1 september ${season.year}`;
    const tick = () => {
      const diff = opens - new Date();
      if (diff <= 0) { location.reload(); return; }
      $("b-cd-d").textContent = Math.floor(diff / 864e5);
      $("b-cd-h").textContent = pad(Math.floor(diff / 36e5) % 24);
      $("b-cd-m").textContent = pad(Math.floor(diff / 6e4) % 60);
      $("b-cd-s").textContent = pad(Math.floor(diff / 1e3) % 60);
    };
    tick(); setInterval(tick, 1000);
  }

  /* =========================================================
     BEHEER
     ========================================================= */
  async function adminLoad() {
    if (!LIVE) { db = localLoad(); ensureSeason(); return; }
    const res = await api({ action: "admin", pin: adminPin, op: "list" });
    if (!res.ok) throw new Error(res.error);
    db = res.db;
  }
  async function adminDo(op, data) {
    if (!LIVE) {
      if (op === "addBlock") db.blocks.push(data);
      if (op === "delBlock") db.blocks = db.blocks.filter(x => x.id !== data.id);
      if (op === "delBooking") db.bookings = db.bookings.filter(x => x.id !== data.id);
      if (op === "toggleRequest") { const r = db.requests.find(x => x.id === data.id); if (r) r.handled = !r.handled; }
      if (op === "saveSettings") { db.settings = data.settings; db.availability = data.availability; }
      localSave(); return true;
    }
    const res = await api({ action: "admin", pin: adminPin, op, data });
    if (!res.ok) { toast("Opslaan mislukt: " + (res.error || "onbekende fout")); return false; }
    db = res.db; return true;
  }

  // De kaart (Leaflet) pas laden als het beheer opengaat
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    return new Promise(resolve => {
      const css = document.createElement("link");
      css.rel = "stylesheet"; css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(css);
      const js = document.createElement("script");
      js.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      js.onload = resolve; js.onerror = resolve;
      document.head.appendChild(js);
    });
  }

  $("b-open-admin").addEventListener("click", async () => {
    const pin = prompt("Pincode voor beheer");
    if (pin === null) return;
    adminPin = pin;
    if (!LIVE && pin !== LOCAL_PIN) { toast("Verkeerde pincode"); return; }
    try { await adminLoad(); } catch { toast("Verkeerde pincode of geen verbinding"); return; }
    root.classList.add("admin-mode");
    renderAdmin();
    loadLeaflet().then(() => { if (root.classList.contains("admin-mode")) renderPlan(); });
  });
  $("b-close-admin").addEventListener("click", async () => {
    root.classList.remove("admin-mode");
    await loadPublic();
    goto(state.step);
  });
  root.querySelectorAll(".b-tab").forEach(t => t.addEventListener("click", () => {
    root.querySelectorAll(".b-tab").forEach(x => x.classList.toggle("sel", x === t));
    root.querySelectorAll(".b-panel").forEach(p => p.classList.toggle("active", p.dataset.panel === t.dataset.tab));
    if (t.dataset.tab === "plan") renderPlan();
  }));
  function renderAdmin() { renderPlan(); renderSettings(); renderRequests(); }

  let map, mapLayer;
  function renderPlan() {
    const items = db.bookings.map(b => ({ ...b, kind: "booking", s: toMin(b.start), e: toMin(b.start) + +b.dur }))
      .concat(db.blocks.map(b => ({ ...b, kind: "block", s: toMin(b.start), e: toMin(b.end) })))
      .sort((a, z) => a.date.localeCompare(z.date) || a.s - z.s);
    const byDay = {};
    items.forEach(i => (byDay[i.date] ||= []).push(i));
    const list = $("b-plan-list");
    if (!items.length) { list.innerHTML = `<p>Nog geen boekingen.</p>`; $("b-map").style.display = "none"; return; }
    list.innerHTML = Object.entries(byDay).map(([date, arr]) => {
      const stops = arr.filter(x => x.lat != null);
      const route = stops.length ? `https://www.google.com/maps/dir/${stops.map(x => `${x.lat},${x.lon}`).join("/")}` : null;
      let prev = null, lastPart = null;
      const partOf = x => db.availability.find(a => a.date === date && x.s >= toMin(a.start) && x.s < toMin(a.end));
      const rows = arr.map(x => {
        const w = partOf(x), key = w ? w.part + w.start : "los";
        let head = "";
        if (key !== lastPart) {
          lastPart = key; prev = null;
          const reg = w ? partRegion(db, date, w) : null;
          head = `<div class="part-head">${w ? PARTS[w.part] : "Buiten de dagdelen"}${reg && reg.region ? ` · 📍 ${esc(reg.region)}${reg.fixed ? " (vastgezet)" : ""}` : ""}</div>`;
        }
        let gap = "";
        const dist = prev ? km(prev, x) : null;
        if (prev) {
          const mins = x.s - prev.e;
          gap = mins < 0 ? `<div class="gap-line warn">⚠️ Overlapt met het vorige (${-mins} min)</div>`
            : `<div class="gap-line ${mins < db.settings.buffer ? "warn" : ""}">↓ ${mins} min tussendoor${dist != null ? ` · ${dist.toFixed(1)} km` : ""}</div>`;
        }
        const distTag = dist == null ? "" : `<span class="tag ${dist <= db.settings.nearKm ? "near" : dist > 5 ? "far" : ""}">${dist.toFixed(1)} km vanaf vorige</span>`;
        prev = x;
        if (x.kind === "block") return head + gap + `
          <div class="plan-item block"><div class="time">${x.start}<small>tot ${x.end}</small></div>
            <div class="who"><b>⛔ ${esc(x.reason || "Gereserveerd")}</b><div class="meta">${x.address ? esc(x.address) : "Geen adres"} ${distTag}</div></div>
            <button class="icon-btn" data-del-block="${x.id}" title="Verwijder">×</button></div>`;
        const kids = x.kids || [];
        return head + gap + `
          <div class="plan-item"><div class="time">${x.start}<small>${x.dur} min</small></div>
            <div class="who"><b>${esc(x.parent)} · ${kids.length} ${kids.length === 1 ? "kind" : "kinderen"}</b>
              <div class="meta">${esc(x.address)}<br><span class="tag">${esc(x.deel || "")}</span>${x.buurt ? `<span class="tag">${esc(x.buurt)}</span>` : ""}${distTag}</div>
              <details><summary class="meta">Kinderen en verhaaltjes</summary>
                <div class="kids-detail">${kids.map(k => `<p><b>${esc(k.name)}</b>${k.age ? ` (${esc(k.age)})` : ""}: ${esc(k.proud || "-")}${k.better ? `<br><i>Tip: ${esc(k.better)}</i>` : ""}</p>`).join("")}
                <p>📞 ${esc(x.phone)} · ✉️ ${esc(x.email)}</p>${x.notes ? `<p>📝 ${esc(x.notes)}</p>` : ""}</div></details>
            </div>
            <button class="icon-btn" data-del-booking="${x.id}" title="Annuleer">×</button></div>`;
      }).join("");
      return `<div class="plan-day"><h3><span>${niceDate(date)} · 📍 ${esc(cityOn(db, date) || "-")}</span>${route ? `<a class="btn b-small" href="${route}" target="_blank" rel="noopener">🗺️ Route in Google Maps</a>` : ""}</h3>${rows}</div>`;
    }).join("");
    list.querySelectorAll("[data-del-booking]").forEach(b => b.addEventListener("click", async () => {
      if (!confirm("Deze boeking annuleren?")) return;
      if (await adminDo("delBooking", { id: b.dataset.delBooking })) renderPlan();
    }));
    list.querySelectorAll("[data-del-block]").forEach(b => b.addEventListener("click", async () => {
      if (await adminDo("delBlock", { id: b.dataset.delBlock })) renderPlan();
    }));
    drawMap(items.filter(i => i.lat != null));
  }
  function drawMap(points) {
    const el = $("b-map");
    if (!window.L || !points.length) { el.style.display = "none"; return; }
    el.style.display = "block";
    if (!map) {
      map = L.map(el).setView([52.37, 5.22], 12);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(map);
    }
    if (mapLayer) mapLayer.remove();
    mapLayer = L.layerGroup().addTo(map);
    const colors = ["#b3121b", "#c9952b", "#2e7d32", "#1565c0", "#6a1b9a", "#ef6c00", "#00838f", "#5d4037"];
    [...new Set(points.map(p => p.date))].forEach((d, di) => {
      const pts = points.filter(p => p.date === d), c = colors[di % colors.length];
      L.polyline(pts.map(p => [p.lat, p.lon]), { color: c, weight: 3, opacity: .7 }).addTo(mapLayer);
      pts.forEach(p => L.circleMarker([p.lat, p.lon], { radius: 9, color: "#fff", weight: 2, fillColor: c, fillOpacity: 1 })
        .bindTooltip(`${niceDate(d)} ${p.start} · ${p.kind === "block" ? (p.reason || "Gereserveerd") : p.parent}`).addTo(mapLayer));
    });
    map.fitBounds(L.latLngBounds(points.map(p => [p.lat, p.lon])).pad(.2));
    setTimeout(() => map.invalidateSize(), 100);
  }

  // Tijdvak reserveren
  let blockLoc = null;
  addressSearch($("b-bl-addr"), $("b-bl-suggest"), (loc, err) => {
    blockLoc = loc;
    $("b-bl-addr-ok").textContent = loc ? `✅ ${loc.deel}${loc.buurt ? " · " + loc.buurt : ""}` : (err || "");
  });
  $("b-bl-add").addEventListener("click", async () => {
    const date = $("b-bl-date").value, start = $("b-bl-start").value, end = $("b-bl-end").value;
    if (!date || !start || !end || toMin(end) <= toMin(start)) { $("b-bl-err").textContent = "Vul een datum en een geldige begin- en eindtijd in."; return; }
    const clash = db.bookings.find(b => b.date === date && toMin(b.start) < toMin(end) && toMin(b.start) + +b.dur > toMin(start));
    if (clash && !confirm(`Let op: er staat al een boeking om ${clash.start} (${clash.parent}). Toch reserveren?`)) return;
    const block = { id: uid(), date, start, end, reason: $("b-bl-reason").value.trim(),
      ...(blockLoc ? { lat: blockLoc.lat, lon: blockLoc.lon, address: blockLoc.address, deel: blockLoc.deel, city: blockLoc.city } : {}) };
    if (!(await adminDo("addBlock", block))) return;
    $("b-bl-err").textContent = ""; $("b-bl-reason").value = ""; $("b-bl-addr").value = ""; blockLoc = null; $("b-bl-addr-ok").textContent = "";
    toast("Tijdvak gereserveerd ⛔"); renderPlan();
  });

  // Beschikbaarheid en instellingen
  function renderSettings() {
    const s = db.settings;
    $("b-s-buffer").value = s.buffer; $("b-s-lead").value = s.leadHours;
    $("b-s-k20").value = s.maxKids[20]; $("b-s-k30").value = s.maxKids[30]; $("b-s-k40").value = s.maxKids[40];
    const order = { ochtend: 0, middag: 1, avond: 2 };
    db.availability.sort((a, z) => a.date.localeCompare(z.date) || toMin(a.start) - toMin(z.start) || (order[a.part] ?? 9) - (order[z.part] ?? 9));
    let lastDate = null;
    $("b-av-list").innerHTML = db.availability.map((a, i) => {
      const first = a.date !== lastDate; lastDate = a.date;
      const auto = partRegion(db, a.date, { ...a, region: "auto" }).region;
      const city = a.city || "Almere";
      return `<div class="av-day ${first ? "first" : ""}" data-i="${i}">
        <input type="date" value="${a.date}" data-f="date">
        <select data-f="city" title="Stad op deze dag">${CITIES.map(c => `<option ${c === city ? "selected" : ""}>${c}</option>`).join("")}</select>
        <select data-f="part">${Object.entries(PARTS).map(([k, v]) => `<option value="${k}" ${a.part === k ? "selected" : ""}>${v}</option>`).join("")}</select>
        <input type="time" step="300" value="${a.start}" data-f="start"><input type="time" step="300" value="${a.end}" data-f="end">
        ${city === "Almere" ? `<select data-f="region"><option value="auto">Automatisch${auto ? ` (nu: ${auto.replace("Almere ", "")})` : ""}</option>
          ${REGIONS.map(r => `<option value="${r}" ${a.region === r ? "selected" : ""}>${r}</option>`).join("")}</select>` : `<span class="av-na">hele stad</span>`}
        <button class="icon-btn" title="Verwijder">×</button></div>`;
    }).join("");
    $("b-av-list").querySelectorAll(".av-day").forEach(row => {
      const i = +row.dataset.i;
      row.querySelectorAll("[data-f]").forEach(inp => inp.addEventListener("change", () => {
        db.availability[i][inp.dataset.f] = inp.value;
        if (inp.dataset.f === "part") { [db.availability[i].start, db.availability[i].end] = PART_TIMES[inp.value]; renderSettings(); }
        if (inp.dataset.f === "city") { // de hele dag gaat naar dezelfde stad
          const date = db.availability[i].date;
          db.availability.forEach(a => { if (a.date === date) { a.city = inp.value; if (inp.value !== "Almere") a.region = "auto"; } });
          renderSettings();
        }
      }));
      row.querySelector("button").addEventListener("click", () => { db.availability.splice(i, 1); renderSettings(); });
    });
  }
  $("b-av-add").addEventListener("click", () => {
    const last = db.availability[db.availability.length - 1];
    const nextPart = last ? { ochtend: "middag", middag: "avond", avond: "ochtend" }[last.part] || "middag" : "middag";
    const d = last ? parseDate(last.date) : new Date();
    if (last && nextPart === "ochtend") d.setDate(d.getDate() + 1);
    const city = last && nextPart !== "ochtend" ? (last.city || "Almere") : "Almere";
    db.availability.push({ date: dateKey(d), city, part: nextPart, start: PART_TIMES[nextPart][0], end: PART_TIMES[nextPart][1], region: "auto" });
    renderSettings();
  });
  $("b-av-season").addEventListener("click", () => {
    if (!confirm("Alle dagen terugzetten naar de standaardplanning (1 dec Hoorn, 2 dec Amsterdam, 3 dec Lelystad, 4 en 5 dec Almere)? Vergeet daarna niet op Opslaan te klikken.")) return;
    db.availability = defaultAvailability(seasonInfo(nowInfo())); renderSettings();
  });
  $("b-save-settings").addEventListener("click", async () => {
    const settings = {
      buffer: Math.max(0, +$("b-s-buffer").value || 0), nearKm: db.settings.nearKm || 2, leadHours: Math.max(0, +$("b-s-lead").value || 0),
      maxKids: { 20: +$("b-s-k20").value || 5, 30: +$("b-s-k30").value || 8, 40: +$("b-s-k40").value || 12 }
    };
    const availability = db.availability.filter(a => a.date && a.start && a.end && toMin(a.end) > toMin(a.start));
    if (await adminDo("saveSettings", { settings, availability })) { renderSettings(); toast("Opgeslagen 💾"); }
  });

  // Aanvragen
  function renderRequests() {
    const reqs = db.requests || [];
    const open = reqs.filter(r => !r.handled).length;
    $("b-req-count").textContent = open ? `(${open})` : "";
    const list = $("b-req-list");
    if (!reqs.length) { list.innerHTML = "<p>Nog geen aanvragen.</p>"; return; }
    list.innerHTML = [...reqs].reverse().map(r => `
      <div class="plan-item" style="${r.handled ? "opacity:.55" : ""}"><div class="time">✉️<small>${new Date(r.created).toLocaleDateString("nl-NL")}</small></div>
        <div class="who"><b>${esc(r.parent)} · ${(r.kids || []).length} kinderen · ${esc(r.type)}</b>
          <div class="meta">${esc(r.address)} · ${esc(r.deel)}<br>Wens: ${esc(r.wishDate ? niceDate(r.wishDate) : "-")} ${esc(r.wishTime || "")} · ${esc(r.length)}<br>📞 ${esc(r.phone)} · ✉️ ${esc(r.email)}</div></div>
        <button class="btn b-small ${r.handled ? "btn-ghost-dark" : ""}" data-handle="${r.id}">${r.handled ? "Heropen" : "✓ Afgehandeld"}</button></div>`).join("");
    list.querySelectorAll("[data-handle]").forEach(b => b.addEventListener("click", async () => {
      if (await adminDo("toggleRequest", { id: b.dataset.handle })) renderRequests();
    }));
  }

  /* =========================================================
     START
     ========================================================= */
  (async () => {
    $("b-bl-date").value = nowInfo().date;
    renderKids();
    if (!LIVE) root.classList.add("testmode");
    const season = seasonInfo(nowInfo());
    $("b-season-text").textContent = `van 28 november t/m 5 december ${season.year}`;
    // nog dicht? dan meteen de melding tonen, zonder de agenda op te halen
    if (!season.open) { showClosed(season); return; }
    try { await loadPublic(); }
    catch (err) { showOffline(err); }
  })();
})();
