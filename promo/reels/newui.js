/**
 * Reels 12, 13 y 14: interfaz nueva de Marea (capturas v2 en español).
 *   promo/reels/index.html?v=12  → "Así se usa Marea" (demo con toques)
 *   promo/reels/index.html?v=13  → "Radios"
 *   promo/reels/index.html?v=14  → "Marea en el ordenador"
 * Se carga antes que reel.js y registra window.__V2_BUILDERS.
 */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);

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
  const TX = {
    endSub: "En el navegador o instálala como app",
    endPill: "Gratis · Sin anuncios · Sin suscripción",
  };

  function el(tag, cls, html) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html != null) d.innerHTML = html;
    return d;
  }

  // ---------- estilos propios de los reels 12, 13 y 14 ----------
  const style = document.createElement("style");
  style.textContent = `
    .shot-layer { position:absolute; inset:0; overflow:hidden; will-change:transform,opacity; }
    .shot-layer img { width:100%; height:100%; object-fit:cover; object-position:top center; display:block; will-change:transform; }
    .touch { position:absolute; left:0; top:0; width:60px; height:60px; z-index:36; opacity:0; pointer-events:none; will-change:transform,opacity; filter:drop-shadow(0 4px 10px rgba(0,0,0,.55)); }
    .touch .ring { position:absolute; inset:0; border-radius:50%; background:rgba(255,255,255,.24); border:2.5px solid rgba(255,255,255,.9); }
    .touch .dot { position:absolute; left:50%; top:50%; width:16px; height:16px; margin:-8px 0 0 -8px; border-radius:50%; background:#fff; }
    .tap-ripple { position:absolute; left:0; top:0; width:92px; height:92px; z-index:35; border-radius:50%; border:3px solid #e4f77e; opacity:0; pointer-events:none; will-change:transform,opacity; box-shadow:0 0 28px rgba(228,247,126,.5); }
  `;
  document.head.appendChild(style);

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
  // 12 · "Así se usa Marea" (demo con toques sobre la interfaz nueva)
  // ============================================================
  function build12() {
    const palette12 = [
      { t: 0, a: "#e4f77e", b: "#5f7a33" },
      { t: 1300, a: "#38bdf8", b: "#3f6212" },
      { t: 3150, a: "#fb7185", b: "#7f1d1d" },
      { t: 4850, a: "#a78bfa", b: "#4c1d95" },
      { t: 7050, a: "#fbbf24", b: "#92400e" },
      { t: 9500, a: "#e4f77e", b: "#5f7a33" },
    ];
    const TL = { search: 1300, player: 3150, lyrics: 4850, radio: 7050, end: 9500, duration: 10900 };

    const SHOT = {
      home: V2 + "home-es.png",
      search: V2 + "search-es.png",
      player: V2 + "player-es.png",
      lyrics: V2 + "lyrics-es.png",
      radio: V2 + "radio-es.png",
    };
    Object.values(SHOT).forEach((s) => {
      const im = new Image();
      im.src = s;
    });

    const phone = el("div", "phone");
    phone.innerHTML =
      `<div class="shot-layer"><img alt="" /></div>` +
      `<div class="shot-layer"><img alt="" /></div>`;
    center.appendChild(phone);
    const layerA = phone.children[0];
    const layerB = phone.children[1];
    const imgA = layerA.querySelector("img");
    const imgB = layerB.querySelector("img");
    imgA.src = SHOT.home;
    imgB.src = SHOT.search;
    layerB.style.display = "none";

    const touch = el("div", "touch", '<span class="ring"></span><span class="dot"></span>');
    center.appendChild(touch);
    const ripple = el("div", "tap-ripple");
    center.appendChild(ripple);

    makeChip();
    makeChip();
    const end = makeEnd();

    // transiciones de pantalla dentro del teléfono
    const TRANS = [
      { at: 1480, dur: 320, to: "search" },
      { at: 2840, dur: 320, to: "player" },
      { at: 4520, dur: 320, to: "lyrics" },
      { at: 6800, dur: 320, to: "radio" },
    ];
    const ORIGIN = {
      home: "50% 30%",
      search: "50% 22%",
      player: "50% 42%",
      lyrics: "50% 46%",
      radio: "50% 26%",
    };

    // toques: coordenadas en píxeles de la captura (780×1688) → pantalla
    const P = (sx, sy) => [295 + (sx / 780) * 490, 480 + (sy / 1688) * 1061];
    const MOVES = [
      { show: 900, hide: 1740, a: [275, 1475], b: [183, 1592], t0: 900, t1: 1360, tap: 1420 },
      { show: 2040, hide: 3160, a: [183, 1592], b: [285, 942], t0: 2040, t1: 2620, tap: 2760 },
      { show: 4000, hide: 4880, a: [215, 1390], b: [158, 1587], t0: 4000, t1: 4420, tap: 4480 },
      { show: 7420, hide: 8340, a: [420, 800], b: [686, 624], t0: 7420, t1: 7820, tap: 7890 },
    ];

    function driveTouch(t) {
      let tx = 0;
      let ty = 0;
      let top = 0;
      let press = 0;
      let ripX = 0;
      let ripY = 0;
      let ripP = -1;
      for (const m of MOVES) {
        if (t >= m.show && t <= m.hide) {
          const p = easeInOut(clamp01((t - m.t0) / (m.t1 - m.t0)));
          const sx = m.a[0] + (m.b[0] - m.a[0]) * p;
          const sy = m.a[1] + (m.b[1] - m.a[1]) * p;
          [tx, ty] = P(sx, sy);
          top = Math.min(smooth(0, 140, t - m.show), 1 - smooth(0, 150, t - (m.hide - 150)));
          const dt = t - m.tap;
          if (dt > -60 && dt < 200) press = Math.sin(clamp01((dt + 60) / 260) * Math.PI);
        }
        const dr = t - m.tap;
        if (dr >= 0 && dr < 460) {
          [ripX, ripY] = P(m.b[0], m.b[1]);
          ripP = dr / 460;
        }
      }
      touch.style.opacity = String(top);
      touch.style.transform = `translate(${tx - 30}px, ${ty - 30}px) scale(${1 - 0.18 * press})`;
      if (ripP >= 0) {
        ripple.style.opacity = String((1 - ripP) * 0.9);
        ripple.style.transform = `translate(${ripX - 46}px, ${ripY - 46}px) scale(${0.35 + 1.1 * easeOut(ripP)})`;
      } else {
        ripple.style.opacity = "0";
      }
    }

    function frame(t) {
      updateBg(t, palette12);
      flash.style.opacity = "0";
      const scene =
        t < TL.search
          ? "hook"
          : t < TL.player
            ? "search"
            : t < TL.lyrics
              ? "player"
              : t < TL.radio
                ? "lyrics"
                : t < TL.end
                  ? "radio"
                  : "end";
      const show = (n, on) => (n.style.display = on ? "block" : "none");
      show(end.root, scene === "end");
      show(phone, scene !== "end");

      if (scene === "end") {
        setCap("");
        hideChips();
        touch.style.opacity = "0";
        ripple.style.opacity = "0";
        driveEnd(end, t - TL.end);
        return true;
      }

      // entrada del teléfono y deriva lenta
      const sp = spring(clamp01(t / 640));
      const drift = easeInOut(clamp01(t / TL.end));
      phone.style.opacity = String(smooth(0, 140, t));
      phone.style.transform = `translateY(${(1 - sp) * 70 - 9 * drift}px) scale(${0.95 + 0.05 * sp})`;

      // capas de pantalla con deslizamiento
      let cur = "home";
      let slide = null;
      for (const tr of TRANS) {
        if (t >= tr.at + tr.dur) {
          cur = tr.to;
          slide = null;
        } else if (t >= tr.at) {
          slide = { from: cur, to: tr.to, p: easeInOut((t - tr.at) / tr.dur) };
          break;
        } else break;
      }
      const z = 1 + 0.045 * easeInOut(clamp01((t - 400) / (TL.end - 400)));
      if (slide) {
        if (imgA.getAttribute("src") !== SHOT[slide.from]) imgA.src = SHOT[slide.from];
        if (imgB.getAttribute("src") !== SHOT[slide.to]) imgB.src = SHOT[slide.to];
        layerA.style.display = "block";
        layerA.style.transform = `translateX(${-16 * slide.p}%)`;
        layerA.style.opacity = String(1 - 0.35 * slide.p);
        imgA.style.transformOrigin = ORIGIN[slide.from];
        imgA.style.transform = `scale(${z})`;
        layerB.style.display = "block";
        layerB.style.transform = `translateX(${(1 - slide.p) * 100}%)`;
        layerB.style.opacity = "1";
        imgB.style.transformOrigin = ORIGIN[slide.to];
        imgB.style.transform = `scale(${z})`;
      } else {
        if (imgA.getAttribute("src") !== SHOT[cur]) imgA.src = SHOT[cur];
        layerA.style.display = "block";
        layerA.style.transform = "translateX(0)";
        layerA.style.opacity = "1";
        imgA.style.transformOrigin = ORIGIN[cur];
        imgA.style.transform = `scale(${z})`;
        layerB.style.display = "none";
      }

      driveTouch(t);

      if (scene === "hook") {
        rays.style.opacity = String(0.14 * smooth(0, 300, t) * (1 - smooth(TL.search - 220, TL.search, t)));
        rays.style.transform = `rotate(${t * 0.012}deg) scale(1)`;
        setCap("Así se usa *Marea*.", t, { step: 44, size: 84 });
        hideChips();
      } else if (scene === "search") {
        rays.style.opacity = "0";
        setCap("Busca cualquier *canción*.", t - TL.search, { step: 28, size: 74 });
        driveChips(
          t - TL.search,
          [
            { x: 156, y: 604, t: "Paso 1 · Buscar", st: 200 },
            { x: 916, y: 1284, t: "48 resultados", st: 420 },
          ],
          t,
        );
      } else if (scene === "player") {
        rays.style.opacity = "0";
        setCap("Dale *play*.", t - TL.player, { step: 46, size: 98 });
        driveChips(
          t - TL.player,
          [
            { x: 156, y: 604, t: "Paso 2 · Play", st: 180 },
            { x: 916, y: 1284, t: "Segundo plano", st: 420 },
          ],
          t,
        );
      } else if (scene === "lyrics") {
        rays.style.opacity = "0";
        setCap("Sigue la letra *palabra a palabra*.", t - TL.lyrics, { step: 26, size: 64 });
        driveChips(
          t - TL.lyrics,
          [
            { x: 156, y: 604, t: "Paso 3 · Letra", st: 180 },
            { x: 916, y: 1284, t: "Sincronizada", st: 420 },
          ],
          t,
        );
      } else {
        rays.style.opacity = "0";
        setCap("Pon una *radio*.", t - TL.radio, { step: 44, size: 92 });
        driveChips(
          t - TL.radio,
          [
            { x: 156, y: 604, t: "Paso 4 · Radio", st: 180 },
            { x: 916, y: 1284, t: "22 emisoras", st: 420 },
          ],
          t,
        );
      }
      return true;
    }

    return { duration: TL.duration, palette: palette12, frame };
  }

  // ============================================================
  // 13 · "Radios"
  // ============================================================
  function build13() {
    const palette13 = [
      { t: 0, a: "#38bdf8", b: "#1e3a8a" },
      { t: 1900, a: "#a3e635", b: "#3f6212" },
      { t: 4400, a: "#fb7185", b: "#7f1d1d" },
      { t: 6900, a: "#fbbf24", b: "#92400e" },
      { t: 8800, a: "#e4f77e", b: "#5f7a33" },
    ];
    const TL = { hookEnd: 1900, beat2: 4400, beat3: 6900, end: 8800, duration: 10200 };

    ["radio-es.png", "radio-desktop-es.png"].forEach((n) => {
      const im = new Image();
      im.src = V2 + n;
    });

    const phone = el("div", "phone", '<img alt="" />');
    const pimg = phone.querySelector("img");
    pimg.src = V2 + "radio-es.png";
    center.appendChild(phone);
    const card = el("div", "card", '<img alt="" />');
    const cimg = card.querySelector("img");
    cimg.src = V2 + "radio-desktop-es.png";
    center.appendChild(card);
    makeChip();
    makeChip();
    const end = makeEnd();

    function frame(t) {
      updateBg(t, palette13);
      flash.style.opacity = "0";
      const scene =
        t < TL.hookEnd ? "hook" : t < TL.beat2 ? "one" : t < TL.beat3 ? "two" : t < TL.end ? "three" : "end";
      const show = (n, on) => (n.style.display = on ? "block" : "none");
      show(phone, scene === "hook" || scene === "one" || scene === "three");
      show(card, scene === "two");
      show(end.root, scene === "end");

      if (scene === "hook") {
        rays.style.opacity = String(0.16 * smooth(0, 300, t) * (1 - smooth(TL.hookEnd - 220, TL.hookEnd, t)));
        rays.style.transform = `rotate(${t * 0.012}deg) scale(1)`;
        const sp = spring(clamp01(t / 640));
        phone.style.opacity = String(smooth(0, 140, t));
        phone.style.transform = `translateY(${(1 - sp) * 70 - 8 * easeInOut(clamp01(t / TL.hookEnd))}px) scale(${0.95 + 0.05 * sp})`;
        pimg.style.transformOrigin = "50% 26%";
        pimg.style.transform = `scale(${1.0 + 0.05 * easeInOut(clamp01(t / TL.hookEnd))})`;
        if (t < 880) setCap("¿No sabes qué *escuchar*?", t, { step: 34, size: 76 });
        else setCap("Pon una *radio*.", t - 880, { step: 46, size: 92 });
        hideChips();
      } else if (scene === "one") {
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.hookEnd,
          TL.beat2 - TL.hookEnd,
          phone,
          pimg,
          null,
          "50% 26%",
          "22 emisoras para cada *momento*.",
          [
            { x: 156, y: 604, t: "Pop del momento", st: 220 },
            { x: 918, y: 1284, t: "Reggaetón", st: 440 },
          ],
          { base: 1.0, zoom: 0.06, cap: { step: 28, size: 66 } },
        );
      } else if (scene === "two") {
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.beat2,
          TL.beat3 - TL.beat2,
          card,
          cimg,
          null,
          "50% 42%",
          "Elige una y suena *sin parar*.",
          [
            { x: 250, y: 1390, t: "Sigue encadenando", st: 220 },
            { x: 886, y: 576, t: "Temas parecidos", st: 440 },
          ],
          { base: 1.015, zoom: 0.075, cap: { step: 28, size: 72 } },
        );
      } else if (scene === "three") {
        rays.style.opacity = "0";
        beat(
          t,
          t - TL.beat3,
          TL.end - TL.beat3,
          phone,
          pimg,
          null,
          "50% 58%",
          "Tú solo dale *play*.",
          [
            { x: 156, y: 604, t: "22 emisoras", st: 200 },
            { x: 918, y: 1284, t: "Sin anuncios", st: 420 },
          ],
          { base: 1.005, zoom: 0.075, cap: { step: 38, size: 90 } },
        );
      } else {
        setCap("");
        hideChips();
        driveEnd(end, t - TL.end);
      }
      return true;
    }

    return { duration: TL.duration, palette: palette13, frame };
  }

  // ============================================================
  // 14 · "Marea en el ordenador"
  // ============================================================
  function build14() {
    const palette14 = [
      { t: 0, a: "#38bdf8", b: "#1e3a8a" },
      { t: 1800, a: "#a3e635", b: "#3f6212" },
      { t: 3700, a: "#fbbf24", b: "#92400e" },
      { t: 5600, a: "#a78bfa", b: "#4c1d95" },
      { t: 7600, a: "#e4f77e", b: "#5f7a33" },
    ];
    const TL = { one: 1800, two: 3700, three: 5600, end: 7600, duration: 9000 };

    ["home-desktop-es.png", "radio-desktop-es.png", "lyrics-desktop-es.png"].forEach((n) => {
      const im = new Image();
      im.src = V2 + n;
    });

    const browser = el("div", "browser");
    browser.innerHTML =
      `<div class="bar">` +
      `<span class="tl" style="background:#ff5f57"></span>` +
      `<span class="tl" style="background:#febc2e"></span>` +
      `<span class="tl" style="background:#28c840"></span>` +
      `<span class="url">` +
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>` +
      `<span class="utext">marea.flufyy.workers.dev</span>` +
      `</span>` +
      `</div>` +
      `<div class="page"><img class="shot" alt="" /></div>`;
    center.appendChild(browser);
    const bimg = browser.querySelector(".shot");
    bimg.src = V2 + "home-desktop-es.png";

    makeChip();
    makeChip();
    const end = makeEnd();

    function browserBeat(t, local, dur, src, origin, base, zoom, caption, chips) {
      rays.style.opacity = "0";
      flash.style.opacity = "0";
      const prog = clamp01(local / dur);
      const sp = spring(clamp01(local / 440));
      browser.style.opacity = String(smooth(0, 110, local));
      browser.style.transform = `translateY(${(1 - sp) * 66 - 9 * easeInOut(prog)}px) scale(${0.95 + 0.05 * sp})`;
      if (bimg.getAttribute("src") !== V2 + src) bimg.src = V2 + src;
      bimg.style.transformOrigin = origin;
      bimg.style.transform = `scale(${base + zoom * easeInOut(prog)})`;
      setCap(caption, local, { step: 30 });
      driveChips(local, chips, t);
    }

    function frame(t) {
      updateBg(t, palette14);
      const scene = t < TL.one ? "hook" : t < TL.two ? "one" : t < TL.three ? "two" : t < TL.end ? "three" : "end";
      const show = (n, on) => (n.style.display = on ? "block" : "none");
      show(browser, scene !== "end");
      show(end.root, scene === "end");

      if (scene === "hook") {
        flash.style.opacity = "0";
        rays.style.opacity = String(0.16 * smooth(0, 300, t) * (1 - smooth(TL.one - 220, TL.one, t)));
        rays.style.transform = `rotate(${t * 0.012}deg) scale(1)`;
        const sp = spring(clamp01(t / 640));
        const prog = easeInOut(clamp01(t / TL.one));
        browser.style.opacity = String(smooth(0, 140, t));
        browser.style.transform = `translateY(${(1 - sp) * 74 - 12 * prog}px) scale(${0.93 + 0.07 * sp})`;
        if (bimg.getAttribute("src") !== V2 + "home-desktop-es.png") bimg.src = V2 + "home-desktop-es.png";
        bimg.style.transformOrigin = "28% 32%";
        bimg.style.transform = `scale(${1.0 + 0.045 * prog})`;
        if (t < 850) setCap("¿Y en el *ordenador*?", t, { step: 40, size: 82 });
        else setCap("Marea, en pantalla *grande*.", t - 850, { step: 30, size: 70 });
        hideChips();
      } else if (scene === "one") {
        browserBeat(
          t,
          t - TL.one,
          TL.two - TL.one,
          "home-desktop-es.png",
          "28% 32%",
          1.0,
          0.05,
          "Tu Mi Wave, a la *vista*.",
          [
            { x: 168, y: 560, t: "Mi Wave", st: 220 },
            { x: 908, y: 1270, t: "Tus mixes", st: 440 },
          ],
        );
      } else if (scene === "two") {
        browserBeat(
          t,
          t - TL.two,
          TL.three - TL.two,
          "radio-desktop-es.png",
          "50% 42%",
          1.0,
          0.055,
          "Radios para cada *momento*.",
          [
            { x: 168, y: 560, t: "22 emisoras", st: 220 },
            { x: 908, y: 1270, t: "Sin parar", st: 440 },
          ],
        );
      } else if (scene === "three") {
        browserBeat(
          t,
          t - TL.three,
          TL.end - TL.three,
          "lyrics-desktop-es.png",
          "72% 44%",
          1.015,
          0.06,
          "Letras *palabra a palabra*.",
          [
            { x: 168, y: 560, t: "Sincronizada", st: 220 },
            { x: 908, y: 1270, t: "Traducir", st: 440 },
          ],
        );
      } else {
        setCap("");
        hideChips();
        driveEnd(end, t - TL.end);
      }
      return true;
    }

    return { duration: TL.duration, palette: palette14, frame };
  }

  window.__V2_BUILDERS = {
    ...(window.__V2_BUILDERS || {}),
    "12": build12,
    "13": build13,
    "14": build14,
  };
})();
