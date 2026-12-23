(() => {
  "use strict";

  const btn = document.getElementById("loginBtn");
  const modal = document.getElementById("contaModal");
  const body = document.getElementById("contaBody");
  const closeBtn = document.getElementById("contaClose");
  if (!btn || !modal || !body) return;

  const label = btn.querySelector(".login-label");
  const offline = location.protocol === "file:";
  // No GitHub Pages a API fica no servidor do jogo (túnel público).
  const API_BASE = location.hostname.endsWith("github.io")
    ? "https://21a7c33ffaf44b.app.lhr.life"
    : "";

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
      if (label) label.textContent = (state.user.name || state.user.username || "Conta").slice(0, 14);
    } else {
      btn.classList.remove("is-on");
      btn.setAttribute("aria-label", "Entrar");
      if (label) label.textContent = "Entrar";
    }
  }

  async function refreshMe() {
    if (offline) {
      state.user = null;
      state.accounts = [];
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
    setButton();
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

  /* ---------- modal ---------- */
  function openModal(mode) {
    if (mode) state.mode = mode;
    modal.hidden = false;
    document.body.classList.add("conta-open");
    render();
  }

  function closeModal() {
    stopTimer();
    modal.hidden = true;
    document.body.classList.remove("conta-open");
  }

  /* ---------- render ---------- */
  function render() {
    clear(body);
    if (state.mode === "recharge") renderRecharge();
    else if (state.mode === "pix") renderPix();
    else renderHome();
  }

  function msgBox(text, kind) {
    if (!text) return null;
    return el("p", "conta-msg" + (kind ? " is-" + kind : ""), text);
  }

  function renderOffline() {
    body.appendChild(msgBox("Abra o site pelo endereço do servidor para entrar com o Discord e recarregar CASH.", ""));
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
        card.appendChild(stats);
      }

      const actions = el("div", "acc-actions");
      if (acc.exists !== false) {
        actions.appendChild(
          btnAction("Recarregar CASH", "", async () => {
            state.selected = acc.login;
            state.error = null;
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
    const back = btnAction("← Voltar", "ghost", () => {
      state.mode = "home";
      state.error = null;
      render();
    });
    head.appendChild(back);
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
    head.appendChild(
      btnAction("← Voltar", "ghost", () => {
        stopTimer();
        state.mode = "home";
        state.order = null;
        state.error = null;
        render();
        loadHomeData().then(() => {
          if (!modal.hidden && state.mode === "home") render();
        });
      })
    );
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
      foot.appendChild(
        btnAction("Voltar", "ghost", () => {
          stopTimer();
          state.mode = "home";
          state.order = null;
          render();
        })
      );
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
  btn.addEventListener("click", async () => {
    if (offline) {
      openModal("home");
      return;
    }
    if (state.user) {
      state.mode = "home";
      state.error = null;
      openModal();
      await loadHomeData();
      if (!modal.hidden && state.mode === "home") render();
    } else {
      window.location.href = API_BASE + "/auth/discord";
    }
  });

  if (closeBtn) closeBtn.addEventListener("click", closeModal);
  modal.addEventListener("click", (ev) => {
    if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute("data-conta-close")) closeModal();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !modal.hidden) closeModal();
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
        openModal("home");
        await loadHomeData();
        if (!modal.hidden && state.mode === "home") render();
      }
    }
  })();
})();
