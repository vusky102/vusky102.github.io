import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createSky } from './sky.js';
import { createWorlds } from './worlds.js';
import { createIntro } from './intro.js';
import { FinishShader } from './finish.js';
import { createAudio } from './audio.js';

const html = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const tier = coarse || innerWidth < 760 || (navigator.hardwareConcurrency || 8) <= 4 ? 'low' : 'high';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const audio = createAudio();

/* ---------- loader ---------- */
const pctEl = $('[data-pct]'), barEl = $('[data-bar]');
window.__svMain = true;
const early = Number(pctEl?.textContent) / 100 || 0;
let loadTarget = early, loadShown = early;
function tickLoader(dt) {
  loadShown = Math.min(loadTarget, loadShown + dt * 0.9);
  const p = Math.floor(loadShown * 100);
  if (pctEl) pctEl.textContent = String(p).padStart(3, '0');
  if (barEl) barEl.style.transform = `scaleX(${loadShown})`;
  return loadShown >= 1;
}

/* ---------- scroll → camera stop ---------- */
const sections = $$('[data-stop]');
let anchors = [];
function measure() {
  const max = document.documentElement.scrollHeight - innerHeight;
  anchors = sections.map((s, i) => {
    if (i === 0) return 0;
    const top = s.getBoundingClientRect().top + scrollY;
    return Math.min(max, Math.max(0, top + (s.offsetHeight - innerHeight) * 0.5));
  });
  for (let i = 1; i < anchors.length; i++) anchors[i] = Math.max(anchors[i], anchors[i - 1] + 1);
}
function stopAt(y) {
  if (y <= anchors[0]) return 0;
  for (let i = 0; i < anchors.length - 1; i++) {
    if (y < anchors[i + 1]) return i + (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
  }
  return anchors.length - 1;
}

/* ---------- HUD, rail, cursor, text ---------- */
const hud = { chapter: $('[data-hud-chapter]'), speed: $('[data-hud-speed]'), dist: $('[data-hud-dist]'), clock: $('[data-hud-clock]'), fill: $('[data-hud-fill]') };
const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const setClock = () => { if (hud.clock) hud.clock.textContent = `Seoul ${clockFmt.format(new Date())}`; };
setClock(); setInterval(setClock, 1000);

const rail = $('[data-rail]');
if (rail) {
  rail.innerHTML = sections.map((s, i) => `<li><a href="#${s.id}" data-rail-i="${i}"><span>${s.dataset.name}</span></a></li>`).join('');
}
let activeStop = -1;
function setActive(i) {
  if (i === activeStop) return;
  activeStop = i;
  $$('[data-rail-i]').forEach((a) => a.classList.toggle('on', Number(a.dataset.railI) === i));
  if (hud.chapter) hud.chapter.textContent = `${String(i).padStart(2, '0')} ${sections[i].dataset.name}`;
  audio.chapter(i, html.classList.contains('ready'));
}

const GLYPHS = '▚▞▖▗▘▝░▒01<>/\\#*+';
function scramble(el) {
  if (reduce || el.dataset.done) return;
  el.dataset.done = '1';
  const final = el.textContent;
  const start = performance.now(), dur = 520 + final.length * 14;
  el.setAttribute('aria-label', final);
  (function step(now) {
    const k = Math.min(1, (now - start) / dur);
    const shown = Math.floor(k * final.length);
    el.textContent = [...final].map((ch, i) => (i < shown || ch === ' ' ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
    if (k < 1) requestAnimationFrame(step); else el.textContent = final;
  })(start);
}
const seen = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    if (html.classList.contains('ready')) $$('[data-scramble]', e.target).forEach(scramble);
  });
}, { threshold: 0.2 });
$$('.chapter, .reveal').forEach((s) => seen.observe(s));

const cursor = $('#cursor');
const mouse = { x: 0, y: 0, sx: 0, sy: 0, px: innerWidth / 2, py: innerHeight / 2, cx: innerWidth / 2, cy: innerHeight / 2 };
addEventListener('pointermove', (e) => {
  mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1;
  mouse.px = e.clientX; mouse.py = e.clientY;
}, { passive: true });
document.addEventListener('pointerover', (e) => {
  const hit = e.target.closest('a, button');
  if (cursor) cursor.classList.toggle('hover', !!hit);
  if (hit && !hit.contains(e.relatedTarget)) audio.blip(hit.matches('.card') ? 0.75 : 1);
});

const soundBtn = $('[data-sound]');
function syncSound(on) {
  soundBtn?.setAttribute('aria-pressed', String(on));
  const label = soundBtn?.querySelector('span');
  if (label) label.textContent = on ? 'Sound on' : 'Sound off';
}
soundBtn?.addEventListener('click', async () => { html.classList.remove('hint-sound'); syncSound(await audio.toggle()); });

/* ---------- 3D ---------- */
async function boot() {
  const canvas = $('#gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('no context');
  } catch {
    html.classList.add('no-gl');
    loadTarget = 1;
    return null;
  }
  // phones have 3x screens, so 1x looks soft; start them sharp and let the scaler below
  // step down only on phones that can't hold the frame rate
  const basePR = Math.min(devicePixelRatio, tier === 'high' ? 1.25 : coarse ? 1.75 : 1);
  let pr = basePR;
  renderer.setPixelRatio(pr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(tier === 'high' ? 45 : 55, innerWidth / innerHeight, 0.1, 600);
  scene.add(camera);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const sky = createSky({ steps: tier === 'high' ? 160 : 96 });
  scene.add(sky.mesh);
  const worlds = createWorlds(scene, { env, tier });
  const stops = worlds.stops;
  const curve = new THREE.CatmullRomCurve3(stops.map((s) => new THREE.Vector3(...s.pos)), false, 'centripetal');
  const looks = stops.map((s) => new THREE.Vector3(...s.look));

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.86);
  composer.addPass(bloom);
  const finish = new ShaderPass(FinishShader);
  composer.addPass(finish);
  composer.addPass(new OutputPass());

  const intro = await createIntro(camera, { count: tier === 'high' ? 24000 : 12000, onProgress: (p) => { loadTarget = Math.max(loadTarget, p * 0.75); },
    onCue: (name, i) => (name === 'morph' ? audio.whoosh(i) : name === 'ignite' ? audio.swell() : audio.boom()) });

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloom.resolution.set(w * (tier === 'high' ? 0.5 : 0.35), h * (tier === 'high' ? 0.5 : 0.35));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    intro.resize(h * pr);
    measure();
  }
  addEventListener('resize', resize);
  new ResizeObserver(measure).observe(document.body);
  resize();

  try { await renderer.compileAsync(scene, camera); } catch { /* compile lazily on first frame instead */ }
  await document.fonts?.ready;
  loadTarget = 1;
  return { renderer, scene, camera, sky, worlds, curve, looks, stops, composer, finish, intro, basePR, setPR: (v) => { pr = v; renderer.setPixelRatio(pr); resize(); }, get pr() { return pr; } };
}

let gl = null;
boot().then((g) => { gl = g; }).catch(() => { html.classList.add('no-gl'); loadTarget = 1; });
let started = false;
// Browsers only allow sound after a tap, so instead of asking up front the Sound
// button pings with a short hint while the intro plays.
const hideHint = () => html.classList.remove('hint-sound');
function start() {
  if (started) return;
  started = true;
  html.classList.add('loaded');
  setTimeout(() => { if (!audio.on) html.classList.add('hint-sound'); }, 700);
  setTimeout(hideHint, 8000);
  if (!gl || reduce || scrollY > 40 || location.hash) { gl?.intro.skip(); reveal(); }
}
function reveal() {
  if (html.classList.contains('ready')) return;
  html.classList.add('ready');
  $$('.chapter.in [data-scramble]').forEach(scramble);
}
const skipIntro = () => { if (gl && started && !gl.intro.done) { gl.intro.skip(); reveal(); } };
['wheel', 'touchmove', 'keydown'].forEach((ev) => addEventListener(ev, skipIntro, { passive: true }));
$('[data-skip]')?.addEventListener('click', skipIntro);

let last = performance.now(), time = 0, stop = 0, prevStop = 0, frames = 0, ft = 16;
const pos = new THREE.Vector3(), look = new THREE.Vector3(), sway = new THREE.Vector3();
const smooth = (x) => x * x * (3 - 2 * x);

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!started && tickLoader(dt)) start();
  time += dt * (reduce ? 0.35 : 1);
  mouse.sx += (mouse.x - mouse.sx) * (1 - Math.exp(-dt * 3));
  mouse.sy += (mouse.y - mouse.sy) * (1 - Math.exp(-dt * 3));
  mouse.cx += (mouse.px - mouse.cx) * (1 - Math.exp(-dt * 18));
  mouse.cy += (mouse.py - mouse.cy) * (1 - Math.exp(-dt * 18));
  if (cursor) cursor.style.transform = `translate(${mouse.cx}px, ${mouse.cy}px)`;

  const target = stopAt(scrollY);
  stop += (target - stop) * (1 - Math.exp(-dt * (reduce ? 12 : 3.2)));
  const vel = (stop - prevStop) / Math.max(dt, 1e-3);
  prevStop = stop;
  setActive(Math.round(stop));

  if (gl) {
    const { camera, curve, looks, stops, sky, worlds, composer, finish, intro } = gl;
    const n = stops.length - 1;
    const i = Math.min(n - 1, Math.floor(stop)), f = smooth(Math.min(1, stop - i));
    curve.getPoint(stop / n, pos);
    look.lerpVectors(looks[i], looks[i + 1], f);
    sway.set(Math.sin(time * 0.31) * 0.25 + mouse.sx * 0.9, Math.cos(time * 0.23) * 0.18 - mouse.sy * 0.5, 0);
    camera.position.copy(pos).add(sway);
    camera.lookAt(look);
    const W = innerWidth, H = innerHeight;
    const shift = THREE.MathUtils.lerp(stops[i].shift, stops[i + 1].shift, f);
    if (W > 900 && shift > 0.001) camera.setViewOffset(W, H, -shift * W, 0, W, H);
    else if (W <= 900 && shift > 0.001) camera.setViewOffset(W, H, 0, shift * 0.6 * H, W, H);
    else camera.clearViewOffset();
    camera.updateMatrixWorld();

    const mass = !started ? 0 : intro.done ? 1 : intro.update(dt);
    if (intro.done) reveal();
    sky.uniforms.uMass.value = mass;
    sky.update(camera, gl.renderer, time);
    worlds.update(time, dt, mass);
    finish.uniforms.uTime.value = time;
    finish.uniforms.uAberr.value = reduce ? 0 : 0.0016 + Math.min(Math.abs(vel), 1.5) * 0.014;
    composer.render(dt);
    audio.speed(vel * 0.7);

    if (hud.speed) hud.speed.textContent = `${(11.2 + Math.abs(vel) * 310).toFixed(1)} km/s`;
    if (hud.dist) hud.dist.textContent = `${camera.position.length().toFixed(1)} rs from home`;

    // dynamic resolution: keep the frame rate smooth on weaker GPUs
    ft = ft * 0.94 + dt * 1000 * 0.06;
    // checks every 45 frames (also during the intro) so a slow phone settles within a second or two
    if (started && ++frames % 45 === 0) {
      if (ft > 22 && gl.pr > 0.6) gl.setPR(Math.max(0.6, gl.pr - (ft > 34 ? 0.4 : 0.2)));
      else if (ft < 12 && gl.pr < gl.basePR) gl.setPR(Math.min(gl.basePR, gl.pr + 0.1));
    }
  }
  if (hud.fill) hud.fill.style.transform = `scaleX(${stop / (sections.length - 1)})`;
  requestAnimationFrame(frame);
}
measure();
requestAnimationFrame(frame);
