/* Sint-Team-Almere — interactie & animaties */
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

/* Vallende pepernoten en sterretjes */
document.querySelectorAll(".fall-layer").forEach(layer => {
  if (reduceMotion) return;
  const count = window.innerWidth < 600 ? 14 : 26;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    const ster = Math.random() < 0.4;
    el.className = "fall-item " + (ster ? "ster" : "pepernoot");
    if (ster) el.textContent = "✦";
    const size = 0.7 + Math.random() * 0.8;
    el.style.left = Math.random() * 100 + "%";
    el.style.animationDuration = (9 + Math.random() * 10) + "s";
    el.style.animationDelay = (-Math.random() * 18) + "s";
    el.style.setProperty("--drift", (Math.random() * 120 - 60) + "px");
    el.style.setProperty("--spin", (Math.random() * 720 - 360) + "deg");
    el.style.scale = size;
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

/* Foto's groot bekijken */
const lb = document.querySelector(".lightbox");
if (lb) {
  const img = lb.querySelector("img"), cap = lb.querySelector("p");
  const close = () => lb.classList.remove("open");
  document.querySelectorAll(".gallery figure").forEach(f => {
    f.setAttribute("tabindex", "0");
    const open = () => {
      const i = f.querySelector("img");
      img.src = i.src; img.alt = i.alt;
      cap.textContent = f.querySelector("figcaption")?.firstChild?.textContent.trim() || "";
      lb.classList.add("open");
    };
    f.addEventListener("click", open);
    f.addEventListener("keydown", e => { if (e.key === "Enter") open(); });
  });
  lb.addEventListener("click", e => { if (e.target === lb || e.target.closest(".lightbox-close")) close(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
}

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

/* Jaartal in de footer */
document.querySelectorAll("[data-year]").forEach(el => (el.textContent = new Date().getFullYear()));
