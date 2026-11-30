/* Sint-Team-Almere — brief aan Sinterklaas */
(() => {
  const form = document.getElementById("letter-form");
  if (!form) return;
  const $ = id => document.getElementById(id);
  const KEY = "sta-brief";
  const MAX = 6;
  const GIFT_ICONS = ["🎁", "🧸", "🚂", "🎨", "⚽", "📚", "🎮", "🪀", "🦄", "🚲"];

  let state = { naam: "", leeftijd: "", lief: "", vraag: "", wensen: [], stamp: "🐴" };
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  const fields = { naam: $("b-naam"), leeftijd: $("b-leeftijd"), lief: $("b-lief"), vraag: $("b-vraag") };
  Object.entries(fields).forEach(([k, el]) => {
    el.value = state[k] || "";
    el.addEventListener("input", () => { state[k] = el.value.trim(); persist(); update(); });
  });

  // Naam alvast invullen als iemand is ingelogd
  const fillFromUser = user => {
    if (user && !state.naam) { state.naam = user.firstName; fields.naam.value = user.firstName; persist(); update(); }
  };
  document.addEventListener("sta-user", e => fillFromUser(e.detail));
  if (window.staUser) fillFromUser(window.staUser());

  // Verlanglijstje
  const wishInput = $("b-wens"), list = $("wish-list"), addBtn = $("b-add");
  function addWish() {
    const v = wishInput.value.trim();
    if (!v) { wishInput.focus(); return; }
    if (state.wensen.length >= MAX) {
      wishInput.classList.remove("shake"); void wishInput.offsetWidth; wishInput.classList.add("shake");
      return;
    }
    state.wensen.push({ text: v, icon: GIFT_ICONS[state.wensen.length % GIFT_ICONS.length] });
    wishInput.value = "";
    persist(); renderWishes(true); update();
    wishInput.focus();
  }
  addBtn.addEventListener("click", addWish);
  wishInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addWish(); } });

  function renderWishes(animateLast) {
    list.innerHTML = "";
    state.wensen.forEach((w, i) => {
      const li = document.createElement("li");
      if (animateLast && i === state.wensen.length - 1) li.className = "new";
      li.innerHTML = `<span class="wish-icon">${w.icon}</span><span class="wish-text"></span><button type="button" aria-label="Verwijder">×</button>`;
      li.querySelector(".wish-text").textContent = w.text;
      li.querySelector("button").addEventListener("click", () => {
        li.classList.add("bye");
        setTimeout(() => { state.wensen.splice(i, 1); persist(); renderWishes(); update(); }, 280);
      });
      list.appendChild(li);
    });
    addBtn.disabled = state.wensen.length >= MAX;
  }

  // Plaatje kiezen
  document.querySelectorAll("#stamp-picker .stamp").forEach(b => {
    b.classList.toggle("active", b.dataset.stamp === state.stamp);
    b.addEventListener("click", () => {
      state.stamp = b.dataset.stamp; persist();
      document.querySelectorAll("#stamp-picker .stamp").forEach(x => x.classList.toggle("active", x === b));
      const st = $("l-stamp"); st.classList.remove("bounce"); void st.offsetWidth; st.classList.add("bounce");
      update();
    });
  });

  // Brief live bijwerken
  function update() {
    const dots = "…";
    $("l-naam").textContent = state.naam || dots;
    $("l-sign").textContent = state.naam || dots;
    $("l-leeftijd").textContent = state.leeftijd || dots;
    $("l-leeftijd-wrap").hidden = !state.leeftijd;
    $("l-lief").textContent = state.lief ? state.lief.replace(/\.*$/, ".") : dots;
    $("l-lief-wrap").hidden = !state.lief;
    $("l-vraag").textContent = state.vraag || dots;
    $("l-vraag-wrap").hidden = !state.vraag;
    $("l-stamp").textContent = state.stamp;
    const ul = $("l-wensen");
    ul.innerHTML = state.wensen.length ? "" : '<li class="placeholder">Nog niks… voeg iets toe!</li>';
    state.wensen.forEach(w => {
      const li = document.createElement("li");
      li.textContent = `${w.icon} ${w.text}`;
      ul.appendChild(li);
    });
  }
  $("l-date").textContent = "Almere, " + new Date().toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" });

  // In de envelop stoppen
  const env = $("envelope"), done = $("letter-done");
  form.addEventListener("submit", e => {
    e.preventDefault();
    if (!state.naam) { fields.naam.focus(); fields.naam.classList.add("shake"); setTimeout(() => fields.naam.classList.remove("shake"), 500); return; }
    env.classList.remove("opened");
    env.classList.add("closing");
    setTimeout(() => {
      done.classList.add("show");
      if (typeof window.staConfetti === "function") window.staConfetti(90);
      done.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 1700);
  });
  $("b-edit").addEventListener("click", () => {
    env.classList.remove("closing");
    done.classList.remove("show");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  // Bij printen: alleen een kopie van de brief op de pagina zetten
  function preparePrint() {
    let area = document.getElementById("print-area");
    if (!area) { area = document.createElement("div"); area.id = "print-area"; document.body.appendChild(area); }
    area.innerHTML = "";
    const copy = $("letter").cloneNode(true);
    copy.removeAttribute("id");
    copy.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
    area.appendChild(copy);
  }
  window.addEventListener("beforeprint", preparePrint);
  $("b-print").addEventListener("click", () => { preparePrint(); window.print(); });

  renderWishes();
  update();
})();
