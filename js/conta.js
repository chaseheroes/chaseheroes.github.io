(() => {
  "use strict";

  const btn = document.getElementById("loginBtn");
  const modal = document.getElementById("contaModal");
  const body = document.getElementById("contaBody");
  const closeBtn = document.getElementById("contaClose");
  if (!btn || !modal || !body) return;

  const label = btn.querySelector(".login-label");
  const offline = location.protocol === "file:";
  // No GitHub Pages a API fica no servidor do jogo (túnel público ngrok com endereço fixo).
  const API_BASE = location.hostname.endsWith("github.io")
    ? "https://arena-deputy-portside.ngrok-free.dev"
    : "";

  const MOBILE_QUERY = window.matchMedia("(max-width: 759px), (hover: none) and (pointer: coarse)");
  const HOVER_QUERY = window.matchMedia("(hover: hover) and (pointer: fine)");
  const isMobile = () => MOBILE_QUERY.matches;
  const SELECTED_KEY = "ch_selected_account";
  const TOKEN_KEY = "ch_session";

  function getToken() {
    if (!API_BASE) return "";
    try {
      return localStorage.getItem(TOKEN_KEY) || "";
    } catch (err) {
      return "";
    }
  }

  function clearToken() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch (err) {
      /* ignora */
    }
  }

  const STATUS = {
    pending: "Aguardando pagamento",
    paid: "Pago — crédito em andamento",
    delivered: "Creditado",
    expired: "Expirada",
    canceled: "Cancelada",
    failed: "Falha no pagamento",
    refunded: "Estornada",
  };

  const state = {
    user: null,
    accounts: [],
    packages: null,
    limits: null,
    promo: null,
    pixEnabled: false,
    mode: "home",
    selected: null,
    order: null,
    orders: [],
    error: null,
    notice: null,
    needsCpf: false,
    busy: false,
    timer: null,
    menuOpen: false,
    switchOpen: false,
    fromMenu: false,
  };

  /* ---------- utilidades ---------- */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function brl(cents) {
    return (Number(cents || 0) / 100).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  }

  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }

  function num(n) {
    return Number(n || 0).toLocaleString("pt-BR");
  }

  async function api(path, options) {
    const opts = Object.assign({ credentials: API_BASE ? "include" : "same-origin", headers: {} }, options || {});
    // O endereço grátis do ngrok mostra uma página de aviso para navegadores; este cabeçalho pula o aviso nas chamadas da API.
    if (API_BASE) opts.headers["ngrok-skip-browser-warning"] = "1";
    const token = getToken();
    if (token) opts.headers["Authorization"] = "Bearer " + token;
    if (opts.body && typeof opts.body !== "string") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }
    let resp;
    try {
      resp = await fetch(API_BASE + path, opts);
    } catch (err) {
      const e = new Error("Não foi possível falar com o servidor. Verifique se a API do site está ligada.");
      e.data = {};
      throw e;
    }
    if (resp.status === 401 && token) clearToken();
    let data = null;
    try {
      data = await resp.json();
    } catch (err) {
      data = null;
    }
    if (!resp.ok) {
      const e = new Error((data && data.error) || "Não foi possível concluir a ação.");
      e.status = resp.status;
      e.data = data || {};
      throw e;
    }
    return data || {};
  }

  function btnAction(text, cls, onClick) {
    const b = el("button", "conta-btn" + (cls ? " " + cls : ""), text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  // Pede ao servidor o endereço de login do Discord e vai direto para o Discord,
  // sem abrir o endereço do ngrok no navegador (que mostraria a página de aviso).
  async function startLogin() {
    if (!API_BASE) {
      window.location.href = "/auth/discord";
      return;
    }
    try {
      const data = await api("/auth/discord?json=1");
      if (data && data.url) {
        window.location.href = data.url;
        return;
      }
    } catch (err) {
      /* usa o endereço direto como alternativa */
    }
    window.location.href = API_BASE + "/auth/discord";
  }

  function stopTimer() {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  }

  /* ---------- dados ---------- */
  function setButton() {
    if (state.user) {
      btn.classList.add("is-on");
      btn.setAttribute("aria-label", "Minha conta");
      btn.setAttribute("aria-haspopup", "true");
      if (label) label.textContent = (state.user.name || state.user.username || "Conta").slice(0, 14);
    } else {
      btn.classList.remove("is-on");
      btn.setAttribute("aria-label", "Entrar");
      btn.removeAttribute("aria-haspopup");
      btn.setAttribute("aria-expanded", "false");
      if (label) label.textContent = "Entrar";
    }
  }

  function selectedAccount() {
    if (!state.accounts.length) return null;
    return state.accounts.find((a) => a.login === state.selected) || state.accounts[0];
  }

  function ensureSelected() {
    if (!state.accounts.length) {
      state.selected = null;
      return;
    }
    if (state.selected && state.accounts.some((a) => a.login === state.selected)) return;
    let saved = null;
    try {
      saved = localStorage.getItem(SELECTED_KEY);
    } catch (err) {
      saved = null;
    }
    if (saved && state.accounts.some((a) => a.login === saved)) {
      state.selected = saved;
    } else {
      state.selected = state.accounts[0].login;
    }
  }

  function selectAccount(login) {
    state.selected = login;
    try {
      localStorage.setItem(SELECTED_KEY, login);
    } catch (err) {
      /* ignora */
    }
    state.switchOpen = false;
    if (state.menuOpen) renderMenu();
  }

  async function refreshMe() {
    if (offline) {
      state.user = null;
      state.accounts = [];
      setButton();
      return;
    }
    try {
      const data = await api("/api/me");
      state.user = data.user;
      state.accounts = Array.isArray(data.accounts) ? data.accounts : [];
    } catch (err) {
      state.user = null;
      state.accounts = [];
    }
    ensureSelected();
    setButton();
    if (state.menuOpen) {
      if (state.user) renderMenu();
      else closeMenu();
    }
  }

  async function loadHomeData() {
    if (!state.user) return;
    try {
      const data = await api("/api/cash/orders");
      state.orders = Array.isArray(data.orders) ? data.orders : [];
    } catch (err) {
      state.orders = [];
    }
  }

  async function loadPackages() {
    if (state.packages) return;
    const data = await api("/api/cash/packages");
    state.packages = data.packages || [];
    state.limits = {
      min: data.min_cents || 1000,
      max: data.max_cents || 10000000,
      perCent: data.standard_cash_per_cent || 2,
    };
    state.promo = data.promo || null;
    state.pixEnabled = Boolean(data.pix_enabled);
  }

  /* ---------- menu da conta (PC: hover | celular: gaveta lateral) ---------- */
  const menu = el("div", "conta-menu");
  menu.id = "contaMenu";
  menu.setAttribute("aria-hidden", "true");

  const backdrop = el("div", "conta-menu-backdrop");
  backdrop.setAttribute("data-menu-close", "");

  const panel = el("aside", "conta-menu-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Minha conta");

  const cmHead = el("div", "cm-head");
  const cmAvatar = el("img", "cm-avatar");
  cmAvatar.alt = "";
  cmAvatar.hidden = true;
  const cmId = el("div", "cm-id");
  const cmName = el("strong", "cm-name");
  const cmTag = el("span", "cm-tag");
  const cmBadge = el("span", "perfil-badge");
  cmId.append(cmName, cmTag, cmBadge);
  const cmX = el("button", "cm-x", "×");
  cmX.type = "button";
  cmX.setAttribute("aria-label", "Fechar");
  cmHead.append(cmAvatar, cmId, cmX);
  const cmBody = el("div", "cm-body");
  panel.append(cmHead, cmBody);
  menu.append(backdrop, panel);
  document.body.appendChild(menu);

  let closeTimer = null;

  function positionMenu() {
    if (isMobile()) {
      panel.style.top = "";
      panel.style.right = "";
      return;
    }
    const r = btn.getBoundingClientRect();
    panel.style.top = Math.round(r.bottom + 10) + "px";
    panel.style.right = Math.max(12, Math.round(window.innerWidth - r.right)) + "px";
  }

  function cancelClose() {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function openMenu() {
    if (!state.user || offline) return;
    if (!modal.hidden) closeModal();
    cancelClose();
    state.menuOpen = true;
    state.switchOpen = false;
    renderMenu();
    positionMenu();
    menu.classList.add("is-open");
    menu.setAttribute("aria-hidden", "false");
    btn.setAttribute("aria-expanded", "true");
  }

  function closeMenu() {
    cancelClose();
    if (!state.menuOpen) return;
    state.menuOpen = false;
    state.switchOpen = false;
    menu.classList.remove("is-open");
    menu.setAttribute("aria-hidden", "true");
    btn.setAttribute("aria-expanded", "false");
  }

  function scheduleClose() {
    cancelClose();
    closeTimer = setTimeout(() => {
      closeTimer = null;
      if (isMobile() || !state.menuOpen) return;
      if (menu.matches(":hover") || btn.matches(":hover")) return;
      closeMenu();
    }, 200);
  }

  function statsNode(acc) {
    const stats = el("div", "acc-stats");
    [
      ["CASH", num(acc.cash)],
      ["VP", num(acc.vp)],
      ["Moeda Épica", num(acc.moeda)],
    ].forEach(([k, v]) => {
      const st = el("div", "acc-stat");
      st.appendChild(el("span", "", k));
      st.appendChild(el("strong", "", v));
      stats.appendChild(st);
    });
    return stats;
  }

  function renderMenu() {
    if (!state.user) return;
    const u = state.user;
    if (u.avatar_url) {
      cmAvatar.src = u.avatar_url;
      cmAvatar.hidden = false;
    } else {
      cmAvatar.hidden = true;
    }
    cmName.textContent = u.name || u.username || "Conta";
    cmTag.textContent = "@" + (u.username || "");
    if (u.in_guild === true) {
      cmBadge.className = "perfil-badge is-ok";
      cmBadge.textContent = "Membro do Discord";
      cmBadge.hidden = false;
    } else if (u.in_guild === false) {
      cmBadge.className = "perfil-badge";
      cmBadge.textContent = "Fora do Discord do servidor";
      cmBadge.hidden = false;
    } else {
      cmBadge.hidden = true;
    }

    clear(cmBody);

    /* conta do jogo selecionada */
    const sec = el("div", "cm-sec");
    sec.appendChild(el("span", "cm-label", "Conta do jogo"));
    const acc = selectedAccount();
    if (!acc) {
      sec.appendChild(el("p", "conta-hint", "Nenhuma conta vinculada ainda."));
      const b = el("button", "cm-btn ghost", "Vincular conta");
      b.type = "button";
      b.addEventListener("click", () => {
        state.fromMenu = false;
        state.mode = "home";
        state.error = null;
        openModal("home");
        loadHomeData();
      });
      sec.appendChild(b);
    } else {
      if (acc.login !== state.selected) state.selected = acc.login;
      const card = el("div", "cm-acc");
      const top = el("div", "acc-top");
      top.appendChild(el("span", "acc-login", acc.login));
      top.appendChild(
        el("span", "acc-online" + (acc.online ? " is-on" : ""), acc.online ? "Online" : "Offline")
      );
      card.appendChild(top);
      if (acc.exists === false) {
        card.appendChild(el("p", "conta-hint", "Conta não encontrada no jogo."));
      } else {
        card.appendChild(statsNode(acc));
      }
      if (state.accounts.length > 1) {
        const sw = el("button", "cm-switch", state.switchOpen ? "Fechar lista" : "Trocar conta");
        sw.type = "button";
        sw.addEventListener("click", () => {
          state.switchOpen = !state.switchOpen;
          renderMenu();
        });
        card.appendChild(sw);
        if (state.switchOpen) {
          const list = el("div", "cm-list");
          state.accounts.forEach((a) => {
            const isSel = a.login === acc.login;
            const opt = el("button", "cm-opt" + (isSel ? " is-selected" : ""));
            opt.type = "button";
            opt.appendChild(el("span", "cm-opt-login", a.login));
            opt.appendChild(el("span", "cm-opt-status", a.online ? "Online" : "Offline"));
            if (isSel) opt.appendChild(el("span", "cm-opt-check", "✓"));
            opt.addEventListener("click", () => selectAccount(a.login));
            list.appendChild(opt);
          });
          card.appendChild(list);
        }
      }
      sec.appendChild(card);
    }
    cmBody.appendChild(sec);

    /* ações */
    const actions = el("div", "cm-actions");
    const recharge = el("button", "cm-btn", "Recarregar CASH");
    recharge.type = "button";
    recharge.disabled = !acc || acc.exists === false;
    recharge.addEventListener("click", async () => {
      const current = selectedAccount();
      if (!current) return;
      state.selected = current.login;
      state.error = null;
      state.fromMenu = true;
      state.mode = "recharge";
      try {
        await loadPackages();
      } catch (err) {
        state.error = err.message;
      }
      openModal("recharge");
    });
    actions.appendChild(recharge);

    const redeem = el("button", "cm-btn ghost", "Resgatar código");
    redeem.type = "button";
    redeem.addEventListener("click", () => {
      state.error = null;
      state.fromMenu = true;
      state.mode = "resgatar";
      openModal("resgatar");
    });
    actions.appendChild(redeem);

    const out = el("button", "cm-btn ghost", "Sair");
    out.type = "button";
    out.addEventListener("click", async () => {
      try {
        await api("/api/logout", { method: "POST" });
      } catch (err) {
        /* ignora */
      }
      clearToken();
      state.user = null;
      state.accounts = [];
      state.orders = [];
      state.selected = null;
      state.order = null;
      closeMenu();
      setButton();
    });
    actions.appendChild(out);
    cmBody.appendChild(actions);

    const foot = el("div", "cm-foot");
    const manage = el("button", "cm-link", "Gerenciar contas");
    manage.type = "button";
    manage.addEventListener("click", async () => {
      state.error = null;
      state.notice = null;
      state.fromMenu = false;
      state.mode = "home";
      openModal("home");
      await loadHomeData();
      if (!modal.hidden && state.mode === "home") render();
    });
    foot.appendChild(manage);
    cmBody.appendChild(foot);
  }

  /* ---------- modal (recarga, PIX, gerenciar contas, resgatar) ---------- */
  function openModal(mode) {
    if (mode) state.mode = mode;
    closeMenu();
    modal.hidden = false;
    document.body.classList.add("conta-open");
    render();
  }

  function closeModal() {
    stopTimer();
    modal.hidden = true;
    document.body.classList.remove("conta-open");
    state.fromMenu = false;
  }

  function backToMenuOrHome() {
    stopTimer();
    state.error = null;
    state.order = null;
    const fromMenu = state.fromMenu;
    state.fromMenu = false;
    state.mode = "home";
    if (fromMenu) {
      closeModal();
      openMenu();
    } else {
      render();
      loadHomeData().then(() => {
        if (!modal.hidden && state.mode === "home") render();
      });
    }
  }

  /* ---------- render ---------- */
  function render() {
    clear(body);
    if (state.mode === "recharge") renderRecharge();
    else if (state.mode === "pix") renderPix();
    else if (state.mode === "resgatar") renderResgatar();
    else renderHome();
  }

  function msgBox(text, kind) {
    if (!text) return null;
    return el("p", "conta-msg" + (kind ? " is-" + kind : ""), text);
  }

  function renderOffline() {
    body.appendChild(msgBox("Abra o site pelo endereço do servidor para entrar com o Discord e recarregar CASH.", ""));
  }

  function renderResgatar() {
    const head = el("div", "conta-sec");
    head.appendChild(btnAction("← Voltar", "ghost", backToMenuOrHome));
    head.appendChild(el("h3", "conta-h3", "Resgatar código"));
    body.appendChild(head);
    body.appendChild(
      msgBox(
        "O resgate de códigos ainda está em construção. Em breve você vai poder resgatar códigos promocionais aqui.",
        ""
      )
    );
  }

  function renderHome() {
    if (offline) {
      renderOffline();
      return;
    }
    if (!state.user) {
      const box = el("div", "conta-sec");
      box.appendChild(
        msgBox("Entre com sua conta do Discord para ver suas contas do jogo e recarregar CASH.", "")
      );
      const link = el("a", "conta-btn", "Entrar com Discord");
      link.href = API_BASE + "/auth/discord";
      link.addEventListener("click", (ev) => {
        if (!API_BASE) return;
        ev.preventDefault();
        startLogin();
      });
      box.appendChild(link);
      body.appendChild(box);
      return;
    }

    /* perfil */
    const perfil = el("div", "perfil");
    if (state.user.avatar_url) {
      const img = el("img", "perfil-avatar");
      img.src = state.user.avatar_url;
      img.alt = "";
      img.loading = "lazy";
      perfil.appendChild(img);
    }
    const pinfo = el("div", "perfil-info");
    pinfo.appendChild(el("div", "perfil-name", state.user.name));
    pinfo.appendChild(el("div", "perfil-tag", "@" + state.user.username));
    if (state.user.in_guild === true) {
      pinfo.appendChild(el("span", "perfil-badge is-ok", "Membro do Discord"));
    } else if (state.user.in_guild === false) {
      pinfo.appendChild(el("span", "perfil-badge", "Fora do Discord do servidor"));
    }
    perfil.appendChild(pinfo);
    perfil.appendChild(
      btnAction("Sair", "ghost", async () => {
        try {
          await api("/api/logout", { method: "POST" });
        } catch (err) {
          /* ignora */
        }
        clearToken();
        state.user = null;
        state.accounts = [];
        state.orders = [];
        state.selected = null;
        state.order = null;
        setButton();
        render();
      })
    );
    body.appendChild(perfil);

    if (state.error) body.appendChild(msgBox(state.error, "error"));
    if (state.notice) {
      const n = msgBox(state.notice, "ok");
      body.appendChild(n);
      state.notice = null;
    }

    /* contas */
    const secAcc = el("div", "conta-sec");
    secAcc.appendChild(el("h3", "conta-h3", "Contas do jogo"));
    if (!state.accounts.length) {
      secAcc.appendChild(
        el("p", "conta-hint", "Nenhuma conta vinculada ainda. Use o nick e a senha do jogo para vincular.")
      );
    }
    state.accounts.forEach((acc) => {
      const card = el("div", "acc");
      const top = el("div", "acc-top");
      top.appendChild(el("span", "acc-login", acc.login));
      const on = el("span", "acc-online" + (acc.online ? " is-on" : ""), acc.online ? "Online" : "Offline");
      top.appendChild(on);
      card.appendChild(top);

      if (acc.exists === false) {
        card.appendChild(el("p", "conta-hint", "Conta não encontrada no jogo."));
      } else {
        card.appendChild(statsNode(acc));
      }

      const actions = el("div", "acc-actions");
      if (acc.exists !== false) {
        actions.appendChild(
          btnAction("Recarregar CASH", "", async () => {
            state.selected = acc.login;
            state.error = null;
            state.fromMenu = false;
            state.mode = "recharge";
            try {
              await loadPackages();
            } catch (err) {
              state.error = err.message;
            }
            render();
          })
        );
      }
      actions.appendChild(
        btnAction("Desvincular", "danger", async () => {
          if (!window.confirm("Remover a conta " + acc.login + " do seu Discord?")) return;
          try {
            await api("/api/accounts/unlink", { method: "POST", body: { login: acc.login } });
            state.notice = "Conta " + acc.login + " removida.";
            await refreshMe();
          } catch (err) {
            state.error = err.message;
          }
          render();
        })
      );
      card.appendChild(actions);
      secAcc.appendChild(card);
    });

    /* vincular conta */
    const form = el("form", "conta-form");
    const row1 = el("div", "conta-row");
    const inLogin = el("input", "conta-input");
    inLogin.type = "text";
    inLogin.placeholder = "Nick do jogo";
    inLogin.autocomplete = "username";
    inLogin.maxLength = 20;
    const inPass = el("input", "conta-input");
    inPass.type = "password";
    inPass.placeholder = "Senha do jogo";
    inPass.autocomplete = "current-password";
    row1.appendChild(inLogin);
    row1.appendChild(inPass);
    form.appendChild(row1);
    const linkBtn = el("button", "conta-btn ghost", "Vincular conta");
    linkBtn.type = "submit";
    form.appendChild(linkBtn);
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const login = inLogin.value.trim();
      const password = inPass.value;
      if (!login || !password) {
        state.error = "Informe o nick e a senha do jogo.";
        render();
        return;
      }
      linkBtn.disabled = true;
      try {
        await api("/api/accounts/link", { method: "POST", body: { login, password } });
        state.notice = "Conta " + login + " vinculada!";
        state.error = null;
        await refreshMe();
      } catch (err) {
        state.error = err.message;
      }
      render();
    });
    secAcc.appendChild(form);
    body.appendChild(secAcc);

    /* últimas recargas */
    const secHist = el("div", "conta-sec");
    secHist.appendChild(el("h3", "conta-h3", "Últimas recargas"));
    if (!state.orders.length) {
      secHist.appendChild(el("p", "conta-hint", "Você ainda não fez recargas."));
    } else {
      const hist = el("div", "hist");
      state.orders.slice(0, 5).forEach((o) => {
        const item = el("div", "hist-item");
        const info = el("div", "hist-info");
        info.appendChild(el("span", "hist-code", o.code + " · " + o.game_login));
        info.appendChild(
          el("span", "hist-meta", fmtDate(o.created_at) + " · " + brl(o.price_cents) + " · +" + num(o.cash_amount) + " CASH")
        );
        item.appendChild(info);
        const kind =
          o.status === "delivered" ? " is-ok" : o.status === "pending" ? " is-pending" : o.status === "paid" ? "" : " is-bad";
        item.appendChild(el("span", "hist-status" + kind, STATUS[o.status] || o.status));
        hist.appendChild(item);
      });
      secHist.appendChild(hist);
    }
    body.appendChild(secHist);
  }

  function renderRecharge() {
    state.needsCpf = state.needsCpf || false;
    state.timer && stopTimer();
    const acc = state.accounts.find((a) => a.login === state.selected);
    const head = el("div", "conta-sec");
    head.appendChild(btnAction("← Voltar", "ghost", backToMenuOrHome));
    head.appendChild(el("h3", "conta-h3", "Recarregar CASH"));
    head.appendChild(el("p", "conta-hint", "Conta: " + (acc ? acc.login : state.selected)));
    body.appendChild(head);

    if (state.error) body.appendChild(msgBox(state.error, "error"));
    if (!state.pixEnabled) {
      body.appendChild(msgBox("Pagamentos PIX indisponíveis no momento. Aguarde a equipe ativar o Asaas.", "error"));
      return;
    }
    const pkgs = (state.packages || []).filter((p) => !p.is_promo);
    if (!pkgs.length) {
      body.appendChild(msgBox("Nenhum valor de recarga disponível no momento.", ""));
    } else {
      const grid = el("div", "pkg-grid");
      pkgs.forEach((p) => {
        const b = el("button", "pkg", "");
        b.type = "button";
        b.appendChild(el("strong", "", brl(p.price_cents)));
        b.appendChild(el("span", "", "+" + num(p.cash_amount) + " CASH"));
        b.addEventListener("click", () => createOrder(p.price_cents, false));
        grid.appendChild(b);
      });
      body.appendChild(grid);
    }

    const promo = state.promo;
    if (promo) {
      const pb = el("button", "pkg is-promo", "");
      pb.type = "button";
      pb.style.width = "100%";
      pb.appendChild(el("strong", "", "Oferta especial " + brl(promo.price_cents)));
      pb.appendChild(el("span", "", "+" + num(promo.cash_amount) + " CASH"));
      pb.addEventListener("click", () => createOrder(promo.price_cents, true));
      body.appendChild(pb);
    }

    /* valor personalizado */
    const custom = el("div", "conta-sec");
    custom.appendChild(el("h3", "conta-h3", "Outro valor"));
    const row = el("div", "conta-row");
    const inVal = el("input", "conta-input");
    inVal.type = "text";
    inVal.inputMode = "decimal";
    inVal.placeholder = "Valor em R$ (mín. " + brl(state.limits ? state.limits.min : 1000) + ")";
    const go = btnAction("Gerar PIX", "ghost", () => {
      const raw = inVal.value.trim().replace(/[R$\s]/gi, "");
      let text = raw;
      if (text.includes(",") && text.includes(".")) text = text.replace(/\./g, "").replace(",", ".");
      else if (text.includes(",")) text = text.replace(",", ".");
      if (!/^\d+(\.\d{1,2})?$/.test(text)) {
        state.error = "Valor inválido. Use, por exemplo: 15,00.";
        render();
        return;
      }
      const cents = Math.round(parseFloat(text) * 100);
      const lim = state.limits || { min: 1000, max: 10000000 };
      if (cents < lim.min) {
        state.error = "O valor mínimo é " + brl(lim.min) + ".";
        render();
        return;
      }
      if (cents > lim.max) {
        state.error = "O valor máximo é " + brl(lim.max) + ".";
        render();
        return;
      }
      createOrder(cents, false);
    });
    row.appendChild(inVal);
    row.appendChild(go);
    custom.appendChild(row);
    body.appendChild(custom);

    /* CPF */
    const cpfWrap = el("div", "conta-sec");
    cpfWrap.appendChild(el("h3", "conta-h3", "CPF"));
    const inCpf = el("input", "conta-input" + (state.needsCpf ? " is-invalid" : ""));
    inCpf.type = "text";
    inCpf.inputMode = "numeric";
    inCpf.placeholder = "Somente se for sua primeira recarga";
    inCpf.maxLength = 18;
    cpfWrap.appendChild(inCpf);
    cpfWrap.appendChild(el("p", "conta-hint", "O CPF é guardado só no Asaas para emitir a cobrança PIX."));
    body.appendChild(cpfWrap);
    state._inCpf = inCpf;
    if (state.needsCpf) {
      setTimeout(() => inCpf.focus(), 0);
    }
  }

  async function createOrder(priceCents, isPromo) {
    if (state.busy) return;
    state.busy = true;
    state.error = null;
    const cpfInput = state._inCpf;
    const cpf = cpfInput && !isPromo ? cpfInput.value.replace(/\D/g, "") : cpfInput ? cpfInput.value.replace(/\D/g, "") : "";
    const previousMode = state.mode;
    render();
    const btns = body.querySelectorAll(".pkg, .conta-btn");
    btns.forEach((b) => (b.disabled = true));
    try {
      const data = await api("/api/cash/order", {
        method: "POST",
        body: {
          login: state.selected,
          price_cents: priceCents,
          is_promo: Boolean(isPromo),
          cpf: cpf || null,
        },
      });
      state.order = data.order;
      state.needsCpf = false;
      state.mode = "pix";
      state.busy = false;
      render();
      startPolling();
    } catch (err) {
      state.busy = false;
      if (err.data && err.data.needs_cpf) state.needsCpf = true;
      state.error = err.message;
      state.mode = previousMode;
      render();
    }
  }

  function renderPix() {
    const o = state.order;
    if (!o) {
      state.mode = "home";
      render();
      return;
    }
    const head = el("div", "conta-sec");
    head.appendChild(btnAction("← Voltar", "ghost", backToMenuOrHome));
    head.appendChild(el("h3", "conta-h3", "Recarga " + o.code));
    head.appendChild(
      el("p", "conta-hint", "+" + num(o.cash_amount) + " CASH · " + brl(o.price_cents) + " · Conta " + o.game_login)
    );
    body.appendChild(head);

    if (state.error) body.appendChild(msgBox(state.error, "error"));

    const statusText = STATUS[o.status] || o.status;
    if (o.status === "delivered") {
      body.appendChild(
        msgBox(
          "Pagamento confirmado! +" + num(o.cash_amount) + " CASH creditados na conta " + o.game_login +
            ". Saia completamente do jogo e entre novamente para atualizar o saldo.",
          "ok"
        )
      );
    } else if (o.status === "paid") {
      body.appendChild(msgBox("Pagamento confirmado! O crédito de CASH está em processamento.", "ok"));
    } else if (o.status === "pending") {
      const box = el("div", "pix-box");
      if (o.pix_image) {
        const img = el("img", "pix-qr");
        img.alt = "QR Code do PIX da recarga " + o.code;
        img.src = String(o.pix_image).startsWith("data:")
          ? o.pix_image
          : "data:image/png;base64," + o.pix_image;
        box.appendChild(img);
      }
      if (o.pix_payload) {
        const code = el("textarea", "pix-code");
        code.readOnly = true;
        code.value = o.pix_payload;
        code.setAttribute("aria-label", "Código PIX copia e cola");
        box.appendChild(code);
        const copy = btnAction("Copiar código PIX", "ghost", async () => {
          try {
            await navigator.clipboard.writeText(o.pix_payload);
          } catch (err) {
            code.focus();
            code.select();
            try {
              document.execCommand("copy");
            } catch (err2) {
              /* ignora */
            }
          }
          copy.textContent = "Código copiado!";
          setTimeout(() => {
            if (copy.isConnected) copy.textContent = "Copiar código PIX";
          }, 1800);
        });
        box.appendChild(copy);
      }
      const meta = el("div", "pix-meta");
      const st = el("span", "", "Status: ");
      st.appendChild(el("strong", "", statusText));
      meta.appendChild(st);
      if (o.pix_expires_at) {
        meta.appendChild(el("span", "", "Pague até " + fmtDate(o.pix_expires_at)));
      }
      box.appendChild(meta);
      body.appendChild(box);

      const foot = el("div", "conta-foot");
      foot.appendChild(
        btnAction("Já paguei / Verificar", "", () => {
          checkOrder(true);
        })
      );
      foot.appendChild(btnAction("Voltar", "ghost", backToMenuOrHome));
      body.appendChild(foot);
    } else {
      body.appendChild(msgBox("Status da recarga " + o.code + ": " + statusText + ".", ""));
    }
  }

  function startPolling() {
    stopTimer();
    if (!state.order || state.order.status !== "pending") return;
    state.timer = setInterval(() => {
      if (modal.hidden || state.mode !== "pix") {
        stopTimer();
        return;
      }
      checkOrder(false);
    }, 5000);
  }

  async function checkOrder(manual) {
    if (!state.order || state.busy) return;
    state.busy = true;
    const id = state.order.id;
    const prevStatus = state.order.status;
    try {
      const data = await api("/api/cash/order/" + id);
      state.order = data.order;
      state.error = null;
    } catch (err) {
      if (manual) state.error = err.message;
    }
    state.busy = false;
    if (state.order && state.order.status !== prevStatus) {
      if (state.order.status === "delivered") {
        stopTimer();
        await refreshMe();
      } else if (state.order.status !== "pending") {
        stopTimer();
      }
      if (state.mode === "pix") render();
    } else if (manual) {
      if (state.mode === "pix") render();
    }
  }

  /* ---------- eventos ---------- */
  btn.setAttribute("aria-expanded", "false");
  btn.addEventListener("click", async () => {
    if (offline) {
      openModal("home");
      return;
    }
    if (state.user) {
      if (state.menuOpen) closeMenu();
      else openMenu();
    } else {
      startLogin();
    }
  });

  /* PC: passar o mouse abre a janelinha flutuante */
  btn.addEventListener("mouseenter", () => {
    if (!state.user || isMobile() || !HOVER_QUERY.matches) return;
    cancelClose();
    if (!state.menuOpen) openMenu();
  });
  btn.addEventListener("mouseleave", () => {
    if (state.user && !isMobile()) scheduleClose();
  });
  panel.addEventListener("mouseenter", cancelClose);
  panel.addEventListener("mouseleave", () => {
    if (!isMobile()) scheduleClose();
  });
  /* Se o menu abrir sem o mouse em cima (ex.: voltando do modal), fecha quando o mouse sair */
  document.addEventListener("mousemove", (ev) => {
    if (!state.menuOpen || isMobile() || !HOVER_QUERY.matches) return;
    if (menu.contains(ev.target) || btn.contains(ev.target)) {
      cancelClose();
      return;
    }
    scheduleClose();
  });

  cmX.addEventListener("click", closeMenu);
  backdrop.addEventListener("click", closeMenu);
  menu.addEventListener("click", (ev) => {
    if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute("data-menu-close")) closeMenu();
  });
  document.addEventListener("pointerdown", (ev) => {
    if (!state.menuOpen) return;
    if (menu.contains(ev.target) || btn.contains(ev.target)) return;
    closeMenu();
  });
  window.addEventListener("resize", () => {
    if (state.menuOpen) positionMenu();
  });
  window.addEventListener(
    "scroll",
    () => {
      if (state.menuOpen && !isMobile()) positionMenu();
    },
    { passive: true }
  );

  /* Celular: arrastar da borda direita para a esquerda puxa a gaveta */
  let edgeDrag = null;
  document.addEventListener(
    "pointerdown",
    (ev) => {
      if (!state.user || !isMobile() || state.menuOpen) return;
      if (ev.clientX >= window.innerWidth - 28) {
        edgeDrag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
      }
    },
    { passive: true }
  );
  document.addEventListener(
    "pointermove",
    (ev) => {
      if (!edgeDrag || ev.pointerId !== edgeDrag.id) return;
      const dx = ev.clientX - edgeDrag.x;
      const dy = Math.abs(ev.clientY - edgeDrag.y);
      if (dx < -45 && dy < 90) {
        edgeDrag = null;
        openMenu();
      } else if (dx > 24 || dy > 130) {
        edgeDrag = null;
      }
    },
    { passive: true }
  );
  document.addEventListener("pointerup", () => {
    edgeDrag = null;
  });
  document.addEventListener("pointercancel", () => {
    edgeDrag = null;
  });
  /* Toque (Android/iOS): usa touch events e bloqueia o scroll para o gesto não ser cancelado */
  let edgeTouch = null;
  document.addEventListener(
    "touchstart",
    (ev) => {
      if (!state.user || !isMobile() || state.menuOpen) return;
      if (ev.touches.length !== 1) return;
      const t = ev.touches[0];
      if (t.clientX >= window.innerWidth - 28) {
        edgeTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
    },
    { passive: true }
  );
  document.addEventListener(
    "touchmove",
    (ev) => {
      if (!edgeTouch) return;
      let t = null;
      for (let i = 0; i < ev.touches.length; i++) {
        if (ev.touches[i].identifier === edgeTouch.id) t = ev.touches[i];
      }
      if (!t) return;
      const dx = t.clientX - edgeTouch.x;
      const dy = t.clientY - edgeTouch.y;
      const ady = Math.abs(dy);
      if (dy > 14 && ady > Math.abs(dx)) {
        edgeTouch = null;
        return;
      }
      if (ev.cancelable) ev.preventDefault();
      if (dx < -45 && ady < 90) {
        edgeTouch = null;
        openMenu();
      } else if (dx > 24 || ady > 130) {
        edgeTouch = null;
      }
    },
    { passive: false }
  );
  document.addEventListener(
    "touchend",
    () => {
      edgeTouch = null;
    },
    { passive: true }
  );
  document.addEventListener(
    "touchcancel",
    () => {
      edgeTouch = null;
    },
    { passive: true }
  );

  /* Celular: arrastar a gaveta para a direita fecha */
  let panelDrag = null;
  panel.addEventListener("pointerdown", (ev) => {
    if (!isMobile() || !state.menuOpen) return;
    if (ev.target && ev.target.closest && ev.target.closest("button, a, input, textarea, select")) return;
    panelDrag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
  });
  panel.addEventListener("pointermove", (ev) => {
    if (!panelDrag || ev.pointerId !== panelDrag.id) return;
    const dx = ev.clientX - panelDrag.x;
    const dy = Math.abs(ev.clientY - panelDrag.y);
    if (dx > 60 && dy < 90) {
      panelDrag = null;
      closeMenu();
    }
  });
  panel.addEventListener("pointerup", () => {
    panelDrag = null;
  });
  panel.addEventListener("pointercancel", () => {
    panelDrag = null;
  });
  /* Toque: arrastar a gaveta para a direita fecha */
  let panelTouch = null;
  panel.addEventListener(
    "touchstart",
    (ev) => {
      if (!isMobile() || !state.menuOpen || ev.touches.length !== 1) return;
      const target = ev.target;
      if (target && target.closest && target.closest("button, a, input, textarea, select, .cm-list")) return;
      const t = ev.touches[0];
      panelTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
    },
    { passive: true }
  );
  panel.addEventListener(
    "touchmove",
    (ev) => {
      if (!panelTouch) return;
      let t = null;
      for (let i = 0; i < ev.touches.length; i++) {
        if (ev.touches[i].identifier === panelTouch.id) t = ev.touches[i];
      }
      if (!t) return;
      const dx = t.clientX - panelTouch.x;
      const dy = t.clientY - panelTouch.y;
      const ady = Math.abs(dy);
      if (dx < -14 && ady > 14) {
        panelTouch = null;
        return;
      }
      if (ev.cancelable && Math.abs(dx) > 6) ev.preventDefault();
      if (dx > 60 && ady < 90) {
        panelTouch = null;
        closeMenu();
      }
    },
    { passive: false }
  );
  panel.addEventListener(
    "touchend",
    () => {
      panelTouch = null;
    },
    { passive: true }
  );
  panel.addEventListener(
    "touchcancel",
    () => {
      panelTouch = null;
    },
    { passive: true }
  );

  if (closeBtn) closeBtn.addEventListener("click", closeModal);
  modal.addEventListener("click", (ev) => {
    if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute("data-conta-close")) closeModal();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape") return;
    if (state.menuOpen) closeMenu();
    if (!modal.hidden) closeModal();
  });

  /* ---------- início ---------- */
  (async () => {
    await refreshMe();
    const params = new URLSearchParams(location.search);
    const flag = params.get("conta");
    if (flag) {
      history.replaceState(null, "", location.pathname + location.hash);
      if (flag === "erro") {
        state.error = "Não foi possível entrar com o Discord. Tente novamente.";
        openModal("home");
      } else if (state.user) {
        openMenu();
        await loadHomeData();
      }
    }
  })();
})();
