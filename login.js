/* =========================================================
   Inloggen met Google — Sint Team Nederland

   ZO ZET JE HET AAN:
   1. Ga naar https://console.cloud.google.com en maak een project.
   2. Ga naar "APIs en services" > "Inloggegevens" > "Inloggegevens maken"
      > "OAuth-client-ID" > type "Webapplicatie".
   3. Zet bij "Geautoriseerde JavaScript-bronnen":
        https://sintteamalmere.nl
        https://www.sintteamalmere.nl
        https://citytycoon.neocities.org
   4. Kopieer de Client-ID (eindigt op .apps.googleusercontent.com)
      en plak hem hieronder tussen de aanhalingstekens.

   Zolang hieronder niets staat, is de inlogknop verborgen.
   ========================================================= */
const GOOGLE_CLIENT_ID = "";


/* ---------- Hieronder hoef je niets aan te passen ---------- */
(() => {
  const KEY = "sta-user";
  const loginItem = document.querySelector(".login-item");
  const userItem = document.querySelector(".user-item");
  if (!loginItem || !userItem) return;

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const save = u => { try { u ? localStorage.setItem(KEY, JSON.stringify(u)) : localStorage.removeItem(KEY); } catch {} };

  // Ingelogde gebruiker laten zien in het menu
  function render() {
    const user = read();
    const configured = !!GOOGLE_CLIENT_ID;
    loginItem.hidden = !configured || !!user;
    userItem.hidden = !user;
    if (user) {
      const chip = userItem.querySelector(".user-chip");
      chip.querySelector("img").src = user.picture || "favicon.png";
      chip.querySelector("span").textContent = user.firstName;
      userItem.querySelector(".user-hello").textContent = `Hoi ${user.firstName}! 👋`;
    }
    document.dispatchEvent(new CustomEvent("sta-user", { detail: user }));
  }

  // De naam en foto uit het Google-antwoord halen
  function decode(jwt) {
    const part = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(atob(part).split("").map(c => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""));
    return JSON.parse(json);
  }

  function onCredential(resp) {
    const p = decode(resp.credential);
    save({ name: p.name, firstName: p.given_name || p.name, picture: p.picture, email: p.email });
    closeModal();
    render();
    if (typeof confetti === "function") confetti(60);
    else if (window.staConfetti) window.staConfetti(60);
  }

  // Pop-up met de Google-knop
  let modal;
  function openModal() {
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "login-modal";
      modal.innerHTML = `
        <div class="login-box" role="dialog" aria-modal="true" aria-labelledby="login-title">
          <button class="login-close" aria-label="Sluiten">×</button>
          <img src="logo-${window.STA_SEASON || "sinterklaas"}.png" alt="" class="login-logo">
          <h3 id="login-title">Inloggen</h3>
          <p>Log in met je Google-account. Dan begroeten we je met je naam en staat je naam alvast in je brief aan de Sint.</p>
          <div id="g-button"></div>
          <p class="login-small">We bewaren alleen je voornaam en profielfoto, en dat alleen op dit apparaat.</p>
        </div>`;
      document.body.appendChild(modal);
      modal.addEventListener("click", e => { if (e.target === modal || e.target.closest(".login-close")) closeModal(); });
      window.google.accounts.id.renderButton(modal.querySelector("#g-button"), {
        theme: "filled_blue", size: "large", shape: "pill", text: "signin_with", locale: "nl"
      });
    }
    requestAnimationFrame(() => modal.classList.add("open"));
  }
  function closeModal() { modal && modal.classList.remove("open"); }

  // Menu van de ingelogde gebruiker
  const chip = userItem.querySelector(".user-chip");
  chip.addEventListener("click", e => { e.stopPropagation(); userItem.classList.toggle("open"); });
  document.addEventListener("click", () => userItem.classList.remove("open"));
  userItem.querySelector(".logout-btn").addEventListener("click", () => {
    save(null);
    if (window.google?.accounts?.id) window.google.accounts.id.disableAutoSelect();
    userItem.classList.remove("open");
    render();
  });

  // Google-script alleen laden als er een Client-ID is ingevuld
  if (GOOGLE_CLIENT_ID) {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = () => {
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onCredential, ux_mode: "popup" });
      loginItem.querySelector(".login-btn").addEventListener("click", openModal);
    };
    document.head.appendChild(s);
  }

  window.staUser = read;
  render();
})();
