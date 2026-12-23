(() => {
  "use strict";

  /* ====== DADOS (edite aqui: nome, classe, sistema e cor de destaque) ======
     Imagens (opcionais):
       ícone: assets/personagens/icones/<slug>.png
       arte:  assets/personagens/artes/<slug>.webp
     Se o arquivo não existir, o layout mostra uma letra/aviso no lugar. */
  const PERSONAGENS = [
    { pos: 1,  nome: "Elesis",    classe: "Espadachim",             sistema: "MP",  cor: "#ff5a64" },
    { pos: 2,  nome: "Lire",      classe: "Arqueira",               sistema: "MP",  cor: "#74d455" },
    { pos: 3,  nome: "Arme",      classe: "Maga",                   sistema: "MP",  cor: "#a56bff" },
    { pos: 4,  nome: "Lass",      classe: "Ninja",                  sistema: "MP",  cor: "#4bb4ff" },
    { pos: 5,  nome: "Ryan",      classe: "Druida",                 sistema: "MP",  cor: "#ff9a3c" },
    { pos: 6,  nome: "Ronan",     classe: "Arcano",                 sistema: "MP",  cor: "#5b86ff" },
    { pos: 7,  nome: "Amy",       classe: "Dançarina",              sistema: "MP",  cor: "#ff62ad" },
    { pos: 8,  nome: "Jin",       classe: "Lutador",                sistema: "MP",  cor: "#ff5747" },
    { pos: 9,  nome: "Sieghart",  classe: "Gladiador",              sistema: "MP",  cor: "#9a6bff" },
    { pos: 10, nome: "Mari",      classe: "Tecnomaga",              sistema: "MP",  cor: "#4fb0ff" },
    { pos: 11, nome: "Dio",       classe: "Profano",                sistema: "AP",  cor: "#e550a6" },
    { pos: 12, nome: "Zero",      classe: "Andarilho",              sistema: "AP",  cor: "#9cc94a" },
    { pos: 13, nome: "Rey",       classe: "Invocadora",             sistema: "AP",  cor: "#ff62a4" },
    { pos: 14, nome: "Lupus",     classe: "Caçador de Recompensas", sistema: "AP",  cor: "#ff5f50" },
    { pos: 15, nome: "Lin",       classe: "Sacerdotisa",            sistema: "AMP", cor: "#35cfc6" },
    { pos: 16, nome: "Azin",      classe: "Guerreiro",              sistema: "AMP", cor: "#8a7dff" },
    { pos: 17, nome: "Holy",      classe: "Paladina",               sistema: "AMP", cor: "#ffd45c" },
    { pos: 18, nome: "Veigas",    classe: "Destruidor",             sistema: "AP",  cor: "#b06bff" },
    { pos: 19, nome: "Uno",       classe: "Sanguinário",            sistema: "MP",  cor: "#45c4cf" },
    { pos: 20, nome: "Edel",      classe: "Capitã",                 sistema: "AP",  cor: "#9aa5ff" },
    { pos: 21, nome: "Nina",      classe: "P01: Operator",          sistema: "MP",  cor: "#ff7ab5" },
    { pos: 22, nome: "Uriel",     classe: "Anjo Caído",             sistema: "AMP", cor: "#c08cff" }
  ];

  const ICON_DIR = "assets/personagens/icones/";
  const ART_DIR = "assets/personagens/artes/";

  const slug = (nome) =>
    nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

  PERSONAGENS.forEach((p) => {
    p.slug = slug(p.nome);
    p.icone = p.icone || `${ICON_DIR}${p.slug}.png`;
    p.arte  = p.arte  || `${ART_DIR}${p.slug}.webp`;
    p.num   = String(p.pos).padStart(2, "0");
  });

  /* ====== ELEMENTOS ====== */
  const $ = (id) => document.getElementById(id);
  const app = $("chars");
  if (!app) return;
  const stage = $("stage"), rail = $("rail");
  const artFrame = $("artFrame"), artA = $("artA"), artB = $("artB");
  const artSys = $("artSys");
  const artEmptyMsg = $("artEmptyMsg");
  const infoGhost = $("infoGhost"), infoPos = $("infoPos"), infoName = $("infoName");
  const infoClasse = $("infoClasse"), infoClasseTxt = $("infoClasseTxt"), infoSys = $("infoSys"), infoTip = $("infoTip");
  const chips = [...infoSys.querySelectorAll(".chip")];
  const live = $("live"), railHint = $("railHint"), footHint = $("footHint");
  const artLayers = [artA, artB];

  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ====== TEXTOS DE DICA ====== */
  const emptyArtText = () => (canHover
    ? "Passe o mouse sobre um ícone<br>ou clique em um personagem"
    : "Toque em um ícone<br>para ver o personagem");

  if (canHover) {
    railHint.textContent = "Passe o mouse sobre um ícone";
    infoTip.textContent = "Passe o mouse sobre um ícone da lista para ver a arte à esquerda e as informações aqui.";
    footHint.innerHTML = 'Passe o mouse, clique ou use as setas <span class="kbd"><i>←</i><i>→</i></span>';
  } else {
    railHint.textContent = "Toque em um ícone";
    infoTip.textContent = "Toque em um ícone da lista para ver a arte à esquerda e as informações aqui.";
    footHint.textContent = "Toque em um personagem para ver os detalhes";
  }
  artEmptyMsg.innerHTML = emptyArtText();

  /* ====== MONTA A LISTA ====== */
  const tiles = PERSONAGENS.map((p, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tile";
    b.dataset.i = String(i);
    b.style.setProperty("--tc", p.cor);
    b.title = `${p.nome} — ${p.classe} (${p.sistema})`;
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", `${p.num}. ${p.nome}, ${p.classe}, sistema ${p.sistema}`);
    b.innerHTML = `<span class="tile-num" aria-hidden="true">${p.num}</span>`
      + `<span class="tile-art">`
      + `<span class="tile-ph" aria-hidden="true">${p.nome.charAt(0)}</span>`
      + `<img src="${p.icone}" alt="" width="146" height="146" draggable="false">`
      + `</span>`;
    const img = b.querySelector("img");
    img.addEventListener("error", () => img.remove());
    rail.appendChild(b);
    return b;
  });

  /* ====== TROCA DE ARTE COM CROSSFADE ====== */
  let front = -1;
  let artToken = 0;

  function showArt(p) {
    const nextIdx = front === 0 ? 1 : 0;
    const next = artLayers[nextIdx];
    const token = ++artToken;
    let done = false;

    const reveal = () => {
      if (done || token !== artToken) return;
      done = true;
      next.onload = null;
      next.onerror = null;
      artFrame.classList.add("has-art");
      artFrame.classList.remove("no-art");
      next.classList.add("is-on");
      if (front >= 0 && artLayers[front] !== next) artLayers[front].classList.remove("is-on");
      front = nextIdx;
    };

    next.alt = `Arte de ${p.nome}`;
    next.onload = reveal;
    next.onerror = () => {
      if (token !== artToken) return;
      done = true;
      next.onload = null;
      next.onerror = null;
      next.removeAttribute("src");
      next.classList.remove("is-on");
      if (front >= 0) artLayers[front].classList.remove("is-on");
      front = -1;
      artFrame.classList.remove("has-art");
      artFrame.classList.add("no-art");
      artEmptyMsg.innerHTML = `Arte de <b>${p.nome}</b><br>em breve`;
    };
    next.src = p.arte;
    if (next.complete && next.naturalWidth > 0) reveal();
  }

  /* ====== ANIMAÇÃO DA FICHA ====== */
  function animateInfo() {
    if (reduceMotion) return;
    const parts = [infoPos, infoName, infoClasse.parentElement, infoSys.parentElement];
    parts.forEach((el, i) => {
      if (!el || !el.animate) return;
      el.animate(
        [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 440, delay: i * 55, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }
      );
    });
    if (infoGhost.animate && infoGhost.textContent !== "?") {
      infoGhost.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }

  /* ====== SELEÇÃO ====== */
  let current = -1;

  function select(i) {
    i = Number(i);
    if (!Number.isInteger(i) || i < 0 || i >= PERSONAGENS.length || i === current) return;
    const prev = current;
    current = i;
    const p = PERSONAGENS[i];

    app.dataset.state = "active";
    stage.style.setProperty("--accent", p.cor);
    artFrame.style.setProperty("--accent", p.cor);

    showArt(p);

    infoGhost.textContent = p.num;
    infoPos.textContent = `Personagem ${p.num} de ${PERSONAGENS.length}`;
    infoName.textContent = p.nome;
    infoClasseTxt.textContent = p.classe;
    chips.forEach((c) => c.classList.toggle("is-on", c.dataset.sys === p.sistema));
    infoSys.setAttribute("aria-label", `Sistema: ${p.sistema}`);
    artSys.textContent = p.sistema;
    artSys.dataset.sys = p.sistema;
    artSys.classList.add("is-on");

    if (prev >= 0) tiles[prev].setAttribute("aria-pressed", "false");
    tiles[i].setAttribute("aria-pressed", "true");

    live.textContent = `${p.nome}. ${p.classe}. Sistema ${p.sistema}.`;

    animateInfo();
  }

  /* ====== INTERAÇÕES ====== */
  // mouse: seleciona ao passar por cima
  rail.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const tile = e.target.closest(".tile");
    if (tile) select(tile.dataset.i);
  });
  // toque / clique (também funciona no computador)
  rail.addEventListener("click", (e) => {
    const tile = e.target.closest(".tile");
    if (tile) select(tile.dataset.i);
  });
  // teclado: foco seleciona
  rail.addEventListener("focusin", (e) => {
    const tile = e.target.closest(".tile");
    if (tile) select(tile.dataset.i);
  });
  // setas, Home e End
  rail.addEventListener("keydown", (e) => {
    const keys = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key)) return;
    let idx = tiles.indexOf(document.activeElement);
    if (idx < 0) idx = current < 0 ? 0 : current;
    let n = idx;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") n = Math.min(tiles.length - 1, idx + 1);
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = Math.max(0, idx - 1);
    if (e.key === "Home") n = 0;
    if (e.key === "End") n = tiles.length - 1;
    e.preventDefault();
    tiles[n].focus();
  });

  /* ====== PRÉ-CARREGA AS ARTES ====== */
  const preload = () => PERSONAGENS.forEach((p) => { const im = new Image(); im.src = p.arte; });
  if ("requestIdleCallback" in window) requestIdleCallback(preload, { timeout: 1800 });
  else setTimeout(preload, 400);
})();
