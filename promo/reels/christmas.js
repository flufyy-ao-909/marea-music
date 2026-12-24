/**
 * Reels 10 y 11: Navidad.
 *   promo/reels/index.html?v=10    → "Esta Navidad tu música es gratis"
 *   promo/reels/index.html?v=11    → "Un regalo de Navidad"
 * Se carga antes que reel.js y registra window.__V2_BUILDERS.
 * El idioma sale del nombre de la página: index.html → es, index.en.html → en, etc.
 */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const pathLang = location.pathname.match(/index\.([a-z]{2})\.html$/);
  const LANG = ["es", "en", "fr", "ru"].includes(pathLang?.[1]) ? pathLang[1] : "es";
  const VIDEO = new URLSearchParams(location.search).get("v") || "05";
  const XMAS = ["10", "11"].includes(VIDEO);
  const stage = $("stage");
  if (XMAS) stage.classList.add("xmas");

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
  const flash = $("flash");

  const V2 = "/docs/assets/screenshots/v2/";
  const MARK = "/public/marea-mark.png";

  function el(tag, cls, html) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html != null) d.innerHTML = html;
    return d;
  }

  const STAR_SVG = `<svg viewBox="0 0 24 24"><path d="M12 0 L14.6 9.4 L24 12 L14.6 14.6 L12 24 L9.4 14.6 L0 12 L9.4 9.4 Z" fill="currentColor"/></svg>`;
  const HAT_SVG = `<svg viewBox="0 0 140 112">
    <circle cx="116" cy="24" r="16" fill="#fffaf2"/>
    <path d="M116 38 C104 33 100 22 104 12" stroke="#e6d2bd" stroke-width="4" fill="none" opacity=".75"/>
    <path d="M26 82 C38 46 68 18 108 22 C100 38 92 56 90 86 Z" fill="#d62828"/>
    <path d="M62 44 C72 36 86 28 102 24 C94 40 88 58 86 84 L66 82 C68 68 68 54 62 44 Z" fill="#9f1414" opacity=".5"/>
    <path d="M38 70 C46 48 64 31 86 25" stroke="#ff8a8a" stroke-width="5" stroke-linecap="round" fill="none" opacity=".55"/>
    <rect x="6" y="60" width="102" height="34" rx="17" transform="rotate(8 57 77)" fill="#fffaf2" stroke="#e6d2bd" stroke-width="2"/>
    <path d="M18 86 C40 94 78 94 102 88" stroke="#e3ceb8" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/>
  </svg>`;

  const GIFT_SVG = `<svg viewBox="0 0 420 430">
    <defs>
      <linearGradient id="xg-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f44444"/><stop offset="1" stop-color="#961010"/></linearGradient>
      <linearGradient id="xg-lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6b6b"/><stop offset="1" stop-color="#bf1b1b"/></linearGradient>
      <linearGradient id="xg-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".5" stop-color="#ffd166"/><stop offset="1" stop-color="#d99a1e"/></linearGradient>
    </defs>
    <ellipse cx="210" cy="404" rx="162" ry="18" fill="rgba(0,0,0,.38)"/>
    <rect x="86" y="214" width="248" height="180" rx="16" fill="url(#xg-red)"/>
    <rect x="86" y="214" width="248" height="28" rx="10" fill="rgba(0,0,0,.2)"/>
    <rect x="190" y="214" width="40" height="180" fill="url(#xg-gold)"/>
    <rect x="86" y="214" width="248" height="180" rx="16" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="2"/>
    <g class="xg-lid">
      <rect x="68" y="158" width="284" height="66" rx="16" fill="url(#xg-lid)"/>
      <rect x="190" y="158" width="40" height="66" fill="url(#xg-gold)"/>
      <path d="M204 152 C166 92 108 88 112 132 C115 162 168 162 204 152 Z" fill="none" stroke="url(#xg-gold)" stroke-width="20" stroke-linejoin="round"/>
      <path d="M216 152 C254 92 312 88 308 132 C305 162 252 162 216 152 Z" fill="none" stroke="url(#xg-gold)" stroke-width="20" stroke-linejoin="round"/>
      <path d="M204 152 C166 92 108 88 112 132" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="5" stroke-linecap="round"/>
      <path d="M216 152 C254 92 312 88 308 132" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="210" cy="160" rx="21" ry="19" fill="url(#xg-gold)"/>
    </g>
  </svg>`;

  // ---------- estilos propios de los reels 10 y 11 ----------
  const style = document.createElement("style");
  style.textContent = `
    .xmas #cap .acc { color:#ffd166; }
    .xmas .chip { background: rgba(20,12,10,.86); border-color: rgba(255,209,102,.3); }
    .xmas .chip i { background:#ffd166; box-shadow: 0 0 16px rgba(255,209,102,.9); }
    .xmas-snow { position:absolute; inset:0; z-index:19; pointer-events:none; overflow:hidden; }
    .xmas-snow i { position:absolute; left:0; top:0; border-radius:50%; display:block; }
    .xmas-lights { position:absolute; left:0; top:0; width:1080px; height:200px; z-index:38; pointer-events:none; }
    .xmas-lights svg { width:1080px; height:200px; display:block; overflow:visible; }
    .xmas-orn { position:absolute; top:0; width:114px; height:430px; z-index:18; transform-origin:50% 0; pointer-events:none; will-change:transform; }
    .xmas-orn .line { position:absolute; left:50%; top:0; width:2px; height:118px; margin-left:-1px; background:linear-gradient(#64748b,#fbbf24); opacity:.7; }
    .xmas-orn .loop { position:absolute; left:50%; top:108px; width:18px; height:16px; margin-left:-9px; border:3px solid #fbbf24; border-radius:50%; }
    .xmas-orn .cap { position:absolute; left:50%; top:120px; width:36px; height:22px; margin-left:-18px; border-radius:7px 7px 3px 3px; background:linear-gradient(90deg,#b45309,#fde68a,#b45309); z-index:2; }
    .xmas-orn .ball { position:absolute; left:50%; top:134px; width:112px; height:112px; margin-left:-56px; border-radius:50%; box-shadow: inset -12px -16px 28px rgba(0,0,0,.5), 0 12px 30px rgba(0,0,0,.45), 0 0 44px rgba(239,68,68,.35); }
    .xmas-orn.red .ball { background: radial-gradient(circle at 34% 28%, rgba(255,255,255,.85) 0 5%, rgba(255,255,255,0) 20%), radial-gradient(circle at 36% 32%, #ff8a8a 0%, #dc2626 44%, #7f1d1d 100%); }
    .xmas-orn.gold .ball { background: radial-gradient(circle at 34% 28%, rgba(255,255,255,.9) 0 5%, rgba(255,255,255,0) 20%), radial-gradient(circle at 36% 32%, #fff3c4 0%, #f5b93b 46%, #9a5b0a 100%); box-shadow: inset -12px -16px 28px rgba(0,0,0,.45), 0 12px 30px rgba(0,0,0,.45), 0 0 44px rgba(255,196,77,.4); }
    .xmas-orn .stripe { position:absolute; left:50%; top:134px; width:112px; height:112px; margin-left:-56px; border-radius:50%; background: linear-gradient(115deg, transparent 38%, rgba(255,255,255,.22) 45%, transparent 54%); }
    .xmas-star { position:absolute; display:block; color:#ffd166; pointer-events:none; will-change:transform,opacity; }
    .xmas-star svg { width:100%; height:100%; display:block; filter: drop-shadow(0 0 8px rgba(255,209,102,.85)); }
    .xmas-hat { position:absolute; pointer-events:none; z-index:3; will-change:transform; }
    .xmas-hat svg { width:100%; height:auto; display:block; filter: drop-shadow(0 8px 14px rgba(0,0,0,.35)); }

    .x10-hero, .x11-hero { position:absolute; inset:0; z-index:21; will-change:transform,opacity; }
    .x10-halo { position:absolute; left:540px; top:880px; width:700px; height:700px; margin:-350px 0 0 -350px; border-radius:50%; background: radial-gradient(circle, rgba(255,209,102,.4) 0%, rgba(239,68,68,.18) 38%, rgba(0,0,0,0) 68%); will-change:transform,opacity; }
    .x10-wrap { position:absolute; left:390px; top:706px; width:300px; height:300px; transform-origin:50% 55%; will-change:transform; }
    .x10-wrap img { width:300px; height:300px; display:block; filter: drop-shadow(0 0 36px rgba(255,209,102,.55)); }
    .x10-wrap .xmas-hat { left:53%; top:-32%; width:66%; transform:translateX(-50%) rotate(9deg); }
    .x10-word { position:absolute; left:0; right:0; top:1058px; text-align:center; font-family:"Inter Tight Var", Inter, sans-serif; font-size:112px; font-weight:800; letter-spacing:-.055em; line-height:1; color:#fff; text-shadow:0 4px 36px rgba(0,0,0,.5), 0 0 44px rgba(255,209,102,.25); will-change:transform,opacity; }
    .x10-stars, .x11-sparks { position:absolute; inset:0; pointer-events:none; }

    .x11-halo { position:absolute; left:540px; top:930px; width:780px; height:780px; margin:-390px 0 0 -390px; border-radius:50%; background: radial-gradient(circle, rgba(255,209,102,.42) 0%, rgba(220,38,38,.22) 42%, rgba(0,0,0,0) 70%); will-change:transform,opacity; }
    .x11-logo { position:absolute; left:425px; top:716px; width:230px; height:230px; opacity:0; will-change:transform,opacity; }
    .x11-logo img { width:230px; height:230px; display:block; filter: drop-shadow(0 0 30px rgba(255,209,102,.6)); }
    .x11-logo .xmas-hat { left:53%; top:-32%; width:66%; transform:translateX(-50%) rotate(9deg); }
    .x11-gift { position:absolute; left:300px; top:846px; width:480px; height:491px; transform-origin:50% 84%; will-change:transform; filter: drop-shadow(0 26px 40px rgba(0,0,0,.45)); }
    .x11-gift svg { width:100%; height:100%; display:block; overflow:visible; }

    .xend .end-item { z-index:2; }
    .xend-stars { position:absolute; inset:0; z-index:1; pointer-events:none; }
    .xend-msg { top:330px; font-family:"Instrument Serif", Georgia, serif; font-style:italic; font-weight:400; font-size:98px; line-height:1; letter-spacing:-.01em; color:#ffd166; text-shadow:0 4px 34px rgba(0,0,0,.55), 0 0 40px rgba(255,209,102,.28); }
    .xend #e-mark { top:520px; }
    .xend #e-mark .xmark { position:relative; display:inline-block; width:168px; height:168px; }
    .xend #e-mark img { width:168px; height:168px; display:block; filter: drop-shadow(0 0 34px rgba(255,209,102,.5)); will-change:transform; }
    .xend #e-mark .xmas-hat { left:53%; top:-34%; width:68%; transform:translateX(-50%) rotate(9deg); }
    .xend #e-brand { top:698px; font-size:112px; color:#ffd166; text-shadow:0 4px 30px rgba(0,0,0,.4); }
    .xend #e-url { top:852px; }
    .xend #e-url span { background: linear-gradient(180deg, #ffe7a6, #ffc94d); color:#3b0a0a; box-shadow: 0 22px 60px rgba(0,0,0,.45), 0 0 54px rgba(255,196,77,.32); }
    .xend #e-sub { top:990px; }
    .xend #e-pill { top:1072px; }
  `;
  document.head.appendChild(style);

  // ---------- textos por idioma ----------
  const T = {
    es: {
      r10: {
        hook1: "Esta Navidad…",
        hook2: "…tu música es *gratis*.",
        home: "Villancicos y clásicos *navideños*.",
        homeChip1: "Sin anuncios",
        homeChip2: "Sin instalar",
        lyrics: "Canta la letra *palabra a palabra*.",
        lyricsChip1: "Sincronizada",
        lyricsChip2: "Traducir",
        player: "Dale *play* en Nochebuena.",
        playerChip1: "En el navegador",
        playerChip2: "Pantalla completa",
        xmas: "Feliz Navidad",
        endSub: "En el navegador o instálala como app",
        endPill: "Gratis · Sin anuncios · Sin suscripción",
      },
      r11: {
        hook1: "Un regalo de *Navidad*.",
        hook2: "Música gratis *todo el año*.",
        home: "Sin *anuncios*.",
        homeChip1: "0 anuncios",
        homeChip2: "Sin instalar",
        lyrics: "Letras para *cantar* en familia.",
        lyricsChip1: "Sincronizada",
        lyricsChip2: "Traducir",
        player: "Sin *suscripción*.",
        playerChip1: "0 € al mes",
        playerChip2: "En el navegador",
        xmas: "Feliz Navidad",
        endSub: "Un regalo para todo el año",
        endPill: "Gratis · Sin anuncios · Sin suscripción",
      },
    },
    en: {
      r10: {
        hook1: "This Christmas…",
        hook2: "…your music is *free*.",
        home: "Carols and Christmas *classics*.",
        homeChip1: "No ads",
        homeChip2: "No install",
        lyrics: "Sing along *word for word*.",
        lyricsChip1: "Synced",
        lyricsChip2: "Translate",
        player: "Hit *play* on Christmas Eve.",
        playerChip1: "In the browser",
        playerChip2: "Fullscreen",
        xmas: "Merry Christmas",
        endSub: "In the browser or install as an app",
        endPill: "Free · No ads · No subscription",
      },
      r11: {
        hook1: "A *Christmas* gift.",
        hook2: "Free music *all year long*.",
        home: "No *ads*.",
        homeChip1: "0 ads",
        homeChip2: "No install",
        lyrics: "Lyrics to *sing* with family.",
        lyricsChip1: "Synced",
        lyricsChip2: "Translate",
        player: "No *subscription*.",
        playerChip1: "$0 a month",
        playerChip2: "In the browser",
        xmas: "Merry Christmas",
        endSub: "A gift for the whole year",
        endPill: "Free · No ads · No subscription",
      },
    },
    fr: {
      r10: {
        hook1: "Ce Noël…",
        hook2: "…ta musique est *gratuite*.",
        home: "Chants et classiques de *Noël*.",
        homeChip1: "Sans pub",
        homeChip2: "Sans installer",
        lyrics: "Chante les paroles *mot à mot*.",
        lyricsChip1: "Synchronisées",
        lyricsChip2: "Traduire",
        player: "Appuie sur *play* le soir de Noël.",
        playerChip1: "Dans le navigateur",
        playerChip2: "Plein écran",
        xmas: "Joyeux Noël",
        endSub: "Dans le navigateur ou installe comme app",
        endPill: "Gratuit · Sans pub · Sans abonnement",
      },
      r11: {
        hook1: "Un cadeau de *Noël*.",
        hook2: "De la musique gratuite *toute l'année*.",
        home: "Sans *pub*.",
        homeChip1: "0 pub",
        homeChip2: "Sans installer",
        lyrics: "Des paroles pour *chanter* en famille.",
        lyricsChip1: "Synchronisées",
        lyricsChip2: "Traduire",
        player: "Sans *abonnement*.",
        playerChip1: "0 € par mois",
        playerChip2: "Dans le navigateur",
        xmas: "Joyeux Noël",
        endSub: "Un cadeau pour toute l'année",
        endPill: "Gratuit · Sans pub · Sans abonnement",
      },
    },
    ru: {
      r10: {
        hook1: "В это Рождество…",
        hook2: "…музыка — *бесплатно*.",
        home: "Рождественские хиты и *классика*.",
        homeChip1: "Без рекламы",
        homeChip2: "Без установки",
        lyrics: "Пой *слово в слово*.",
        lyricsChip1: "Синхронно",
        lyricsChip2: "Перевод",
        player: "Нажми *play* в Сочельник.",
        playerChip1: "В браузере",
        playerChip2: "Во весь экран",
        xmas: "С Рождеством",
        endSub: "В браузере или установи как приложение",
        endPill: "Бесплатно · Без рекламы · Без подписки",
      },
      r11: {
        hook1: "Подарок на *Рождество*.",
        hook2: "Бесплатная музыка *весь год*.",
        home: "Без *рекламы*.",
        homeChip1: "0 рекламы",
        homeChip2: "Без установки",
        lyrics: "Тексты, чтобы *петь* всей семьёй.",
        lyricsChip1: "Синхронно",
        lyricsChip2: "Перевод",
        player: "Без *подписки*.",
        playerChip1: "0 ₽ в месяц",
        playerChip2: "В браузере",
        xmas: "С Рождеством",
        endSub: "Подарок на весь год",
        endPill: "Бесплатно · Без рекламы · Без подписки",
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
    glowA.style.background = `radial-gradient(closest-side, ${rgba(ca, 0.5)} 0%, ${rgba(ca, 0.22)} 36%, ${rgba(ca, 0)} 72%)`;
    glowB.style.background = `radial-gradient(closest-side, ${rgba(cb, 0.46)} 0%, ${rgba(cb, 0.2)} 36%, ${rgba(cb, 0)} 72%)`;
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

  // ---------- ambiente navideño: nieve, luces y adornos ----------
  function rnd(i) {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function makeEnvironment() {
    // nieve
    const snow = el("div", "xmas-snow");
    stage.appendChild(snow);
    const flakes = [];
    for (let i = 0; i < 64; i++) {
      const big = i % 11 === 0;
      const size = big ? 18 + rnd(i) * 10 : 4 + rnd(i + 7) * 8;
      const color = i % 13 === 0 ? "#bfe3ff" : i % 7 === 0 ? "#ffe6a3" : "#ffffff";
      const f = el("i");
      f.style.width = size + "px";
      f.style.height = size + "px";
      f.style.background = color;
      f.style.boxShadow = `0 0 ${size}px ${color}`;
      if (big) f.style.filter = "blur(2px)";
      snow.appendChild(f);
      flakes.push({
        node: f,
        size,
        big,
        x: rnd(i + 3) * 1160 - 40,
        speed: 62 + rnd(i + 31) * (big ? 70 : 150),
        sway: 16 + rnd(i + 53) * 44,
        phase: rnd(i + 71) * 6.283,
        freq: 0.45 + rnd(i + 91) * 0.7,
        op: (big ? 0.22 : 0.42) + rnd(i + 13) * (big ? 0.16 : 0.36),
        off: rnd(i + 101) * 2100,
      });
    }

    // luces
    const lights = el("div", "xmas-lights");
    const bez = (t, p0, p1, p2, p3) => {
      const u = 1 - t;
      return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    };
    const colors = [
      ["red", "#ff5a5a"],
      ["gold", "#ffd166"],
      ["green", "#4ade80"],
      ["ice", "#8ecbff"],
      ["warm", "#fff1c9"],
    ];
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const tt = 0.06 + (0.94 * i) / 10;
      pts.push([bez(tt, -40, 180, 360, 540), bez(tt, 14, 180, 165, 62)]);
    }
    for (let i = 9; i >= 0; i--) {
      pts.push([1080 - pts[i][0], pts[i][1]]);
    }
    let defs = "";
    for (const [name, c] of colors) {
      defs +=
        `<radialGradient id="xlg-${name}"><stop offset="0" stop-color="${c}" stop-opacity=".75"/><stop offset=".5" stop-color="${c}" stop-opacity=".24"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
    }
    let bulbs = "";
    pts.forEach(([x, y], i) => {
      const [name, c] = colors[i % colors.length];
      bulbs +=
        `<g class="xlb" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">` +
        `<circle class="xlg" cx="0" cy="22" r="44" fill="url(#xlg-${name})" opacity=".7"/>` +
        `<rect x="-6" y="-4" width="12" height="14" rx="3" fill="#1f2937"/>` +
        `<ellipse cx="0" cy="23" rx="10" ry="14" fill="${c}"/>` +
        `<ellipse cx="-3" cy="18" rx="3.2" ry="5" fill="rgba(255,255,255,.65)"/>` +
        `</g>`;
    });
    lights.innerHTML =
      `<svg viewBox="0 0 1080 200" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>` +
      `<path d="M -40 14 C 180 180 360 165 540 62 C 720 165 900 180 1120 14" fill="none" stroke="#16241b" stroke-width="5"/>` +
      `<path d="M -40 14 C 180 180 360 165 540 62 C 720 165 900 180 1120 14" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="1.5"/>` +
      bulbs +
      `</svg>`;
    stage.appendChild(lights);
    const bulbsEls = Array.from(lights.querySelectorAll(".xlb"));

    // adornos colgantes
    const orn = (kind, left, top, scale) => {
      const o = el(
        "div",
        "xmas-orn " + kind,
        `<i class="line"></i><i class="loop"></i><i class="cap"></i><i class="ball"></i><i class="stripe"></i>`,
      );
      o.style.left = left + "px";
      o.style.top = top + "px";
      if (scale !== 1) o.style.transformOrigin = "50% 0";
      stage.appendChild(o);
      return { node: o, scale };
    };
    const ornaments = [orn("red", 10, -4, 0.94), orn("gold", 956, -24, 1)];

    return (t) => {
      for (const f of flakes) {
        const y = ((f.off + (t * f.speed) / 1000) % 2140) - 100;
        const x = f.x + Math.sin((t / 1000) * f.freq + f.phase) * f.sway;
        f.node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${(t / 18 + f.phase * 40) % 360}deg)`;
        f.node.style.opacity = String(f.op * (0.78 + 0.22 * Math.sin(t / 700 + f.phase)));
      }
      bulbsEls.forEach((b, i) => {
        const k = 0.5 + 0.5 * Math.sin(t / 360 + i * 1.21);
        b.style.opacity = String(0.78 + 0.22 * k);
        b.querySelector(".xlg").style.opacity = String(0.32 + 0.5 * k);
      });
      ornaments.forEach((o, i) => {
        const sw = Math.sin(t / 1150 + i * 2.1) * 4.2;
        o.node.style.transform = `rotate(${sw.toFixed(2)}deg) scale(${o.scale})`;
      });
    };
  }

  // ---------- estrella decorativa ----------
  function makeStar(x, y, size, color) {
    const s = el("span", "xmas-star", STAR_SVG);
    s.style.left = x - size / 2 + "px";
    s.style.top = y - size / 2 + "px";
    s.style.width = size + "px";
    s.style.height = size + "px";
    if (color) s.style.color = color;
    return s;
  }

  // ---------- cierre navideño ----------
  function makeXmasEnd(K) {
    const root = el("div", "end xend");
    root.innerHTML =
      `<div class="end-item xend-msg"></div>` +
      `<div class="end-item" id="e-mark"><div class="xmark"><img src="${MARK}" alt="" /><div class="xmas-hat">${HAT_SVG}</div></div></div>` +
      `<div class="end-item" id="e-brand">Marea</div>` +
      `<div class="end-item" id="e-url"><span>marea.flufyy.workers.dev</span></div>` +
      `<div class="end-item" id="e-sub"></div>` +
      `<div class="end-item" id="e-pill"><span></span></div>` +
      `<div class="xend-stars"></div>`;
    root.querySelector(".xend-msg").textContent = K.xmas;
    root.querySelector("#e-sub").textContent = K.endSub;
    root.querySelector("#e-pill span").textContent = K.endPill;
    center.appendChild(root);
    const starsWrap = root.querySelector(".xend-stars");
    const sdefs = [
      [118, 372, 34, "#ffd166"],
      [918, 448, 40, "#ff8a8a"],
      [92, 764, 24, "#fff6da"],
      [982, 800, 30, "#ffd166"],
      [148, 1092, 26, "#ff8a8a"],
      [930, 1132, 34, "#ffd166"],
      [242, 312, 18, "#fff6da"],
      [848, 318, 22, "#ff8a8a"],
      [66, 520, 18, "#ffd166"],
      [1016, 612, 20, "#fff6da"],
    ];
    const stars = sdefs.map(([x, y, size, color], i) => {
      const s = makeStar(x, y, size, color);
      s.style.opacity = "0";
      starsWrap.appendChild(s);
      return { node: s, phase: i * 1.37, delay: i * 55 };
    });
    return {
      root,
      items: {
        msg: root.querySelector(".xend-msg"),
        mark: root.querySelector("#e-mark"),
        brand: root.querySelector("#e-brand"),
        url: root.querySelector("#e-url"),
        sub: root.querySelector("#e-sub"),
        pill: root.querySelector("#e-pill"),
      },
      stars,
    };
  }

  function driveXmasEnd(end, local) {
    const timings = {
      msg: [0, 380],
      mark: [90, 450],
      brand: [190, 560],
      url: [310, 680],
      sub: [430, 800],
      pill: [550, 940],
    };
    for (const key in timings) {
      const node = end.items[key];
      const [st, en] = timings[key];
      const p = easeOut(clamp01((local - st) / (en - st)));
      node.style.opacity = String(p);
      node.style.transform = `translateY(${(1 - p) * 30}px)`;
    }
    const sp = spring(clamp01((local - 90) / 700));
    end.items.mark.style.transform = `translateY(${(1 - sp) * 18}px) scale(${0.72 + 0.28 * sp})`;
    const breathe = 1 + 0.018 * Math.sin(local / 320);
    end.items.mark.querySelector("img").style.transform = `scale(${breathe})`;
    for (const s of end.stars) {
      const u = local - 220 - s.delay;
      s.node.style.opacity = String(smooth(0, 240, u) * (0.35 + 0.55 * Math.abs(Math.sin(local / 640 + s.phase))));
      s.node.style.transform = `rotate(${(local * 0.03 + s.phase * 40).toFixed(1)}deg) scale(${(0.85 + 0.25 * Math.sin(local / 420 + s.phase)).toFixed(3)})`;
    }
  }

  // ---------- escena de app ----------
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

  function makePhoneCard() {
    const phone = el("div", "phone", '<img alt="" />');
    const pimg = phone.querySelector("img");
    center.appendChild(phone);
    const card = el("div", "card", '<img alt="" />');
    const cimg = card.querySelector("img");
    cimg.src = V2 + "lyrics-desktop-" + LANG + ".png";
    center.appendChild(card);
    return { phone, pimg, card, cimg };
  }

  // ============================================================
  // 10 · "Esta Navidad tu música es gratis"
  // ============================================================
  function build10() {
    const K = TX.r10;
    const env = makeEnvironment();
    const palette10 = [
      { t: 0, a: "#ef4444", b: "#16a34a" },
      { t: 2050, a: "#22c55e", b: "#b91c1c" },
      { t: 3900, a: "#ef4444", b: "#14532d" },
      { t: 5750, a: "#f59e0b", b: "#991b1b" },
      { t: 7600, a: "#dc2626", b: "#166534" },
    ];
    const TL = { home: 2200, lyrics: 4000, player: 5800, end: 7600, duration: 9700 };

    // gancho: logo con gorro de Papá Noel entre estrellas
    const hero = el("div", "x10-hero");
    hero.innerHTML =
      `<div class="x10-halo"></div>` +
      `<div class="x10-wrap"><img src="${MARK}" alt="" /><div class="xmas-hat">${HAT_SVG}</div></div>` +
      `<div class="x10-word">Marea</div>` +
      `<div class="x10-stars"></div>`;
    center.appendChild(hero);
    const halo10 = hero.querySelector(".x10-halo");
    const wrap10 = hero.querySelector(".x10-wrap");
    const word10 = hero.querySelector(".x10-word");
    const starsWrap10 = hero.querySelector(".x10-stars");
    const stars10 = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.35;
      const r = 250 + (i % 3) * 36;
      const size = 22 + (i % 4) * 7;
      const s = makeStar(540 + Math.cos(a) * r, 862 + Math.sin(a) * r * 0.86, size, i % 3 === 1 ? "#ff9a9a" : i % 3 === 2 ? "#fff6da" : "#ffd166");
      s.style.opacity = "0";
      starsWrap10.appendChild(s);
      stars10.push({ node: s, phase: i * 1.31, delay: 160 + i * 55, base: size });
    }

    const { phone, pimg, card, cimg } = makePhoneCard();
    makeChip();
    makeChip();
    const end = makeXmasEnd(K);

    function frame(t) {
      updateBg(t, palette10);
      env(t);
      flash.style.opacity = "0";
      rays.style.opacity = "0";
      const scene = t < TL.home ? "hook" : t < TL.lyrics ? "home" : t < TL.player ? "lyrics" : t < TL.end ? "player" : "end";
      const show = (n, on) => (n.style.display = on ? "block" : "none");
      show(hero, scene === "hook");
      show(phone, scene === "home" || scene === "player");
      show(card, scene === "lyrics");
      show(end.root, scene === "end");
      if (!["home", "lyrics", "player"].includes(scene)) hideChips();

      if (scene === "hook") {
        hero.style.opacity = String(smooth(0, 150, t));
        const sp = spring(clamp01(t / 660));
        const bob = Math.sin(t / 760) * 9;
        const pu = t >= 850 ? clamp01((t - 850) / 520) : 0;
        const pulse = t >= 850 ? 0.075 * Math.exp(-3.2 * pu) * Math.sin(pu * 13) : 0;
        wrap10.style.transform = `translateY(${(1 - sp) * 72 + bob}px) scale(${0.86 + 0.14 * sp + pulse})`;
        const wp = easeOut(clamp01((t - 170) / 460));
        word10.style.opacity = String(wp);
        word10.style.transform = `translateY(${(1 - wp) * 28}px)`;
        halo10.style.opacity = String(0.72 + 0.2 * Math.sin(t / 430) + (t >= 850 ? 0.25 * Math.exp(-2.6 * pu) : 0));
        halo10.style.transform = `scale(${1 + 0.05 * Math.sin(t / 520) + (t >= 850 ? 0.08 * Math.exp(-3 * pu) : 0)})`;
        for (const s of stars10) {
          const u = t - s.delay;
          const sc = clamp01(u / 420);
          const tw = 0.55 + 0.45 * Math.abs(Math.sin(t / 520 + s.phase));
          s.node.style.opacity = String(smooth(0, 260, u) * tw);
          s.node.style.transform = `rotate(${(t * 0.028 + s.phase * 40).toFixed(1)}deg) scale(${(0.3 + 0.7 * spring(sc) + 0.08 * Math.sin(t / 380 + s.phase)).toFixed(3)})`;
        }
        if (t < 850) setCap(K.hook1, t, { step: 46, size: 88 });
        else setCap(K.hook2, t - 850, { step: 42, size: 84 });
      } else if (scene === "home") {
        beat(
          t,
          t - TL.home,
          TL.lyrics - TL.home,
          phone,
          pimg,
          V2 + "home-" + LANG + ".png",
          "50% 52%",
          K.home,
          [
            { x: 150, y: 604, t: K.homeChip1 },
            { x: 930, y: 1290, t: K.homeChip2 },
          ],
          { base: 1.0, zoom: 0.062, cap: { step: 30, size: 72 } },
        );
      } else if (scene === "lyrics") {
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
            { x: 880, y: 576, t: K.lyricsChip2 },
          ],
          { base: 1.015, zoom: 0.085, cap: { step: 30, size: 68 } },
        );
      } else if (scene === "player") {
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
            { x: 160, y: 604, t: K.playerChip1 },
            { x: 900, y: 1290, t: K.playerChip2 },
          ],
          { springMs: 460, cap: { step: 30, size: 80 } },
        );
      } else {
        setCap("");
        driveXmasEnd(end, t - TL.end);
      }
      return true;
    }

    return { duration: TL.duration, palette: palette10, frame };
  }

  // ============================================================
  // 11 · "Un regalo de Navidad"
  // ============================================================
  function build11() {
    const K = TX.r11;
    const env = makeEnvironment();
    const palette11 = [
      { t: 0, a: "#ef4444", b: "#16a34a" },
      { t: 2150, a: "#22c55e", b: "#b91c1c" },
      { t: 3900, a: "#ef4444", b: "#14532d" },
      { t: 5650, a: "#f59e0b", b: "#991b1b" },
      { t: 7400, a: "#dc2626", b: "#166534" },
    ];
    const TL = { home: 2300, lyrics: 4050, player: 5800, end: 7550, duration: 9750 };
    const OPEN = 900;

    // gancho: caja de regalo que se abre y saca el logo
    const hero = el("div", "x11-hero");
    hero.innerHTML =
      `<div class="x11-halo"></div>` +
      `<div class="x11-logo"><img src="${MARK}" alt="" /><div class="xmas-hat">${HAT_SVG}</div></div>` +
      `<div class="x11-gift">${GIFT_SVG}</div>` +
      `<div class="x11-sparks"></div>`;
    center.appendChild(hero);
    const halo11 = hero.querySelector(".x11-halo");
    const logo11 = hero.querySelector(".x11-logo");
    const gift11 = hero.querySelector(".x11-gift");
    const lid11 = hero.querySelector(".xg-lid");
    const sparksWrap11 = hero.querySelector(".x11-sparks");
    const sparks11 = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      const r = 150 + (i % 3) * 52;
      const size = 18 + (i % 4) * 7;
      const color = i % 3 === 1 ? "#ff9a9a" : i % 3 === 2 ? "#fff6da" : "#ffd166";
      const dx = Math.cos(a) * r;
      const dy = Math.sin(a) * r * 0.9;
      const s = makeStar(540 + dx, 822 + dy, size, color);
      s.style.opacity = "0";
      sparksWrap11.appendChild(s);
      sparks11.push({ node: s, phase: i * 1.17, dx, dy });
    }

    const { phone, pimg, card, cimg } = makePhoneCard();
    makeChip();
    makeChip();
    const end = makeXmasEnd(K);

    function frame(t) {
      updateBg(t, palette11);
      env(t);
      flash.style.opacity = "0";
      rays.style.opacity = "0";
      const scene = t < TL.home ? "hook" : t < TL.lyrics ? "home" : t < TL.player ? "lyrics" : t < TL.end ? "player" : "end";
      const show = (n, on) => (n.style.display = on ? "block" : "none");
      show(hero, scene === "hook");
      show(phone, scene === "home" || scene === "player");
      show(card, scene === "lyrics");
      show(end.root, scene === "end");
      if (!["home", "lyrics", "player"].includes(scene)) hideChips();

      if (scene === "hook") {
        hero.style.opacity = String(smooth(0, 140, t));
        const shakeAmp = 1.2 + 2.8 * clamp01(t / OPEN);
        const shake = t < OPEN ? Math.sin(t / 34) * shakeAmp : 0;
        const u2 = clamp01((t - OPEN) / 420);
        const squash = t >= OPEN ? Math.exp(-u2 * 4) * Math.sin(u2 * 14) * 0.05 : 0;
        gift11.style.transform = `rotate(${shake.toFixed(2)}deg) scale(${(1 + 0.35 * squash).toFixed(4)}, ${(1 - squash).toFixed(4)})`;
        const lp = easeOut(clamp01((t - OPEN) / 420));
        lid11.setAttribute("transform", `translate(${(250 * lp).toFixed(1)} ${(-285 * lp).toFixed(1)}) rotate(${(58 * lp).toFixed(1)} 210 190)`);
        lid11.style.opacity = String(1 - smooth(0.28, 0.72, lp));

        const rise = spring(clamp01((t - OPEN + 20) / 640));
        const bob = t > OPEN + 400 ? Math.sin((t - OPEN) / 700) * 7 : 0;
        logo11.style.opacity = String(smooth(OPEN - 20, OPEN + 120, t));
        logo11.style.transform =
          `translateY(${((1 - rise) * 195 + bob).toFixed(1)}px) rotate(${((1 - rise) * -9).toFixed(2)}deg) scale(${(0.3 + 0.7 * rise).toFixed(3)})`;

        halo11.style.opacity = String(0.64 + 0.2 * Math.sin(t / 430) + (t >= OPEN ? 0.3 * Math.exp(-Math.max(0, t - OPEN) / 420) : 0));
        halo11.style.transform = `scale(${(1 + 0.05 * Math.sin(t / 520) + (t >= OPEN ? 0.1 * Math.exp(-Math.max(0, t - OPEN) / 380) : 0)).toFixed(3)})`;

        const sp = clamp01((t - OPEN) / 520);
        const spread = 0.45 + 0.55 * easeOut(sp);
        for (const s of sparks11) {
          const u = t - OPEN;
          const tw = 0.45 + 0.55 * Math.abs(Math.sin(t / 480 + s.phase));
          s.node.style.opacity = String(smooth(0, 200, u) * tw);
          s.node.style.transform =
            `translate(${(s.dx * (spread - 1)).toFixed(1)}px, ${(s.dy * (spread - 1)).toFixed(1)}px) rotate(${(t * 0.03 + s.phase * 40).toFixed(1)}deg) scale(${(0.3 + 0.7 * spring(clamp01(u / 420)) + 0.1 * Math.sin(t / 360 + s.phase)).toFixed(3)})`;
        }
        if (t < OPEN) setCap(K.hook1, t, { step: 42, size: 84 });
        else setCap(K.hook2, t - OPEN, { step: 32, size: 76 });
      } else if (scene === "home") {
        beat(
          t,
          t - TL.home,
          TL.lyrics - TL.home,
          phone,
          pimg,
          V2 + "home-" + LANG + ".png",
          "50% 30%",
          K.home,
          [
            { x: 150, y: 604, t: K.homeChip1 },
            { x: 930, y: 1290, t: K.homeChip2 },
          ],
          { base: 1.0, zoom: 0.05, cap: { step: 36, size: 88 } },
        );
      } else if (scene === "lyrics") {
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
            { x: 880, y: 576, t: K.lyricsChip2 },
          ],
          { base: 1.015, zoom: 0.085, cap: { step: 32, size: 72 } },
        );
      } else if (scene === "player") {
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
            { x: 160, y: 604, t: K.playerChip1 },
            { x: 900, y: 1290, t: K.playerChip2 },
          ],
          { springMs: 460, cap: { step: 36, size: 86 } },
        );
      } else {
        setCap("");
        driveXmasEnd(end, t - TL.end);
      }
      return true;
    }

    return { duration: TL.duration, palette: palette11, frame };
  }

  window.__V2_BUILDERS = { ...(window.__V2_BUILDERS || {}), "10": build10, "11": build11 };
})();
