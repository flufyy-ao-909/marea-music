/**
 * Reels verticales 1080×1920 a 60 fps para TikTok (estilo kernl / liner / tryrain).
 *   promo/reels/index.html?v=05   → "5 apps → 1"
 *   promo/reels/index.html?v=06   → "¿Pagar para ver la letra?"
 *   promo/reels/index.html?v=07   → "Tu paies encore pour la musique ?"
 * Expone window.__frame(t), __duration, __fps y __ready.
 */
(() => {
  "use strict";
  const FPS = 60;
  const video = new URLSearchParams(location.search).get("v") || "05";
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
  const splash = $("splash");
  const splashRing = $("splash-ring");
  const splashMark = $("splash-mark");
  const splashWord = $("splash-word");
  const flash = $("flash");

  const SHOTS = "/docs/assets/screenshots/";
  const BRAND = "/promo/showcase/brand/";
  const MARK = "/public/marea-mark.png";

  function el(tag, cls, html) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html != null) d.innerHTML = html;
    return d;
  }

  // ---------- background ----------
  let palette = [];
  function updateBg(t) {
    let idx = 0;
    for (let i = 0; i < palette.length; i++) if (t >= palette[i].t) idx = i;
    const cur = palette[idx];
    const prev = idx > 0 ? palette[idx - 1] : cur;
    const p = idx > 0 ? easeOut(clamp01((t - cur.t) / 520)) : 1;
    const ca = mixRGB(prev.a, cur.a, p);
    const cb = mixRGB(prev.b, cur.b, p);
    glowA.style.background = `radial-gradient(closest-side, ${rgba(ca, 0.62)} 0%, ${rgba(ca, 0.3)} 36%, ${rgba(ca, 0)} 72%)`;
    glowB.style.background = `radial-gradient(closest-side, ${rgba(cb, 0.55)} 0%, ${rgba(cb, 0.26)} 36%, ${rgba(cb, 0)} 72%)`;
    glowA.style.transform = `translate(${Math.sin(t / 2300) * 64}px, ${Math.cos(t / 2700) * 48}px) scale(${1 + 0.05 * Math.sin(t / 1500)})`;
    glowB.style.transform = `translate(${Math.sin(t / 2700 + 2) * 64}px, ${Math.cos(t / 2400 + 1) * 48}px) scale(${1 + 0.06 * Math.cos(t / 1700)})`;
  }

  // ---------- caption (word by word) ----------
  let capText = null;
  let capParts = [];
  let capOpts = { step: 36, mode: "pop", rise: 24 };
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
    capOpts = { step: opts.step ?? 36, mode: opts.mode || "pop", rise: opts.rise ?? 24 };
    const { step, mode, rise } = capOpts;
    for (const { el: s, order } of capParts) {
      const t0 = order * step;
      if (mode === "karaoke") {
        const p = smooth(t0, t0 + 200, local);
        s.style.opacity = String(0.24 + 0.76 * p);
        s.style.transform = `translateY(${(1 - p) * 8}px)`;
      } else {
        const u = local - t0;
        const sp = pop(u / 420);
        s.style.opacity = String(smooth(0, 100, u));
        s.style.transform = `translateY(${(1 - sp) * rise}px) scale(${0.88 + 0.12 * sp})`;
      }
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

  // ---------- shared splash ----------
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
    rays.style.opacity = String(0.6 * smooth(0, 200, local) * (1 - exit));
    rays.style.transform = `rotate(${local * 0.02}deg) scale(1)`;
    flash.style.opacity = String(1 - smooth(0, 190, local));
  }

  // ---------- shared end card ----------
  function makeEnd() {
    const root = el("div", "end");
    root.innerHTML =
      `<div class="end-item" id="e-mark"><img src="${MARK}" alt="" /></div>` +
      `<div class="end-item" id="e-brand">Marea</div>` +
      `<div class="end-item" id="e-url"><span>marea.flufyy.workers.dev</span></div>` +
      `<div class="end-item" id="e-sub">Dans le navigateur ou installe comme app</div>` +
      `<div class="end-item" id="e-pill"><span>Gratuit · Sans pub · Sans abonnement</span></div>`;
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

  // ============================================================
  // 05 · "5 apps → 1"
  // ============================================================
  const ICONS = [
    { name: "Spotify", file: BRAND + "spotify.svg", cls: "t-spotify", glow: "rgba(30,215,96,.5)" },
    { name: "Apple Music", file: BRAND + "applemusic.svg", cls: "t-apple", glow: "rgba(250,36,60,.5)" },
    { name: "YouTube Music", file: BRAND + "youtubemusic.svg", cls: "t-yt", glow: "rgba(255,0,0,.45)" },
    { name: "Deezer", file: BRAND + "deezer.svg", cls: "t-deezer", glow: "rgba(162,56,255,.5)" },
    { name: "Tidal", file: BRAND + "tidal.svg", cls: "t-tidal", glow: "rgba(120,210,255,.42)" },
  ];
  const PART_COLORS = ["#1ed760", "#fa243c", "#ffb020", "#ffd60a", "#a238ff", "#0a84ff", "#7ed957", "#ff5a00"];

  function build05() {
    const palette05 = [
      { t: 0, a: "#22c55e", b: "#7c3aed" },
      { t: 2250, a: "#fa243c", b: "#a238ff" },
      { t: 3300, a: "#e4f77e", b: "#5f7a33" },
      { t: 4250, a: "#e4f77e", b: "#6b8f3a" },
      { t: 5650, a: "#a3e635", b: "#3f6212" },
      { t: 7000, a: "#fbbf24", b: "#92400e" },
      { t: 7650, a: "#a78bfa", b: "#4c1d95" },
      { t: 8400, a: "#e4f77e", b: "#5f7a33" },
    ];
    const TL = {
      merge: 2250,
      splash: 3300,
      home: 4250,
      lyrics: 5650,
      search: 7000,
      player: 7650,
      end: 8400,
      duration: 10050,
    };

    // hook + merge
    const hookWrap = el("div", "layer");
    const vortex = el("div", "vortex");
    const parts = [];
    for (let i = 0; i < 18; i++) {
      const d = el("div", "part");
      const size = 8 + (i % 4) * 4;
      const c = PART_COLORS[i % PART_COLORS.length];
      d.style.width = d.style.height = size + "px";
      d.style.background = c;
      d.style.boxShadow = `0 0 14px ${c}`;
      hookWrap.appendChild(d);
      parts.push({ el: d, size, i });
    }
    hookWrap.appendChild(vortex);
    const iconEls = ICONS.map((ic) => {
      const w = el(
        "div",
        "bigicon",
        `<div class="bglow" style="background: radial-gradient(closest-side, ${ic.glow}, transparent 70%)"></div>` +
          `<div class="tile ${ic.cls}"><img src="${ic.file}" alt="" /></div>`,
      );
      hookWrap.appendChild(w);
      return w;
    });
    const iname = el("div", "iname");
    hookWrap.appendChild(iname);
    const hdots = el("div", "hdots");
    const dotsEls = [0, 1, 2, 3, 4].map(() => {
      const d = el("div", "hdot");
      hdots.appendChild(d);
      return d;
    });
    hookWrap.appendChild(hdots);
    center.appendChild(hookWrap);

    // app scenes
    const phone = el("div", "phone", '<img alt="" />');
    const pimg = phone.querySelector("img");
    center.appendChild(phone);
    const card = el("div", "card", `<img src="${SHOTS}lyrics-desktop.jpg" alt="" />`);
    const cimg = card.querySelector("img");
    center.appendChild(card);
    makeChip();
    makeChip();
    const end = makeEnd();

    let curSrc = "";
    function setPhone(src) {
      if (curSrc !== src) {
        pimg.src = SHOTS + src;
        curSrc = src;
      }
    }

    function frame(t) {
      updateBg(t);
      const scene =
        t < TL.merge
          ? "hook"
          : t < TL.splash
            ? "merge"
            : t < TL.home
              ? "splash"
              : t < TL.lyrics
                ? "home"
                : t < TL.search
                  ? "lyrics"
                  : t < TL.player
                    ? "search"
                    : t < TL.end
                      ? "player"
                      : "end";
      const show = (node, on) => (node.style.display = on ? "block" : "none");
      show(hookWrap, scene === "hook" || scene === "merge");
      show(splash, scene === "splash");
      show(phone, scene === "home" || scene === "search" || scene === "player");
      show(card, scene === "lyrics");
      show(end.root, scene === "end");
      if (!["home", "lyrics", "search", "player"].includes(scene)) hideChips();

      if (scene === "hook") {
        setCap("Tu sautes encore entre *5 applis* de musique ?", t, { step: 42, size: 70 });
        const BASE = 140;
        const SLOT = 350;
        const raw = (t - BASE) / SLOT;
        const active = Math.max(0, Math.min(4, Math.floor(raw)));
        const local = t - BASE - active * SLOT;
        const started = t >= BASE && raw < 5;
        iconEls.forEach((node, i) => {
          const on = started && i === active;
          if (!on) {
            node.style.opacity = "0";
            return;
          }
          const sp = spring(clamp01(local / 300));
          const out = smooth(SLOT - 70, SLOT, local);
          const sc = (0.55 + 0.45 * sp) * (1 + 0.14 * out);
          node.style.opacity = String(smooth(0, 90, local) * (1 - out));
          node.style.transform = `translate(0px, ${Math.sin(t / 280 + i * 1.3) * 6}px) rotate(${(1 - sp) * (i % 2 ? 9 : -9) + out * (i % 2 ? -7 : 7)}deg) scale(${sc})`;
        });
        if (started) {
          if (iname.textContent !== ICONS[active].name) iname.textContent = ICONS[active].name;
          const lp = pop(clamp01(local / 340));
          const out = smooth(SLOT - 70, SLOT, local);
          iname.style.opacity = String(smooth(0, 110, local) * (1 - out));
          iname.style.transform = `translate(-50%, ${(1 - lp) * 14}px) scale(${0.9 + 0.1 * lp})`;
        } else iname.style.opacity = "0";
        dotsEls.forEach((d, i) => {
          const on = started && i === active;
          d.style.width = on ? "48px" : "14px";
          d.style.background = on ? "#e4f77e" : "rgba(255,255,255,.24)";
          d.style.boxShadow = on ? "0 0 18px rgba(228,247,126,.85)" : "none";
        });
        hdots.style.opacity = String(smooth(100, 320, t) * (1 - smooth(TL.merge - 140, TL.merge, t)));
        vortex.style.opacity = "0";
        parts.forEach((p) => (p.el.style.opacity = "0"));
        flash.style.opacity = "0";
        rays.style.opacity = "0";
      } else if (scene === "merge") {
        const local = t - TL.merge;
        const dur = TL.splash - TL.merge;
        const e = Math.pow(clamp01(local / dur), 2.0);
        setCap("Il est temps de tout réunir *en une*.", local, { step: 34, size: 70 });
        iname.style.opacity = String(1 - clamp01(local / 110));
        hdots.style.opacity = String(1 - clamp01(local / 150));
        iconEls.forEach((node, i) => {
          const x0 = (i - 2) * 172;
          const r0 = i === 2 ? 46 : Math.abs(x0);
          const a0 = i === 2 ? -1.2 : i < 2 ? Math.PI : 0;
          const dir = i % 2 ? -1 : 1;
          const ang = a0 + dir * e * (2.2 + i * 0.12);
          const rr = r0 * (1 - e);
          const x = Math.cos(ang) * rr;
          const y = Math.sin(ang) * rr * 0.9;
          const inP = spring(clamp01(local / 380));
          const sc = 0.5 * (0.55 + 0.45 * inP) * (1 - 0.72 * e);
          node.style.opacity = String(smooth(0, 110, local) * (1 - smooth(0.82, 1, e)));
          node.style.transform = `translate(${x}px, ${y}px) rotate(${dir * e * 380 + (1 - inP) * (i % 2 ? 8 : -8)}deg) scale(${sc})`;
        });
        parts.forEach(({ el: d, size, i }) => {
          const ang = i * 2.4 + e * (2.6 + (i % 5) * 0.35);
          const rr = (430 + (i % 6) * 82) * (1 - e) * (0.9 + 0.1 * (i % 3));
          const x = 540 + Math.cos(ang) * rr;
          const y = 1010 + Math.sin(ang) * rr * 0.78;
          d.style.opacity = String(smooth(0.02, 0.26, e) * (1 - smooth(0.72, 1, e)) * 0.9);
          d.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px) scale(${1 - 0.4 * e})`;
        });
        const vop = smooth(0.04, 0.4, e) * (1 - 0.9 * smooth(0.88, 1, e));
        vortex.style.opacity = String(vop);
        vortex.style.transform = `rotate(${(local * 0.5) % 360}deg) scale(${0.3 + 0.85 * easeOut(clamp01(e * 1.15)) - 0.45 * Math.pow(smooth(0.8, 1, e), 2)})`;
        flash.style.opacity = String(smooth(0.9, 1, e));
        rays.style.opacity = "0";
      } else if (scene === "splash") {
        driveSplash(t - TL.splash, TL.home - TL.splash);
        setCap("");
      } else if (scene === "home") {
        const local = t - TL.home;
        const dur = TL.lyrics - TL.home;
        const prog = clamp01(local / dur);
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        setPhone("home.png");
        const sp = spring(clamp01(local / 540));
        phone.style.opacity = String(smooth(0, 130, local));
        phone.style.transform = `translateY(${(1 - sp) * 90 - 12 * easeInOut(prog)}px) scale(${0.92 + 0.08 * sp})`;
        pimg.style.transformOrigin = "50% 30%";
        pimg.style.transform = `scale(${1 + 0.055 * easeInOut(prog)})`;
        setCap("Toute ta musique. *Un seul endroit.*", local, { step: 36 });
        driveChips(
          local,
          [
            { x: 150, y: 604, t: "Mixes" },
            { x: 928, y: 1296, t: "Favoris" },
          ],
          t,
        );
      } else if (scene === "lyrics") {
        const local = t - TL.lyrics;
        const dur = TL.search - TL.lyrics;
        const prog = clamp01(local / dur);
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        const sp = spring(clamp01(local / 520));
        card.style.opacity = String(smooth(0, 130, local));
        card.style.transform = `translateY(${(1 - sp) * 56 + 8 * easeInOut(prog)}px) scale(${0.93 + 0.07 * sp})`;
        cimg.style.transformOrigin = "72% 44%";
        cimg.style.transform = `scale(${1 + 0.075 * easeInOut(prog)})`;
        setCap("Suis les paroles, *mot à mot.*", local, { step: 34 });
        driveChips(
          local,
          [
            { x: 218, y: 1384, t: "Synchronisé" },
            { x: 862, y: 566, t: "Traduire" },
          ],
          t,
        );
      } else if (scene === "search") {
        const local = t - TL.search;
        const dur = TL.player - TL.search;
        const prog = clamp01(local / dur);
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        setPhone("search.jpg");
        const sp = spring(clamp01(local / 460));
        phone.style.opacity = String(smooth(0, 110, local));
        phone.style.transform = `translateY(${(1 - sp) * 64 - 8 * easeInOut(prog)}px) scale(${0.95 + 0.05 * sp})`;
        pimg.style.transformOrigin = "50% 22%";
        pimg.style.transform = `scale(${1 + 0.055 * easeInOut(prog)})`;
        setCap("Cherche n'importe quelle *chanson*.", local, { step: 26 });
        driveChips(
          local,
          [
            { x: 150, y: 594, t: "Chansons" },
            { x: 930, y: 1290, t: "49 résultats" },
          ],
          t,
        );
      } else if (scene === "player") {
        const local = t - TL.player;
        const dur = TL.end - TL.player;
        const prog = clamp01(local / dur);
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        setPhone("player.jpg");
        const sp = spring(clamp01(local / 460));
        phone.style.opacity = String(smooth(0, 110, local));
        phone.style.transform = `translateY(${(1 - sp) * 60 - 8 * easeInOut(prog)}px) scale(${0.95 + 0.05 * sp})`;
        pimg.style.transformOrigin = "50% 42%";
        pimg.style.transform = `scale(${1 + 0.055 * easeInOut(prog)})`;
        setCap("Appuie sur *play*.", local, { step: 30, size: 84 });
        driveChips(
          local,
          [
            { x: 150, y: 594, t: "Lecteur" },
            { x: 930, y: 1290, t: "File et EQ" },
          ],
          t,
        );
      } else {
        setCap("");
        driveEnd(end, t - TL.end);
      }
      return true;
    }

    return { duration: TL.duration, palette: palette05, frame };
  }

  // ============================================================
  // 06 · "¿Pagar para ver la letra?"
  // ============================================================
  function build06() {
    const palette06 = [
      { t: 0, a: "#e11d48", b: "#701a3a" },
      { t: 1650, a: "#f43f5e", b: "#7f1d3a" },
      { t: 3150, a: "#e4f77e", b: "#5f7a33" },
      { t: 4100, a: "#a3e635", b: "#3f6212" },
      { t: 6250, a: "#e4f77e", b: "#6b8f3a" },
      { t: 7100, a: "#a78bfa", b: "#4c1d95" },
      { t: 7900, a: "#e4f77e", b: "#5f7a33" },
      { t: 9200, a: "#e4f77e", b: "#5f7a33" },
    ];
    const TL = {
      ticket: 1650,
      splash: 3150,
      lyrics: 4100,
      home: 6250,
      player: 7100,
      free: 7900,
      end: 9200,
      duration: 11200,
    };

    // hook
    const hookWrap = el("div", "layer");
    const btn = el(
      "div",
      "lyric-btn",
      '<div class="lbars"><div class="lbar" style="width:62%"></div><div class="lbar on"></div><div class="lbar" style="width:46%"></div></div>',
    );
    const lbarOn = btn.querySelector(".lbar.on");
    const note = el("div", "serif-note");
    note.textContent = "Sérieusement ?";
    hookWrap.appendChild(btn);
    hookWrap.appendChild(note);
    center.appendChild(hookWrap);

    // ticket
    const ticketWrap = el("div", "layer");
    const ticket = el("div", "ticket");
    ticket.innerHTML =
      `<div class="tk-top"><span>Musique premium</span><span>2027</span></div>` +
      `<div class="tk-title">Abonnement mensuel</div>` +
      `<div class="tk-dash"></div>` +
      `<div class="tk-row"><span>Écouter sans pub</span><b>$$$</b></div>` +
      `<div class="tk-row"><span>Paroles et téléchargements</span><b>$$$</b></div>` +
      `<div class="tk-dash"></div>` +
      `<div class="tk-bar"></div>` +
      `<div class="tk-foot"><span>MAREA · 2027</span><span>PAIEMENT MENSUEL</span></div>` +
      `<div class="stamp">NON, MERCI</div>`;
    const stamp = ticket.querySelector(".stamp");
    ticketWrap.appendChild(ticket);
    center.appendChild(ticketWrap);

    // app scenes
    const card = el("div", "card", `<img src="${SHOTS}lyrics-desktop.jpg" alt="" />`);
    const cimg = card.querySelector("img");
    center.appendChild(card);
    const phone = el("div", "phone", '<img alt="" />');
    const pimg = phone.querySelector("img");
    center.appendChild(phone);
    makeChip();
    makeChip();

    // free lines
    const freeWrap = el("div", "layer");
    const freeLines = [
      el("div", "free-line", "Gratuit."),
      el("div", "free-line", "Sans pub."),
      el("div", "free-line", "Sans abonnement."),
    ];
    freeLines[0].id = "f1";
    freeLines[1].id = "f2";
    freeLines[2].id = "f3";
    freeLines.forEach((n) => freeWrap.appendChild(n));
    center.appendChild(freeWrap);

    const end = makeEnd();

    let curSrc = "";
    function setPhone(src) {
      if (curSrc !== src) {
        pimg.src = SHOTS + src;
        curSrc = src;
      }
    }

    function frame(t) {
      updateBg(t);
      const scene =
        t < TL.ticket
          ? "hook"
          : t < TL.splash
            ? "ticket"
            : t < TL.lyrics
              ? "splash"
              : t < TL.home
                ? "lyrics"
                : t < TL.player
                  ? "home"
                  : t < TL.free
                    ? "player"
                    : t < TL.end
                      ? "free"
                      : "end";
      const show = (node, on) => (node.style.display = on ? "block" : "none");
      show(hookWrap, scene === "hook");
      show(ticketWrap, scene === "ticket");
      show(splash, scene === "splash");
      show(card, scene === "lyrics");
      show(phone, scene === "home" || scene === "player");
      show(freeWrap, scene === "free");
      show(end.root, scene === "end");
      if (!["lyrics", "home", "player"].includes(scene)) hideChips();

      if (scene === "hook") {
        const local = t;
        setCap("Payer pour voir les *paroles* ?", local, { step: 40 });
        const sp = spring(clamp01(local / 560));
        btn.style.opacity = String(smooth(0, 130, local));
        btn.style.transform = `scale(${(0.58 + 0.42 * sp) * (1 + 0.02 * Math.sin(local / 240))}) rotate(${(1 - sp) * -10}deg)`;
        lbarOn.style.width = 16 + 84 * easeInOut(clamp01((local - 240) / 1050)) + "%";
        const nu = local - 520;
        const np = pop(clamp01(nu / 420));
        note.style.opacity = String(smooth(0, 160, nu));
        note.style.transform = `rotate(${-2 + Math.sin(local / 300) * 1.3}deg) scale(${0.8 + 0.2 * np})`;
        rays.style.opacity = String(0.16 * smooth(0, 300, local));
        rays.style.transform = `rotate(${local * 0.012}deg) scale(1)`;
        flash.style.opacity = "0";
      } else if (scene === "ticket") {
        const local = t - TL.ticket;
        setCap("Eh bien, c'est *non*.", local, { step: 30 });
        const sp = spring(clamp01(local / 520));
        const st = local - 500;
        const hit = clamp01(1 - st / 200);
        const shake = st >= 0 ? Math.sin(st / 22) * 7 * hit : 0;
        ticket.style.opacity = String(smooth(0, 120, local));
        ticket.style.transform = `translate(${shake}px, ${(1 - sp) * 120}px) rotate(${-3 + Math.sin(local / 280) * 0.7}deg) scale(${0.82 + 0.18 * sp})`;
        if (st >= 0) {
          const tsp = pop(clamp01(st / 380));
          stamp.style.opacity = String(smooth(0, 70, st));
          stamp.style.transform = `rotate(${-9 + (1 - tsp) * 10}deg) scale(${2.4 - 1.4 * tsp})`;
        } else stamp.style.opacity = "0";
        rays.style.opacity = "0";
        flash.style.opacity = "0";
      } else if (scene === "splash") {
        driveSplash(t - TL.splash, TL.lyrics - TL.splash);
        setCap("");
      } else if (scene === "lyrics") {
        const local = t - TL.lyrics;
        const dur = TL.home - TL.lyrics;
        const prog = clamp01(local / dur);
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        const sp = spring(clamp01(local / 540));
        card.style.opacity = String(smooth(0, 140, local));
        card.style.transform = `translateY(${(1 - sp) * 56 + 8 * easeInOut(prog)}px) scale(${0.92 + 0.08 * sp})`;
        cimg.style.transformOrigin = "72% 44%";
        cimg.style.transform = `scale(${1.015 + 0.085 * easeInOut(prog)})`;
        setCap("Suis les paroles, mot à *mot.*", local, { mode: "karaoke", step: 250 });
        driveChips(
          local,
          [
            { x: 290, y: 1384, t: "Synchronisé" },
            { x: 782, y: 1384, t: "Traduire" },
          ],
          t,
        );
      } else if (scene === "home") {
        const local = t - TL.home;
        const dur = TL.player - TL.home;
        const prog = clamp01(local / dur);
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        setPhone("home.png");
        const sp = spring(clamp01(local / 460));
        phone.style.opacity = String(smooth(0, 110, local));
        phone.style.transform = `translateY(${(1 - sp) * 76 - 10 * easeInOut(prog)}px) scale(${0.94 + 0.06 * sp})`;
        pimg.style.transformOrigin = "50% 30%";
        pimg.style.transform = `scale(${1 + 0.055 * easeInOut(prog)})`;
        setCap("Et tout le reste, *aussi*.", local, { step: 26 });
        driveChips(
          local,
          [
            { x: 150, y: 594, t: "Mixes" },
            { x: 930, y: 1290, t: "Favoris" },
          ],
          t,
        );
      } else if (scene === "player") {
        const local = t - TL.player;
        const dur = TL.free - TL.player;
        const prog = clamp01(local / dur);
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        setPhone("player.jpg");
        const sp = spring(clamp01(local / 460));
        phone.style.opacity = String(smooth(0, 110, local));
        phone.style.transform = `translateY(${(1 - sp) * 64 - 8 * easeInOut(prog)}px) scale(${0.95 + 0.05 * sp})`;
        pimg.style.transformOrigin = "50% 42%";
        pimg.style.transform = `scale(${1 + 0.055 * easeInOut(prog)})`;
        setCap("Appuie sur *play*.", local, { step: 30, size: 84 });
        driveChips(
          local,
          [
            { x: 150, y: 594, t: "Lecteur" },
            { x: 930, y: 1290, t: "File et EQ" },
          ],
          t,
        );
      } else if (scene === "free") {
        const local = t - TL.free;
        setCap("");
        flash.style.opacity = "0";
        rays.style.opacity = String(0.26 * smooth(0, 300, local));
        rays.style.transform = `rotate(${local * 0.01}deg) scale(1)`;
        const starts = [0, 150, 320];
        freeLines.forEach((node, i) => {
          const u = local - starts[i];
          const sp = spring(clamp01(u / 420));
          node.style.opacity = String(smooth(0, 100, u));
          node.style.transform = `translateY(${(1 - sp) * 44}px) scale(${0.9 + 0.1 * sp})`;
        });
      } else {
        setCap("");
        driveEnd(end, t - TL.end);
      }
      return true;
    }

    return { duration: TL.duration, palette: palette06, frame };
  }

  // ============================================================
  // 07 · "Tu paies encore pour la musique ?" (estilo tryrain)
  // ============================================================
  function build07() {
    const palette07 = [
      { t: 0, a: "#0ea5e9", b: "#84cc16" },
      { t: 1750, a: "#e4f77e", b: "#6b8f3a" },
      { t: 2900, a: "#fbbf24", b: "#92400e" },
      { t: 3950, a: "#fb7185", b: "#7f1d1d" },
      { t: 5000, a: "#a3e635", b: "#3f6212" },
      { t: 6100, a: "#a78bfa", b: "#4c1d95" },
      { t: 7150, a: "#e4f77e", b: "#5f7a33" },
      { t: 8350, a: "#e4f77e", b: "#5f7a33" },
    ];
    const TL = {
      home: 1750,
      search: 2900,
      album: 3950,
      lyrics: 5000,
      player: 6100,
      list: 7150,
      end: 8350,
      duration: 10400,
    };

    // hook
    const hookWrap = el("div", "layer");
    const hmark = el("img", "h7mark");
    hmark.src = MARK;
    hmark.alt = "";
    const hring = el("div", "h7ring");
    const hword = el("div", "h7word");
    hword.textContent = "Marea";
    hookWrap.appendChild(hring);
    hookWrap.appendChild(hmark);
    hookWrap.appendChild(hword);
    center.appendChild(hookWrap);

    // app scenes
    const phone = el("div", "phone", '<img alt="" />');
    const pimg = phone.querySelector("img");
    center.appendChild(phone);
    const card = el("div", "card", `<img src="${SHOTS}lyrics-desktop.jpg" alt="" />`);
    const cimg = card.querySelector("img");
    center.appendChild(card);
    makeChip();
    makeChip();

    // checklist
    const listWrap = el("div", "layer");
    const checks = [
      ["Gratuit", "acc"],
      ["Sans pub", ""],
      ["Sans abonnement", ""],
      ["Dans le navigateur", ""],
    ].map(([txt, cls], i) => {
      const row = el(
        "div",
        "check-line" + (cls ? " acc" : ""),
        `<span class="tick"></span><span>${txt}</span>`,
      );
      row.style.top = 540 + i * 148 + "px";
      listWrap.appendChild(row);
      return row;
    });
    const note7 = el("div", "serif-note7");
    note7.textContent = "Et rien à installer.";
    listWrap.appendChild(note7);
    center.appendChild(listWrap);

    const end = makeEnd();

    let curSrc = "";
    function setPhone(src) {
      if (curSrc !== src) {
        pimg.src = SHOTS + src;
        curSrc = src;
      }
    }

    function beat(t, local, dur, capText, imgSrc, chip, origin, useCard) {
      const prog = clamp01(local / dur);
      const sp = spring(clamp01(local / 420));
      const op = smooth(0, 100, local);
      const node = useCard ? card : phone;
      node.style.opacity = String(op);
      node.style.transform = `translateY(${(1 - sp) * 70 - 10 * easeInOut(prog)}px) scale(${0.94 + 0.06 * sp})`;
      if (!useCard) setPhone(imgSrc);
      const im = useCard ? cimg : pimg;
      im.style.transformOrigin = origin;
      im.style.transform = `scale(${1 + 0.06 * easeInOut(prog)})`;
      setCap(capText, local, { step: 34 });
      driveChips(local, [chip], t);
    }

    function frame(t) {
      updateBg(t);
      const scene =
        t < TL.home
          ? "hook"
          : t < TL.search
            ? "home"
            : t < TL.album
              ? "search"
              : t < TL.lyrics
                ? "album"
                : t < TL.player
                  ? "lyrics"
                  : t < TL.list
                    ? "player"
                    : t < TL.end
                      ? "list"
                      : "end";
      const show = (node, on) => (node.style.display = on ? "block" : "none");
      const inBeat = ["home", "search", "album", "lyrics", "player"].includes(scene);
      show(hookWrap, scene === "hook");
      show(phone, scene === "home" || scene === "search" || scene === "album" || scene === "player");
      show(card, scene === "lyrics");
      show(listWrap, scene === "list");
      show(end.root, scene === "end");
      if (!inBeat) hideChips();

      if (scene === "hook") {
        const local = t;
        flash.style.opacity = "0";
        if (local < 760) setCap("Tu paies encore pour la musique ?", local, { step: 34, size: 74 });
        else setCap("…quand ça peut être *gratuit* ?", local - 760, { step: 44, size: 80 });
        rays.style.opacity = String(0.42 * smooth(0, 300, local));
        rays.style.transform = `rotate(${local * 0.02}deg) scale(1)`;
        const u = local - 640;
        const sp = spring(clamp01(u / 620));
        hmark.style.opacity = String(smooth(0, 140, u));
        hmark.style.transform = `scale(${(0.4 + 0.6 * sp) * (1 + 0.014 * Math.sin(local / 280))}) rotate(${(1 - sp) * -14}deg)`;
        let ringOp = 0;
        let ringScale = 0.6;
        if (u > 0) {
          const rp = ((u + 80) % 520) / 520;
          ringOp = (1 - rp) * 0.55;
          ringScale = 0.62 + 1.3 * rp;
        }
        hring.style.opacity = String(ringOp);
        hring.style.transform = `scale(${ringScale})`;
        const wu = local - 1080;
        const wp = pop(clamp01(wu / 460));
        hword.style.opacity = String(smooth(0, 180, wu));
        hword.style.transform = `translateY(${(1 - wp) * 22}px)`;
      } else if (scene === "home") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(t, t - TL.home, TL.search - TL.home, "Mixes pour chaque *moment*.", "home.png", { x: 848, y: 544, t: "Daily Mix", st: 220 }, "50% 30%", false);
      } else if (scene === "search") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(t, t - TL.search, TL.album - TL.search, "Cherche n'importe quelle *chanson*.", "search.jpg", { x: 848, y: 544, t: "49 résultats", st: 220 }, "50% 22%", false);
      } else if (scene === "album") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(t, t - TL.album, TL.lyrics - TL.album, "Albums *complets*.", "album.jpg", { x: 848, y: 544, t: "Reproducir todo", st: 220 }, "50% 24%", false);
      } else if (scene === "lyrics") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(t, t - TL.lyrics, TL.player - TL.lyrics, "Paroles mot à *mot*.", null, { x: 886, y: 576, t: "Traduire", st: 240 }, "72% 44%", true);
      } else if (scene === "player") {
        flash.style.opacity = "0";
        rays.style.opacity = "0";
        beat(t, t - TL.player, TL.list - TL.player, "Appuie sur *play*.", "player.jpg", { x: 848, y: 544, t: "File et EQ", st: 220 }, "50% 42%", false);
      } else if (scene === "list") {
        const local = t - TL.list;
        setCap("");
        flash.style.opacity = "0";
        rays.style.opacity = String(0.22 * smooth(0, 300, local));
        rays.style.transform = `rotate(${local * 0.01}deg) scale(1)`;
        checks.forEach((node, i) => {
          const u = local - i * 160;
          const sp = spring(clamp01(u / 420));
          node.style.opacity = String(smooth(0, 100, u));
          node.style.transform = `translateX(${(1 - sp) * -56}px) scale(${0.92 + 0.08 * sp})`;
        });
        const nu = local - 730;
        const np = pop(clamp01(nu / 440));
        note7.style.opacity = String(smooth(0, 170, nu));
        note7.style.transform = `translateY(${(1 - np) * 20}px) scale(${0.9 + 0.1 * np})`;
      } else {
        setCap("");
        driveEnd(end, t - TL.end);
      }
      return true;
    }

    return { duration: TL.duration, palette: palette07, frame };
  }

  // ---------- boot ----------
  const builders = { "05": build05, "06": build06, "07": build07, ...(window.__V2_BUILDERS || {}) };
  const reel = (builders[video] || build05)();
  palette = reel.palette;

  window.__frame = (t) => {
    t = Math.max(0, Math.min(reel.duration - 1, t));
    reel.frame(t);
    return true;
  };
  window.__duration = reel.duration;
  window.__fps = FPS;

  const FONT_FACES = [
    '800 76px "Inter Tight Var"',
    '600 27px "Inter Var"',
    'italic 400 82px "Instrument Serif"',
  ];
  (async () => {
    try {
      await Promise.all(
        FONT_FACES.map((f) => document.fonts.load(f, "Marea áéíóúñ¿?¡…·")),
      );
    } catch {
      /* ignore */
    }
    await document.fonts.ready;
    window.__frame(0);
    window.__ready = true;
  })();
})();
