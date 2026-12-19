// Replays a saved take through the same logic as steadytake.mjs (the live server), in the browser.
import { createBreathDetector } from './lib/breaths.js';
import { buildNotes } from './lib/coach.js';
import { loadWords } from './lib/transcript.js';

const es = window.__steadyEvents;
const AMBER = 6, RED = 9, GATE = 'talking', REST_SEC = 2.5; // same defaults as a replayed take in steadytake.mjs
const $ = (id) => document.getElementById(id);
const fmt = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

const [text, wordsJson] = await Promise.all([
  fetch('data/demo-take.samples.jsonl').then((r) => r.text()),
  fetch('data/demo-take.words.json').then((r) => r.json()),
]);
const all = text.split('\n').filter(Boolean).map((l) => JSON.parse(l)).sort((a, b) => a.t - b.t);
const words = loadWords(wordsJson);
const END = all[all.length - 1].t;

let speed = 1, timer = null;
function start() {
  es.emit('hello', { mode: 'replay', name: 'demo-take', amber: AMBER, red: RED, gate: GATE });
  es.emit('status', 'kRunning');
  const samples = {};
  const det = createBreathDetector();
  let lastBreathT = null, talkingSince = null, speakingSince = null, lastTalkT = null;
  let i = 0, clock = 0, last = performance.now();
  timer = setInterval(() => {
    const now = performance.now();
    clock += ((now - last) / 1000) * speed;
    last = now;
    while (i < all.length && all[i].t <= clock) {
      const s = all[i++];
      (samples[s.kind] ||= []).push(s);
      if (s.kind === 'talking') {
        if (s.value) {
          if (talkingSince === null || (lastTalkT !== null && s.t - lastTalkT > 0.8)) talkingSince = s.t;
          if (speakingSince === null || (lastTalkT !== null && s.t - lastTalkT > REST_SEC)) speakingSince = s.t;
          lastTalkT = s.t;
        } else if (lastTalkT !== null) {
          if (s.t - lastTalkT > 0.8) talkingSince = null;
          if (s.t - lastTalkT > REST_SEC) speakingSince = null;
        }
      }
      if (s.kind === 'breathTrace') {
        const b = det.push(s);
        if (b) { lastBreathT = b.start; es.emit('breath', b); }
      }
      const runSec = talkingSince === null ? 0 : s.t - talkingSince;
      const noBreath = speakingSince === null ? 0 : Math.max(0, s.t - Math.max(speakingSince, lastBreathT ?? speakingSince));
      if (s.kind !== 'breathTrace') es.emit('sample', { ...s, run: runSec, noBreath });
      else es.emit('trace', { t: s.t, value: s.value });
    }
    $('progIn').style.width = (Math.min(clock, END) / END) * 100 + '%';
    $('clock').textContent = fmt(Math.min(clock, END)) + ' / ' + fmt(END);
    if (i >= all.length) {
      clearInterval(timer);
      es.emit('done', buildNotes(samples, { noBreathSec: RED, airGate: GATE, words }));
    }
  }, 100);
}

document.querySelectorAll('.sp').forEach((b) => b.addEventListener('click', () => {
  speed = Number(b.dataset.s);
  document.querySelectorAll('.sp').forEach((x) => x.classList.toggle('on', x === b));
}));
$('restart').addEventListener('click', () => { location.search = '?speed=' + speed; });
const q = Number(new URLSearchParams(location.search).get('speed'));
if (q) { speed = q; document.querySelectorAll('.sp').forEach((x) => x.classList.toggle('on', Number(x.dataset.s) === q)); }
start();
