/* 2027 Planner: everything is stored on this device in localStorage. */
(() => {
  'use strict';

  const KEY = 'planner2027.v1';
  const $ = (s, el = document) => el.querySelector(s);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const blank = () => ({
    settings: { name: '', water: 8, sleep: 8 },
    days: {},
    todos: [],
    habits: [
      { id: uid(), name: 'Move for 30 minutes', done: {} },
      { id: uid(), name: 'Read before bed', done: {} },
      { id: uid(), name: 'Phone down by 10pm', done: {} },
    ],
    goals: [],
  });

  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch { S = blank(); }
  S = Object.assign(blank(), S);
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));

  let today = new Date();
  let TK = keyOf(today);
  const day = (k = TK) => (S.days[k] ||= { top3: [{ t: '', d: false }, { t: '', d: false }, { t: '', d: false }], water: 0, sleep: 0, dump: '', journal: '' });

  /* ---------- tabs ---------- */
  document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === b));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.dataset.view === b.dataset.tab));
    window.scrollTo({ top: 0 });
    render();
  }));

  /* ---------- helpers ---------- */
  const setRing = (el, pct) => {
    $('.fill', el).style.strokeDashoffset = 264 - 264 * Math.max(0, Math.min(1, pct));
  };

  const checkItem = ({ text, done, editable, onToggle, onEdit, onDelete, placeholder }) => {
    const li = document.createElement('li');
    if (done) li.classList.add('done');
    const c = document.createElement('button');
    c.className = 'check' + (done ? ' on' : '');
    c.setAttribute('aria-label', done ? 'Mark not done' : 'Mark done');
    c.onclick = onToggle;
    li.append(c);
    if (editable) {
      const i = document.createElement('input');
      i.className = 'txt'; i.value = text; i.placeholder = placeholder || '';
      i.enterKeyHint = 'done';
      i.onchange = () => onEdit(i.value.trim());
      i.onkeydown = e => { if (e.key === 'Enter') i.blur(); };
      li.append(i);
    } else {
      const s = document.createElement('span');
      s.className = 'txt'; s.textContent = text;
      li.append(s);
    }
    if (onDelete) {
      const d = document.createElement('button');
      d.className = 'del'; d.textContent = '×'; d.setAttribute('aria-label', 'Delete');
      d.onclick = onDelete;
      li.append(d);
    }
    return li;
  };

  const visibleTodos = () => S.todos.filter(t => !t.d || t.doneOn === TK);

  const streakOf = h => {
    let n = 0, d = new Date(today);
    if (!h.done[keyOf(d)]) d = addDays(d, -1); // today not ticked yet doesn't break the streak
    while (h.done[keyOf(d)]) { n++; d = addDays(d, -1); }
    return n;
  };

  /* ---------- TODAY ---------- */
  function renderToday() {
    const D = day();
    const name = S.settings.name ? `, ${S.settings.name}` : '';
    const hour = today.getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    $('#heroDate').textContent = today.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase();
    $('#heroSub').textContent = `${today.toLocaleDateString(undefined, { weekday: 'long' })} · ${greet}${name}`;

    const y = today.getFullYear();
    const start = new Date(y, 0, 1), end = new Date(y + 1, 0, 1);
    const yp = (today - start) / (end - start);
    $('#yearFill').style.width = (yp * 100).toFixed(1) + '%';
    if (y < 2027) {
      const days = Math.ceil((new Date(2027, 0, 1) - today) / 864e5);
      $('#yearLabel').textContent = `${days} day${days === 1 ? '' : 's'} until 2027 · ${Math.round(yp * 100)}% of ${y} gone`;
    } else {
      const dayNum = Math.floor((today - start) / 864e5) + 1;
      $('#yearLabel').textContent = `Day ${dayNum} of ${y} · ${Math.round(yp * 100)}% of the year gone`;
    }

    // Top 3
    const top = $('#top3'); top.innerHTML = '';
    D.top3.forEach((it, i) => top.append(checkItem({
      text: it.t, done: it.d, editable: true, placeholder: `Priority ${i + 1}`,
      onToggle: () => { if (!it.t) return; it.d = !it.d; save(); render(); },
      onEdit: v => { it.t = v; if (!v) it.d = false; save(); render(); },
    })));
    const topFilled = D.top3.filter(x => x.t);
    $('#top3Count').textContent = topFilled.length ? `${topFilled.filter(x => x.d).length} of ${topFilled.length}` : '';

    // Todos
    const list = $('#todos'); list.innerHTML = '';
    const vt = visibleTodos().sort((a, b) => a.d - b.d);
    vt.forEach(t => list.append(checkItem({
      text: t.t, done: t.d, editable: true,
      onToggle: () => { t.d = !t.d; t.doneOn = t.d ? TK : null; save(); render(); },
      onEdit: v => { if (v) t.t = v; else S.todos = S.todos.filter(x => x !== t); save(); render(); },
      onDelete: () => { S.todos = S.todos.filter(x => x !== t); save(); render(); },
    })));
    $('#todoCount').textContent = vt.length ? `${vt.filter(x => x.d).length} of ${vt.length}` : '';

    // Water
    const wg = S.settings.water;
    $('#waterNum').textContent = D.water;
    $('#waterOf').textContent = '/' + wg;
    $('#waterGoalLbl').textContent = D.water >= wg ? 'goal hit' : 'glasses';
    $('#waterPips').innerHTML = Array.from({ length: wg }, (_, i) => `<i class="${i < D.water ? 'on' : ''}"></i>`).join('');

    // Sleep (last 7 nights)
    $('#sleepNum').textContent = D.sleep;
    const nights = [];
    for (let i = 6; i >= 0; i--) { const d = addDays(today, -i); nights.push({ d, h: (S.days[keyOf(d)] || {}).sleep || 0 }); }
    const logged = nights.filter(n => n.h);
    $('#sleepAvg').textContent = logged.length ? `avg ${(logged.reduce((a, n) => a + n.h, 0) / logged.length).toFixed(1)}h` : 'hours';
    $('#sleepBars').innerHTML = nights.map((n, i) =>
      `<div><span class="${i === 6 ? 'today' : ''}" style="height:${Math.min(100, n.h / 10 * 100)}%"></span><em>${n.d.toLocaleDateString(undefined, { weekday: 'narrow' })}</em></div>`).join('');

    // Habits today
    const hl = $('#habitsToday'); hl.innerHTML = '';
    S.habits.forEach(h => hl.append(checkItem({
      text: h.name, done: !!h.done[TK],
      onToggle: () => { if (h.done[TK]) delete h.done[TK]; else h.done[TK] = true; save(); render(); },
    })));
    $('#habitsTodayEmpty').hidden = S.habits.length > 0;
    $('#habitTodayCount').textContent = S.habits.length ? `${S.habits.filter(h => h.done[TK]).length} of ${S.habits.length}` : '';

    // Text areas (don't clobber while typing)
    if (document.activeElement !== $('#dump')) $('#dump').value = D.dump;
    if (document.activeElement !== $('#journalToday')) $('#journalToday').value = D.journal;

    // Day progress
    const items = [...topFilled.map(x => x.d), ...vt.map(x => x.d), ...S.habits.map(h => !!h.done[TK]), D.water >= wg];
    const pct = items.length ? items.filter(Boolean).length / items.length : 0;
    $('#dayPct').textContent = Math.round(pct * 100);
    setRing($('#dayRing'), pct);
  }

  $('#todoForm').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#todoInput').value.trim();
    if (!v) return;
    S.todos.push({ id: uid(), t: v, d: false, doneOn: null });
    $('#todoInput').value = '';
    save(); render();
  });

  document.querySelectorAll('[data-water]').forEach(b => b.addEventListener('click', () => {
    const D = day(); D.water = Math.max(0, Math.min(30, D.water + +b.dataset.water)); save(); render();
  }));
  document.querySelectorAll('[data-sleep]').forEach(b => b.addEventListener('click', () => {
    const D = day(); D.sleep = Math.max(0, Math.min(14, D.sleep + +b.dataset.sleep)); save(); render();
  }));

  $('#dump').addEventListener('input', e => { day().dump = e.target.value; save(); });
  $('#journalToday').addEventListener('input', e => { day().journal = e.target.value; save(); });
  $('#dumpToTodos').addEventListener('click', () => {
    const D = day();
    const lines = D.dump.split('\n').map(s => s.replace(/^[-*•\s]+/, '').trim()).filter(Boolean);
    if (!lines.length) return;
    lines.forEach(t => S.todos.push({ id: uid(), t, d: false, doneOn: null }));
    D.dump = '';
    $('#dump').value = '';
    save(); render();
  });

  /* ---------- HABITS ---------- */
  function renderHabits() {
    const g = $('#habitGrid'); g.innerHTML = '';
    $('#habitEmpty').hidden = S.habits.length > 0;
    S.habits.forEach(h => {
      const el = document.createElement('div');
      el.className = 'habit';
      const s = streakOf(h);
      el.innerHTML = `<div class="habit-top"><span class="habit-name">${esc(h.name)}</span>
        <span><span class="streak${s ? '' : ' none'}">${s ? '🔥 ' + s + ' day' + (s === 1 ? '' : 's') : 'no streak yet'}</span>
        <button class="del" aria-label="Delete habit">×</button></span></div><div class="week"></div>`;
      const wk = $('.week', el);
      for (let i = 6; i >= 0; i--) {
        const d = addDays(today, -i), k = keyOf(d);
        const b = document.createElement('button');
        b.className = (h.done[k] ? 'on ' : '') + (i === 0 ? 'today' : '');
        b.innerHTML = `${d.toLocaleDateString(undefined, { weekday: 'short' })}<b>${d.getDate()}</b>`;
        b.onclick = () => { if (h.done[k]) delete h.done[k]; else h.done[k] = true; save(); render(); };
        wk.append(b);
      }
      $('.del', el).onclick = () => {
        if (confirm(`Delete the habit "${h.name}"?`)) { S.habits = S.habits.filter(x => x !== h); save(); render(); }
      };
      g.append(el);
    });
  }
  $('#habitForm').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#habitInput').value.trim();
    if (!v) return;
    S.habits.push({ id: uid(), name: v, done: {} });
    $('#habitInput').value = '';
    save(); render();
  });

  /* ---------- GOALS ---------- */
  const goalPct = g => g.steps.length ? g.steps.filter(s => s.d).length / g.steps.length : (g.pct || 0) / 100;

  function renderGoals() {
    const wrap = $('#goalList'); wrap.innerHTML = '';
    $('#goalEmpty').hidden = S.goals.length > 0;
    const avg = S.goals.length ? S.goals.reduce((a, g) => a + goalPct(g), 0) / S.goals.length : 0;
    const doneCount = S.goals.filter(g => goalPct(g) >= 1).length;
    $('#goalsPct').textContent = Math.round(avg * 100);
    setRing($('#goalsRing'), avg);
    $('#goalsSummary').textContent = S.goals.length ? `${doneCount} of ${S.goals.length} goals complete` : 'Set your goals for the year';

    S.goals.forEach(g => {
      const p = goalPct(g);
      const el = document.createElement('div');
      el.className = 'card goal' + (p >= 1 ? ' complete' : '');
      el.innerHTML = `<div class="goal-top"><div><div class="goal-title">${esc(g.title)}</div>
          <div class="tags"><span class="tag">${esc(g.area)}</span>${g.q ? `<span class="tag">${esc(g.q)}</span>` : ''}</div></div>
          <button class="del" aria-label="Delete goal">×</button></div>
        <div class="prog"><div class="bar"><div style="width:${p * 100}%"></div></div><b>${Math.round(p * 100)}%</b></div>
        ${g.steps.length ? '' : `<input type="range" min="0" max="100" step="5" value="${g.pct || 0}" aria-label="Progress">`}
        <ul class="checklist"></ul>
        <form class="add-row"><input placeholder="Add a step…" autocomplete="off" enterkeyhint="done"><button class="btn ghost">+</button></form>`;
      const ul = $('.checklist', el);
      g.steps.forEach(st => ul.append(checkItem({
        text: st.t, done: st.d, editable: true,
        onToggle: () => { st.d = !st.d; save(); render(); },
        onEdit: v => { if (v) st.t = v; else g.steps = g.steps.filter(x => x !== st); save(); render(); },
        onDelete: () => { g.steps = g.steps.filter(x => x !== st); save(); render(); },
      })));
      const range = $('input[type=range]', el);
      if (range) range.oninput = () => {
        g.pct = +range.value;
        $('.prog .bar div', el).style.width = g.pct + '%';
        $('.prog b', el).textContent = g.pct + '%';
        save();
      };
      if (range) range.onchange = () => render();
      $('form', el).onsubmit = e => {
        e.preventDefault();
        const v = $('form input', el).value.trim();
        if (!v) return;
        g.steps.push({ id: uid(), t: v, d: false });
        save(); render();
      };
      $('.goal-top .del', el).onclick = () => {
        if (confirm(`Delete the goal "${g.title}"?`)) { S.goals = S.goals.filter(x => x !== g); save(); render(); }
      };
      wrap.append(el);
    });
  }
  $('#goalForm').addEventListener('submit', e => {
    e.preventDefault();
    const t = $('#goalTitle').value.trim();
    if (!t) return;
    S.goals.push({ id: uid(), title: t, area: $('#goalArea').value, q: $('#goalQuarter').value, steps: [], pct: 0 });
    $('#goalTitle').value = '';
    save(); render();
  });

  /* ---------- JOURNAL ---------- */
  function renderJournal() {
    const entries = Object.entries(S.days).filter(([, d]) => d.journal && d.journal.trim()).sort((a, b) => b[0].localeCompare(a[0]));
    $('#journalEmpty').hidden = entries.length > 0;
    $('#journalCount').textContent = entries.length ? `${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}` : '';
    $('#journalList').innerHTML = entries.map(([k, d]) => {
      const [y, m, dd] = k.split('-').map(Number);
      const date = new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      return `<li><time>${date}</time>${esc(d.journal)}</li>`;
    }).join('');
  }

  /* ---------- SETTINGS ---------- */
  const dlg = $('#settings');
  $('#openSettings').onclick = () => {
    $('#setName').value = S.settings.name;
    $('#setWater').value = S.settings.water;
    $('#setSleep').value = S.settings.sleep;
    dlg.showModal();
  };
  dlg.addEventListener('close', () => {
    S.settings.name = $('#setName').value.trim();
    S.settings.water = Math.max(1, Math.min(20, +$('#setWater').value || 8));
    S.settings.sleep = Math.max(4, Math.min(12, +$('#setSleep').value || 8));
    save(); render();
  });
  $('#exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `planner-backup-${TK}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#importFile').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || typeof data !== 'object' || !data.days) throw new Error('bad');
      if (!confirm('Replace everything on this phone with this backup?')) return;
      S = Object.assign(blank(), data);
      save(); render();
      alert('Backup restored.');
    } catch { alert("That file doesn't look like a planner backup."); }
    e.target.value = '';
  };

  /* ---------- render ---------- */
  function render() {
    const now = new Date();
    if (keyOf(now) !== TK) { TK = keyOf(now); }
    today = now;
    day();
    const v = document.querySelector('.view.active').dataset.view;
    if (v === 'today') renderToday();
    if (v === 'habits') renderHabits();
    if (v === 'goals') renderGoals();
    if (v === 'journal') renderJournal();
  }

  // Refresh when coming back to the app (e.g. next morning) and every minute.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  setInterval(() => { if (!document.activeElement || !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) render(); }, 60000);

  save();
  render();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
