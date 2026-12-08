/* Sint Team Nederland — interactie & animaties */
document.documentElement.classList.remove("no-js");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Header wordt rood bij scrollen + terug-naar-boven-knop */
const header = document.querySelector(".site-header");
const toTop = document.querySelector(".to-top");
function onScroll() {
  const y = window.scrollY;
  header && header.classList.toggle("scrolled", y > 40);
  toTop && toTop.classList.toggle("show", y > 700);
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();
toTop && toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

/* Mobiel menu */
const toggle = document.querySelector(".menu-toggle");
toggle && toggle.addEventListener("click", () => {
  const open = document.body.classList.toggle("menu-open");
  toggle.setAttribute("aria-expanded", open);
});
document.querySelectorAll(".nav-links a").forEach(a =>
  a.addEventListener("click", () => document.body.classList.remove("menu-open"))
);

/* Elementen laten binnenschuiven tijdens het scrollen */
const revealEls = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window && !reduceMotion) {
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add("visible"); io.unobserve(e.target); }
    });
  }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
  revealEls.forEach((el, i) => {
    if (el.dataset.delay) el.style.transitionDelay = el.dataset.delay + "ms";
    io.observe(el);
  });
} else {
  revealEls.forEach(el => el.classList.add("visible"));
}

/* Titel woord voor woord laten verschijnen */
document.querySelectorAll("[data-split]").forEach(el => {
  let i = 0;
  const walk = node => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(part => {
          if (!part.trim()) { frag.appendChild(document.createTextNode(part)); return; }
          const s = document.createElement("span");
          s.className = "reveal-word";
          s.style.animationDelay = (0.15 + i++ * 0.09) + "s";
          s.textContent = part;
          frag.appendChild(s);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1) walk(child);
    });
  };
  walk(el);
});

/* Seizoen: logo, kleuren in de browserbalk en tekst bovenaan */
const SEASON = window.STA_SEASON || "sinterklaas";
document.querySelectorAll('img[src="logo.png"]').forEach(img => { img.src = `logo-${SEASON}.png`; });
const THEME_COLORS = { sinterklaas: "#7a0c12", winter: "#134a87", lente: "#1f6a33", zomer: "#b8430a", herfst: "#6f3311" };
document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[SEASON]);
const KICKERS = {
  sinterklaas: "Hoor de wind waait door de bomen…",
  winter: "De Sint rust lekker uit in Spanje… ❄️",
  lente: "De Pieten oefenen alweer hun dansjes 🌷",
  zomer: "Zon, zee en… stiekem al pepernoten? ☀️",
  herfst: "Hoor de wind waait… het is bijna weer zover! 🍂"
};
const kicker = document.querySelector(".hero .hero-kicker");
if (kicker) kicker.textContent = KICKERS[SEASON];
const introText = document.querySelector(".intro-text");
if (introText) introText.textContent = KICKERS[SEASON];

/* Vallende versiering: pepernoten (Sinterklaas), sneeuw (winter), bloemetjes (lente), zonnestraaltjes (zomer), blaadjes (herfst) */
const FALLING = {
  sinterklaas: [["pepernoot", "", 60], ["ster", "✦", 40]],
  winter: [["sneeuw", "", 65], ["vlok", "❄", 35]],
  lente: [["bloem", "", 65], ["bloemster", "✿", 35]],
  zomer: [["zon", "✦", 55], ["bel", "", 45]],
  herfst: [["blad", "", 50], ["blad geel", "", 50]]
};
function pickFalling() {
  let r = Math.random() * 100;
  for (const item of FALLING[SEASON]) { if ((r -= item[2]) < 0) return item; }
  return FALLING[SEASON][0];
}
document.querySelectorAll(".fall-layer").forEach(layer => {
  if (reduceMotion) return;
  const base = +layer.dataset.count || 26;
  const count = window.innerWidth < 600 ? Math.round(base * 0.55) : base;
  const slow = SEASON === "winter" || SEASON === "herfst";
  for (let i = 0; i < count; i++) {
    const [cls, txt] = pickFalling();
    const el = document.createElement("span");
    el.className = "fall-item " + cls;
    if (txt) el.textContent = txt;
    el.style.left = Math.random() * 100 + "%";
    el.style.animationDuration = (slow ? 12 : 9) + Math.random() * 10 + "s";
    el.style.animationDelay = (-Math.random() * 18) + "s";
    el.style.setProperty("--drift", (Math.random() * (SEASON === "herfst" ? 260 : 120) - (SEASON === "herfst" ? 130 : 60)) + "px");
    el.style.setProperty("--spin", (Math.random() * 720 - 360) + "deg");
    el.style.scale = 0.6 + Math.random() * 0.9;
    layer.appendChild(el);
  }
});

/* Aftellen naar pakjesavond (5 december) */
const cd = document.querySelector(".countdown");
if (cd) {
  const units = { d: cd.querySelector("[data-d]"), h: cd.querySelector("[data-h]"), m: cd.querySelector("[data-m]"), s: cd.querySelector("[data-s]") };
  const label = cd.querySelector(".countdown-label");
  const now0 = new Date();
  let target = new Date(now0.getFullYear(), 11, 5, 18, 0, 0);
  if (now0 > new Date(now0.getFullYear(), 11, 6, 0, 0, 0)) target = new Date(now0.getFullYear() + 1, 11, 5, 18, 0, 0);
  const set = (el, v) => {
    const t = String(v).padStart(2, "0");
    if (el.textContent !== t) { el.textContent = t; el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick"); }
  };
  const tickFn = () => {
    const diff = target - new Date();
    if (diff <= 0) {
      label.textContent = "Het is pakjesavond! 🎁";
      cd.querySelector(".countdown-units").style.display = "none";
      return;
    }
    set(units.d, Math.floor(diff / 864e5));
    set(units.h, Math.floor(diff / 36e5) % 24);
    set(units.m, Math.floor(diff / 6e4) % 60);
    set(units.s, Math.floor(diff / 1e3) % 60);
  };
  tickFn();
  setInterval(tickFn, 1000);
}

/* Foto's groot bekijken, met vorige/volgende en vegen op mobiel */
const lb = document.querySelector(".lightbox");
if (lb) {
  const img = lb.querySelector("img"), cap = lb.querySelector("figcaption");
  let list = [], pos = 0;
  const visibleFigures = gallery => [...gallery.querySelectorAll("figure")].filter(f => !f.hidden);
  const showAt = i => {
    pos = (i + list.length) % list.length;
    const f = list[pos], src = f.querySelector("img");
    img.classList.remove("swap"); void img.offsetWidth; img.classList.add("swap");
    img.src = src.src; img.alt = src.alt;
    cap.textContent = f.querySelector("figcaption")?.firstChild?.textContent.trim() || "";
    lb.classList.toggle("single", list.length < 2);
  };
  const close = () => { lb.classList.remove("open"); document.body.style.overflow = ""; };
  document.querySelectorAll("[data-gallery]").forEach(gallery => {
    gallery.querySelectorAll("figure").forEach(f => {
      f.setAttribute("tabindex", "0");
      const open = () => {
        list = visibleFigures(gallery);
        showAt(list.indexOf(f));
        lb.classList.add("open");
        document.body.style.overflow = "hidden";
      };
      f.addEventListener("click", open);
      f.addEventListener("keydown", e => { if (e.key === "Enter") open(); });
    });
  });
  lb.querySelector(".prev").addEventListener("click", e => { e.stopPropagation(); showAt(pos - 1); });
  lb.querySelector(".next").addEventListener("click", e => { e.stopPropagation(); showAt(pos + 1); });
  lb.addEventListener("click", e => { if (e.target === lb || e.target.closest(".lightbox-close")) close(); });
  document.addEventListener("keydown", e => {
    if (!lb.classList.contains("open")) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft") showAt(pos - 1);
    if (e.key === "ArrowRight") showAt(pos + 1);
  });
  let touchX = null;
  lb.addEventListener("touchstart", e => { touchX = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", e => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) showAt(pos + (dx < 0 ? 1 : -1));
    touchX = null;
  });
}

/* Fotoboek filteren */
const chips = document.querySelectorAll(".photo-filters .chip");
chips.forEach(chip => chip.addEventListener("click", () => {
  chips.forEach(c => c.classList.toggle("active", c === chip));
  const cat = chip.dataset.filter;
  let shown = 0;
  document.querySelectorAll(".photo-grid .photo").forEach((f, i) => {
    const match = cat === "alle" || f.dataset.cat === cat;
    f.hidden = !match;
    if (match) {
      shown++;
      f.classList.remove("pop-in"); void f.offsetWidth;
      f.style.animationDelay = (shown * 0.06) + "s";
      f.classList.add("pop-in", "visible");
    }
  });
  const empty = document.querySelector(".empty-note");
  if (empty) empty.hidden = shown > 0;
}));

/* Contactformulier versturen zonder de pagina te verlaten */
const form = document.querySelector(".contact-form");
if (form) {
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = form.querySelector("button[type=submit]");
    const original = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = "Versturen…";
    try {
      const res = await fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error();
      form.style.display = "none";
      document.querySelector(".form-success").style.display = "block";
    } catch {
      btn.disabled = false; btn.innerHTML = original;
      alert("Er ging iets mis met versturen. Probeer het later nog eens.");
    }
  });
}

/* Openingsanimatie: na een paar seconden gaan de gordijnen open */
const root = document.documentElement;
function sessionSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
if (root.classList.contains("show-intro")) {
  document.body.style.overflow = "hidden";
  const finish = () => {
    if (root.classList.contains("intro-open")) return;
    root.classList.add("intro-open");
    sessionSet("sta-intro", "1");
    document.body.style.overflow = "";
    setTimeout(() => root.classList.remove("show-intro", "intro-open"), 1300);
  };
  const timer = setTimeout(finish, 3400);
  const skip = document.querySelector(".intro-skip");
  skip && skip.addEventListener("click", () => { clearTimeout(timer); finish(); });
  document.querySelector(".intro")?.addEventListener("click", e => { if (e.target.closest(".intro-skip")) return; clearTimeout(timer); finish(); });
}

/* Na aankomst op een nieuwe pagina: overgang weer weg laten schuiven */
if (root.classList.contains("arrive")) {
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("arrived")));
  setTimeout(() => root.classList.remove("arrive", "arrived"), 1100);
}

/* Bij klikken op een link naar een andere pagina: eerst de overgang tonen */
document.addEventListener("click", e => {
  const a = e.target.closest("a[href]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.target === "_blank" || a.hasAttribute("download")) return;
  const url = new URL(a.href, location.href);
  // alleen pagina's van deze site (zonder extensie, met .html of de hoofdpagina), geen bestanden zoals .jpg of .pdf
  if (url.origin !== location.origin || /\.(?!html$)[a-z0-9]+$/i.test(url.pathname)) return;
  const clean = path => path.replace(/index\.html$/, "").replace(/\.html$/, "");
  if (clean(url.pathname) === clean(location.pathname)) return; // zelfde pagina, gewoon scrollen
  if (reduceMotion) return;
  e.preventDefault();
  document.body.classList.remove("menu-open");
  sessionSet("sta-nav", "1");
  root.classList.add("leave");
  setTimeout(() => { location.href = a.href; }, 650);
});
window.addEventListener("pageshow", e => { if (e.persisted) root.classList.remove("leave", "arrive", "arrived"); });

/* Confetti, voor feestelijke momenten */
window.staConfetti = function (amount = 80) {
  const layer = document.getElementById("confetti");
  if (!layer || reduceMotion) return;
  const colors = ["#f5c542", "#b3121b", "#fff7e6", "#ffe28a", "#7a0c12"];
  for (let i = 0; i < amount; i++) {
    const c = document.createElement("span");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 2 + Math.random() * 2 + "s";
    c.style.animationDelay = Math.random() * 0.5 + "s";
    c.style.setProperty("--x", (Math.random() * 200 - 100) + "px");
    c.style.setProperty("--r", (Math.random() * 1080) + "deg");
    layer.appendChild(c);
    setTimeout(() => c.remove(), 4600);
  }
};

/* Jaartal in de footer */
document.querySelectorAll("[data-year]").forEach(el => (el.textContent = new Date().getFullYear()));
