/* SAT Ink — exam-style modules, mistake book, guides. All progress lives in this browser (localStorage). */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const view = $('#view');
const KEY = 'satInk.v1';
const SUBJ = {math: {name: 'Math', cj: 'Σ', n: 22, mins: 35}, eng: {name: 'English', cj: 'Aa', n: 27, mins: 32}};
const KINDS = {medium: {name: 'Medium'}, hard: {name: 'Hard'}, mixed: {name: 'Mixed'}, topic: {name: 'Topic set'}};
// adaptive full test: module 1 = Mixed k; module 2 = Hard k if module-1 score >= threshold, else Medium k
const ROUTE = {math: 13, eng: 16};

let DB = null;                 // index.json
const bundles = {};            // bundle cache
let S = {runs: [], prog: {}, mis: {math: {}, eng: {}}, subj: 'math', tests: {}, testRuns: []};
try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(S, JSON.parse(raw)); } catch (e) {}
S.tests = S.tests || {}; S.testRuns = S.testRuns || [];
S.mis = S.mis || {math: {}, eng: {}}; S.mis.math = S.mis.math || {}; S.mis.eng = S.mis.eng || {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

/* ---------- private visit counts (GoatCounter; only the site owner sees the dashboard, no personal data) ---------- */
function track(path, title) {
  try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({path: path, title: title || path, event: true}); } catch (e) {}
}

/* ---------- data ---------- */
async function loadDB() {
  const r = await fetch('data/index.json');
  DB = await r.json();
  DB.modById = Object.fromEntries(DB.modules.map(m => [m.id, m]));
}
async function loadBundle(name) {
  if (!bundles[name]) bundles[name] = fetch('data/' + name).then(r => r.json());
  return bundles[name];
}
async function getQ(id) {
  const meta = DB.q[id];
  const b = await loadBundle(meta.b);
  return Object.assign({id}, meta, b[id]);
}

/* ---------- answer checking ---------- */
function num(s) {
  s = String(s).trim();
  if (/^-?\d*\.?\d+\/-?\d*\.?\d+$/.test(s)) { const [a, b] = s.split('/').map(Number); return b ? a / b : NaN; }
  if (/^-?\d*\.?\d+$/.test(s)) return Number(s);
  return NaN;
}
function normAns(s) { return String(s).trim().replace(/\s+/g, '').replace(/^\+/, '').replace(/^(-?)0+(\.)/, '$1$2'); }
function isRight(meta, user) {
  if (user == null || user === '') return false;
  if (meta.mc) return user === meta.a;
  if (meta.self) return null;
  const u = normAns(user);
  const acc = meta.a.map(normAns);
  if (acc.includes(u)) return true;
  const un = num(u);
  if (isNaN(un)) return false;
  return acc.some(a => { const an = num(a); return !isNaN(an) && Math.abs(an - un) < 1e-9 * Math.max(1, Math.abs(an)); });
}

/* ---------- stats ---------- */
function skillStats(subj) {
  const st = {};
  for (const run of S.runs) {
    if (run.subj !== subj) continue;
    for (const it of run.items) {
      const m = DB.q[it.q]; if (!m || it.ok == null) continue;
      const k = m.sk; st[k] = st[k] || {sk: k, dm: m.dm, n: 0, ok: 0};
      st[k].n++; if (it.ok) st[k].ok++;
    }
  }
  return Object.values(st);
}
function focusList(subj) {
  const st = skillStats(subj).filter(s => s.n >= 3);
  const mis = S.mis[subj];
  const open = {};
  for (const [id, m] of Object.entries(mis)) if (!m.mastered && DB.q[id]) { const k = DB.q[id].sk; open[k] = (open[k] || 0) + 1; }
  st.forEach(s => { s.acc = s.ok / s.n; s.open = open[s.sk] || 0; });
  return st.filter(s => s.acc < 0.85).sort((a, b) => a.acc - b.acc || b.n - a.n).slice(0, 4);
}
function modRuns(mid) { return S.runs.filter(r => r.mod === mid); }

/* ---------- navigation ---------- */
let timerInt = null;
function setNav(name) { $$('.mainnav button').forEach(b => b.classList.toggle('on', b.dataset.go === name)); }
function go(name, arg) {
  clearInterval(timerInt); timerInt = null;
  window.scrollTo(0, 0);
  if (name === 'home') return viewHome();
  if (name === 'mistakes') return viewMistakes(arg || S.subj);
  if (name === 'desmos' || name === 'guide') { track('page/' + name, name === 'desmos' ? 'Opened Desmos tricks' : 'Opened English guide'); return viewPage(name); }
  if (name === 'backup') return openBackup();
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); if (RUN && !confirmLeave()) return; go(g.dataset.go); }
  const a = e.target.closest('a[href^="#"]');
  if (a && a.getAttribute('href').length > 1) {
    const t = document.getElementById(a.getAttribute('href').slice(1));
    if (t) { e.preventDefault(); t.scrollIntoView({behavior: 'smooth', block: 'start'}); }
  }
});
function confirmLeave() { saveRunProgress(); RUN = null; return true; }

/* ---------- home ---------- */
function moduleState(m) {
  const runs = modRuns(m.id);
  const prog = S.prog[m.id] || S.prog[m.id + ':P'];
  if (runs.length) {
    const last = runs[runs.length - 1];
    const best = Math.max(...runs.map(r => r.score));
    return {done: true, last, best, count: runs.length, prog};
  }
  return {done: false, prog};
}
function modCard(m) {
  const st = moduleState(m);
  const cls = ['mod', st.done ? 'done' : '', st.prog ? 'prog' : ''].join(' ');
  let status = 'Not started';
  if (st.prog) status = 'In progress · Q' + (st.prog.idx + 1);
  else if (st.done) status = (st.count > 1 ? `Best ${st.best}/${m.n} · ${st.count}×` : 'Done ' + fmtDate(st.last.date));
  const seal = st.done ? `<span class="seal" aria-label="Last score ${st.last.score} of ${m.n}">${st.last.score}/${m.n}<small>DONE</small></span>` : '';
  const kind = m.kind === 'topic' ? `${esc(m.skill)} · ${m.n} q` : `${m.n} q · ${SUBJ[m.subj].mins} min`;
  return `<button class="${cls}${m.kind === 'topic' ? ' topic' : ''}" data-mod="${m.id}">${seal}<span class="num">${String(m.num).padStart(2, '0')}</span><span class="kind">${kind}</span><span class="st">${status}</span></button>`;
}
function testsFor(subj) {
  const by = k => DB.modules.filter(m => m.subj === subj && m.kind === k);
  const mix = by('mixed'), hard = by('hard'), med = by('medium');
  const n = Math.min(mix.length, hard.length, med.length);
  return Array.from({length: n}, (_, i) => ({id: `T-${subj}-${i + 1}`, subj, num: i + 1, m1: mix[i], hard: hard[i], med: med[i]}));
}
function testCard(t) {
  const runs = S.testRuns.filter(r => r.tid === t.id), st = S.tests[t.id];
  const last = runs[runs.length - 1];
  const tot = SUBJ[t.subj].n * 2;
  let status = 'Not started';
  if (st) status = `In progress · Module ${st.stage}`;
  else if (last) status = runs.length > 1 ? `Best ${Math.max(...runs.map(r => r.score))}/${tot} · ${runs.length}×` : `${last.route === 'hard' ? 'Hard' : 'Medium'} module 2 · ${fmtDate(last.date)}`;
  const seal = last ? `<span class="seal">${last.score}/${tot}<small>TEST</small></span>` : '';
  return `<button class="mod test ${last ? 'done' : ''} ${st ? 'prog' : ''}" data-test="${t.id}">${seal}<span class="num">${String(t.num).padStart(2, '0')}</span><span class="kind">2 modules · ${tot} q · ${SUBJ[t.subj].mins * 2} min</span><span class="st">${status}</span></button>`;
}
function fmtDate(t) { const d = new Date(t); return d.toLocaleDateString(undefined, {day: 'numeric', month: 'short'}); }
function viewHome() {
  setNav('home');
  const subj = S.subj;
  const mods = DB.modules.filter(m => m.subj === subj && m.kind !== 'topic');
  const done = mods.filter(m => modRuns(m.id).length).length;
  const tests = testsFor(subj);
  const topics = DB.modules.filter(m => m.subj === subj && m.kind === 'topic');
  const runs = S.runs.filter(r => r.subj === subj && !r.mistakes);
  const totQ = runs.reduce((a, r) => a + r.total, 0), totOk = runs.reduce((a, r) => a + r.score, 0);
  const misOpen = Object.values(S.mis[subj]).filter(x => !x.mastered).length;
  const fl = focusList(subj);
  const focusHTML = fl.length
    ? `<ol>${fl.map(s => `<li><b>${esc(s.sk)}</b><div class="meter"><i style="width:${Math.round(s.acc * 100)}%"></i></div><small>${Math.round(s.acc * 100)}% right · ${s.n} tries${s.open ? ` · ${s.open} in mistake book` : ''}</small></li>`).join('')}</ol>`
    : `<p class="empty">${runs.length ? 'Nothing below 85% yet (with at least 3 tries per topic). Keep going — this list updates after every module.' : 'Finish a module and your weakest topics show up here, updated after every module.'}</p>`;
  const testsHTML = `<section class="group"><div class="group-h"><h2>Full adaptive tests</h2><span class="n">${S.testRuns.filter(r => r.subj === subj).length} taken</span></div>
    <p class="group-note">Like the real ${subj === 'math' ? 'Math' : 'Reading &amp; Writing'} section: module 1 is a mix; your score on it decides if module 2 is Hard or Medium. Scores stay hidden until the end.</p>
    <div class="grid">${tests.map(testCard).join('')}</div></section>`;
  const groups = ['medium', 'hard', 'mixed'].map(k => {
    const ms = mods.filter(m => m.kind === k);
    const d = ms.filter(m => modRuns(m.id).length).length;
    return `<section class="group"><div class="group-h"><h2>${KINDS[k].name} modules</h2><span class="n">${d} / ${ms.length} done</span></div><div class="grid">${ms.map(modCard).join('')}</div></section>`;
  }).join('') + (topics.length ? `<section class="group"><div class="group-h"><h2>Topic sets</h2><span class="n">${topics.filter(m => modRuns(m.id).length).length} / ${topics.length} done</span></div>
    <p class="group-note">Extra questions grouped by question type. Untimed, practice mode (instant check after each question).</p><div class="grid">${topics.map(modCard).join('')}</div></section>` : '');
  view.innerHTML = `
  <section class="hero">
    <h1>${subj === 'math' ? 'Math modules' : 'Reading &amp; Writing modules'}</h1>
    <p>Real Question Bank questions in exam-length modules: ${SUBJ[subj].n} questions, ${SUBJ[subj].mins} minutes${subj === 'math' ? ', Desmos on the side' : ''}. Take a full adaptive test, or a single module in exam mode or practice mode. Every mistake goes into your mistake book.</p>
    <div class="seg" role="tablist">
      <button class="${subj === 'math' ? 'on' : ''}" data-subj="math">Math</button>
      <button class="${subj === 'eng' ? 'on' : ''}" data-subj="eng">English</button>
    </div>
    <div class="stats">
      <div><b>${done}/${mods.length}</b>modules done</div>
      <div><b>${totQ ? Math.round(totOk / totQ * 100) + '%' : '—'}</b>overall accuracy</div>
      <div><b>${misOpen}</b>in mistake book</div>
    </div>
  </section>
  <section class="focus" aria-label="What to focus on">
    <div><h2>Focus next</h2><div class="sub">Your weakest topics, from every module you've finished.</div></div>
    ${focusHTML}
  </section>
  <section class="group"><div class="group-h"><h2>Mistake book</h2><span class="n">${SUBJ[subj].name} only</span></div>
    <div class="grid"><button class="mod mis" data-go="mistakes"><span class="num">×</span><span class="kind">${misOpen} open mistakes</span><span class="st">Practise →</span></button></div>
  </section>
  ${testsHTML}
  ${groups}`;
  $$('[data-subj]').forEach(b => b.onclick = () => { S.subj = b.dataset.subj; save(); viewHome(); });
  $$('[data-mod]').forEach(b => b.onclick = () => viewStart(DB.modById[b.dataset.mod]));
  $$('[data-test]').forEach(b => b.onclick = () => viewTestStart(tests.find(t => t.id === b.dataset.test)));
}

/* ---------- start ---------- */
function modTitle(m) { return m.kind === 'topic' ? `${m.skill} · set ${String(m.num).padStart(2, '0')}` : `${KINDS[m.kind].name} ${String(m.num).padStart(2, '0')}`; }
function viewStart(m) {
  const runs = modRuns(m.id);
  const topic = m.kind === 'topic';
  const pe = S.prog[m.id], pp = S.prog[m.id + ':P'];
  const base = {mod: m.id, subj: m.subj, qs: m.q, title: modTitle(m)};
  view.innerHTML = `<div class="start card">
    <p class="kicker">${SUBJ[m.subj].name} · ${KINDS[m.kind].name}</p>
    <h1 class="pg">${esc(topic ? m.skill : 'Module ' + String(m.num).padStart(2, '0'))}</h1>
    <dl><dt>Questions</dt><dd>${m.n}</dd>
    <dt>Difficulty</dt><dd>${m.kind === 'mixed' ? 'Medium → Hard, like a real module' : topic ? 'Medium first, then Hard' : KINDS[m.kind].name + ' only'}</dd>
    ${runs.length ? `<dt>History</dt><dd>${runs.map(r => `${r.score}/${r.total}${r.mode === 'practice' ? ' <span class="muted">practice</span>' : ''} <span class="muted">(${fmtDate(r.date)})</span>`).join(' · ')}</dd>` : ''}</dl>
    <div class="modes">
      ${topic ? '' : `<div class="modebox"><h3>Exam mode</h3><p>${SUBJ[m.subj].mins} minutes, no feedback until the end — like the real test.</p>
        <div class="row">${pe ? `<button class="btn" id="resE">Resume (Q${pe.idx + 1})</button><button class="btn ghost" id="newE">Start over</button>` : `<button class="btn" id="newE">${runs.length ? 'Retake' : 'Start'} exam mode</button>`}</div></div>`}
      <div class="modebox"><h3>Practice mode</h3><p>Untimed. Check each answer right away: one more try if wrong, then the explanation.</p>
        <div class="row">${pp ? `<button class="btn ${topic ? '' : 'ghost'}" id="resP">Resume (Q${pp.idx + 1})</button><button class="btn ghost" id="newP">Start over</button>` : `<button class="btn ${topic ? '' : 'ghost'}" id="newP">Start practice mode</button>`}</div></div>
    </div>
    <div class="row" style="margin-top:16px">
      ${runs.length ? `<button class="btn ghost sm" id="lastrev">Last review</button>` : ''}
      <button class="btn ghost sm" data-go="home">Back</button>
    </div></div>`;
  $('#newE') && ($('#newE').onclick = () => { delete S.prog[m.id]; save(); startRun(Object.assign({}, base, {timed: true})); });
  $('#resE') && ($('#resE').onclick = () => startRun(Object.assign({}, base, {timed: true, resume: pe})));
  $('#newP') && ($('#newP').onclick = () => { delete S.prog[m.id + ':P']; save(); startRun(Object.assign({}, base, {practice: true, pkey: m.id + ':P'})); });
  $('#resP') && ($('#resP').onclick = () => startRun(Object.assign({}, base, {practice: true, pkey: m.id + ':P', resume: pp})));
  $('#lastrev') && ($('#lastrev').onclick = () => viewReview(runs[runs.length - 1]));
}

/* ---------- full adaptive tests ---------- */
function viewTestStart(t) {
  const st = S.tests[t.id];
  const runs = S.testRuns.filter(r => r.tid === t.id);
  const n = SUBJ[t.subj].n, mins = SUBJ[t.subj].mins;
  view.innerHTML = `<div class="start card">
    <p class="kicker">${SUBJ[t.subj].name} · Full adaptive test</p>
    <h1 class="pg">Test ${String(t.num).padStart(2, '0')}</h1>
    <ol class="flow">
      <li><b>Module 1</b> · ${n} questions · ${mins} min · a mix of Medium and Hard.</li>
      <li><b>Module 2</b> · ${n} questions · ${mins} min · <b>Hard</b> if you get about ${ROUTE[t.subj]}+ right in module 1, otherwise <b>Medium</b>.</li>
      <li>Scores stay hidden until both modules are done. Then you get your total, which module 2 you reached, and the full review.</li>
    </ol>
    <p class="muted" style="font-size:14px">The real cut-off is secret; ${ROUTE[t.subj]}/${n} is an estimate (these modules have no easy questions, so it's set a little lower than on the real test).</p>
    ${runs.length ? `<p>History: ${runs.map(r => `${r.score}/${n * 2} (${r.route === 'hard' ? 'Hard' : 'Medium'} module 2, ${fmtDate(r.date)})`).join(' · ')}</p>` : ''}
    <div class="row">
      ${st ? `<button class="btn" id="tRes">Resume module ${st.stage}</button><button class="btn ghost" id="tNew">Start over</button>` : `<button class="btn" id="tNew">${runs.length ? 'Retake' : 'Start'} test</button>`}
      ${runs.length ? '<button class="btn ghost" id="tLast">Last result</button>' : ''}
      <button class="btn ghost" data-go="home">Back</button>
    </div></div>`;
  const startStage = (stage, resume) => {
    const m = stage === 1 ? t.m1 : DB.modById[S.tests[t.id].m2];
    const pkey = t.id + ':' + stage;
    startRun({mod: m.id, subj: t.subj, qs: m.q, timed: true, test: t.id, stage, pkey, title: `Test ${String(t.num).padStart(2, '0')} · Module ${stage}`, resume: resume ? S.prog[pkey] : null});
  };
  $('#tNew').onclick = () => { delete S.prog[t.id + ':1']; delete S.prog[t.id + ':2']; S.tests[t.id] = {stage: 1}; save(); startStage(1, false); };
  $('#tRes') && ($('#tRes').onclick = () => startStage(st.stage, true));
  $('#tLast') && ($('#tLast').onclick = () => viewTestResult(runs[runs.length - 1]));
  TEST_START = startStage;
}
let TEST_START = null;
function testInterstitial(t, stage2) {
  view.innerHTML = `<div class="start card"><p class="kicker">${SUBJ[t.subj].name} · Test ${String(t.num).padStart(2, '0')}</p>
    <h1 class="pg">Module 1 done</h1><p>Module 2 is ready. On the real test it starts right away, so take a breath and go.</p>
    <div class="row"><button class="btn" id="go2">Start module 2</button><button class="btn ghost" data-go="home">Later</button></div></div>`;
  $('#go2').onclick = () => { viewTestStart(t); TEST_START(2, !!S.prog[t.id + ':2']); };
}
async function viewTestResult(tr) {
  setNav('home');
  const r1 = S.runs.find(r => r.id === tr.r1), r2 = S.runs.find(r => r.id === tr.r2);
  const n = SUBJ[tr.subj].n;
  view.innerHTML = `<p class="kicker" style="margin-top:22px">${SUBJ[tr.subj].name} · Full adaptive test ${String(tr.num).padStart(2, '0')} · ${fmtDate(tr.date)}</p>
    <div class="score-hero"><div class="big">${tr.score}<small>/${n * 2}</small></div>
      <div class="meta">${Math.round(tr.score / (n * 2) * 100)}% · module 1: ${r1 ? r1.score : '?'}/${n} · module 2 (${tr.route === 'hard' ? 'Hard' : 'Medium'}): ${r2 ? r2.score : '?'}/${n}</div></div>
    <div class="card route ${tr.route}"><b>${tr.route === 'hard' ? 'You reached the Hard module 2.' : 'You got the Medium module 2.'}</b>
      ${tr.route === 'hard' ? ' That is the path needed for top scores.' : ` You needed about ${ROUTE[tr.subj]}/${n} in module 1 for the Hard module — module 1 accuracy matters most, so fix careless mistakes there first.`}</div>
    <div class="row" style="margin-top:18px">${r1 ? '<button class="btn" id="rv1">Review module 1</button>' : ''}${r2 ? '<button class="btn" id="rv2">Review module 2</button>' : ''}<button class="btn ghost" data-go="home">Home</button></div>`;
  $('#rv1') && ($('#rv1').onclick = () => viewReview(r1));
  $('#rv2') && ($('#rv2').onclick = () => viewReview(r2));
}

/* ---------- runner ---------- */
let RUN = null;
async function startRun(cfg) {
  view.innerHTML = '<p class="loading">Loading questions…</p>';
  if (!cfg.resume) track('start/' + (cfg.test ? cfg.test + '-module' + cfg.stage : cfg.mod) + (cfg.practice ? '-practice' : ''), 'Started: ' + cfg.title);
  const qs = await Promise.all(cfg.qs.map(getQ));
  const p = cfg.resume || {};
  RUN = Object.assign({}, cfg, {
    Q: qs, idx: p.idx || 0, ans: p.ans || {}, marks: p.marks || {}, elim: p.elim || {},
    left: p.left ?? SUBJ[cfg.subj].mins * 60, used: p.used || 0, calc: cfg.subj === 'math' && p.calc !== false,
    hideTimer: false, elimMode: false, chk: p.chk || {}, pkey: cfg.pkey || cfg.mod
  });
  if (RUN.practice) RUN.timed = false;
  renderRun();
  timerInt = setInterval(tick, 1000);
}
function saveRunProgress() {
  if (!RUN || RUN.mistakes) return;
  S.prog[RUN.pkey] = {idx: RUN.idx, ans: RUN.ans, marks: RUN.marks, elim: RUN.elim, left: RUN.left, used: RUN.used, calc: RUN.calc, chk: RUN.chk};
  save();
}
function tick() {
  if (!RUN) return;
  RUN.used++;
  if (RUN.timed) RUN.left--;
  const t = $('#timer');
  if (t) {
    const s = RUN.timed ? Math.max(0, RUN.left) : RUN.used;
    t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    t.classList.toggle('low', RUN.timed && RUN.left <= 300);
  }
  if (RUN.used % 10 === 0) saveRunProgress();
  if (RUN.timed && RUN.left <= 0) { finishRun(true); }
}
function renderRun() {
  const R = RUN, q = R.Q[R.idx], n = R.Q.length;
  const a = R.ans[q.id];
  const el = R.elim[q.id] || [];
  // build the shell once so the Desmos iframe is never re-created (it would lose your graphs)
  if (!$('#runshell')) {
    view.innerHTML = `<div id="runshell"><div class="runbar" id="runbar"></div>
      <div class="stage" id="stage"><div class="qpane" id="qpane"></div>
      ${R.subj === 'math' ? `<aside class="calc" id="calc" aria-label="Desmos calculator" hidden><div class="cbar"><span>Desmos</span><a href="https://www.desmos.com/calculator" target="_blank" rel="noopener">Open in new tab ↗</a></div><div id="calcslot"></div></aside>` : ''}
      </div></div>`;
  }
  $('#runbar').innerHTML = `
    <span class="t">${esc(R.title)}</span>
    ${R.practice ? '<span class="pill">Practice</span>' : ''}<span class="timer" id="timer" ${R.hideTimer ? 'hidden' : ''}>${fmtClock(R)}</span>
    <button class="tool" id="hideT">${R.hideTimer ? 'Show timer' : 'Hide'}</button>
    <button class="tool" id="zOut" aria-label="Smaller text">A−</button><button class="tool" id="zIn" aria-label="Bigger text">A+</button>
    <span class="sp"></span>
    ${R.subj === 'math' ? `<button class="tool ${R.calc ? 'on' : ''}" id="calcT">Desmos</button><button class="tool" id="refT">Reference</button>` : ''}
    <button class="tool" id="exitT">Save &amp; exit</button>`;
  const calc = $('#calc');
  if (calc) {
    calc.hidden = !R.calc;
    $('#stage').classList.toggle('withcalc', !!R.calc);
    if (R.calc && !$('#desmos') && $('#calcslot')) {
      if (window.SAT_INK_NO_IFRAME) $('#calcslot').outerHTML = `<div class="calc-note">Desmos can't be embedded here. <a href="https://www.desmos.com/calculator" target="_blank" rel="noopener">Open Desmos in a new tab ↗</a> and keep it side by side.</div>`;
      else $('#calcslot').outerHTML = `<iframe id="desmos" src="https://www.desmos.com/calculator?lang=en" title="Desmos graphing calculator" allow="clipboard-write"></iframe>`;
    }
  }
  const ck = R.practice ? R.chk[q.id] : null, locked = !!(ck && ck.done);
  const answerUI = q.mc
    ? `<div class="choices" role="group" aria-label="Answer choices">${['A', 'B', 'C', 'D'].map(L => `<button class="ch ${a === L ? 'sel' : ''} ${el.includes(L) ? 'out' : ''} ${locked && L === q.a ? 'right' : ''} ${locked && a === L && L !== q.a ? 'wrongc' : ''}" data-c="${L}" aria-pressed="${a === L}" ${locked ? 'disabled' : ''}>${L}</button>`).join('')}
       <button class="tool elim ${R.elimMode ? 'on' : ''}" id="elimMode" title="Cross out choices">A̶B̶C̶ cross out</button></div>
       <p class="hint-sm">The choices are in the question above. ${R.elimMode ? 'Cross-out mode: tap a letter to cross it out.' : ''}</p>`
    : `<div class="spr"><input id="spr" inputmode="text" autocomplete="off" maxlength="7" value="${esc(a || '')}" placeholder="Your answer" aria-label="Your answer" ${locked ? 'disabled' : ''}><span class="pv" id="pv">${a ? 'Answer: ' + esc(a) : ''}</span></div>
       <p class="hint-sm">Student-produced response: up to 5 characters (6 if negative). Fractions like 7/2 are fine.</p>`;
  let practiceUI = '';
  if (R.practice) {
    if (!ck || !ck.done) {
      practiceUI = `<div class="pcheck">${ck && ck.tries === 1 ? '<div class="verdict-box no">✗ Not quite. One more try.</div>' : ''}<button class="btn" id="checkA" ${a ? '' : 'disabled'}>Check answer</button><span class="err" id="ckErr"></span></div>`;
    } else {
      const corr = q.mc ? q.a : (q.self ? 'see explanation' : q.a.join(' or '));
      const msg = ck.ok === true ? (ck.tries === 1 ? '✓ Correct!' : '✓ Correct on the second try.') : ck.ok === false ? `✗ The answer is <b>${esc(corr)}</b>.` : `This one can't be auto-checked. Compare with the explanation.`;
      practiceUI = `<div class="verdict-box ${ck.ok ? 'ok' : ck.ok === false ? 'no' : ''}">${msg}</div>
        ${explainHTML(q, R.ans[q.id], ck.ok === true ? null : 'cb')}`;
    }
  }
  $('#qpane').innerHTML = `
      <div class="qhead"><span class="qnum">${R.idx + 1}</span><button class="mark ${R.marks[q.id] ? 'on' : ''}" id="markT">${R.marks[q.id] ? '★ Marked for review' : '☆ Mark for review'}</button><span class="muted" style="margin-left:auto;font-size:13px">${R.idx + 1} of ${n}</span></div>
      <div class="qimg"><img src="${q.qi}" alt="Question ${R.idx + 1}"></div>
      <div class="answers">${answerUI}</div>${practiceUI}
      <div class="navrow">
        <button class="btn ghost" id="prev" ${R.idx === 0 ? 'disabled' : ''}>Back</button>
        <button class="tool" id="gridT">Question ${R.idx + 1} of ${n} ▾</button>
        ${R.idx === n - 1 ? '<button class="btn" id="finish">Finish</button>' : '<button class="btn" id="next">Next</button>'}
      </div>
      <div class="navgrid" id="navgrid" hidden>${R.Q.map((x, i) => `<button class="${R.ans[x.id] ? 'ans' : ''} ${i === R.idx ? 'cur' : ''} ${R.marks[x.id] ? 'mk' : ''}" data-i="${i}">${i + 1}</button>`).join('')}</div>`;
  bindRun();
}
function sizeImgs(root) {
  const Z = S.zoom || 1;
  $$('.qimg img', root || document).forEach(img => {
    const f = () => { const w = img.naturalWidth * 0.85 * Z; img.style.width = Z > 1 ? w + 'px' : '100%'; img.style.maxWidth = Z > 1 ? 'none' : w + 'px'; };
    if (img.complete && img.naturalWidth) f(); else img.addEventListener('load', f, {once: true});
  });
}
function fmtClock(R) { const s = R.timed ? Math.max(0, R.left) : R.used; return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function bindRun() {
  const R = RUN, q = R.Q[R.idx];
  $$('.ch').forEach(b => b.onclick = () => {
    const L = b.dataset.c;
    if (R.elimMode) {
      const el = R.elim[q.id] = R.elim[q.id] || [];
      const i = el.indexOf(L); if (i >= 0) el.splice(i, 1); else { el.push(L); if (R.ans[q.id] === L) delete R.ans[q.id]; }
    } else {
      R.ans[q.id] = R.ans[q.id] === L ? undefined : L;
      if (!R.ans[q.id]) delete R.ans[q.id];
      const el = R.elim[q.id]; if (el && el.includes(L)) el.splice(el.indexOf(L), 1);
    }
    saveRunProgress(); renderRun();
  });
  $('#elimMode') && ($('#elimMode').onclick = () => { R.elimMode = !R.elimMode; renderRun(); });
  $('#checkA') && ($('#checkA').onclick = () => {
    const ans = R.ans[q.id];
    if (!ans) { $('#ckErr').textContent = 'Choose or type an answer first.'; return; }
    const ok = isRight(q, ans);
    const c = R.chk[q.id] = R.chk[q.id] || {tries: 0};
    c.tries++;
    if (c.tries === 1) c.first = ok;
    if (ok === true || ok === null || c.tries >= 2) { c.done = true; c.ok = ok; }
    else if (q.mc) { const el = R.elim[q.id] = R.elim[q.id] || []; if (!el.includes(ans)) el.push(ans); delete R.ans[q.id]; }
    saveRunProgress(); renderRun();
  });
  const inp = $('#spr');
  if (inp) inp.oninput = () => { const v = inp.value.trim(); if (v) R.ans[q.id] = v; else delete R.ans[q.id]; $('#pv').textContent = v ? 'Answer: ' + v : ''; if ($('#checkA')) { $('#checkA').disabled = !v; $('#ckErr').textContent = ''; } saveRunProgress(); };
  $('#markT').onclick = () => { R.marks[q.id] = !R.marks[q.id]; saveRunProgress(); renderRun(); };
  $('#prev').onclick = () => { if (R.idx > 0) { R.idx--; saveRunProgress(); renderRun(); } };
  $('#next') && ($('#next').onclick = () => { R.idx++; saveRunProgress(); renderRun(); window.scrollTo(0, 0); });
  $('#finish') && ($('#finish').onclick = () => confirmFinish());
  $('#gridT').onclick = () => { $('#navgrid').hidden = !$('#navgrid').hidden; };
  $$('#navgrid button').forEach(b => b.onclick = () => { R.idx = +b.dataset.i; saveRunProgress(); renderRun(); window.scrollTo(0, 0); });
  $('#hideT').onclick = () => { R.hideTimer = !R.hideTimer; renderRun(); };
  $('#zIn').onclick = () => { S.zoom = Math.min(1.75, (S.zoom || 1) + 0.25); save(); sizeImgs(); };
  $('#zOut').onclick = () => { S.zoom = Math.max(1, (S.zoom || 1) - 0.25); save(); sizeImgs(); };
  sizeImgs();
  $('#calcT') && ($('#calcT').onclick = () => { R.calc = !R.calc; saveRunProgress(); renderRun(); });
  $('#refT') && ($('#refT').onclick = openReference);
  $('#exitT').onclick = () => {
    if (R.mistakes) { modal(`<h3>Leave mistake practice?</h3><p>Answers in this round won't be saved.</p><div class="row"><button class="btn" id="mOk">Leave</button><button class="btn ghost" id="mNo">Stay</button></div>`, box => { $('#mOk', box).onclick = () => { closeModal(); RUN = null; go('mistakes', R.subj); }; $('#mNo', box).onclick = closeModal; }); return; }
    saveRunProgress(); RUN = null; go('home');
  };
}
function confirmFinish() {
  const R = RUN;
  const un = R.Q.filter(x => !R.ans[x.id]).length, mk = R.Q.filter(x => R.marks[x.id]).length;
  modal(`<h3>Finish this module?</h3><p>${un ? `<b>${un} unanswered</b> — on the real test, always guess.` : 'All questions answered.'}${mk ? ` ${mk} marked for review.` : ''}</p><div class="row"><button class="btn" id="mOk">Finish &amp; see review</button><button class="btn ghost" id="mNo">Keep working</button></div>`,
    box => { $('#mOk', box).onclick = () => { closeModal(); finishRun(false); }; $('#mNo', box).onclick = closeModal; });
}
function finishRun(timeUp) {
  const R = RUN; if (!R) return;
  clearInterval(timerInt); timerInt = null;
  const items = R.Q.map(q => {
    const c = R.practice ? R.chk[q.id] : null;
    const ok = c && c.tries ? (c.first === null ? null : c.first) : isRight(q, R.ans[q.id]);
    return {q: q.id, a: R.ans[q.id] ?? null, ok};
  });
  const run = {id: 'r' + Date.now(), mod: R.mod, subj: R.subj, title: R.title, date: Date.now(), secs: R.used,
    total: items.length, score: items.filter(i => i.ok).length, items, mistakes: !!R.mistakes, timeUp,
    mode: R.practice ? 'practice' : 'exam', test: R.test || null, stage: R.stage || null};
  // mistake book
  const book = S.mis[R.subj];
  for (const it of items) {
    if (it.ok === false) {
      const m = book[it.q] = book[it.q] || {n: 0, first: Date.now()};
      m.n++; m.last = Date.now(); m.mastered = false; m.from = m.from || R.mod;
    } else if (it.ok === true && R.mistakes && book[it.q]) {
      book[it.q].mastered = true; book[it.q].fixed = Date.now();
    }
  }
  S.runs.push(run);
  track('finish/' + R.mod + (R.practice ? '-practice' : ''), `Finished ${R.title}: ${run.score}/${run.total}`);
  track(`score/${R.subj}/${Math.round(run.score / run.total * 10) * 10}pct`, `${SUBJ[R.subj].name} module score about ${Math.round(run.score / run.total * 10) * 10}%`);
  if (!R.mistakes) delete S.prog[R.pkey];
  RUN = null;
  if (R.test) {
    const t = testsFor(R.subj).find(x => x.id === R.test);
    if (R.stage === 1) {
      const route = run.score >= ROUTE[R.subj] ? 'hard' : 'medium';
      S.tests[R.test] = {stage: 2, r1: run.id, route, m2: (route === 'hard' ? t.hard : t.med).id};
      save(); return testInterstitial(t);
    }
    const st = S.tests[R.test] || {};
    const r1 = S.runs.find(r => r.id === st.r1);
    const tr = {tid: R.test, subj: R.subj, num: t.num, r1: st.r1, r2: run.id, route: st.route, score: (r1 ? r1.score : 0) + run.score, date: Date.now()};
    S.testRuns.push(tr); delete S.tests[R.test]; save();
    track(`test-finish/${R.test}/${tr.route}`, `Finished ${R.test} (${tr.route} module 2): ${tr.score}/${SUBJ[R.subj].n * 2}`);
    return viewTestResult(tr);
  }
  save();
  viewReview(run, timeUp);
}

/* ---------- review ---------- */
async function viewReview(run, timeUp) {
  setNav(run.mistakes ? 'mistakes' : 'home');
  view.innerHTML = '<p class="loading">Loading review…</p>';
  const qs = await Promise.all(run.items.map(i => getQ(i.q)));
  const by = {};
  run.items.forEach((it, i) => { const k = qs[i].sk; by[k] = by[k] || {n: 0, ok: 0}; by[k].n++; if (it.ok) by[k].ok++; });
  const pct = run.score / run.total;
  const wrong = run.items.filter(i => i.ok === false).length;
  const selfQ = run.items.filter(i => i.ok == null).length;
  let filter = wrong ? 'wrong' : 'all';
  const draw = () => {
    const list = run.items.map((it, i) => ({it, q: qs[i], i})).filter(x => filter === 'all' || x.it.ok !== true);
    $('#rlist').innerHTML = list.map(({it, q, i}) => `
      <div class="ritem"><button aria-expanded="false" data-i="${i}">
        <span class="n">Q${i + 1}</span>
        <span class="${it.ok ? 'ok' : 'no'}">${it.ok === true ? '✓' : it.ok === false ? '✗' : '?'}</span>
        <span class="skill">${esc(q.sk)}<small>${esc(q.dm)} · ${q.df === 'H' ? 'Hard' : 'Medium'}</small></span>
        <span class="ya">You: <b>${esc(it.a ?? '—')}</b> · Correct: <b>${esc(q.mc ? q.a : (q.self ? 'see explanation' : q.a.join(' or ')))}</b></span>
      </button><div class="body" hidden></div></div>`).join('') || '<p class="empty-state">Nothing to show.</p>';
    $$('#rlist .ritem>button').forEach(b => b.onclick = () => {
      const body = b.nextElementSibling, i = +b.dataset.i, q = qs[i], it = run.items[i];
      const open = body.hidden; body.hidden = !open; b.setAttribute('aria-expanded', open);
      if (open && !body.innerHTML) {
        body.innerHTML = `<h4>Question</h4><div class="qimg"><img src="${q.qi}" alt="Question ${i + 1}" loading="lazy"></div>
          ${explainHTML(q, it.a, 'cb')}
          ${'' }${it.ok == null ? `<div class="selfgrade">This answer can't be auto-checked. Compare with the explanation: <button class="btn sm" data-sg="1">I was right</button><button class="btn sm ghost" data-sg="0">I was wrong</button></div>` : ''}`;
        sizeImgs(body);
        $$('[data-sg]', body).forEach(sb => sb.onclick = () => {
          it.ok = sb.dataset.sg === '1';
          run.score = run.items.filter(x => x.ok).length;
          if (!it.ok) { const m = S.mis[run.subj][it.q] = S.mis[run.subj][it.q] || {n: 0, first: Date.now()}; m.n++; m.last = Date.now(); m.mastered = false; }
          save(); viewReview(run);
        });
      }
    });
    $$('.filt .chip').forEach(c => c.classList.toggle('on', c.dataset.f === filter));
  };
  const weak = Object.entries(by).filter(([, v]) => v.ok < v.n).sort((a, b) => (a[1].ok / a[1].n) - (b[1].ok / b[1].n));
  view.innerHTML = `
    <p class="kicker" style="margin-top:22px">${run.mistakes ? 'Mistake practice' : esc(SUBJ[run.subj].name + ' · ' + run.title)}${run.mode === 'practice' ? ' · practice mode (first-try score)' : ''} · ${fmtDate(run.date)}</p>
    <div class="score-hero">
      <div class="big">${run.score}<small>/${run.total}</small></div>
      <div class="meta">${Math.round(pct * 100)}% · ${Math.floor(run.secs / 60)} min ${run.secs % 60}s${timeUp ? ' · <b>time ran out</b>' : ''}<br>
      ${run.mistakes ? `${run.score} mistake${run.score === 1 ? '' : 's'} fixed and removed from the open list.` : wrong ? `${wrong} mistake${wrong === 1 ? '' : 's'} added to your ${SUBJ[run.subj].name} mistake book.` : 'Perfect module.'}${selfQ ? ` ${selfQ} to self-check.` : ''}</div>
    </div>
    ${weak.length ? `<h2 class="pg" style="font-size:22px;margin-top:10px">Topics you missed</h2><div class="byskill">${weak.map(([k, v]) => `<div class="${v.ok / v.n < .5 ? 'bad' : ''}"><span>${esc(k)}</span><b>${v.ok}/${v.n}</b></div>`).join('')}</div>` : ''}
    <div class="row"><div class="filt"><button class="chip" data-f="wrong">Mistakes only</button><button class="chip" data-f="all">All questions</button></div><span class="sp" style="flex:1"></span>
    <button class="btn ghost sm" data-go="home">Modules</button><button class="btn sm" data-go="mistakes">Mistake book</button></div>
    <p class="muted" style="font-size:14px;margin:4px 0 8px">Tap a question to see it with the official explanation.</p>
    <div class="rlist" id="rlist"></div>`;
  $$('.filt .chip').forEach(c => c.onclick = () => { filter = c.dataset.f; draw(); });
  draw();
}

/* ---------- mistakes ---------- */
async function viewMistakes(subj) {
  setNav('mistakes');
  S.subj = subj; save();
  const book = S.mis[subj];
  const ids = Object.keys(book).filter(id => DB.q[id]);
  let showMastered = false, skillF = null;
  const render = () => {
    const open = ids.filter(id => !book[id].mastered);
    const shown = ids.filter(id => (showMastered ? book[id].mastered : !book[id].mastered) && (!skillF || DB.q[id].sk === skillF))
      .sort((a, b) => book[b].n - book[a].n || book[b].last - book[a].last);
    const counts = {};
    open.forEach(id => { const k = DB.q[id].sk; counts[k] = (counts[k] || 0) + 1; });
    const chips = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    view.innerHTML = `
    <section class="page-head">
      <p class="kicker">Mistake book · ${SUBJ[subj].name} only</p><h1>${SUBJ[subj].name} mistakes</h1>
      <p class="lede">Every question you get wrong in any module lands here automatically. Practise them in practice mode: you check each answer right away, and each one you get right on the first try is marked fixed. Get it wrong again and it stays, with its count going up.</p>
      <div class="seg"><button class="${subj === 'math' ? 'on' : ''}" data-ms="math">Math</button><button class="${subj === 'eng' ? 'on' : ''}" data-ms="eng">English</button></div>
    </section>
    <div class="row"><button class="btn" id="practice" ${open.length ? '' : 'disabled'}>Practise ${Math.min(open.length, SUBJ[subj].n)} ${skillF ? 'from this topic' : 'mistakes'} (untimed)</button>
      <span class="muted">${open.length} open · ${ids.length - open.length} fixed</span>
      <button class="chip ${showMastered ? 'on' : ''}" id="toggleM">${showMastered ? 'Showing fixed' : 'Show fixed ones'}</button></div>
    ${chips.length ? `<div class="skillchips"><button class="chip ${!skillF ? 'on' : ''}" data-sk="">All topics<b>${open.length}</b></button>${chips.map(([k, v]) => `<button class="chip ${skillF === k ? 'on' : ''}" data-sk="${esc(k)}">${esc(k)}<b>${v}</b></button>`).join('')}</div>` : ''}
    <div class="rlist" id="mlist">${shown.map(id => { const q = DB.q[id], m = book[id];
      return `<div class="ritem"><button data-id="${id}" aria-expanded="false"><span class="n">${m.n}×</span><span class="${m.mastered ? 'ok' : 'no'}">${m.mastered ? '✓' : '✗'}</span><span class="skill">${esc(q.sk)}<small>${esc(q.dm)} · ${q.df === 'H' ? 'Hard' : 'Medium'} · from ${esc(modName(m.from))}</small></span><span class="ya">Correct: <b>${esc(q.mc ? q.a : (q.self ? 'see explanation' : q.a.join(' or ')))}</b></span></button><div class="body" hidden></div></div>`; }).join('') || `<p class="empty-state">${ids.length ? 'Nothing here.' : 'No mistakes yet. Finish a module and any wrong answers appear here.'}</p>`}</div>`;
    $$('[data-ms]').forEach(b => b.onclick = () => viewMistakes(b.dataset.ms));
    $('#toggleM').onclick = () => { showMastered = !showMastered; render(); };
    $$('[data-sk]').forEach(b => b.onclick = () => { skillF = b.dataset.sk || null; render(); });
    $$('#mlist .ritem>button').forEach(b => b.onclick = async () => {
      const body = b.nextElementSibling; const open = body.hidden; body.hidden = !open; b.setAttribute('aria-expanded', open);
      if (open && !body.innerHTML) {
        body.innerHTML = '<p class="muted">Loading…</p>';
        const q = await getQ(b.dataset.id);
        body.innerHTML = `<h4>Question</h4><div class="qimg"><img src="${q.qi}" alt="Question"></div>${explainHTML(q, '', 'cb')}
          <div class="row" style="margin-top:10px"><button class="btn sm ghost" data-tog="${q.id}">${book[q.id].mastered ? 'Move back to open' : 'Mark as fixed'}</button></div>`;
        sizeImgs(body);
        $('[data-tog]', body).onclick = () => { book[q.id].mastered = !book[q.id].mastered; save(); render(); };
      }
    });
    $('#practice') && ($('#practice').onclick = () => {
      const pool = ids.filter(id => !book[id].mastered && (!skillF || DB.q[id].sk === skillF))
        .sort((a, b) => book[b].n - book[a].n || (book[a].last || 0) - (book[b].last || 0)).slice(0, SUBJ[subj].n);
      if (!pool.length) return;
      startRun({mod: 'MIS-' + subj, subj, qs: shuffle(pool), timed: false, practice: true, mistakes: true, title: 'Mistake practice' + (skillF ? ' · ' + skillF : '')});
    });
  };
  render();
}
function modName(mid) { const m = DB.modById[mid]; return m ? `${KINDS[m.kind].name} ${String(m.num).padStart(2, '0')}` : 'mistake practice'; }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ---------- content pages ---------- */
const pageCache = {};
async function viewPage(name) {
  setNav(name);
  if (!pageCache[name]) pageCache[name] = await fetch(`pages/${name}.html`).then(r => r.text());
  view.innerHTML = pageCache[name];
}

/* ---------- "Explain simply" with Claude (only where the page runs inside claude.ai) ---------- */
let SAMPLE = null;
try { if (window.claude && window.claude.use) window.claude.use('sample').then(s => { SAMPLE = s; document.body.classList.toggle('has-ai', !!s); }).catch(() => {}); } catch (e) {}
/* two buttons: College Board explanation | Explain simply (pre-written, or live Claude in the chat link) */
let SIMPLE = {};
fetch('data/simple.json').then(r => r.ok ? r.json() : {}).then(j => { SIMPLE = j || {}; }).catch(() => {});
function simpleHTML(q) {
  const x = SIMPLE[q.id];
  if (!x) return `<div class="simple-none"><p class="muted">The simple explanation for this question is coming soon.</p>${aiBlock(q.id, '')}</div>`;
  const li = a => (Array.isArray(a) ? a : [a]).filter(Boolean);
  const desmos = li(x.desmos);
  return `<div class="simple">
    <p><b>What they ask:</b> ${esc(x.ask)}</p>
    <p><b>How to solve:</b></p><ol>${li(x.steps).map(t => `<li>${esc(t)}</li>`).join('')}</ol>
    ${desmos.length ? `<p><b>${q.s === 'math' ? 'Desmos' : 'Clue in the text'}:</b></p><ul class="dz">${desmos.map(t => `<li>${q.s === 'math' && /^type /i.test(t) ? esc(t).replace(/^type /i, 'Type <code>') + '</code>' : esc(t)}</li>`).join('')}</ul>` : ''}
    ${x.trap ? `<p><b>Common trap:</b> ${esc(x.trap)}</p>` : ''}
    ${x.trick ? `<p class="trick-line"><b>Trick:</b> ${esc(x.trick)}</p>` : ''}
  </div>`;
}
function explainHTML(q, ya, open) {
  return `<div class="xp" data-q="${esc(q.id)}" data-ya="${esc(ya ?? '')}">
    <div class="xp-tabs" role="group" aria-label="Explanations">
      <button class="xp-b ${open === 'cb' ? 'on' : ''}" data-xp="cb" aria-expanded="${open === 'cb'}">College Board explanation</button>
      <button class="xp-b ${open === 'simple' ? 'on' : ''}" data-xp="simple" aria-expanded="${open === 'simple'}">✦ Explain simply</button>
    </div>
    <div class="xp-p" data-p="cb" ${open === 'cb' ? '' : 'hidden'}><div class="qimg">${q.ri ? `<img src="${q.ri}" alt="College Board explanation">` : '<p>No explanation in the export.</p>'}</div></div>
    <div class="xp-p" data-p="simple" ${open === 'simple' ? '' : 'hidden'}>${simpleHTML(q)}</div>
  </div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-xp]'); if (!b) return;
  const box = b.closest('.xp'), k = b.dataset.xp;
  const panel = box.querySelector(`[data-p="${k}"]`), willOpen = panel.hidden;
  box.querySelectorAll('.xp-p').forEach(p => { p.hidden = true; });
  box.querySelectorAll('.xp-b').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-expanded', 'false'); });
  if (willOpen) { panel.hidden = false; b.classList.add('on'); b.setAttribute('aria-expanded', 'true'); sizeImgs(panel); }
});
function aiBlock(qid, ya) {
  return `<div class="ai"><button class="btn sm ai-btn" data-explain="${esc(qid)}" data-ya="${esc(ya ?? '')}">✦ Explain simply${DB.q[qid] && DB.q[qid].s === 'math' ? ' + Desmos steps' : ''}</button>
    <p class="ai-alt muted">Still confused? Screenshot this question and the explanation and send them to Claude.</p><div class="ai-out" hidden></div></div>`;
}
function d2b(u) {
  const i = u.indexOf(','), mime = u.slice(5, u.indexOf(';')), bin = atob(u.slice(i + 1));
  const arr = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
  return new Blob([arr], {type: mime});
}
const AI_ERR = {rate_limited: 'Too many requests right now. Try again in a minute.', session_expired: 'Sign in to Claude again, then retry.', refused: "Claude couldn't explain this one.", upstream_error: 'Connection problem. Tap again to retry.'};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-explain]'); if (!b || !SAMPLE) return;
  const out = b.parentElement.querySelector('.ai-out');
  const q = await getQ(b.dataset.explain), ya = b.dataset.ya;
  const correct = q.mc ? q.a : (q.self ? '(see the official explanation)' : q.a.join(' or '));
  const isMath = q.s === 'math';
  const prompt = `You are helping a high-school student prepare for the digital SAT. Image 1 is an official SAT ${isMath ? 'Math' : 'Reading and Writing'} question (topic: ${q.sk}). ${q.ri ? 'Image 2 is the official College Board explanation, which the student finds hard to follow.' : ''}
Correct answer: ${correct}. ${ya ? 'The student answered: ' + ya + '.' : ''}
Explain it in very simple, friendly English for someone who is not a native speaker. Plain text only: no markdown, no asterisks, no LaTeX; write math like 3x^2 + 5 = 20.
Use exactly these short parts, each starting on a new line with its label:
What they ask: one sentence.
How to solve: numbered steps, short.
${ya && ya !== correct ? 'Why ' + ya + ' is wrong: one or two sentences.\n' : ''}${isMath ? 'Desmos: exactly what to type, one line per entry, and what to click or read off. If Desmos does not help on this question, say so in one sentence.' : 'Clue in the text: quote the few words that decide the answer.'}
Trick for next time: one sentence.
Keep it under 220 words.`;
  b.disabled = true; out.hidden = false; out.textContent = 'Thinking…';
  try {
    const lim = await SAMPLE.limits().catch(() => null);
    const imgs = [];
    if (lim && lim.images) { imgs.push(d2b(q.qi)); if (q.ri && lim.images.maxCount > 1) imgs.push(d2b(q.ri)); }
    const opts = {onText: ({text}) => { out.textContent = text; }};
    if (imgs.length) opts.images = imgs;
    const r = await SAMPLE(prompt, opts);
    out.textContent = r.text;
  } catch (err) {
    if (err && (err.code === 'not_granted' || err.code === 'sampling_disabled' || err.code === 'not_declared')) { document.body.classList.remove('has-ai'); out.hidden = true; }
    else out.textContent = (err && err.text ? err.text + '\n\n' : '') + (AI_ERR[err && err.code] || 'Something went wrong. Tap again to retry.');
  } finally { b.disabled = false; }
});

/* ---------- modals ---------- */
function modal(html, bind) {
  const m = $('#modal'); m.innerHTML = `<div class="box" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false;
  m.onclick = e => { if (e.target === m) closeModal(); };
  bind && bind(m);
}
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function openReference() {
  modal(`<div class="ref"><h3>Reference</h3><table>
    <tr><td>Circle</td><td>A = πr² · C = 2πr</td></tr>
    <tr><td>Rectangle</td><td>A = ℓw</td></tr>
    <tr><td>Triangle</td><td>A = ½bh</td></tr>
    <tr><td>Pythagorean theorem</td><td>c² = a² + b²</td></tr>
    <tr><td>Special right triangles</td><td>30-60-90: x, x√3, 2x · 45-45-90: s, s, s√2</td></tr>
    <tr><td>Rectangular prism</td><td>V = ℓwh</td></tr>
    <tr><td>Cylinder</td><td>V = πr²h</td></tr>
    <tr><td>Sphere</td><td>V = 4⁄3 πr³</td></tr>
    <tr><td>Cone</td><td>V = 1⁄3 πr²h</td></tr>
    <tr><td>Pyramid</td><td>V = 1⁄3 ℓwh</td></tr>
    <tr><td>Circle</td><td>360° · 2π radians</td></tr>
    <tr><td>Triangle angles</td><td>add up to 180°</td></tr></table>
    <div class="row" style="margin-top:14px"><button class="btn" id="mOk">Close</button></div></div>`, b => $('#mOk', b).onclick = closeModal);
}
function openBackup() {
  const data = JSON.stringify(S);
  modal(`<h3>Backup your progress</h3>
    <p>Progress is saved in this browser only. To move it to another device, copy this text and paste it there under "Restore".</p>
    <textarea id="bk" readonly>${esc(data)}</textarea>
    <div class="row" style="margin:10px 0 18px"><button class="btn sm" id="cp">Copy</button><span class="muted" id="cpm"></span></div>
    <h3>Restore</h3><textarea id="rs" placeholder="Paste a backup here"></textarea>
    <div class="row" style="margin-top:10px"><button class="btn sm" id="rsb">Restore</button><button class="btn sm ghost" id="mNo">Close</button><span id="rsm" class="muted"></span></div>`, box => {
    $('#cp', box).onclick = async () => { try { await navigator.clipboard.writeText(data); $('#cpm', box).textContent = 'Copied.'; } catch (e) { $('#bk', box).select(); $('#cpm', box).textContent = 'Selected — press copy.'; } };
    $('#rsb', box).onclick = () => { try { const o = JSON.parse($('#rs', box).value); if (!o.runs) throw 0; S = Object.assign({runs: [], prog: {}, mis: {math: {}, eng: {}}, subj: 'math'}, o); save(); closeModal(); go('home'); } catch (e) { $('#rsm', box).textContent = "That doesn't look like a backup."; } };
    $('#mNo', box).onclick = closeModal;
  });
}

window.addEventListener('beforeunload', () => saveRunProgress());
document.addEventListener('visibilitychange', () => { if (document.hidden) saveRunProgress(); });

loadDB().then(() => go('home')).catch(err => { view.innerHTML = `<p class="empty-state">Couldn't load the question data (${esc(err.message)}). If you opened index.html straight from your computer, use GitHub Pages or a local server instead — browsers block loading data files from disk.</p>`; });
})();
