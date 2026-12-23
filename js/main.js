(() => {
  "use strict";

  const ano = document.getElementById("ano");
  if (ano) ano.textContent = new Date().getFullYear();

  const body = document.body;
  const docknav = document.getElementById("docknav");
  const brand = document.querySelector(".brand");
  const navLinks = docknav ? [...docknav.querySelectorAll("a")] : [];
  const sections = navLinks
    .map((a) => document.getElementById(a.getAttribute("href").slice(1)))
    .filter(Boolean);

  /* ====== MENU: posição da logo quando o menu sobe para o cabeçalho ====== */
  function setDockX() {
    if (!docknav || !brand) return;
    const gap = window.innerWidth >= 1100 ? 18 : 12;
    const x = -(docknav.offsetWidth / 2) - gap - brand.offsetWidth;
    document.documentElement.style.setProperty("--dock-x", x.toFixed(1) + "px");
  }

  /* ====== MISSÕES: revela conforme a rolagem ====== */
  const secMissoes = document.getElementById("missoes");
  const missoes = secMissoes ? [...secMissoes.querySelectorAll(".missao")] : [];
  const missoesBar = document.getElementById("missoesBar");

  function updateMissoes() {
    if (!secMissoes || !missoes.length) return;
    const rect = secMissoes.getBoundingClientRect();
    const total = secMissoes.offsetHeight - window.innerHeight;
    const p = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 1;
    if (missoesBar) missoesBar.style.width = (p * 100).toFixed(1) + "%";
    const shown = Math.max(1, Math.min(missoes.length, 1 + Math.floor(p * missoes.length)));
    missoes.forEach((el, i) => {
      el.classList.toggle("is-on", i < shown);
      el.classList.toggle("is-current", i === shown - 1);
    });
  }

  /* ====== ROLAGEM: fixa o menu, marca a seção ativa e atualiza missões ====== */
  let ticking = false;

  function updateScroll() {
    body.classList.toggle("is-docked", window.scrollY > 24);
    updateMissoes();

    if (sections.length) {
      const pos = window.scrollY + window.innerHeight * 0.35;
      let idx = 0;
      sections.forEach((s, i) => {
        if (s.offsetTop <= pos) idx = i;
      });
      navLinks.forEach((a, i) => {
        const on = i === idx;
        a.classList.toggle("is-active", on);
        if (on) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      });
    }
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      updateScroll();
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", () => {
    setDockX();
    updateScroll();
  });
  window.addEventListener("load", () => {
    setDockX();
    updateScroll();
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(setDockX);
  }

  body.classList.toggle("is-docked", window.scrollY > 24);
  setDockX();
  updateScroll();
})();
