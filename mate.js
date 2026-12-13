/* Chess Essentials — "nuke" checkmate show, a just-for-fun option (off by default).
 * When a mate appears in the move list (the move ends with "#"), the screen goes black, a bomber flies over a
 * city, drops a bomb, a mushroom cloud rises and a huge CHECK MATE slams in. Click or any key skips it.
 * Client-side only: reads the move list that is already on the page, after the move is played. Nothing is
 * analysed, suggested or sent. Everything is drawn here (SVG/CSS) and the sound is synthesised.
 */
(() => {
  'use strict';
  if (window.__cfxMate) return;
  const { DEFAULTS } = globalThis.CFX;
  let S = { ...DEFAULTS };
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  const OWN_PAGE = location.protocol === 'chrome-extension:';
  const BOARD = 'wc-chess-board, chess-board';
  const num = (v, d) => (Number.isFinite(+v) ? +v : d);
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- sound (WebAudio, no files) ----------
  function makeAudio(vol) {
    if (!(vol > 0)) return null;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
      const master = ac.createGain(); master.gain.value = vol; master.connect(comp);
      const noiseBuf = (dur, pow) => {
        const len = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0, last = 0; i < len; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = last * Math.pow(1 - i / len, pow); }
        return b;
      };
      return {
        ac, master,
        engine(at, dur) { // two detuned saws through a low-pass, panned left to right
          const t = ac.currentTime + at / 1000, d = dur / 1000;
          const g = ac.createGain(), f = ac.createBiquadFilter(), pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
          f.type = 'lowpass'; f.frequency.value = 380;
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + d * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
          f.connect(g); if (pan) { g.connect(pan); pan.connect(master); pan.pan.setValueAtTime(-0.9, t); pan.pan.linearRampToValueAtTime(0.9, t + d); } else g.connect(master);
          for (const hz of [52, 55.5, 104]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(t); o.stop(t + d); }
        },
        whistle(at, dur) {
          const t = ac.currentTime + at / 1000, d = dur / 1000, o = ac.createOscillator(), g = ac.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(330, t + d);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + d * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
          o.connect(g); g.connect(master); o.start(t); o.stop(t + d);
        },
        boom(at) {
          const t = ac.currentTime + at / 1000;
          const src = ac.createBufferSource(); src.buffer = noiseBuf(5, 2.2);
          const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(90, t + 3.5);
          const g = ac.createGain(); g.gain.setValueAtTime(1.6, t);
          src.connect(f); f.connect(g); g.connect(master); src.start(t);
          const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine';
          o.frequency.setValueAtTime(80, t); o.frequency.exponentialRampToValueAtTime(24, t + 2);
          og.gain.setValueAtTime(1.2, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
          o.connect(og); og.connect(master); o.start(t); o.stop(t + 2.5);
          const c = ac.createBufferSource(); c.buffer = noiseBuf(0.5, 3);
          const cf = ac.createBiquadFilter(); cf.type = 'highpass'; cf.frequency.value = 1800;
          const cg = ac.createGain(); cg.gain.value = 0.7; c.connect(cf); cf.connect(cg); cg.connect(master); c.start(t);
        },
        slam(at) {
          const t = ac.currentTime + at / 1000, o = ac.createOscillator(), g = ac.createGain();
          o.type = 'triangle'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.35);
          g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
          o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.45);
        },
        stop(fade = 0.4) {
          const t = ac.currentTime;
          try { master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + fade); } catch (_) {}
          setTimeout(() => ac.close().catch(() => {}), fade * 1000 + 200);
        }
      };
    } catch (_) { return null; }
  }

  // ---------- drawings ----------
  const PLANE = `<svg viewBox="0 0 200 64" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="cfxm-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c3ccd8"/><stop offset=".45" stop-color="#7d8794"/><stop offset="1" stop-color="#2c3139"/></linearGradient>
    <linearGradient id="cfxm-wing" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d6672"/><stop offset="1" stop-color="#262a31"/></linearGradient></defs>
    <path d="M102 27 L120 27 L94 8 L84 8 Z" fill="#3a4049"/>
    <rect x="88" y="14" width="10" height="5" rx="2.5" fill="#4a515c"/>
    <path d="M12 30 L32 26 L22 4 L11 4 Z" fill="url(#cfxm-wing)"/>
    <path d="M8 31 Q 22 22 62 22.5 L 168 23.5 Q 191 26 197 31 Q 191 36 168 38 L 62 39 Q 22 39 8 31 Z" fill="url(#cfxm-body)"/>
    <path d="M170 25 Q 187 26.5 193 30 L 172 30 Z" fill="#9fd3ff" opacity=".85"/>
    <path d="M60 25 L150 25.5" stroke="#e6edf5" stroke-width="1" opacity=".5"/>
    <rect x="94" y="36" width="18" height="2.4" rx="1" fill="#1a1d22"/>
    <path d="M9 33 L36 33 L20 43 L8 43 Z" fill="url(#cfxm-wing)"/>
    <path d="M96 32 L124 32 L82 58 L66 58 Z" fill="url(#cfxm-wing)"/>
    <rect x="96" y="38" width="14" height="6" rx="3" fill="#4a515c"/><rect x="80" y="47" width="13" height="5.5" rx="2.7" fill="#4a515c"/>
    <ellipse class="cfxm-prop" cx="110.5" cy="41" rx="1.6" ry="8" fill="#cfd6df" opacity=".35"/>
    <ellipse class="cfxm-prop" cx="93.5" cy="49.7" rx="1.6" ry="8" fill="#cfd6df" opacity=".35"/>
    <circle class="cfxm-nav" cx="12" cy="5" r="2.2" fill="#ff3b3b"/>
  </svg>`;
  const BOMB = `<svg viewBox="0 0 64 26" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="cfxm-bomb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9c2cc"/><stop offset=".5" stop-color="#5b636e"/><stop offset="1" stop-color="#22262c"/></linearGradient></defs>
    <path d="M2 4 L14 9 L14 17 L2 22 Z" fill="#3a4049"/><rect x="1" y="11" width="13" height="4" fill="#3a4049"/>
    <path d="M12 13 Q 12 4 34 4 Q 60 4 63 13 Q 60 22 34 22 Q 12 22 12 13 Z" fill="url(#cfxm-bomb)"/>
    <rect x="40" y="4.6" width="3" height="16.8" fill="#e8c21c" opacity=".9"/>
  </svg>`;

  function skyline(w) { // random city silhouette with lit windows, as an SVG string
    let x = 0, b = '', win = '';
    while (x < w) {
      const bw = rand(18, 52), bh = rand(30, 120);
      b += `<rect x="${x.toFixed(1)}" y="${(200 - bh).toFixed(1)}" width="${(bw + 1).toFixed(1)}" height="${bh.toFixed(1)}"/>`;
      if (Math.random() < 0.25) b += `<rect x="${(x + bw / 2 - 1).toFixed(1)}" y="${(200 - bh - rand(8, 22)).toFixed(1)}" width="2" height="30"/>`;
      for (let wy = 200 - bh + 8; wy < 190; wy += 9) for (let wx = x + 5; wx < x + bw - 5; wx += 8)
        if (Math.random() < 0.22) win += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="3" height="4"/>`;
      x += bw + rand(0, 6);
    }
    return `<svg viewBox="0 0 ${w} 200" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      <g fill="#05060a">${b}<rect x="0" y="196" width="${w}" height="4"/></g><g class="cfxm-win" fill="#ffd27a" opacity=".75">${win}</g></svg>`;
  }

  const CSS = `
  #cfx-mate{position:fixed;inset:0;z-index:2147483646;overflow:hidden;cursor:pointer;contain:strict;
    background:#000;font-family:Impact,'Anton','Arial Black','Segoe UI Black',system-ui,sans-serif}
  #cfx-mate *{box-sizing:border-box;pointer-events:none}
  #cfx-mate .m-scene{position:absolute;inset:0}
  #cfx-mate .m-sky{position:absolute;inset:0;background:linear-gradient(#000 0%,#03040c 45%,#0d1230 86%,#1a1630 100%)}
  #cfx-mate .m-star{position:absolute;width:2px;height:2px;border-radius:50%;background:#fff}
  #cfx-mate .m-glow{position:absolute;inset:0;opacity:0;background:radial-gradient(70vmax 55vmax at 50% 90%,#ffb347 0%,#ff5a1f 25%,#8a1f0a 50%,transparent 72%)}
  #cfx-mate .m-abs{position:absolute;left:0;top:0;will-change:transform}
  #cfx-mate .m-plane{width:26vw;top:9vh}
  #cfx-mate .m-plane svg,#cfx-mate .m-bomb svg,#cfx-mate .m-city svg{display:block;width:100%;height:100%}
  #cfx-mate .m-bomb{width:3.4vw;height:1.4vw;margin:-.7vw 0 0 -1.7vw}
  #cfx-mate .m-ball{position:absolute;border-radius:50%;transform:translate(-50%,-50%)}
  #cfx-mate .m-stem{position:absolute;width:11vmin;margin-left:-5.5vmin;transform-origin:50% 100%;border-radius:45% 45% 20% 20%/12% 12% 6% 6%;
    background:linear-gradient(to top,#fff1b0 0%,#ff9d2e 10%,#c4481c 30%,#6d3a2c 62%,#7d5a4a 100%);filter:blur(1.5px)}
  #cfx-mate .m-cap{position:absolute;width:0;height:0}
  #cfx-mate .m-puff{position:absolute;border-radius:50%;transform:translate(-50%,-50%);
    background:radial-gradient(circle at 50% 62%,#fff3c0 0%,#ffb13b 16%,#e0531c 36%,#8a3a26 58%,rgba(70,48,42,.9) 76%,rgba(70,48,42,0) 100%);filter:blur(3px)}
  #cfx-mate .m-ring{position:absolute;border-radius:50%;transform:translate(-50%,-50%);border:.5vmin solid rgba(255,240,215,.75);filter:blur(1px)}
  #cfx-mate .m-dust{position:absolute;width:130vw;height:16vh;margin-left:-65vw;margin-top:-8vh;border-radius:50%;
    background:radial-gradient(closest-side,#9a6a4d 0%,#5d3f33 55%,transparent 100%);filter:blur(6px)}
  #cfx-mate .m-city{position:absolute;left:-3vw;right:-3vw;bottom:0;height:24vh}
  #cfx-mate .m-flash{position:absolute;inset:0;background:#fff;opacity:0}
  #cfx-mate .m-dot{position:absolute;width:.8vmin;height:.8vmin;border-radius:50%;background:#ffcf6b;box-shadow:0 0 1vmin #ff7a1a}
  #cfx-mate .m-text{position:absolute;left:0;right:0;top:46%;transform:translateY(-50%);text-align:center;white-space:nowrap;
    font-size:min(15vw,22vh);font-weight:900;line-height:1;letter-spacing:.02em;
    filter:drop-shadow(0 0 1.5vmin #ff7a1a) drop-shadow(0 0 5vmin #ff3d00) drop-shadow(0 .6vmin 0 #2a0700)}
  #cfx-mate .m-text span{display:inline-block;color:transparent;-webkit-text-stroke:.35vmin #3a0b00;
    background:linear-gradient(180deg,#ffffff 0%,#fff2a8 30%,#ffb02e 58%,#ff4a12 82%,#b31800 100%);-webkit-background-clip:text;background-clip:text}
  #cfx-mate .m-text span.sp{width:.35em}
  `;

  let playing = null;
  // effects to choose from on the "Checkmate" page; only the nuke so far
  const EFFECTS = { nuke };
  function play(opt = {}) {
    const o = { ...S, ...opt };
    return (EFFECTS[o.mateEffect] || nuke)(o);
  }
  function nuke(o) {
    if (playing) return playing;
    const reduced = o.reduceMotion && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const text = String(o.mateText || 'CHECK MATE').slice(0, 24) || 'CHECK MATE';
    const vw = innerWidth / 100, vh = innerHeight / 100, vmin = Math.min(vw, vh);
    const root = document.createElement('div'); root.id = 'cfx-mate';
    root.setAttribute('aria-label', text); root.setAttribute('role', 'img');
    const st = document.createElement('style'); st.textContent = CSS; root.append(st);
    const scene = document.createElement('div'); scene.className = 'm-scene'; root.append(scene);
    const add = (cls, parent = scene, html = '') => { const e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; parent.append(e); return e; };
    const anims = [];
    const A = (el, kf, opts) => { const a = el.animate(kf, { fill: 'both', ...opts }); anims.push(a); return a; };
    (document.body || document.documentElement).append(root);

    const audio = o.mateSound ? makeAudio(num(o.mateVolume, 0.6)) : null;
    let ended = false;
    const finish = (fast) => {
      if (ended) return; ended = true;
      if (audio) audio.stop(fast ? 0.25 : 0.8);
      root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fast ? 260 : 900, fill: 'forwards' }).onfinish = () => {
        root.remove(); playing = null; removeEventListener('keydown', onKey, true); clearTimeout(timer);
      };
    };
    const onKey = (e) => { e.stopPropagation(); finish(true); };
    root.addEventListener('click', () => finish(true));
    addEventListener('keydown', onKey, true);

    A(root, [{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
    const sky = add('m-sky');
    for (let i = 0; i < 70; i++) {
      const s = add('m-star', sky); s.style.left = rand(0, 100) + '%'; s.style.top = rand(0, 70) + '%';
      s.style.opacity = rand(0.2, 0.9).toFixed(2); if (Math.random() < 0.3) s.style.width = s.style.height = '3px';
    }
    const glow = add('m-glow');

    // text only, for people who asked the browser for less motion
    const words = () => {
      const t = add('m-text', root);
      for (const ch of text) { const s = document.createElement('span'); if (ch === ' ') s.className = 'sp'; else s.textContent = ch; t.append(s); }
      return t;
    };
    let timer;
    if (reduced) {
      const t = words(); A(t, [{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 400 });
      timer = setTimeout(() => finish(false), 3200);
      return (playing = { root, finish, reduced: true });
    }

    // timeline (ms)
    const T_PLANE = 350, PLANE_DUR = 3500, GY = 87; // GY: ground line in vh
    const planeW = 26 * vw, x0 = -32 * vw, x1 = 112 * vw;
    const bayX0 = 43 * vw, impactX = 50 * vw;
    const T_DROP = T_PLANE + ((bayX0 - planeW * 0.52) - x0) / (x1 - x0) * PLANE_DUR, FALL = 1450, T_HIT = T_DROP + FALL;
    const T_TEXT = T_HIT + 650, T_END = T_TEXT + 4600;

    // the explosion sits behind the city: cloud layer first, then the skyline
    const boom = add('m-abs'); boom.style.cssText = `left:0;top:0;width:100%;height:100%`;
    const city = add('m-city', scene, skyline(1600));
    const winG = city.querySelector('.cfxm-win');

    // plane
    const plane = add('m-abs m-plane', scene, PLANE);
    A(plane, [{ transform: `translate(${x0}px,0)` }, { transform: `translate(${(x0 + x1) / 2}px,${-1 * vh}px)` }, { transform: `translate(${x1}px,0)` }],
      { duration: PLANE_DUR, delay: T_PLANE, easing: 'linear' });
    for (const p of plane.querySelectorAll('.cfxm-prop')) A(p, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(.15)' }, { transform: 'scaleY(1)' }],
      { duration: 70, iterations: Infinity, delay: 0, fill: 'none' });
    const nav = plane.querySelector('.cfxm-nav'); if (nav) A(nav, [{ opacity: 1 }, { opacity: 0.1 }], { duration: 420, iterations: Infinity, direction: 'alternate' });
    if (audio) audio.engine(T_PLANE, PLANE_DUR);

    // bomb: x slows down (drag), y speeds up (gravity), nose turns down
    const planeTop = 9 * vh, planeH = planeW * 64 / 200;
    const bx = add('m-abs'), by = add('m-abs', bx), bomb = add('m-bomb', by, BOMB);
    bx.style.opacity = '0';
    A(bx, [{ transform: `translate(${bayX0}px,0)`, opacity: 1 }, { transform: `translate(${impactX}px,0)`, opacity: 1 }],
      { duration: FALL, delay: T_DROP, easing: 'cubic-bezier(.15,.7,.35,1)', fill: 'forwards' });
    A(by, [{ transform: `translate(0,${planeTop + planeH * 0.62}px)` }, { transform: `translate(0,${GY * vh}px)` }],
      { duration: FALL, delay: T_DROP, easing: 'cubic-bezier(.55,0,1,.6)' });
    A(bomb, [{ transform: 'rotate(4deg)' }, { transform: 'rotate(78deg)' }], { duration: FALL, delay: T_DROP, easing: 'ease-in' });
    A(by, [{ opacity: 1 }, { opacity: 0 }], { duration: 40, delay: T_HIT, fill: 'forwards' });
    if (audio) audio.whistle(T_DROP + 150, FALL - 150);

    // ---- impact ----
    const cx = impactX, gy = GY * vh;
    if (audio) audio.boom(T_HIT);
    const flash = add('m-flash', root);
    A(flash, o.mateFlash !== false
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 0.85, offset: 0.2 }, { opacity: 0 }]
      : [{ opacity: 0 }, { opacity: 0.18, offset: 0.1 }, { opacity: 0 }], { duration: 1300, delay: T_HIT, easing: 'ease-out' });
    if (o.mateFlash === false) flash.style.background = '#ff8a3d';
    A(glow, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0.55 }], { duration: 5000, delay: T_HIT, easing: 'ease-out' });
    if (winG) A(winG, [{ opacity: 0.75 }, { opacity: 0 }], { duration: 250, delay: T_HIT + 120 }); // blackout

    // shake
    const shake = [];
    for (let i = 0; i <= 14; i++) { const k = 1 - i / 14, a = 2.2 * vmin * k * k; shake.push({ transform: `translate(${rand(-a, a)}px,${rand(-a, a)}px)` }); }
    shake[shake.length - 1] = { transform: 'translate(0,0)' };
    A(scene, shake, { duration: 1500, delay: T_HIT, easing: 'linear', fill: 'none' });

    // fireball at the ground
    const ball = add('m-ball', boom); const B = 30 * vmin;
    ball.style.cssText += `;left:${cx}px;top:${gy}px;width:${B}px;height:${B}px;background:radial-gradient(circle,#fff 0%,#fffbe0 18%,#ffd24a 36%,#ff7a1a 56%,#c8320f 70%,transparent 74%)`;
    A(ball, [{ transform: 'translate(-50%,-50%) scale(0)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.25 },
      { transform: `translate(-50%,-50%) translateY(${-12 * vh}px) scale(.9)`, opacity: 0.9, offset: 0.55 },
      { transform: `translate(-50%,-50%) translateY(${-30 * vh}px) scale(.7)`, opacity: 0 }], { duration: 2400, delay: T_HIT, easing: 'ease-out' });

    // ground dust skirt and shockwaves
    const dust = add('m-dust', boom); dust.style.left = cx + 'px'; dust.style.top = gy + 'px';
    A(dust, [{ transform: 'scaleX(0) scaleY(.3)', opacity: 0 }, { transform: 'scaleX(.55) scaleY(.8)', opacity: 0.95, offset: 0.3 }, { transform: 'scaleX(1) scaleY(1)', opacity: 0.85 }],
      { duration: 3200, delay: T_HIT + 80, easing: 'cubic-bezier(.2,.8,.3,1)' });
    const wave = (delay, w, h, scale, dur, color) => {
      const r = add('m-ring', boom); r.style.cssText += `;left:${cx}px;top:${gy}px;width:${w}px;height:${h}px` + (color ? `;border-color:${color}` : '');
      A(r, [{ transform: 'translate(-50%,-50%) scale(.1)', opacity: 1 }, { transform: `translate(-50%,-50%) scale(${scale})`, opacity: 0 }], { duration: dur, delay, easing: 'cubic-bezier(.1,.8,.3,1)' });
    };
    wave(T_HIT, 14 * vmin, 3 * vmin, 14, 1700);
    wave(T_HIT + 40, 22 * vmin, 22 * vmin, 6, 1100, 'rgba(255,255,255,.55)');

    // mushroom: stem grows, cap rises and spreads, a ring cloud forms around the stem
    const RISE = 3600, TOP = 40 * vh; // cap ends TOP px above the ground
    const stem = add('m-stem', boom); stem.style.left = cx + 'px'; stem.style.top = (gy - TOP) + 'px'; stem.style.height = TOP + 'px';
    A(stem, [{ transform: 'scaleY(0) scaleX(.6)', opacity: 0 }, { transform: 'scaleY(.35) scaleX(1.2)', opacity: 1, offset: 0.15 }, { transform: 'scaleY(1) scaleX(1)', opacity: 1 }],
      { duration: RISE, delay: T_HIT + 150, easing: 'cubic-bezier(.2,.7,.3,1)' });
    A(stem, [{ filter: 'blur(1.5px) brightness(1.8)' }, { filter: 'blur(2px) brightness(.85)' }], { duration: 5000, delay: T_HIT + 150, fill: 'forwards' });
    const cap = add('m-cap', boom); cap.style.left = cx + 'px'; cap.style.top = gy + 'px';
    A(cap, [{ transform: 'translateY(0) scale(.25)', opacity: 0 }, { transform: `translateY(${-TOP * 0.35}px) scale(.6)`, opacity: 1, offset: 0.15 },
      { transform: `translateY(${-TOP}px) scale(1)`, opacity: 1 }], { duration: RISE, delay: T_HIT + 150, easing: 'cubic-bezier(.2,.7,.3,1)' });
    A(cap, [{ filter: 'brightness(2)' }, { filter: 'brightness(1)', offset: 0.4 }, { filter: 'brightness(.95)' }], { duration: 6000, delay: T_HIT + 150, fill: 'both' });
    // a dome of overlapping puffs, slightly different every time
    const PUFFS = [[0, 4, 20], [0, 10, 13]];
    for (let i = 0; i < 16; i++) { const a = Math.PI * (i / 15), r = rand(10, 15); PUFFS.push([Math.cos(a) * 24 * rand(0.85, 1.05), 5 - Math.sin(a) * 15 * rand(0.8, 1.1), r]); }
    for (let i = 0; i < 6; i++) PUFFS.push([rand(-14, 14), rand(-8, 6), rand(9, 14)]);
    PUFFS.forEach(([x, y, r], i) => {
      const p = add('m-puff', cap); p.style.left = x * vmin + 'px'; p.style.top = y * vmin + 'px'; p.style.width = p.style.height = 2 * r * vmin + 'px';
      A(p, [{ transform: `translate(-50%,-50%) rotate(0deg) scale(1)` }, { transform: `translate(-50%,-50%) rotate(${i % 2 ? 40 : -40}deg) scale(1.12)` }],
        { duration: 5000 + i * 200, delay: T_HIT + 150, easing: 'ease-in-out', direction: 'alternate', iterations: 2 });
    });
    const under = add('m-ring', cap); // dark underside of the cap
    under.style.cssText += `;left:0;top:${9 * vmin}px;width:${52 * vmin}px;height:${12 * vmin}px;border:none;background:radial-gradient(closest-side,#3b2622 30%,transparent 100%)`;
    const ringCloud = add('m-ring', boom);
    ringCloud.style.cssText += `;left:${cx}px;top:${gy - TOP * 0.5}px;width:${30 * vmin}px;height:${5 * vmin}px;border-width:${1.1 * vmin}px;border-color:rgba(240,225,210,.55)`;
    A(ringCloud, [{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0.9, offset: 0.4 }, { transform: 'translate(-50%,-50%) scale(1.35)', opacity: 0 }],
      { duration: 3000, delay: T_HIT + 1300, easing: 'ease-out' });

    // debris and embers
    for (let i = 0; i < 46; i++) {
      const d = add('m-dot', boom); d.style.left = cx + 'px'; d.style.top = gy + 'px'; d.style.opacity = '0';
      const ang = rand(-Math.PI * 0.95, -Math.PI * 0.05), sp = rand(14, 48) * vmin, g = rand(50, 90) * vmin, kf = [];
      for (let k = 0; k <= 8; k++) { const t = k / 8; kf.push({ transform: `translate(${Math.cos(ang) * sp * t}px,${Math.sin(ang) * sp * t + g * t * t}px) scale(${1 - t * 0.6})`, opacity: 1 - t * t }); }
      A(d, kf, { duration: rand(1100, 2000), delay: T_HIT + rand(0, 200), easing: 'linear', fill: 'forwards' });
    }
    for (let i = 0; i < 26; i++) {
      const e = add('m-dot', boom); e.style.left = cx + rand(-24, 24) * vmin + 'px'; e.style.top = gy - TOP + rand(-6, 10) * vmin + 'px';
      A(e, [{ transform: 'translate(0,0)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(${rand(-6, 6) * vmin}px,${-rand(10, 25) * vmin}px)`, opacity: 0 }],
        { duration: rand(1800, 3200), delay: T_HIT + 1600 + rand(0, 2400), easing: 'ease-out' });
    }

    // CHECK MATE: letters slam in one by one, then the whole word throbs
    const t = words(), letters = [...t.children];
    letters.forEach((s, i) => {
      A(s, [{ transform: 'translateY(-30%) scale(4) rotate(-8deg)', opacity: 0 }, { transform: 'translateY(4%) scale(.92) rotate(0)', opacity: 1, offset: 0.7 },
        { transform: 'translateY(0) scale(1) rotate(0)', opacity: 1 }], { duration: 380, delay: T_TEXT + i * 70, easing: 'cubic-bezier(.5,0,.75,0)' });
    });
    const landed = T_TEXT + (letters.length - 1) * 70 + 300;
    if (audio) { letters.forEach((s, i) => { if (s.textContent && (i % 2 === 0 || i === letters.length - 1)) audio.slam(T_TEXT + i * 70 + 270); }); }
    const tShake = [];
    for (let i = 0; i <= 8; i++) { const a = 1.4 * vmin * (1 - i / 8); tShake.push({ transform: `translateY(-50%) translate(${rand(-a, a)}px,${rand(-a, a)}px)` }); }
    tShake[tShake.length - 1] = { transform: 'translateY(-50%)' };
    A(t, tShake, { duration: 500, delay: landed, easing: 'linear' });
    A(t, [{ filter: 'drop-shadow(0 0 1.5vmin #ff7a1a) drop-shadow(0 0 5vmin #ff3d00) drop-shadow(0 .6vmin 0 #2a0700) brightness(1.6)' },
      { filter: 'drop-shadow(0 0 1.5vmin #ff7a1a) drop-shadow(0 0 5vmin #ff3d00) drop-shadow(0 .6vmin 0 #2a0700) brightness(1)' }],
      { duration: 900, delay: landed, easing: 'ease-out', fill: 'none' });

    timer = setTimeout(() => finish(false), T_END);
    return (playing = { root, finish, reduced: false, times: { T_DROP, T_HIT, T_TEXT, T_END } });
  }

  // ---------- spotting a mate in the move list ----------
  const LISTS = ['wc-simple-move-list', 'vertical-move-list', 'wc-vertical-move-list', '.move-list-component', '[class*="move-list"]'];
  const movesIn = (list) => {
    let nodes = list.querySelectorAll('.node.main-line-ply');
    if (!nodes.length) nodes = list.querySelectorAll('.node');
    if (!nodes.length) nodes = list.querySelectorAll('[data-ply], [data-node]');
    return nodes;
  };
  const GAME_PATH = /^\/(game|play|live|daily|computer)(\/|$)/;
  function lastMove() {
    // the first move list (most specific kind first) that holds moves; a page can have empty ones too
    let list = null, nodes = null;
    for (const sel of LISTS) {
      for (const l of document.querySelectorAll(sel)) { const n = movesIn(l); if (n.length) { list = l; nodes = n; break; } }
      if (list) break;
    }
    if (!list) return null;
    const el = nodes[nodes.length - 1];
    const fig = [...el.querySelectorAll('[data-figurine]')].map((f) => f.getAttribute('data-figurine')).join('');
    const text = fig + (el.textContent || '').trim();
    let side = null; const c = el.classList;
    if (c.contains('white-move') || c.contains('white')) side = 'w';
    else if (c.contains('black-move') || c.contains('black')) side = 'b';
    else {
      const ply = +el.getAttribute('data-ply');
      side = Number.isFinite(ply) && ply > 0 ? (ply % 2 ? 'w' : 'b') : (nodes.length % 2 ? 'w' : 'b');
    }
    return { list, n: nodes.length, text, side };
  }
  let prev = null, watchTimer = 0;
  const done = new WeakMap(); // list -> number of moves a show was already played for
  function tick() {
    if (!S.enabled || !S.mateFx || document.hidden) { prev = null; return; }
    if (S.mateScope !== 'all' && !GAME_PATH.test(location.pathname)) { prev = null; return; }
    const m = lastMove();
    if (!m) { prev = null; return; }
    const p = prev; prev = m;
    // only a move that has just been played on this list counts: not a finished game opened later
    if (!p || p.list !== m.list || m.n < p.n || m.n - p.n > 2 || (m.n === p.n && m.text === p.text)) return;
    if (!/#/.test(m.text) || done.get(m.list) === m.n) return;
    if (S.mateWho !== 'any') {
      const board = document.querySelector(BOARD);
      const bottom = board && board.classList.contains('flipped') ? 'b' : 'w';
      if (m.side !== bottom) return;
    }
    done.set(m.list, m.n);
    play();
  }
  function watch() {
    const on = S.enabled && S.mateFx && !OWN_PAGE;
    if (on && !watchTimer) watchTimer = setInterval(tick, 500);
    if (!on && watchTimer) { clearInterval(watchTimer); watchTimer = 0; prev = null; }
  }

  if (hasChrome) {
    chrome.storage.sync.get(DEFAULTS, (v) => { S = { ...DEFAULTS, ...v }; watch(); });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'sync') return;
      for (const k in ch) S[k] = ch[k].newValue === undefined ? DEFAULTS[k] : ch[k].newValue;
      watch();
    });
  } else watch();

  window.__cfxMate = { play, lastMove, get playing() { return playing; } };
})();
