/**
 * Reels 08 y 09: capturas nuevas de la interfaz de Marea (docs/assets/screenshots/v2/).
 *   promo/reels/index.html?v=08    → "Tu música vive en una pestaña"
 *   promo/reels/index.html?v=09    → "Interfaz nueva"
 * Se carga antes que reel.js y registra window.__V2_BUILDERS.
 * El idioma sale del nombre de la página: index.html → es, index.en.html → en, etc.
 */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const pathLang = location.pathname.match(/index\.([a-z]{2})\.html$/);
  const LANG = ["es", "en", "fr", "ru"].includes(pathLang?.[1]) ? pathLang[1] : "es";

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const easeOut = (p) => 1 - Math.pow(1 - clamp01(p), 3);
  const easeInOut = (p) => {
    p = clamp01(p);
    return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  };
  const smooth = (a, b, x) => {
    const p = clamp01((x - a) / (b - a));
    return p * p * (3 - 2 * p);
  };
  const spring = (p) => {
    p = clamp01(p);
    return 1 - Math.exp(-6.5 * p) * Math.cos(9.5 * p);
  };
  const pop = (p) => {
    p = clamp01(p);
    return 1 - Math.exp(-8 * p) * Math.cos(12 * p);
  };
  const hex = (h) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  const mixRGB = (a, b, p) => {
    const A = hex(a);
    const B = hex(b);
    return [
      Math.round(A[0] + (B[0] - A[0]) * p),
      Math.round(A[1] + (B[1] - A[1]) * p),
      Math.round(A[2] + (B[2] - A[2]) * p),
    ];
  };
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  const glowA = $("glow-a");
  const glowB = $("glow-b");
  const rays = $("rays");
  const cap = $("cap");
  const center = $("center");
  const splash = $("splash");
  const splashRing = $("splash-ring");
  const splashMark = $("splash-mark");
  const splashWord = $("splash-word");
  const flash = $("flash");

  const SHOTS = "/docs/assets/screenshots/";
  const V2 = SHOTS + "v2/";
  const MARK = "/public/marea-mark.png";

  function el(tag, cls, html) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html != null) d.innerHTML = html;
    return d;
  }

  // ---------- estilos propios de los reels 08 y 09 ----------
  const style = document.createElement("style");
  style.textContent = `
    .browser { position:absolute; left:80px; top:590px; width:920px; height:631px; z-index:21; border-radius:24px; overflow:hidden; background:#0b0d0b; border:1px solid rgba(255,255,255,.14); box-shadow:0 46px 100px rgba(0,0,0,.66); will-change:transform,opacity; }
    .browser .bar { position:relative; height:56px; display:flex; align-items:center; gap:10px; padding:0 22px; background:#141714; border-bottom:1px solid rgba(255,255,255,.08); }
    .browser .tl { width:13px; height:13px; border-radius:50%; flex:none; }
    .browser .url { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); display:flex; align-items:center; gap:10px; height:34px; min-width:440px; justify-content:center; padding:0 18px; border-radius:9px; background:rgba(255,255,255,.065); color:rgba(255,255,255,.8); font-size:21px; font-weight:500; letter-spacing:-.01em; white-space:nowrap; }
    .browser .url svg { width:17px; height:17px; flex:none; opacity:.7; }
    .browser .caret { display:inline-block; width:2px; height:23px; margin-left:2px; background:#e4f77e; }
    .browser .page { position:relative; height:575px; overflow:hidden; background:#080a07; }
    .browser .page .shot { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:center; will-change:transform,opacity; }
    .page-load { position:absolute; inset:0; z-index:2; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:18px; background: radial-gradient(ellipse at 50% 38%, #141c0e 0%, #080a07 62%); }
    .page-load .plmark { width:118px; height:118px; display:block; object-fit:contain; filter: drop-shadow(0 0 30px rgba(228,247,126,.4)); }
    .page-load .word { font-family:"Inter Tight Var", Inter, sans-serif; font-size:58px; font-weight:800; letter-spacing:-.045em; color:#e4f77e; line-height:1; }
    .loadbar { width:280px; height:5px; border-radius:99px; background:rgba(255,255,255,.1); overflow:hidden; margin-top:4px; }
    .loadbar i { display:block; height:100%; width:0; border-radius:99px; background:#e4f77e; }
    .v2cursor { position:absolute; left:0; top:0; z-index:35; width:48px; height:56px; pointer-events:none; opacity:0; will-change:transform,opacity; filter: drop-shadow(0 4px 10px rgba(0,0,0,.5)); }
    .v2cursor svg { width:100%; height:100%; display:block; }
    .v2ripple { position:absolute; left:0; top:0; z-index:34; width:92px; height:92px; border-radius:50%; border:3px solid #e4f77e; opacity:0; pointer-events:none; will-change:transform,opacity; box-shadow: 0 0 28px rgba(228,247,126,.5); }
    .ba-wrap { position:absolute; z-index:22; width:420px; height:909px; opacity:0; will-change:transform,opacity; }
    .ba-frame { position:absolute; inset:0; border-radius:38px; overflow:hidden; background:#080a07; border:1px solid rgba(255,255,255,.14); box-shadow: 0 40px 90px rgba(0,0,0,.62); }
    .ba-frame img { width:100%; height:100%; object-fit:cover; object-position:top center; display:block; }
    .ba-frame.old img { filter: saturate(.72) brightness(.72); }
    .ba-frame.new { border-color: rgba(228,247,126,.35); box-shadow: 0 40px 90px rgba(0,0,0,.62), 0 0 60px rgba(228,247,126,.14); }
    .ba-tag { position:absolute; left:50%; top:-64px; transform:translateX(-50%); display:inline-flex; align-items:center; height:46px; padding:0 26px; border-radius:999px; font-size:26px; font-weight:700; letter-spacing:-.01em; white-space:nowrap; z-index:2; }
    .ba-tag.old { background:rgba(255,255,255,.1); color:rgba(255,255,255,.72); border:1px solid rgba(255,255,255,.14); }
    .ba-tag.new { background:#e4f77e; color:#111308; box-shadow:0 10px 30px rgba(0,0,0,.4); }
  `;
  document.head.appendChild(style);

  // ---------- textos por idioma ----------
  const T = {
    es: {
      endSub: "En el navegador o instálala como app",
      endPill: "Gratis · Sin anuncios · Sin suscripción",
      r08: {
        hook1: "No instales nada.",
        hook2: "Abre esta *web*.",
        home: "Tu música, en el *navegador*.",
        homeChip1: "Mixes",
        homeChip2: "Sin instalar",
        search: "Busca cualquier *canción*.",
        searchChip1: "55 resultados",
        searchChip2: "Artistas",
        lyrics: "Letra sincronizada, *palabra a palabra*.",
        lyricsChip1: "Sincronizada",
        lyricsChip2: "Traducir",
        player: "Dale *play* donde estés.",
        playerChip1: "Mini reproductor",
        playerChip2: "Pantalla completa",
        loadWord: "Cargando…",
      },
      r09: {
        hook: "Marea tiene *interfaz nueva*.",
        before: "Antes",
        after: "Ahora",
        home: "Más limpia. Más *suave*.",
        homeChip1: "Mi Wave",
        homeChip2: "Mixes",
        library: "Tu biblioteca, *ordenada*.",
        libChip1: "Listas",
        libChip2: "Favoritos",
        lyrics: "Letras *palabra a palabra*.",
        lyricsChip1: "Sincronizada",
        lyricsChip2: "Traducir",
        player: "Y el reproductor, *más cerca*.",
        playerChip1: "Mini reproductor",
        playerChip2: "Pantalla completa",
      },
    },
    en: {
      endSub: "In the browser or install as an app",
      endPill: "Free · No ads · No subscription",
      r08: {
        hook1: "Don't install anything.",
        hook2: "Open this *site*.",
        home: "Your music, in the *browser*.",
        homeChip1: "Mixes",
        homeChip2: "No install",
        search: "Search any *song*.",
        searchChip1: "55 results",
        searchChip2: "Artists",
        lyrics: "Synced lyrics, *word for word*.",
        lyricsChip1: "Synced",
        lyricsChip2: "Translate",
        player: "Hit *play* anywhere.",
        playerChip1: "Mini player",
        playerChip2: "Fullscreen",
        loadWord: "Loading…",
      },
      r09: {
        hook: "Marea has a *new look*.",
        before: "Before",
        after: "Now",
        home: "Cleaner. *Smoother*.",
        homeChip1: "My Wave",
        homeChip2: "Mixes",
        library: "Your library, *tidy*.",
        libChip1: "Playlists",
        libChip2: "Favorites",
        lyrics: "Lyrics *word for word*.",
        lyricsChip1: "Synced",
        lyricsChip2: "Translate",
        player: "And the player, *closer*.",
        playerChip1: "Mini player",
        playerChip2: "Fullscreen",
      },
    },
    fr: {
      endSub: "Dans le navigateur ou installe comme app",
      endPill: "Gratuit · Sans pub · Sans abonnement",
      r08: {
        hook1: "N'installe rien.",
        hook2: "Ouvre ce *site*.",
        home: "Ta musique, dans le *navigateur*.",
        homeChip1: "Mixes",
        homeChip2: "Sans installer",
        search: "Cherche n'importe quelle *chanson*.",
        searchChip1: "55 résultats",
        searchChip2: "Artistes",
        lyrics: "Paroles synchronisées, *mot à mot*.",
        lyricsChip1: "Synchronisées",
        lyricsChip2: "Traduire",
        player: "Appuie sur *play* où que tu sois.",
        playerChip1: "Mini lecteur",
        playerChip2: "Plein écran",
        loadWord: "Chargement…",
      },
      r09: {
        hook: "Marea a une *nouvelle interface*.",
        before: "Avant",
        after: "Maintenant",
        home: "Plus propre. Plus *douce*.",
        homeChip1: "My Wave",
        homeChip2: "Mixes",
        library: "Ta bibliothèque, *rangée*.",
        libChip1: "Listes",
        libChip2: "Favoris",
        lyrics: "Paroles *mot à mot*.",
        lyricsChip1: "Synchronisées",
        lyricsChip2: "Traduire",
        player: "Et le lecteur, *plus proche*.",
        playerChip1: "Mini lecteur",
        playerChip2: "Plein écran",
      },
    },
    ru: {
      endSub: "В браузере или установи как приложение",
      endPill: "Бесплатно · Без рекламы · Без подписки",
      r08: {
        hook1: "Ничего не устанавливай.",
        hook2: "Открой этот *сайт*.",
        home: "Твоя музыка — в *браузере*.",
        homeChip1: "Миксы",
        homeChip2: "Без установки",
        search: "Ищи любую *песню*.",
        searchChip1: "55 результатов",
        searchChip2: "Артисты",
        lyrics: "Тексты синхронно, *слово в слово*.",
        lyricsChip1: "Синхронно",
        lyricsChip2: "Перевод",
        player: "Нажми *play* где угодно.",
        playerChip1: "Мини-плеер",
        playerChip2: "Во весь экран",
        loadWord: "Загрузка…",
      },
      r09: {
        hook: "У Marea *новый интерфейс*.",
        before: "Было",
        after: "Стало",
        home: "Чище. *Мягче*.",
        homeChip1: "My Wave",
        homeChip2: "Миксы",
        library: "Библиотека — *по порядку*.",
        libChip1: "Плейлисты",
        libChip2: "Избранное",
        lyrics: "Тексты *слово в слово*.",
        lyricsChip1: "Синхронно",
        lyricsChip2: "Перевод",
        player: "И плеер — *ближе*.",
        playerChip1: "Мини-плеер",
        playerChip2: "Во весь экран",
      },
    },
  };
  const TX = T[LANG] || T.es;

  // ---------- fondo ----------
  function updateBg(t, palette) {
    let idx = 0;
    for (let i = 0; i < palette.length; i++) if (t >= palette[i].t) idx = i;
    const cur = palette[idx];
    const prev = idx > 0 ? palette[idx - 1] : cur;
    const p = idx > 0 ? easeOut(clamp01((t - cur.t) / 520)) : 1;
    const ca = mixRGB(prev.a, cur.a, p);
    const cb = mixRGB(prev.b, cur.b, p);
    glowA.style.background = `radial-gradient(closest-side, ${rgba(ca, 0.56)} 0%, ${rgba(ca, 0.26)} 36%, ${rgba(ca, 0)} 72%)`;
    glowB.style.background = `radial-gradient(closest-side, ${rgba(cb, 0.5)} 0%, ${rgba(cb, 0.22)} 36%, ${rgba(cb, 0)} 72%)`;
    glowA.style.transform = `translate(${Math.sin(t / 2300) * 58}px, ${Math.cos(t / 2700) * 44}px) scale(${1 + 0.05 * Math.sin(t / 1500)})`;
    glowB.style.transform = `translate(${Math.sin(t / 2700 + 2) * 58}px, ${Math.cos(t / 2400 + 1) * 44}px) scale(${1 + 0.06 * Math.cos(t / 1700)})`;
  }

  // ---------- subtítulo palabra a palabra ----------
  let capText = null;
  let capParts = [];
  function setCap(text, local, opts = {}) {
    if (!text) {
      cap.style.display = "none";
      capText = null;
      capParts = [];
      return;
    }
    cap.style.display = "block";
    if (capText !== text) {
      capText = text;
      capParts = [];
      cap.innerHTML = "";
      const plain = text.replace(/[*_]/g, "");
      const size = opts.size || (plain.length > 26 ? 66 : plain.length > 17 ? 76 : 84);
      cap.style.fontSize = size + "px";
      let order = 0;
      let acc = false;
      const addWord = (word, cls) => {
        const s = el("span", "w" + (cls ? " " + cls : ""));
        s.textContent = word;
        cap.appendChild(s);
        capParts.push({ el: s, order: order++ });
        cap.appendChild(document.createTextNode(" "));
      };
      for (const rawTok of text.split(" ")) {
        if (!rawTok) continue;
        let w = rawTok;
        if (w.startsWith("*")) {
          acc = true;
          w = w.slice(1);
        }
        let endsAcc = false;
        const star = w.indexOf("*");
        if (star >= 0) {
          w = w.slice(0, star) + w.slice(star + 1);
          endsAcc = true;
        }
        addWord(w, acc || endsAcc ? "acc" : "");
        if (endsAcc) acc = false;
      }
    }
    const step = opts.step ?? 36;
    const rise = opts.rise ?? 24;
    for (const { el: s, order } of capParts) {
      const t0 = order * step;
      const u = local - t0;
      const sp = pop(u / 420);
      s.style.opacity = String(smooth(0, 100, u));
      s.style.transform = `translateY(${(1 - sp) * rise}px) scale(${0.88 + 0.12 * sp})`;
    }
  }

  // ---------- chips ----------
  const chipEls = [];
  function makeChip() {
    const c = el("div", "chip", "<i></i><span></span>");
    center.appendChild(c);
    chipEls.push(c);
    return c;
  }
  function hideChips() {
    chipEls.forEach((c) => (c.style.opacity = "0"));
  }
  function driveChips(local, defs, t) {
    chipEls.forEach((c, i) => {
      const d = defs[i];
      if (!d) {
        c.style.opacity = "0";
        return;
      }
      const span = c.querySelector("span");
      if (c._txt !== d.t) {
        span.textContent = d.t;
        c._txt = d.t;
      }
      const st = d.st ?? 140 + i * 140;
      const sp = spring(clamp01((local - st) / 360));
      const op = smooth(0, 120, local - st);
      const side = d.x < 540 ? -1 : 1;
      c.style.left = d.x + "px";
      c.style.top = d.y + "px";
      c.style.opacity = String(op);
      c.style.transform = `translate(-50%, -50%) translate(${(1 - sp) * 30 * side}px, ${Math.sin(t / 720 + i * 1.7) * 5}px) scale(${0.88 + 0.12 * sp})`;
    });
  }

  // ---------- bienvenida con logo ----------
  function driveSplash(local, dur) {
    const sp = spring(clamp01(local / 720));
    const breathe = 1 + 0.012 * Math.sin(local / 300);
    const exit = smooth(dur - 130, dur, local);
    splashMark.style.opacity = String(smooth(0, 130, local));
    splashMark.style.transform = `scale(${(0.52 + 0.48 * sp + 0.1 * exit) * breathe}) rotate(${(1 - sp) * -10}deg)`;
    const wp = easeOut(clamp01((local - 180) / 420));
    splashWord.style.opacity = String(wp);
    splashWord.style.transform = `translateY(${(1 - wp) * 26}px)`;
    const rp = easeOut(clamp01(local / 850));
    splashRing.style.opacity = String((1 - rp) * 0.6);
    splashRing.style.transform = `scale(${0.62 + 1.3 * rp})`;
    rays.style.opacity = String(0.5 * smooth(0, 200, local) * (1 - exit));
    rays.style.transform = `rotate(${local * 0.02}deg) scale(1)`;
    flash.style.opacity = String(1 - smooth(0, 190, local));
  }

  // ---------- cierre ----------
  function makeEnd() {
    const root = el("div", "end");
    root.innerHTML =
      `<div class="end-item" id="e-mark"><img src="${MARK}" alt="" /></div>` +
      `<div class="end-item" id="e-brand">Marea</div>` +
      `<div class="end-item" id="e-url"><span>marea.flufyy.workers.dev</span></div>` +
      `<div class="end-item" id="e-sub">${TX.endSub}</div>` +
      `<div class="end-item" id="e-pill"><span>${TX.endPill}</span></div>`;
    center.appendChild(root);
    return {
      root,
      items: {
        mark: root.querySelector("#e-mark"),
        brand: root.querySelector("#e-brand"),
        url: root.querySelector("#e-url"),
        sub: root.querySelector("#e-sub"),
        pill: root.querySelector("#e-pill"),
      },
    };
  }
  function driveEnd(end, local) {
    const timings = {
      mark: [0, 320],
      brand: [70, 420],
      url: [160, 540],
      sub: [290, 680],
      pill: [420, 830],
    };
    for (const key in timings) {
      const node = end.items[key];
      const [st, en] = timings[key];
      const p = easeOut(clamp01((local - st) / (en - st)));
      node.style.opacity = String(p);
      node.style.transform = `translateY(${(1 - p) * 30}px)`;
    }
    const sp = spring(clamp01(local / 700));
    end.items.mark.style.transform = `translateY(${(1 - sp) * 18}px) scale(${0.72 + 0.28 * sp})`;
    const breathe = 1 + 0.018 * Math.sin(local / 320);
    end.items.mark.firstElementChild.style.transform = `scale(${breathe})`;
    rays.style.opacity = String(0.3 * smooth(0, 500, local));
    rays.style.transform = `rotate(${local * 0.01}deg) scale(1)`;
    flash.style.opacity = "0";
  }

  // Escena de app: teléfono o tarjeta con zoom lento, rótulo y chips.
  function beat(t, local, dur, node, img, src, origin, caption, chips, opts = {}) {
    const prog = clamp01(local / dur);
    const sp = spring(clamp01(local / (opts.springMs || 440)));
    node.style.opacity = String(smooth(0, 110, local));
    node.style.transform = `translateY(${(1 - sp) * 66 - 9 * easeInOut(prog)}px) scale(${0.95 + 0.05 * sp})`;
    if (img && src && img.getAttribute("src") !== src) img.src = src;
    if (img) {
      img.style.transformOrigin = origin;
      img.style.transform = `scale(${(opts.base || 1) + (opts.zoom || 0.055) * easeInOut(prog)})`;
    }
    setCap(caption, local, opts.cap || { step: 30 });
    driveChips(local, chips, t);
  }

  // ============================================================
  // 08 · "Tu música vive en una pestaña"
  // ============================================================
  function build08() {
    const K = TX.r08;
    const palette08 = [
      { t: 0, a: "#38bdf8", b: "#84cc16" },
      { t: 1450, a: "#e4f77e", b: "#5f7a33" },
      { t: 4300, a: "#a3e635", b: "#3f6212" },
      { t: 5200, a: "#38bdf8", b: "#6b8f3a" },
      { t: 6800, a: "#a78bfa", b: "#3f3f8f" },
      { t: 8400, a: "#fbbf24", b: "#92400e" },
      { t: 9700, a: "#e4f77e", b: "#5f7a33" },
    ];
    const TL = {
      load: 1450,
      splash: 4300,
      search: 5200,
      lyrics: 6800,
      player: 8400,
      end: 9700,
      duration: 11400,
    };

    // ventana de navegador para el gancho y el inicio
    const browser = el("div", "browser");
    browser.innerHTML =
      `<div class="bar">` +
      `<span class="tl" style="background:#ff5f57"></span>` +
      `<span class="tl" style="background:#febc2e"></span>` +
      `<span class="tl" style="background:#28c840"></span>` +
      `<span class="url">` +
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>` +
      `<span class="utext"></span><i class="caret"></i>` +
      `</span>` +
      `</div>` +
      `<div class="page">` +
      `<div class="page-load">` +
      `<img class="plmark" src="${MARK}" alt="" />` +
      `<div class="word">Marea</div>` +
      `<div class="loadbar"><i></i></div>` +
      `</div>` +
      `<img class="shot" alt="" />` +
      `</div>`;
    center.appendChild(browser);
    const utext = browser.querySelector(".utext");
    const caret = browser.querySelector(".caret");
    const pageLoad = browser.querySelector(".page-load");
    const loadFill = browser.querySelector(".loadbar i");
    const loadWord = browser.querySelector(".page-load .word");
    loadWord.textContent = "Marea";
    const shotImg = browser.querySelector(".shot");
    shotImg.src = V2 + "home-desktop-" + LANG + ".png";

    const cursor = el(
      "div",
      "v2cursor",
      `<svg viewBox="0 0 24 28"><path d="M4 2l16 11-7 1.6L17 23l-3.4 1.6-4-8.4L4 21V2z" fill="#ffffff" stroke="#0a0c0a" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    );
    center.appendChild(cursor);
    const ripple = el("div", "v2ripple");
    center.appendChild(ripple);

    const phone = el("div", "phone", '<img alt="" />');
    const pimg = phone.querySelector("img");
    center.appendChild(phone);
    const card = el("div", "card", '<img alt="" />');
    const cimg = card.querySelector("img");
    cimg.src = V2 + "lyrics-desktop-" + LANG + ".png";
    center.appendChild(card);
    makeChip();
    makeChip();
    const end = makeEnd();

    function frame(t) {
      updateBg(t, palette08);
      const scene =
        t < TL.splash
          ? "browser"
          : t < TL.search
            ? "splash"
            : t < TL.lyrics
              ? "search"
              : t < TL.player
                ? "lyrics"
                : t < TL.end
                  ? "player"
                  : "end";
      const show = (n, on) => (n.style.display = on ? "block" : "none");
      show(browser, scene === "browser");
      show(cursor, scene === "browser");
      show(ripple, scene === "browser");
      show(splash, scene === "splash");
      show(phone, scene === "search" || scene === "player");
      show(card, scene === "lyrics");
      show(end.root, scene === "end");
      if (!["browser", "search", "lyrics", "player"].includes(scene)) hideChips();

      if (scene === "browser") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        const sp = spring(clamp01(t / 560));
        browser.style.opacity = String(smooth(0, 130, t));
        browser.style.transform = `translateY(${(1 - sp) * 70}px) scale(${0.92 + 0.08 * sp})`;

        const url = "marea.flufyy.workers.dev";
        const n = Math.floor(clamp01((t - 160) / 820) * url.length + 0.0001);
        utext.textContent = url.slice(0, Math.min(url.length, n));
        caret.style.opacity = t < TL.load ? String(Math.floor(t / 340) % 2 ? 0.3 : 1) : "0";

        const loaded = t >= TL.load;
        loadFill.style.width = 10 + 90 * easeOut(clamp01(t / 1350)) + "%";
        pageLoad.style.opacity = String(loaded ? 1 - smooth(0, 240, t - TL.load) : 1);
        shotImg.style.opacity = String(loaded ? smooth(0, 300, t - TL.load) : 0);
        const z = clamp01((t - TL.load) / (TL.splash - TL.load));
        shotImg.style.transformOrigin = "32% 22%";
        shotImg.style.transform = `scale(${
          loaded ? 1.06 - 0.06 * smooth(0, 420, t - TL.load) + 0.05 * easeInOut(z) : 1
        })`;

        const cp = easeInOut(clamp01((t - 620) / 640));
        const cx = 420 + (194 - 420) * cp;
        const cy = 1010 + (749 - 1010) * cp;
        const clickT = t - 1280;
        const press = clickT > 0 && clickT < 200 ? Math.sin((clickT / 200) * Math.PI) : 0;
        cursor.style.opacity = String(smooth(0, 120, t - 560) * (1 - smooth(0, 160, t - 1620)));
        cursor.style.transform = `translate(${cx}px, ${cy}px) scale(${1 - 0.16 * press})`;
        const rp = clamp01((t - 1290) / 420);
        ripple.style.opacity = String(t >= 1290 && t < 1740 ? (1 - rp) * 0.9 : 0);
        ripple.style.transform = `translate(${194 - 46}px, ${749 - 46}px) scale(${0.3 + 1.1 * easeOut(rp)})`;

        if (t < 800) setCap(K.hook1, t, { step: 34, size: 82 });
        else if (t < TL.load) setCap(K.hook2, t - 800, { step: 46, size: 88 });
        else setCap(K.home, t - TL.load, { step: 32, size: 72 });
        driveChips(
          t - TL.load,
          [
            { x: 168, y: 560, t: K.homeChip1 },
            { x: 908, y: 1270, t: K.homeChip2 },
          ],
          t,
        );
      } else if (scene === "splash") {
        driveSplash(t - TL.splash, TL.search - TL.splash);
        setCap("");
      } else if (scene === "search") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.search,
          TL.lyrics - TL.search,
          phone,
          pimg,
          V2 + "search-" + LANG + ".png",
          "50% 22%",
          K.search,
          [
            { x: 150, y: 594, t: K.searchChip1 },
            { x: 930, y: 1290, t: K.searchChip2 },
          ],
          { cap: { step: 26, size: 70 } },
        );
      } else if (scene === "lyrics") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.lyrics,
          TL.player - TL.lyrics,
          card,
          cimg,
          null,
          "72% 44%",
          K.lyrics,
          [
            { x: 218, y: 1384, t: K.lyricsChip1 },
            { x: 886, y: 576, t: K.lyricsChip2 },
          ],
          { base: 1.015, zoom: 0.085, cap: { step: 30 } },
        );
      } else if (scene === "player") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.player,
          TL.end - TL.player,
          phone,
          pimg,
          V2 + "player-" + LANG + ".png",
          "50% 42%",
          K.player,
          [
            { x: 150, y: 594, t: K.playerChip1 },
            { x: 930, y: 1290, t: K.playerChip2 },
          ],
          { springMs: 460, cap: { step: 28, size: 80 } },
        );
      } else {
        setCap("");
        driveEnd(end, t - TL.end);
      }
      return true;
    }

    return { duration: TL.duration, palette: palette08, frame };
  }

  // ============================================================
  // 09 · "Interfaz nueva" (antes y después)
  // ============================================================
  function build09() {
    const K = TX.r09;
    const palette09 = [
      { t: 0, a: "#e4f77e", b: "#5f7a33" },
      { t: 2100, a: "#a3e635", b: "#3f6212" },
      { t: 3700, a: "#fb7185", b: "#7f1d1d" },
      { t: 5300, a: "#a78bfa", b: "#4c1d95" },
      { t: 6900, a: "#fbbf24", b: "#92400e" },
      { t: 8500, a: "#e4f77e", b: "#5f7a33" },
    ];
    const TL = {
      home: 2100,
      library: 3700,
      lyrics: 5300,
      player: 6900,
      end: 8500,
      duration: 10200,
    };

    // gancho: antes y después
    const hookWrap = el("div", "layer");
    const baOld = el(
      "div",
      "ba-wrap",
      `<span class="ba-tag old"></span><div class="ba-frame old"><img alt="" /></div>`,
    );
    const baNew = el(
      "div",
      "ba-wrap",
      `<span class="ba-tag new"></span><div class="ba-frame new"><img alt="" /></div>`,
    );
    baOld.querySelector(".ba-tag").textContent = K.before;
    baNew.querySelector(".ba-tag").textContent = K.after;
    baOld.querySelector("img").src = SHOTS + "home.png";
    baNew.querySelector("img").src = V2 + "home-" + LANG + ".png";
    baOld.style.left = "90px";
    baOld.style.top = "620px";
    baNew.style.left = "570px";
    baNew.style.top = "620px";
    hookWrap.appendChild(baOld);
    hookWrap.appendChild(baNew);
    center.appendChild(hookWrap);

    const phone = el("div", "phone", '<img alt="" />');
    const pimg = phone.querySelector("img");
    center.appendChild(phone);
    const card = el("div", "card", '<img alt="" />');
    const cimg = card.querySelector("img");
    cimg.src = V2 + "lyrics-desktop-" + LANG + ".png";
    center.appendChild(card);
    makeChip();
    makeChip();
    const end = makeEnd();

    function frame(t) {
      updateBg(t, palette09);
      const scene =
        t < TL.home
          ? "hook"
          : t < TL.library
            ? "home"
            : t < TL.lyrics
              ? "library"
              : t < TL.player
                ? "lyrics"
                : t < TL.end
                  ? "player"
                  : "end";
      const show = (n, on) => (n.style.display = on ? "block" : "none");
      show(hookWrap, scene === "hook");
      show(phone, scene === "home" || scene === "library" || scene === "player");
      show(card, scene === "lyrics");
      show(end.root, scene === "end");
      if (!["hook", "home", "library", "lyrics", "player"].includes(scene)) hideChips();

      if (scene === "hook") {
        flash.style.opacity = "0";
        rays.style.opacity = String(0.16 * smooth(0, 300, t));
        rays.style.transform = `rotate(${t * 0.012}deg) scale(1)`;
        setCap(K.hook, t, { step: 42, size: 74 });
        const leave = easeInOut(clamp01((t - 1250) / 500));
        const spO = spring(clamp01(t / 620));
        baOld.style.opacity = String(smooth(0, 140, t) * (1 - smooth(1250, 1750, t)));
        baOld.style.transform = `translate(${-(1 - spO) * 90 - leave * 170}px, ${(1 - spO) * 40}px) rotate(${-3 - 4 * leave}deg) scale(${0.92 + 0.08 * spO})`;
        const spN = spring(clamp01((t - 300) / 620));
        baNew.style.opacity = String(smooth(300, 540, t));
        baNew.style.transform = `translate(${(1 - spN) * 110 - leave * 30}px, ${(1 - spN) * 50}px) rotate(${2.5 - 2.5 * leave}deg) scale(${(0.92 + 0.08 * spN) * (1 + 0.1 * leave)})`;
        hideChips();
      } else if (scene === "home") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.home,
          TL.library - TL.home,
          phone,
          pimg,
          V2 + "home-" + LANG + ".png",
          "50% 30%",
          K.home,
          [
            { x: 150, y: 594, t: K.homeChip1 },
            { x: 930, y: 1290, t: K.homeChip2 },
          ],
          { cap: { step: 34, size: 78 } },
        );
      } else if (scene === "library") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.library,
          TL.lyrics - TL.library,
          phone,
          pimg,
          V2 + "library-" + LANG + ".png",
          "50% 20%",
          K.library,
          [
            { x: 150, y: 594, t: K.libChip1 },
            { x: 930, y: 1290, t: K.libChip2 },
          ],
          { cap: { step: 34, size: 76 } },
        );
      } else if (scene === "lyrics") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.lyrics,
          TL.player - TL.lyrics,
          card,
          cimg,
          null,
          "72% 44%",
          K.lyrics,
          [
            { x: 218, y: 1384, t: K.lyricsChip1 },
            { x: 886, y: 576, t: K.lyricsChip2 },
          ],
          { base: 1.015, zoom: 0.085, cap: { step: 34 } },
        );
      } else if (scene === "player") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.player,
          TL.end - TL.player,
          phone,
          pimg,
          V2 + "player-" + LANG + ".png",
          "50% 42%",
          K.player,
          [
            { x: 150, y: 594, t: K.playerChip1 },
            { x: 930, y: 1290, t: K.playerChip2 },
          ],
          { springMs: 460, cap: { step: 30, size: 78 } },
        );
      } else {
        setCap("");
        driveEnd(end, t - TL.end);
      }
      return true;
    }

    return { duration: TL.duration, palette: palette09, frame };
  }

  window.__V2_BUILDERS = { "08": build08, "09": build09 };
})();
