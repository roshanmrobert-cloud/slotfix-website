import * as THREE from './vendor/three.module.min.js';
import { I18N } from './i18n.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none)').matches;

/* ---------- Sound engine (Web Audio, unlocked on first tap/click) ---------- */
const SFX = (() => {
  const names = ['hover', 'press', 'toggle', 'success', 'step', 'whoosh', 'chirp', 'pop'];
  const vol = { hover: .07, press: .22, toggle: .2, success: .26, step: .09, whoosh: .16, chirp: .18, pop: .2 };
  let ctx, buffers = {}, unlocked = false, last = {};
  let on = localStorage.getItem('slotfix-sound') !== 'off';
  async function unlock() {
    if (unlocked) return; unlocked = true;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    await Promise.all(names.map(async n => {
      try { const r = await fetch(`sfx/${n}.mp3`); buffers[n] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch {}
    }));
  }
  function play(name, gap = 60) {
    if (!on || !ctx || !buffers[name]) return;
    const now = performance.now(); if (now - (last[name] || 0) < gap) return; last[name] = now;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffers[name]; g.gain.value = vol[name]; src.connect(g).connect(ctx.destination); src.start();
  }
  const set = v => { on = v; localStorage.setItem('slotfix-sound', v ? 'on' : 'off'); };
  return { unlock, play, set, get on() { return on; } };
})();
['pointerdown', 'keydown'].forEach(e => addEventListener(e, () => SFX.unlock(), { once: true, passive: true }));
const soundBtn = $('#sound');
soundBtn.setAttribute('aria-pressed', SFX.on);
soundBtn.addEventListener('click', async () => { await SFX.unlock(); SFX.set(!SFX.on); soundBtn.setAttribute('aria-pressed', SFX.on); SFX.play('toggle', 0); });
$$('[data-sfx]').forEach(el => {
  const kind = el.dataset.sfx;
  if (kind === 'hover') el.addEventListener('pointerenter', () => SFX.play('hover', 90));
  if (kind === 'press') { el.addEventListener('pointerenter', () => SFX.play('hover', 90)); el.addEventListener('click', () => SFX.play('press', 0)); }
  if (kind === 'toggle') el.addEventListener('toggle', () => SFX.play('toggle', 0));
});

/* ---------- Cursor, magnetic buttons, tilt cards ---------- */
if (!touch) {
  const cur = $('.cursor'); let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
  addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; }, { passive: true });
  (function loop() { cx += (x - cx) * .18; cy += (y - cy) * .18; cur.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); })();
  $$('a,button,summary,.tilt,.plan').forEach(el => { el.addEventListener('pointerenter', () => cur.classList.add('big')); el.addEventListener('pointerleave', () => cur.classList.remove('big')); });
  $$('.magnetic').forEach(el => {
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * .3, y: (e.clientY - r.top - r.height / 2) * .4, duration: .4 }); });
    el.addEventListener('pointerleave', () => gsap.to(el, { x: 0, y: 0, duration: .6, ease: 'elastic.out(1,.4)' }));
  });
  $$('.tilt').forEach(el => {
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5; el.style.transform = `rotateY(${px * 16}deg) rotateX(${-py * 16}deg)`; });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

/* ---------- Hero orb (Three.js particles) ---------- */
const orb = (() => {
  const canvas = $('#orb');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, .1, 100);
  camera.position.z = 6;
  const N = touch ? 3500 : 7000, pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {   // fibonacci sphere
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), t = i * 2.39996;
    pos.set([Math.cos(t) * r, y, Math.sin(t) * r], i * 3); seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const uni = { uTime: { value: 0 }, uMouse: { value: new THREE.Vector2() }, uScroll: { value: 0 }, uPx: { value: renderer.getPixelRatio() } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime, uScroll, uPx; uniform vec2 uMouse; attribute float seed; varying float vMix; varying float vA;
      void main(){
        vec3 p = position;
        float n = sin(p.x*3.1+uTime*.9)*sin(p.y*2.7+uTime*.7)*sin(p.z*3.3+uTime*.8);
        float ring = smoothstep(.0,1.,uScroll);
        p *= 1.38 + n*.26 + seed*.06;
        p.y = mix(p.y, p.y*.18, ring);                 // flattens into a ring (a clock face) on scroll
        p.xz *= 1. + ring*.55;
        p.xy += uMouse*.25;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = (1.6 + seed*2.4) * uPx * (6./-mv.z);
        vMix = seed; vA = .55 + n*.45;
      }`,
    fragmentShader: `
      varying float vMix; varying float vA;
      void main(){
        float d = length(gl_PointCoord-.5); if(d>.5) discard;
        vec3 lime = vec3(.78,1.,.24), violet = vec3(.48,.36,1.);
        gl_FragColor = vec4(mix(violet, lime, smoothstep(.55,1.,vMix)), (1.-d*2.)*vA);
      }`
  });
  const pts = new THREE.Points(geo, mat); pts.position.x = innerWidth > 860 ? 1.6 : 0; scene.add(pts);
  function size() { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); pts.position.x = innerWidth > 860 ? 2.3 : 0; pts.position.y = innerWidth > 860 ? 0 : -1.2; }
  size(); addEventListener('resize', size);
  let mx = 0, my = 0; addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = -(e.clientY / innerHeight - .5); }, { passive: true });
  let visible = true; new IntersectionObserver(([e]) => visible = e.isIntersecting).observe(canvas);
  const clock = new THREE.Clock();
  (function tick() {
    requestAnimationFrame(tick); if (!visible) return;
    const t = clock.getElapsedTime(); uni.uTime.value = reduced ? 0 : t;
    uni.uMouse.value.lerp(new THREE.Vector2(mx, my), .05);
    pts.rotation.y = t * .12 + uni.uScroll.value * 1.2; pts.rotation.x = .35 + uni.uScroll.value * .6;
    renderer.render(scene, camera);
  })();
  return uni;
})();

/* ---------- Smooth scroll + GSAP ---------- */
gsap.registerPlugin(ScrollTrigger);
const lenis = new Lenis({ lerp: .09, smoothWheel: true });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => { const id = a.getAttribute('href'); if (id.length > 1) { e.preventDefault(); lenis.scrollTo(id, { offset: -20 }); } }));

/* ---------- Languages ---------- */
const LANGS = ['de', 'en', 'fr', 'it'];
let lang = localStorage.getItem('slotfix-lang') || (LANGS.find(l => (navigator.language || 'de').toLowerCase().startsWith(l)) || 'de');
let problemTween;
function splitH1(html) {
  $('.split').innerHTML = html.split(/(<br>|<em>|<\/em>)/).map(part => /^</.test(part) ? part :
    part.split(' ').map(w => w ? `<span class="wd">${[...w].map(c => `<span class="ch">${c}</span>`).join('')}</span>` : '').join(' ')).join('');
}
function initProblem(text) {
  if (problemTween) { if (problemTween.scrollTrigger) problemTween.scrollTrigger.kill(); problemTween.kill(); }
  $('#problem').innerHTML = text.split(' ').map(w => `<span class="w">${w}</span>`).join(' ');
  problemTween = gsap.to('#problem .w', { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: '.problem', start: 'top 70%', end: 'bottom 45%', scrub: true } });
}
function applyLang(l, animate) {
  const d = I18N[l] || I18N.de; lang = l;
  document.documentElement.lang = l;
  document.title = d.title; document.querySelector('meta[name=description]').content = d.desc;
  $$('[data-i18n]').forEach(el => { const v = d[el.dataset.i18n]; if (v != null) el.innerHTML = v; });
  $$('[data-i18n-ph]').forEach(el => { el.placeholder = d[el.dataset.i18nPh]; });
  $('.ico.sticker').dataset.label = d.sticker;
  $('.track').innerHTML = [...d.marquee, ...d.marquee].map(w => `<span>${w}</span><b>✦</b>`).join('');
  splitH1(d.h1);
  initProblem(d.problem);
  $('#lang-cur').textContent = l.toUpperCase();
  $$('.lang-menu button').forEach(b => b.classList.toggle('on', b.dataset.lang === l));
  if (window.__storyReady) refreshStory();
  if (animate) gsap.from('.split .ch', { yPercent: 100, opacity: 0, duration: .7, stagger: .015, ease: 'expo.out' });
  ScrollTrigger.refresh();
}
const langBox = $('#lang');
$('#lang-btn').addEventListener('click', e => { e.stopPropagation(); const open = langBox.classList.toggle('open'); $('#lang-btn').setAttribute('aria-expanded', open); });
addEventListener('click', () => langBox.classList.remove('open'));
$$('.lang-menu button').forEach(b => b.addEventListener('click', () => {
  SFX.play('toggle', 0); localStorage.setItem('slotfix-lang', b.dataset.lang); applyLang(b.dataset.lang, true);
}));
applyLang(lang, false);

// loader → intro
const intro = gsap.timeline({ paused: true });
intro.to('.loader-bar span', { width: '100%', duration: .9, ease: 'power2.inOut' })
  .to('.loader', { yPercent: -100, duration: .9, ease: 'expo.inOut' })
  .from('.split .ch', { yPercent: 110, opacity: 0, rotate: 8, duration: 1, stagger: .025, ease: 'expo.out' }, '-=.45')
  .from('.hero .reveal', { y: 30, opacity: 0, duration: .9, stagger: .12, ease: 'power3.out' }, '-=.7')
  .from('#orb', { opacity: 0, scale: .8, duration: 1.6, ease: 'power2.out' }, '-=1.2')
  .from('.nav', { y: -30, opacity: 0, duration: .8 }, '-=1.2');
addEventListener('load', () => intro.play());
setTimeout(() => intro.play(), 2500); // safety if a CDN is slow

// orb flattens into a ring while leaving the hero
ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true, onUpdate: s => orb.uScroll.value = s.progress });
gsap.to('.hero-inner', { yPercent: -30, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

/* ---------- Pinned story: one phone, four chapters ---------- */
const chaps = $$('.chap'), screens = $$('.screen'), stampEls = $$('.stamps i'), starEls = $$('.stars i');
let current = -1, stampsShown = -1, starsShown = -1, confirmed = false;
function refreshStory() { const n = Math.max(stampsShown, 0); stampsShown = -2; setStamps(n); }
window.__storyReady = true;
function setChapter(i) {
  if (i === current) return; current = i;
  chaps.forEach((c, k) => c.classList.toggle('on', k === i));
  screens.forEach((s, k) => s.classList.toggle('on', k === i));
  $('#chap-no').textContent = String(i + 1).padStart(2, '0');
  SFX.play('whoosh', 200);
}
function setStamps(n) {
  if (n === stampsShown) return;
  if (n > stampsShown && n > 0) SFX.play(n === 10 ? 'success' : 'pop', 40);
  stampsShown = n;
  stampEls.forEach((s, k) => s.classList.toggle('on', k < n));
  $('#stamp-count').textContent = `${n}/10`; $('#stamp-left').textContent = 10 - n;
}
function setStars(n) {
  if (n === starsShown) return;
  if (n > starsShown && n > 0) SFX.play(n === 5 ? 'chirp' : 'step', 40);
  starsShown = n; starEls.forEach((s, k) => s.classList.toggle('on', k < n));
}
ScrollTrigger.create({
  trigger: '.story', start: 'top top', end: '+=360%', pin: '.story-pin', scrub: true,
  onUpdate: s => {
    const p = s.progress, i = Math.min(3, Math.floor(p * 4)), local = p * 4 - i;
    setChapter(i);
    $('#story-bar').style.width = (p * 100) + '%';
    gsap.set('#phone', { rotateY: (p - .5) * -14, rotateX: Math.sin(p * Math.PI * 4) * 3, transformPerspective: 900 });
    const showConfirm = i === 1 && local > .55;
    if (showConfirm !== confirmed) { confirmed = showConfirm; gsap.to('.m-confirm', { opacity: +showConfirm, y: showConfirm ? 0 : 10, duration: .4 }); if (showConfirm) SFX.play('success', 300); }
    setStamps(i === 2 ? Math.min(10, Math.floor(local * 12)) : i > 2 ? 10 : 0);
    setStars(i === 3 ? Math.min(5, Math.floor(local * 7)) : 0);
  }
});

/* ---------- Counters, reveals, step line ---------- */
$$('[data-count]').forEach(el => {
  const to = +el.dataset.count, o = { v: 0 };
  ScrollTrigger.create({ trigger: el, start: 'top 85%', once: true, onEnter: () => gsap.to(o, {
    v: to, duration: to ? 1.6 : .4, ease: 'power3.out',
    onUpdate: () => { const v = Math.round(o.v); if (el.textContent !== String(v)) { el.textContent = v; SFX.play('step', 70); } }
  }) });
});
$$('.big,.huge,.tilt,.plan,.svc,.addon,.steps li,details,.num').forEach(el => gsap.from(el, { y: 60, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } }));
const path = $('#step-line'), len = 600;
gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
gsap.to(path, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.steps ol', start: 'top 70%', end: 'bottom 60%', scrub: true } });
ScrollTrigger.create({ trigger: '.box', start: 'top 60%', once: true, onEnter: () => SFX.play('chirp') });

/* ---------- Lead form ----------
   FORM_ENDPOINT ''          → free hosting: opens WhatsApp (if number set) or the email app, pre-filled
   FORM_ENDPOINT 'contact.php' → Web Hosting: sends the request by email from the server */
const FORM_ENDPOINT = 'https://formsubmit.co/ajax/e4d6ce78233c5ab71973516e41dcfac8'; // FormSubmit → info@slotfix.ch (free, activated 4 Dec 2026)
const WHATSAPP = '';               // e.g. '41791234567' (no +, no spaces)
const EMAIL = 'info@slotfix.ch';
const leadT = Math.floor(Date.now() / 1000);
$('#lead').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, btn = form.querySelector('button'), msg = $('#lead-msg');
  const data = new FormData(form);
  let ok = false, text;
  if (FORM_ENDPOINT) {
    const hp = data.get('website') || ''; data.delete('website');
    data.append('_honey', hp); data.append('_captcha', 'false'); data.append('_template', 'table');
    data.append('_subject', 'Neue Demo-Anfrage: ' + (data.get('business') || '')); data.append('Sprache', lang);
    btn.disabled = true;
    // FormSubmit delivers reliably but often answers slowly: send in the background (keepalive),
    // and only fall back to the email app if the request fails fast (e.g. offline / blocked).
    const failed = await Promise.race([
      fetch(FORM_ENDPOINT, { method: 'POST', body: data, headers: { Accept: 'application/json' }, keepalive: true })
        .then(r => !r.ok && r.status !== 0).catch(() => true),
      new Promise(r => setTimeout(() => r(false), 2500))
    ]);
    ok = !failed;
    btn.disabled = false;
    if (!ok) { // fallback so no lead is lost: open the email app pre-filled
      const body = `${I18N[lang].wa_intro}\n\nName: ${data.get('name')}\n${I18N[lang].ph_biz}: ${data.get('business')}\n${I18N[lang].ph_phone}: ${data.get('phone')}`;
      window.open(`mailto:${EMAIL}?subject=${encodeURIComponent('Demo – ' + data.get('business'))}&body=${encodeURIComponent(body)}`, '_self');
    }
    text = ok ? I18N[lang].lead_ok : I18N[lang].mail_open;
  } else {
    const body = `${I18N[lang].wa_intro}\n\nName: ${data.get('name')}\n${I18N[lang].ph_biz}: ${data.get('business')}\n${I18N[lang].ph_phone}: ${data.get('phone')}`;
    const url = WHATSAPP
      ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(body)}`
      : `mailto:${EMAIL}?subject=${encodeURIComponent('Demo – ' + data.get('business'))}&body=${encodeURIComponent(body)}`;
    window.open(url, WHATSAPP ? '_blank' : '_self');
    ok = true;
    text = WHATSAPP ? I18N[lang].wa_open : I18N[lang].mail_open;
  }
  msg.textContent = text;
  if (ok) { SFX.play('success', 0); form.reset(); }
  gsap.fromTo(msg, { scale: .9, color: ok ? '#c6ff3d' : '#ff6b6b' }, { scale: 1, duration: .6, ease: 'back.out(2)' });
});
