/* toki pona — learning app
   Sections: book (Toki Pona: The Language of Good, verbatim), lessons (written for this app),
   cards (spaced repetition over the book's dictionary), dictionary.
   Progress lives in localStorage. */
(() => {
  'use strict';

  // ---------------------------------------------------------------- state
  const KEY = 'tokipona.v1';
  const DAY = 864e5;
  const blank = () => ({ book: {}, mine: {}, srs: {}, ts: {}, u: 0, newDay: { date: '', n: 0 }, settings: { dir: 'tp-en', perDay: 10, unlockAll: false } });
  let P = blank();
  try { P = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY)) || {}); P.settings = Object.assign(blank().settings, P.settings); } catch (e) { /* fresh start */ }
  const saveLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { /* storage full or blocked */ } };
  const save = () => { P.u = Date.now(); saveLocal(); updateDueDot(); Sync.push(); };
  const stamp = key => { P.ts = P.ts || {}; P.ts[key] = Date.now(); };

  let PU = null, MINE = null;
  const view = document.getElementById('view');

  // ---------------------------------------------------------------- helpers
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date().toLocaleDateString('en-CA');
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const norm = s => String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/[.!?,:;'"‘’“”()]/g, ' ').replace(/\s+/g, ' ').trim();

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400);
  }

  const headword = w => {
    if (!PU) return w;
    const e = PU.dictionary.find(d => d.word === w || d.alt.includes(w));
    return e ? e.word : w;
  };
  function glyph(word, cls = '') {
    const f = PU && (PU.glyphs[word] || PU.glyphs[headword(word)]);
    if (!f) return '';
    const u = `glyphs/${f}`;
    return `<span class="g ${cls}" aria-hidden="true" style="-webkit-mask-image:url(${u});mask-image:url(${u})"></span>`;
  }

  // progress helpers
  const maxDone = () => {
    let m = 0;
    for (const n of Object.keys(P.book)) if (P.book[n]) m = Math.max(m, +n);
    for (const n of Object.keys(P.mine)) if (P.mine[n]) { const L = MINE && MINE.lessons.find(l => l.n === +n); if (L) m = Math.max(m, L.pu); }
    return m;
  };
  const isUnlocked = w => P.settings.unlockAll || (PU.unlock[w] || 19) <= maxDone();
  const unlockedWords = () => PU.dictionary.map(e => e.word).filter(isUnlocked);
  const dueWords = () => Object.entries(P.srs).filter(([, s]) => s.d <= Date.now()).map(([w]) => w);
  function updateDueDot() {
    if (!PU) return;
    const show = dueWords().length || (newLeft() > 0 && unlockedWords().some(w => !P.srs[w]));
    $$('[data-due]').forEach(d => { d.hidden = !show; });
  }
  const newLeft = () => {
    if (P.newDay.date !== today()) return P.settings.perDay;
    return Math.max(0, P.settings.perDay - P.newDay.n);
  };

  // ---------------------------------------------------------------- data
  async function loadData() {
    const [pu, mine] = await Promise.all([
      fetch('data/pu.json').then(r => r.json()),
      fetch('data/lessons.json').then(r => r.json()),
    ]);
    PU = pu; MINE = mine;
  }

  // ---------------------------------------------------------------- router
  function route(keep) {
    const h = location.hash.replace(/^#\/?/, '').replace(/\//g, '-') || 'intro';
    const m = h.match(/^([a-z]+)(?:-(\d+))?$/) || [];
    const sec = m[1] === 'phrases' ? 'book' : m[1], arg = m[1] === 'phrases' ? 'phrases' : m[2];
    const intro = sec === 'intro';
    $('#landing').hidden = !intro;
    $('#app').hidden = intro;
    $('#dock').hidden = intro;
    $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === sec));
    if (keep !== true) window.scrollTo(0, 0);
    if (intro) { document.title = 'toki pona'; return; }
    if (sec === 'book' && arg === 'phrases') return renderPhrases();
    if (sec === 'book' && arg) return renderBookLesson(+arg);
    if (sec === 'book') return renderBookIndex();
    if (sec === 'lessons' && arg) return renderMyLesson(+arg);
    if (sec === 'lessons') return renderMyIndex();
    if (sec === 'cards') return renderCards();
    if (sec === 'dictionary') return renderDictionary();
    location.hash = '#book';
  }

  // ---------------------------------------------------------------- book: index
  function renderBookIndex() {
    document.title = 'Book · toki pona';
    const rows = PU.lessons.map(L => {
      const meta = L.words.length ? `${L.words.length} words` : (L.exercises.length ? `${L.exercises.length} exercises` : '');
      return `<li><a class="row ${P.book[L.n] ? 'done' : ''}" href="#book-${L.n}">
        <span class="num">${L.n}</span><span class="title">${L.title.replace(/^pi$/, '<i>pi</i>').replace(/ la$/, ' <i>la</i>')}</span><span class="meta">${meta}</span></a></li>`;
    }).join('');
    const done = Object.values(P.book).filter(Boolean).length;
    view.innerHTML = `
      <section class="hero">
        <div class="eyebrow">lipu pu · the book</div>
        <h1>Toki Pona:<br>The Language of Good</h1>
        <div class="byline">Sonja Lang · first English edition, 2014 · public domain</div>
        <p class="lede">The original lessons, word for word. Mark a lesson done and its words go into your cards.</p>
        <div class="split">
          <a class="chip" href="#phrases">phrase book</a>
          <a class="chip" href="#dictionary">official dictionary</a>
          <span class="chip" style="cursor:default">${done} / ${PU.lessons.length} done</span>
        </div>
      </section>
      <ul class="rows">${rows}</ul>`;
  }

  // ---------------------------------------------------------------- book: nodes
  function renderTable(rows) {
    const twoCol = rows.every(r => !r[0] || (!r[1] && !r[2]));
    return `<div class="tbl ${twoCol ? 'two' : ''}">${rows.map(([a, b, c]) => {
      if (a && !b && !c) return `<div class="tr head"><div>${a}</div></div>`;
      return twoCol ? `<div class="tr"><div>${b}</div><div>${c}</div></div>`
        : `<div class="tr"><div>${a}</div><div>${b}</div><div>${c}</div></div>`;
    }).join('')}</div>`;
  }
  function renderNodes(nodes, opts = {}) {
    return nodes.map(n => {
      if (n.t === 'p') {
        if (opts.story) {
          const tpOnly = /^<i>[\s\S]*<\/i>$/.test(n.html.trim()) && !/<\/i>[^<]*\S[^<]*<i>/.test(n.html);
          return `<p class="${tpOnly ? '' : 'story-en'}">${n.html}</p>`;
        }
        return `<p>${n.html}</p>`;
      }
      if (n.t === 'ex') return `<div class="ex">${n.lines.map(l => `<div>${l}</div>`).join('')}</div>`;
      if (n.t === 'table') return renderTable(n.rows);
      if (n.t === 'list') return `<ol class="examples">${n.items.map(it => `<li><span class="n">${it.n}.</span><div><div>${it.html}</div>${it.sub.length ? `<div class="en">${it.sub.join(' ')}</div>` : ''}</div></li>`).join('')}</ol>`;
      return '';
    }).join('');
  }
  const posLabel = p => p ? `<span class="sc">${esc(p)}</span>` : '';

  function drillsHTML(L) {
    return `<div class="drills">${L.exercises.map((e, i) => `
      <div class="drill" data-i="${i}">
        <div class="qline"><span class="n">${e.n}.</span><span>${e.dir === 'tp-en' ? `<i>${esc(e.q)}</i>` : esc(e.q)}</span></div>
        <textarea rows="1" placeholder="${e.dir === 'tp-en' ? 'sounds like the English word…' : 'in Toki Pona…'}" aria-label="Your answer to ${e.n}" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
        <div class="acts"><button class="btn check">check</button><button class="btn ghost reveal">show answer</button><span class="verdict"></span></div>
        <div class="answer"><span class="sc">the book</span><br>${e.dir === 'tp-en' ? esc(e.a || '') : `<i>${esc(e.a || '')}</i>`}</div>
      </div>`).join('')}</div>`;
  }
  function wireDrills(root, L) {
    $$('.drill', root).forEach(d => {
      const e = L.exercises[+d.dataset.i];
      const ta = $('textarea', d);
      const check = reveal => {
        const mine = norm(ta.value);
        d.classList.add('checked');
        if (!reveal && mine && mine === norm(e.a)) {
          d.classList.add('right'); $('.verdict', d).textContent = 'matches the book';
        } else {
          d.classList.remove('right');
          $('.verdict', d).textContent = reveal || !mine ? '' : 'compare with the book — other wordings can be right too';
        }
      };
      $('.check', d).onclick = () => check(false);
      $('.reveal', d).onclick = () => check(true);
      ta.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); check(false); } });
      ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; });
    });
  }

  // ---------------------------------------------------------------- book: lesson
  function renderBookLesson(n) {
    const L = PU.lessons.find(l => l.n === n);
    if (!L) { location.hash = '#book'; return; }
    document.title = `Lesson ${n} · toki pona`;
    const hasEn = L.sections.some(s => s.title === 'Examples' || s.title === 'Story');
    const body = L.sections.map(s => {
      const h = s.title ? `<h2>${esc(s.title)}</h2>` : '';
      if (s.title === 'Words') {
        return h + `<div class="words">${L.words.map(w => `
          <div class="word">${glyph(w.tp)}<div class="w">${esc(w.tp)}</div>${posLabel(w.pos)}<div class="d">${esc(w.en)}</div></div>`).join('')}</div>`;
      }
      if (s.title === 'Translate' || s.title === 'Practise') {
        const intro = s.nodes.filter(nd => nd.t === 'p');
        return h + renderNodes(intro) + drillsHTML(L);
      }
      return h + `<div class="prose">${renderNodes(s.nodes, { story: s.title === 'Story' })}</div>`;
    }).join('');
    const prev = n > 1 ? `<a class="btn ghost" href="#book-${n - 1}">← ${n - 1}</a>` : '<span></span>';
    const next = n < PU.lessons.length ? `<a class="btn" href="#book-${n + 1}">lesson ${n + 1} →</a>` : `<a class="btn" href="#dictionary">dictionary →</a>`;
    const newWords = PU.dictionary.filter(e => (PU.unlock[e.word] || 19) === n).length;
    view.innerHTML = `
      <article class="lesson">
        <header class="lesson-head">
          <div class="eyebrow"><a href="#book" style="text-decoration:none">the book</a> · lesson ${n}</div>
          <h1>${L.title.replace(/^pi$/, '<i>pi</i>').replace(/ la$/, ' <i>la</i>')}</h1>
          ${hasEn ? `<div class="tools"><button class="chip" id="hideEn">hide English</button></div>` : ''}
        </header>
        ${body}
        <div class="lesson-foot">
          <button class="btn done-btn ${P.book[n] ? 'is-done' : ''}" id="doneBtn">${P.book[n] ? '✓ done' : 'mark as done'}</button>
          <div style="display:flex;gap:8px">${prev}${next}</div>
        </div>
        ${newWords ? `<p class="small muted" style="margin-top:12px">Marking this done adds ${newWords} new word${newWords > 1 ? 's' : ''} to your cards.</p>` : ''}
      </article>`;
    wireDrills(view, L);
    const art = $('.lesson', view);
    const he = $('#hideEn');
    if (he) he.onclick = () => { art.classList.toggle('hide-en'); he.classList.toggle('on'); he.textContent = art.classList.contains('hide-en') ? 'show English' : 'hide English'; };
    art.addEventListener('click', ev => {
      const li = ev.target.closest('.examples li, .story-en');
      if (li && art.classList.contains('hide-en')) li.classList.toggle('peek');
    });
    $('#doneBtn').onclick = () => {
      const before = unlockedWords().length;
      P.book[n] = !P.book[n]; stamp('book:' + n); save();
      const added = unlockedWords().length - before;
      renderBookLesson(n);
      if (P.book[n]) toast(added > 0 ? `lesson ${n} done · ${added} words added to cards` : `lesson ${n} done`);
    };
  }

  // ---------------------------------------------------------------- book: phrases
  function renderPhrases() {
    document.title = 'Phrase book · toki pona';
    view.innerHTML = `
      <header class="lesson-head">
        <div class="eyebrow"><a href="#book" style="text-decoration:none">the book</a> · part 3</div>
        <h1>Phrase Book</h1>
      </header>
      <div class="tbl two" style="margin-top:24px">${PU.phrases.map(p => `<div class="tr"><div><i>${esc(p.tp)}</i></div><div>${esc(p.en)}</div></div>`).join('')}</div>`;
  }

  // ---------------------------------------------------------------- dictionary
  function renderDictionary() {
    document.title = 'Dictionary · toki pona';
    view.innerHTML = `
      <header class="lesson-head">
        <div class="eyebrow">the book · part 3</div>
        <h1>Official Toki Pona Dictionary</h1>
        <p class="lede">All ${PU.dictionary.length} words of the book, with their sitelen pona glyphs.</p>
      </header>
      <div class="search"><input class="field" id="q" type="search" placeholder="search in Toki Pona or English" aria-label="Search the dictionary" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <ul class="dict" id="dict"></ul>`;
    const list = $('#dict');
    const draw = q => {
      q = norm(q || '');
      const items = PU.dictionary.filter(e => !q || e.word.startsWith(q) || e.alt.some(a => a.startsWith(q)) || e.senses.some(s => norm(s.def).includes(q)));
      list.innerHTML = items.map(e => {
        const st = P.srs[e.word];
        const lock = st ? 'in your cards' : isUnlocked(e.word) ? 'ready for cards' : `cards after lesson ${PU.unlock[e.word] || 19}`;
        return `<li class="entry">${glyph(e.word)}<div>
          <div><span class="w">${esc(e.word)}</span>${e.alt.length ? ` <span class="alt">or ${e.alt.map(esc).join(', ')}</span>` : ''}<span class="lock">${lock}</span></div>
          ${e.senses.map(s => `<div class="s">${posLabel(s.pos)} ${esc(s.def)}</div>`).join('')}
        </div></li>`;
      }).join('') || `<li class="empty">no match</li>`;
    };
    draw('');
    $('#q').addEventListener('input', ev => draw(ev.target.value));
  }

  // ---------------------------------------------------------------- cards (SRS)
  function schedule(s, g) {
    const now = Date.now();
    s = s ? { ...s } : { r: 0, i: 0, e: 2.5, l: 0 };
    if (g === 0) { s.r = 0; s.l++; s.e = Math.max(1.3, s.e - 0.2); s.i = 0; s.d = now + 60e3; }
    else if (g === 1) { s.e = Math.max(1.3, s.e - 0.15); if (s.r === 0) { s.d = now + 6 * 60e3; } else { s.i = Math.max(1, Math.round(s.i * 1.2)); s.d = now + s.i * DAY; } }
    else if (g === 2) { s.i = s.r === 0 ? 1 : s.r === 1 ? 3 : Math.round(s.i * s.e); s.r++; s.d = now + s.i * DAY; }
    else { s.e += 0.15; s.i = s.r === 0 ? 4 : Math.round(Math.max(s.i, 1) * s.e * 1.3); s.r++; s.d = now + s.i * DAY; }
    return s;
  }
  const fmtIv = s => { const ms = s.d - Date.now(); if (ms < 3600e3) return `${Math.max(1, Math.round(ms / 60e3))}m`; const d = Math.round(ms / DAY); return d < 31 ? `${d}d` : `${Math.round(d / 30)}mo`; };

  function renderCards() {
    document.title = 'Cards · toki pona';
    const unlocked = unlockedWords();
    const learned = Object.keys(P.srs).length;
    const due = dueWords().sort((a, b) => P.srs[a].d - P.srs[b].d);
    const fresh = unlocked.filter(w => !P.srs[w]).sort((a, b) => (PU.unlock[a] || 19) - (PU.unlock[b] || 19));
    const nNew = Math.min(newLeft(), fresh.length);
    let queue = [...due, ...fresh.slice(0, nNew)];
    // spread the new cards between the reviews
    if (due.length && nNew) { queue = []; const n = fresh.slice(0, nNew); const dd = due.slice(); while (dd.length || n.length) { if (dd.length) queue.push(dd.shift()); if (dd.length) queue.push(dd.shift()); if (n.length) queue.push(n.shift()); } }

    const dirChip = (k, label) => `<button class="chip ${P.settings.dir === k ? 'on' : ''}" data-dir="${k}">${label}</button>`;
    const perChip = k => `<button class="chip ${P.settings.perDay === k ? 'on' : ''}" data-per="${k}">${k} new/day</button>`;
    view.innerHTML = `
      <header class="lesson-head">
        <div class="eyebrow">cards · spaced repetition</div>
        <h1>nimi</h1>
        <div class="deck-stats">
          <div class="stat"><b>${due.length}</b><span>due</span></div>
          <div class="stat"><b>${nNew}</b><span>new today</span></div>
          <div class="stat"><b>${learned}</b><span>learning</span></div>
          <div class="stat"><b>${unlocked.length}</b><span>unlocked / ${PU.dictionary.length}</span></div>
        </div>
        <div class="split">${dirChip('tp-en', 'toki pona → English')}${dirChip('en-tp', 'English → toki pona')}${dirChip('glyph-tp', 'glyph → word')}</div>
        <div class="split" style="margin-top:8px">${perChip(5)}${perChip(10)}${perChip(20)}
          <button class="chip ${P.settings.unlockAll ? 'on' : ''}" id="unlockAll">${P.settings.unlockAll ? 'all words unlocked' : 'unlock all words'}</button></div>
      </header>
      <div id="stage"></div>`;

    $$('[data-dir]').forEach(b => b.onclick = () => { P.settings.dir = b.dataset.dir; save(); renderCards(); });
    $$('[data-per]').forEach(b => b.onclick = () => { P.settings.perDay = +b.dataset.per; save(); renderCards(); });
    $('#unlockAll').onclick = () => { P.settings.unlockAll = !P.settings.unlockAll; save(); renderCards(); };

    const stage = $('#stage');
    if (!unlocked.length) {
      stage.innerHTML = `<div class="empty"><div class="big">no cards yet</div>Finish a lesson in the <a href="#book">book</a> or in <a href="#lessons">lessons</a> and its words show up here.<br>Or unlock all ${PU.dictionary.length} words above.</div>`;
      return;
    }
    let reviewed = 0;
    const entry = w => PU.dictionary.find(e => e.word === w);
    const defs = e => e.senses.map(s => `<div class="def">${posLabel(s.pos)} ${esc(s.def)}</div>`).join('');

    function next() {
      if (!queue.length) {
        stage.innerHTML = `<div class="empty"><div class="big">pona!</div>${reviewed ? `${reviewed} card${reviewed > 1 ? 's' : ''} done.` : 'Nothing due right now.'} ${fresh.length > nNew ? 'More new words tomorrow.' : ''}</div>`;
        updateDueDot();
        return;
      }
      const w = queue[0];
      const e = entry(w);
      const s = P.srs[w];
      const dir = P.settings.dir;
      const word = `<div>${glyph(w)}</div><div class="big">${esc(w)}</div>${e.alt.length ? `<div class="small muted">or ${e.alt.map(esc).join(', ')}</div>` : ''}`;
      let front, back;
      if (dir === 'tp-en') { front = word; back = `<div><div class="big" style="font-size:24px">${esc(w)}</div>${defs(e)}</div>`; }
      else if (dir === 'en-tp') { front = `<div>${defs(e)}</div>`; back = `<div>${word}</div>`; }
      else { front = `<div>${glyph(w)}</div>`; back = `<div><div class="big">${esc(w)}</div>${defs(e)}</div>`; }
      const iv = g => fmtIv(schedule(s, g));
      stage.innerHTML = `
        <div class="scene" id="scene" role="button" tabindex="0" aria-label="Flip card">
          <div class="card3d" id="card">
            <div class="face front">${front}<div class="hint">${s ? '' : 'new · '}tap or space to flip</div></div>
            <div class="face back">${back}</div>
          </div>
        </div>
        <div class="grades" id="grades" hidden>
          <button class="btn" data-g="0">again<small>${iv(0)}</small></button>
          <button class="btn" data-g="1">hard<small>${iv(1)}</small></button>
          <button class="btn" data-g="2">good<small>${iv(2)}</small></button>
          <button class="btn" data-g="3">easy<small>${iv(3)}</small></button>
        </div>
        <p class="small muted" style="text-align:center;margin-top:14px">${queue.length} left in this session</p>`;
      const card = $('#card'), grades = $('#grades');
      const flip = () => { card.classList.toggle('flip'); grades.hidden = false; };
      $('#scene').onclick = flip;
      $('#scene').onkeydown = ev => { if (ev.key === 'Enter') flip(); };
      $$('[data-g]', grades).forEach(b => b.onclick = ev => { ev.stopPropagation(); grade(+b.dataset.g); });
      function grade(g) {
        const isNew = !P.srs[w];
        P.srs[w] = { ...schedule(P.srs[w], g), t: Date.now() };
        if (isNew) { if (P.newDay.date !== today()) P.newDay = { date: today(), n: 0 }; P.newDay.n++; }
        save();
        reviewed++;
        queue.shift();
        if (P.srs[w].d - Date.now() < 15 * 60e3) queue.splice(Math.min(queue.length, 3), 0, w);
        next();
      }
      next.grade = grade; next.flip = flip;
    }
    next();
    document.onkeydown = ev => {
      if (!/^#\/?cards/.test(location.hash) || ev.target.matches('input, textarea')) return;
      if (ev.key === ' ') { ev.preventDefault(); next.flip && next.flip(); }
      if (['1', '2', '3', '4'].includes(ev.key) && !$('#grades')?.hidden) next.grade && next.grade(+ev.key - 1);
    };
  }

  // ---------------------------------------------------------------- my lessons
  function renderMyIndex() {
    document.title = 'Lessons · toki pona';
    view.innerHTML = `
      <section class="hero">
        <div class="eyebrow">lessons · written for this app</div>
        <h1>Short lessons</h1>
        <p class="lede">${esc(MINE.about)}</p>
      </section>
      <ul class="rows">${MINE.lessons.map(L => `<li><a class="row ${P.mine[L.n] ? 'done' : ''}" href="#lessons-${L.n}">
        <span class="num">${L.n}</span><span class="title">${L.title.replace(/\b(li|e|mi|sina|pi|la)\b(?![^<]*>)/g, '<i>$1</i>')}</span><span class="meta">with book lesson ${L.pu}</span></a></li>`).join('')}
        <li><div class="row locked"><span class="num">…</span><span class="title muted">more coming</span><span class="meta"></span></div></li></ul>`;
  }

  function renderMyLesson(n) {
    const L = MINE.lessons.find(l => l.n === n);
    if (!L) { location.hash = '#lessons'; return; }
    document.title = `${L.title} · toki pona`;
    const pts = L.points.map(p => `
      <div class="point"><h3>${p.title.replace(/\b(li|e|mi|sina|ni|pi|la)\b/g, '<i>$1</i>')}</h3>
      <div class="prose"><p>${p.html}</p></div>
      ${p.examples.map(([a, b]) => `<div class="ex"><div>${a}</div><div>${b}</div></div>`).join('')}</div>`).join('');
    const nextL = MINE.lessons.find(l => l.n === n + 1);
    view.innerHTML = `
      <article>
        <header class="lesson-head">
          <div class="eyebrow"><a href="#lessons" style="text-decoration:none">lessons</a> · ${n} · goes with <a href="#book-${L.pu}">book lesson ${L.pu}</a></div>
          <h1>${L.title.replace(/\b(li|e|mi|sina)\b/g, '<i>$1</i>')}</h1>
          <div class="prose" style="margin-top:16px">${L.intro.map(p => `<p class="lede" style="margin-top:0">${p}</p>`).join('')}</div>
        </header>
        ${pts}
        <h2>Practice</h2>
        <div class="player" id="player"></div>
        <div class="lesson-foot">
          <button class="btn done-btn ${P.mine[n] ? 'is-done' : ''}" id="doneBtn">${P.mine[n] ? '✓ done' : 'mark as done'}</button>
          <div style="display:flex;gap:8px">${n > 1 ? `<a class="btn ghost" href="#lessons-${n - 1}">← ${n - 1}</a>` : ''}${nextL ? `<a class="btn" href="#lessons-${n + 1}">lesson ${n + 1} →</a>` : `<a class="btn" href="#book-${L.pu}">read book lesson ${L.pu} →</a>`}</div>
        </div>
      </article>`;
    const setDone = v => {
      const before = unlockedWords().length;
      P.mine[n] = v; stamp('mine:' + n); save();
      const added = unlockedWords().length - before;
      const b = $('#doneBtn'); b.classList.toggle('is-done', v); b.textContent = v ? '✓ done' : 'mark as done';
      if (v) toast(added > 0 ? `done · ${added} words added to cards` : 'lesson done');
    };
    $('#doneBtn').onclick = () => setDone(!P.mine[n]);
    runPlayer($('#player'), L.exercises, score => { if (!P.mine[n]) setDone(true); return score; });
  }

  function runPlayer(root, exercises, onFinish) {
    let i = 0, right = 0;
    const items = exercises.map(x => ({ ...x }));
    function show() {
      if (i >= items.length) {
        onFinish(right);
        root.innerHTML = `<div class="empty" style="padding:24px 0"><div class="big">${right} / ${items.length}</div>${right === items.length ? 'pona mute!' : 'Good. Run it again whenever you like.'}<div style="margin-top:16px"><button class="btn" id="again">again</button></div></div>`;
        $('#again', root).onclick = () => { i = 0; right = 0; show(); };
        return;
      }
      const x = items[i];
      const bar = `<div class="progress"><i style="width:${(i / items.length) * 100}%"></i></div>`;
      if (x.type === 'build') return showBuild(x, bar);
      // choose / fill
      const order = shuffle(x.options.map((o, k) => k));
      const prompt = x.type === 'fill' ? `<div class="prompt">${x.prompt.replace('___', '<span style="color:var(--violet)">____</span>')}</div><div class="small muted" style="margin:-8px 0 14px">${esc(x.en)}</div>` : `<div class="prompt">${x.prompt}</div>`;
      root.innerHTML = `${bar}${prompt}
        <div class="${x.type === 'fill' ? 'tiles' : 'opts'}">${order.map(k => `<button class="${x.type === 'fill' ? 'tile' : 'opt'}" data-k="${k}">${x.type === 'fill' && x.options[k] !== '(nothing)' ? `<i>${esc(x.options[k])}</i>` : esc(x.options[k])}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div><div class="next-row" id="nr"></div>`;
      let answered = false;
      $$('[data-k]', root).forEach(b => b.onclick = () => {
        if (answered) return; answered = true;
        const k = +b.dataset.k, ok = k === x.answer;
        if (ok) right++;
        $$('[data-k]', root).forEach(o => { if (+o.dataset.k === x.answer) o.classList.add('right'); else o.classList.add('wrong'); });
        const fb = $('#fb', root);
        fb.className = 'feedback ' + (ok ? 'good' : 'bad');
        fb.innerHTML = (ok ? 'pona!' : 'not quite.') + (x.explain ? ` <span class="muted">${x.explain}</span>` : '');
        nextBtn();
      });
    }
    function nextBtn() {
      const nr = $('#nr', root);
      nr.innerHTML = `<button class="btn primary" id="go">${i + 1 < items.length ? 'next' : 'finish'}</button>`;
      const go = $('#go', root); go.focus();
      go.onclick = () => { i++; show(); };
    }
    function showBuild(x, bar) {
      const punct = (x.answer.match(/[.!?]$/) || [''])[0];
      const target = x.answer.replace(/[.!?]$/, '').split(/\s+/);
      const bank = shuffle([...target, ...(x.extra || [])]).map((t, k) => ({ t, k }));
      let picked = [];
      root.innerHTML = `${bar}<div class="prompt">${esc(x.prompt)}</div>
        <div class="tiles answer-zone" id="zone" aria-label="Your sentence"></div>
        <div class="tiles" id="bank"></div>
        <div class="feedback" id="fb"></div>
        <div class="next-row" id="nr"><button class="btn ghost" id="clr">clear</button><button class="btn primary" id="chk">check</button></div>`;
      const zone = $('#zone', root), bk = $('#bank', root);
      let done = false;
      const draw = () => {
        zone.innerHTML = picked.map(p => `<button class="tile" data-k="${p.k}"><i>${esc(p.t)}</i></button>`).join('') || '<span class="small muted" style="padding:8px">tap the words in order</span>';
        bk.innerHTML = bank.filter(b => !picked.includes(b)).map(p => `<button class="tile" data-k="${p.k}"><i>${esc(p.t)}</i></button>`).join('');
        $$('.tile', zone).forEach(t => t.onclick = () => { if (done) return; picked = picked.filter(p => p.k !== +t.dataset.k); draw(); });
        $$('.tile', bk).forEach(t => t.onclick = () => { if (done) return; picked.push(bank.find(p => p.k === +t.dataset.k)); draw(); });
      };
      draw();
      $('#clr', root).onclick = () => { if (!done) { picked = []; draw(); } };
      $('#chk', root).onclick = () => {
        if (done) return;
        done = true;
        const ok = picked.map(p => p.t).join(' ') === target.join(' ');
        if (ok) right++;
        const fb = $('#fb', root);
        fb.className = 'feedback ' + (ok ? 'good' : 'bad');
        fb.innerHTML = ok ? 'pona!' : `not quite. <span class="muted">answer: <i>${esc(target.join(' ') + punct)}</i></span>`;
        nextBtn();
      };
    }
    show();
  }

  // ---------------------------------------------------------------- account + cloud sync
  // Same Supabase project and accounts as the flashcard site; progress lives in public.app_progress.
  const Sync = (() => {
    const URL_ = 'https://mxzdksvnwipvqdsrgmll.supabase.co';
    const KEY_ = 'sb_publishable_DFfD-1s7YPIeOj2x_a0Ivg_jHQwQkMC';
    const LIVE = /github\.io$|^localhost$|^127\./.test(location.hostname);
    let sb = null, user = null, ready = true, timer = 0, mode = 'login', open = false, busy = false;
    try { if (LIVE && window.supabase) sb = window.supabase.createClient(URL_, KEY_); } catch (e) { sb = null; }

    function merge(a, b) {
      const out = blank();
      const newer = (a.u || 0) >= (b.u || 0) ? a : b;
      out.settings = Object.assign(blank().settings, newer.settings);
      out.u = Math.max(a.u || 0, b.u || 0);
      const ta = a.ts || {}, tb = b.ts || {};
      for (const k of new Set([...Object.keys(ta), ...Object.keys(tb)])) out.ts[k] = Math.max(ta[k] || 0, tb[k] || 0);
      for (const part of ['book', 'mine']) {
        const pa = a[part] || {}, pb = b[part] || {};
        for (const n of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
          const x = ta[part + ':' + n] || 0, y = tb[part + ':' + n] || 0;
          out[part][n] = x === y ? !!(pa[n] || pb[n]) : (x > y ? !!pa[n] : !!pb[n]);
        }
      }
      const sa = a.srs || {}, sb2 = b.srs || {};
      for (const w of new Set([...Object.keys(sa), ...Object.keys(sb2)])) {
        const x = sa[w], y = sb2[w];
        out.srs[w] = !x ? y : !y ? x : ((x.t || 0) === (y.t || 0) ? ((x.r || 0) >= (y.r || 0) ? x : y) : ((x.t || 0) > (y.t || 0) ? x : y));
      }
      const da = a.newDay || {}, db = b.newDay || {};
      out.newDay = da.date === db.date ? { date: da.date || '', n: Math.max(da.n || 0, db.n || 0) } : ((da.date || '') > (db.date || '') ? da : db);
      return out;
    }

    async function pull() {
      if (!sb || !user || !ready || busy) return;
      busy = true;
      try {
        const { data, error } = await sb.from('app_progress').select('data').eq('user_id', user.id).maybeSingle();
        if (error) return fail(error);
        if (data && data.data) {
          const before = JSON.stringify(P);
          P = merge(P, data.data);
          if (JSON.stringify(P) !== before) { saveLocal(); updateDueDot(); if (!$('#app').hidden && !/^#?\/?cards/.test(location.hash)) route(true); }
        }
        await upload();
      } finally { busy = false; }
    }
    async function upload() {
      if (!sb || !user || !ready) return;
      const { error } = await sb.from('app_progress').upsert({ user_id: user.id, data: P, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) fail(error);
    }
    function push() { if (!sb || !user || !ready) return; clearTimeout(timer); timer = setTimeout(upload, 1200); }
    function fail(error) {
      const m = String((error && (error.message || error.code)) || '');
      if (/app_progress|does not exist|42P01|PGRST205|schema cache/i.test(m)) { ready = false; render(); }
      else toast("couldn't sync — saved on this device");
    }

    const name = () => (user && user.user_metadata && user.user_metadata.username) || (user && user.email) || '';
    function render() {
      const bar = $('#authbar');
      if (!bar) return;
      if (!LIVE) { bar.innerHTML = `<span>browsing as guest — progress is saved on this device only</span><span class="muted">log in works on the live site</span>`; return; }
      if (!sb) { bar.innerHTML = `<span>offline — progress is saved on this device</span>`; return; }
      if (user) {
        bar.innerHTML = `<span>logged in as <b>${esc(name())}</b>${ready ? ' · progress syncs' : ' · <span class="warn">cloud saving is not set up yet</span>'}</span><button class="btn ghost" id="logout">log out</button>`;
        $('#logout').onclick = async () => { await sb.auth.signOut(); toast('logged out'); };
        return;
      }
      bar.innerHTML = `<div class="authrow"><span>browsing as guest — your progress is saved on this device only</span><button class="btn" id="openAuth">${open ? 'close' : "log in — it's free"}</button></div>
        <form class="authform" id="authForm" ${open ? '' : 'hidden'}>
          ${mode === 'signup' ? `<label><span class="label">username</span><input class="field" id="aUser" autocomplete="username" placeholder="e.g. jan_pona"></label>` : ''}
          <label><span class="label">email</span><input class="field" id="aEmail" type="email" autocomplete="email" placeholder="you@example.com"></label>
          <label><span class="label">password</span><input class="field" id="aPass" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" placeholder="password"></label>
          <div class="authacts"><button class="btn primary" type="submit">${mode === 'signup' ? "+ sign up (it's free)" : '→ log in'}</button>
          <button class="btn ghost" type="button" id="aToggle">${mode === 'signup' ? 'already have an account? log in' : "need an account? sign up — it's free"}</button></div>
          <p class="small muted">Same account as the flashcard site.</p>
        </form>`;
      $('#openAuth').onclick = () => { open = !open; render(); if (open) $('#aEmail').focus(); };
      $('#aToggle').onclick = () => { mode = mode === 'signup' ? 'login' : 'signup'; render(); };
      $('#authForm').onsubmit = async ev => {
        ev.preventDefault();
        const email = $('#aEmail').value.trim(), password = $('#aPass').value;
        if (!email || !password) { toast('fill in email and password!'); return; }
        if (mode === 'signup') {
          const username = $('#aUser').value.trim();
          if (!username) { toast('pick a username!'); return; }
          const { data, error } = await sb.auth.signUp({ email, password, options: { data: { username } } });
          if (error) { toast(error.message); return; }
          if (!data.session) { toast('check your email to confirm, then log in'); mode = 'login'; render(); return; }
          toast(`welcome, ${username}!`);
        } else {
          const { error } = await sb.auth.signInWithPassword({ email, password });
          if (error) { toast(error.message); return; }
          toast('welcome back!');
        }
        open = false;
      };
    }

    function start() {
      render();
      if (!sb) return;
      sb.auth.onAuthStateChange((event, session) => {
        const was = user && user.id;
        user = session ? session.user : null;
        if (!user) ready = true;
        render();
        if (user && user.id !== was) setTimeout(pull, 0);
      });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });
    }
    return { push, start };
  })();

  // ---------------------------------------------------------------- boot
  window.addEventListener('hashchange', () => route());
  // offline + installable on the real site (service workers are not available in previews)
  if ('serviceWorker' in navigator && /github\.io$/.test(location.hostname)) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* not available */ }
  }
  if (!location.hash || location.hash === '#intro') route();
  Sync.start();
  loadData().then(() => { route(); updateDueDot(); }).catch(err => {
    view.innerHTML = `<div class="empty"><div class="big">couldn't load the lessons</div>${esc(err.message)}</div>`;
  });
})();
