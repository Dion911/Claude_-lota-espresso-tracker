// ============================================================
//  LOTA ESPRESSO TRACKER — app.js
// ============================================================

'use strict';

// ---------- SERVICE WORKER ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// ---------- STATE ----------
let shots = JSON.parse(localStorage.getItem('lota_shots') || '[]');
let beans = JSON.parse(localStorage.getItem('lota_beans') || '[]');
let currentScreen = 'screen-onboarding';
let screenHistory = [];
let currentDetailId = null;
let editingBeanId = null;
let timerInterval = null;
let timerRunning = false;
let timerSeconds = 0;
let grindValue = 30;
let selectedRating = 'okay';
let selectedMethod = 'Espresso';
let shotDate = new Date();
let editingId = null;

// ---------- NAVIGATION ----------
function goTo(id) {
  const current = document.getElementById(currentScreen);
  const next    = document.getElementById(id);
  if (!next || id === currentScreen) return;

  screenHistory.push(currentScreen);
  current.classList.remove('active');
  next.classList.add('active');
  currentScreen = id;

  // Refresh screens on enter
  if (id === 'screen-home')    renderHome();
  if (id === 'screen-weekly')  renderWeekly();
  if (id === 'screen-history') renderHistory();
  if (id === 'screen-beans')   renderBeans();
  if (id === 'screen-new-shot' && !editingId) resetNewShotForm();

  // Scroll to top
  const sa = next.querySelector('.scroll-area');
  if (sa) sa.scrollTop = 0;
}

function goBack() {
  if (screenHistory.length === 0) { goTo('screen-home'); return; }
  const prev = screenHistory.pop();
  const current = document.getElementById(currentScreen);
  const next    = document.getElementById(prev);
  current.classList.remove('active');
  next.classList.add('active');
  currentScreen = prev;

  if (prev === 'screen-home')    renderHome();
  if (prev === 'screen-weekly')  renderWeekly();
  if (prev === 'screen-history') renderHistory();
  if (prev === 'screen-beans')   renderBeans();
}

// ---------- GREETING ----------
function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning ☕';
  if (h < 17) return 'Good afternoon ☕';
  if (h < 21) return 'Good evening ☕';
  return 'Late night brew? 🌙';
}

// ---------- STREAK ----------
function getStreak() {
  if (shots.length === 0) return 0;
  // Collect unique days that have shots (as YYYY-MM-DD strings in local time)
  const days = new Set(shots.map(s => toLocalISO(new Date(s.timestamp))));
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  // Walk backward from today; if today has no shots, start checking yesterday
  // (so a streak keeps showing until midnight)
  while (true) {
    const key = toLocalISO(cursor);
    if (days.has(key)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      // Allow one gap if we haven't started (today may have 0 shots yet)
      if (streak === 0) {
        cursor.setDate(cursor.getDate() - 1);
        const key2 = toLocalISO(cursor);
        if (days.has(key2)) { streak++; cursor.setDate(cursor.getDate() - 1); }
        else break;
      } else {
        break;
      }
    }
  }
  return streak;
}

// ---------- BEAN SUGGESTIONS ----------
function updateBeanSuggestions() {
  const dl = document.getElementById('bean-suggestions');
  if (!dl) return;
  const fromShots = shots.map(s => s.bean).filter(Boolean);
  const fromBeans = beans.map(b => b.name).filter(Boolean);
  const unique = [...new Set([...fromBeans, ...fromShots])];
  dl.innerHTML = unique.map(b => `<option value="${escapeHTML(b)}"></option>`).join('');
}

// ---------- BEAN QUICK PICKER ----------
function renderBeanPicker() {
  const picker = document.getElementById('bean-quick-picker');
  const row    = document.getElementById('bean-chip-row');
  if (!picker || !row) return;
  const active = beans.filter(b => b.active !== false);
  if (active.length === 0) { picker.style.display = 'none'; return; }
  picker.style.display = '';
  row.innerHTML = active.map(b => {
    const shotCount = shots.filter(s =>
      s.bean && s.bean.toLowerCase() === b.name.toLowerCase()).length;
    return `<button class="bean-chip" onclick="pickBean('${b.id}')">
      <span class="bean-chip-name">${escapeHTML(b.name)}</span>
      ${shotCount > 0 ? `<span class="bean-chip-count">${shotCount}</span>` : ''}
    </button>`;
  }).join('');
}

function pickBean(beanId) {
  const bean = beans.find(b => b.id === beanId);
  if (!bean) return;
  vibrate(20);
  document.getElementById('input-bean').value  = bean.name  || '';
  document.getElementById('input-type').value  = bean.type  || 'Arabica';
  document.getElementById('input-roast').value = bean.roast || 'Medium';
  // Highlight selected chip
  document.querySelectorAll('.bean-chip').forEach(c => c.classList.remove('selected'));
  const chips = document.querySelectorAll('.bean-chip');
  chips.forEach(c => { if (c.textContent.trim().startsWith(bean.name)) c.classList.add('selected'); });
  updateLiveRatio();
}

// ---------- HAPTICS ----------
function vibrate(pattern) {
  if (navigator.vibrate) navigator.vibrate(pattern);
}


// ---------- TOAST ----------
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}

// ---------- DATA ----------
function saveData() {
  localStorage.setItem('lota_shots', JSON.stringify(shots));
}

function saveBeans() {
  localStorage.setItem('lota_beans', JSON.stringify(beans));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ---------- DATE PILL ----------
function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function updateDatePill() {
  const input = document.getElementById('input-date');
  if (input && input.value) {
    shotDate = new Date(input.value + 'T12:00:00');
  }
  const label = document.getElementById('date-pill-label');
  if (!label) return;
  const today = new Date();
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (shotDate.toDateString() === today.toDateString())
    label.textContent = 'Today, ' + formatDate(shotDate);
  else if (shotDate.toDateString() === yesterday.toDateString())
    label.textContent = 'Yesterday, ' + formatDate(shotDate);
  else
    label.textContent = formatDate(shotDate);
}

// ---------- LIVE RATIO ----------
function updateLiveRatio() {
  const dose   = parseFloat(document.getElementById('input-dose').value);
  const yield_ = parseFloat(document.getElementById('input-yield').value);
  const row    = document.getElementById('ratio-live-row');
  const val    = document.getElementById('ratio-live-value');
  const hint   = document.getElementById('ratio-live-hint');
  const bar    = document.getElementById('ratio-live-bar');
  if (!row) return;
  if (!dose || !yield_) {
    if (val)  val.textContent  = '1:—';
    if (hint) hint.textContent = '—';
    if (bar)  bar.style.width  = '0%';
    return;
  }
  const r = (yield_ / dose).toFixed(1);
  val.textContent = '1:' + r;
  if      (r < 1.5) hint.textContent = 'Ristretto';
  else if (r < 2.0) hint.textContent = 'Espresso';
  else if (r < 2.5) hint.textContent = 'Lungo';
  else              hint.textContent = 'Extended';
  if (bar) {
    const pct = Math.min(100, Math.max(4, ((r - 1) / 3) * 100));
    bar.style.width = pct + '%';
  }
}

// ---------- GRIND CONTROL ----------
function adjustGrind(delta) {
  grindValue = Math.max(1, Math.min(100, grindValue + delta));
  document.getElementById('grind-display').textContent = grindValue;
}

// ---------- BREW METHOD ----------
function selectMethod(btn) {
  document.querySelectorAll('.method-chip').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  selectedMethod = btn.dataset.method;
}

function setMethod(method) {
  selectedMethod = method || 'Espresso';
  document.querySelectorAll('.method-chip').forEach(b => {
    b.classList.toggle('selected', b.dataset.method === selectedMethod);
  });
}

// ---------- RATING ----------
function selectRating(btn) {
  document.querySelectorAll('.rating-btn').forEach(b => {
    b.className = 'rating-btn';
  });
  const r = btn.dataset.rating;
  btn.classList.add('selected-' + r);
  selectedRating = r;
}

// ---------- TIMER ----------
function toggleTimer() {
  const btn = document.getElementById('timer-btn');
  if (!timerRunning) {
    timerRunning = true;
    btn.textContent = 'Stop';
    btn.classList.add('stop');
    vibrate(30);
    timerInterval = setInterval(() => {
      timerSeconds++;
      updateTimerDisplay();
    }, 1000);
  } else {
    clearInterval(timerInterval);
    timerRunning = false;
    btn.textContent = 'Start';
    btn.classList.remove('stop');
    // Copy to manual field
    document.getElementById('input-time').value = timerSeconds;
  }
}

function resetTimer() {
  clearInterval(timerInterval);
  timerRunning = false;
  timerSeconds = 0;
  const btn = document.getElementById('timer-btn');
  btn.textContent = 'Start';
  btn.classList.remove('stop');
  // Snap hand back to 12 o'clock instantly (no animation)
  const handGroup = document.getElementById('second-hand-group');
  if (handGroup) handGroup.setAttribute('transform', 'rotate(0, 100, 100)');
  updateTimerDisplay();
}

function updateTimerDisplay() {
  // Digital readout
  const el = document.getElementById('timer-display');
  if (el) {
    el.textContent = timerSeconds + 's';
    el.className = 'clock-readout' + (timerRunning ? ' running' : '');
  }
  // Rotate second hand (6° per second, starting from 12 o'clock)
  const handGroup = document.getElementById('second-hand-group');
  if (handGroup) {
    handGroup.setAttribute('transform', `rotate(${timerSeconds * 6}, 100, 100)`);
  }
}

function initAnalogClock() {
  // --- Tick marks ---
  const g = document.getElementById('clock-ticks');
  const gn = document.getElementById('clock-numbers');
  if (!g) return;
  g.innerHTML = '';
  if (gn) gn.innerHTML = '';

  for (let i = 0; i < 60; i++) {
    const isHour = i % 5 === 0;
    const w = isHour ? 2   : 1.2;
    const h = isHour ? 11  : 6;
    const y = 9; // from edge of face

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', (100 - w / 2).toFixed(2));
    rect.setAttribute('y', y);
    rect.setAttribute('width', w);
    rect.setAttribute('height', h);
    rect.setAttribute('rx', '0.8');
    rect.setAttribute('fill', 'rgba(255,255,255,0.88)');
    rect.setAttribute('transform', `rotate(${i * 6}, 100, 100)`);
    g.appendChild(rect);
  }

  // --- Numbers: 0, 2, 4, 6, 8, 10 at 60° intervals ---
  if (gn) {
    const labels = [0, 2, 4, 6, 8, 10];
    const r = 70;
    labels.forEach((num, idx) => {
      const angle = idx * 60 * Math.PI / 180;
      const x = 100 + r * Math.sin(angle);
      const y = 100 - r * Math.cos(angle);
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', x.toFixed(1));
      text.setAttribute('y', y.toFixed(1));
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'central');
      text.setAttribute('fill', 'rgba(255,255,255,0.92)');
      text.setAttribute('font-size', '13.5');
      text.setAttribute('font-family', 'DM Sans, sans-serif');
      text.setAttribute('font-weight', '300');
      text.textContent = num;
      gn.appendChild(text);
    });
  }

  // --- Start live wall clock ---
  updateWallClock();
  setInterval(updateWallClock, 1000);
}

function updateWallClock() {
  const now = new Date();
  const h   = now.getHours() % 12;
  const m   = now.getMinutes();
  const s   = now.getSeconds();
  const hourDeg   = h * 30 + m * 0.5;
  const minuteDeg = m * 6  + s * 0.1;
  const hg = document.getElementById('hour-hand-group');
  const mg = document.getElementById('minute-hand-group');
  if (hg) hg.setAttribute('transform', `rotate(${hourDeg}, 100, 100)`);
  if (mg) mg.setAttribute('transform', `rotate(${minuteDeg}, 100, 100)`);
}

// ---------- EDIT SHOT ----------
function editShot(id) {
  const shot = shots.find(s => s.id === id);
  if (!shot) return;
  editingId = id;

  // Pre-fill all fields
  document.getElementById('input-bean').value    = shot.bean    || '';
  document.getElementById('input-machine').value = shot.machine || '';
  document.getElementById('input-grinder').value = shot.grinder || '';
  document.getElementById('input-dose').value    = shot.dose    || '';
  document.getElementById('input-yield').value   = shot.yield   || '';
  document.getElementById('input-yield-g').value = shot.yieldG  || '';
  document.getElementById('input-time').value    = shot.time    || '';
  document.getElementById('input-notes').value   = shot.notes   || '';
  document.getElementById('input-type').value    = shot.type    || 'Arabica';
  document.getElementById('input-roast').value   = shot.roast   || 'Medium';

  grindValue = shot.grind || 30;
  document.getElementById('grind-display').textContent = grindValue;

  selectedRating = shot.rating || 'okay';
  document.querySelectorAll('.rating-btn').forEach(b => b.className = 'rating-btn');
  const rb = document.querySelector(`[data-rating="${selectedRating}"]`);
  if (rb) rb.classList.add('selected-' + selectedRating);
  setMethod(shot.method || 'Espresso');

  timerSeconds = shot.time || 0;
  resetTimer();
  updateTimerDisplay();

  shotDate = new Date(shot.timestamp);
  const dateInput = document.getElementById('input-date');
  if (dateInput) dateInput.value = toLocalISO(shotDate);
  updateDatePill();

  // Update form nav title
  document.querySelector('#screen-new-shot .nav-title').textContent = 'Edit Shot';

  updateBeanSuggestions();
  renderBeanPicker();
  updateLiveRatio();
  goTo('screen-new-shot');
}

// ---------- REPEAT LAST SHOT ----------
function repeatLastShot() {
  if (shots.length === 0) return;
  const shot = shots[0]; // most recent

  // goTo resets the form when editingId is null — navigate first, then overwrite
  editingId = null;
  goTo('screen-new-shot');

  document.getElementById('input-bean').value    = shot.bean    || '';
  document.getElementById('input-machine').value = shot.machine || '';
  document.getElementById('input-grinder').value = shot.grinder || '';
  document.getElementById('input-dose').value    = shot.dose    || '';
  document.getElementById('input-yield').value   = shot.yield   || '';
  document.getElementById('input-yield-g').value = shot.yieldG  || '';
  document.getElementById('input-notes').value   = shot.notes   || '';
  document.getElementById('input-type').value    = shot.type    || 'Arabica';
  document.getElementById('input-roast').value   = shot.roast   || 'Medium';

  grindValue = shot.grind || 30;
  document.getElementById('grind-display').textContent = grindValue;

  selectedRating = shot.rating || 'okay';
  document.querySelectorAll('.rating-btn').forEach(b => b.className = 'rating-btn');
  const rb = document.querySelector(`[data-rating="${selectedRating}"]`);
  if (rb) rb.classList.add('selected-' + selectedRating);
  setMethod(shot.method || 'Espresso');

  updateBeanSuggestions();
  renderBeanPicker();
  updateLiveRatio();
}

// ---------- RESET FORM ----------
function resetNewShotForm() {
  editingId = null;
  document.querySelector('#screen-new-shot .nav-title').textContent = 'New Shot';
  resetTimer();
  grindValue = 30;
  document.getElementById('grind-display').textContent = grindValue;
  ['input-bean','input-machine','input-grinder','input-time','input-dose','input-yield','input-yield-g','input-notes'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('input-type').selectedIndex = 0;
  document.getElementById('input-roast').selectedIndex = 1;
  selectedRating = 'okay';
  document.querySelectorAll('.rating-btn').forEach(b => b.className = 'rating-btn');
  document.querySelector('[data-rating="okay"]').classList.add('selected-okay');
  setMethod('Espresso');
  // Reset date pill to today
  shotDate = new Date();
  const input = document.getElementById('input-date');
  if (input) input.value = toLocalISO(shotDate);
  updateDatePill();
  updateBeanSuggestions();
  renderBeanPicker();
}

// ---------- SAVE SHOT ----------
function saveShot() {
  const bean    = document.getElementById('input-bean').value.trim() || 'Unknown Bean';
  const type    = document.getElementById('input-type').value;
  const roast   = document.getElementById('input-roast').value;
  const machine = document.getElementById('input-machine').value.trim();
  const grinder = document.getElementById('input-grinder').value.trim();
  const dose    = parseFloat(document.getElementById('input-dose').value) || null;
  const yield_  = parseFloat(document.getElementById('input-yield').value) || null;
  const yieldG  = parseFloat(document.getElementById('input-yield-g').value) || null;
  const time  = parseInt(document.getElementById('input-time').value) || timerSeconds || null;
  const notes = document.getElementById('input-notes').value.trim();

  if (editingId) {
    const idx = shots.findIndex(s => s.id === editingId);
    if (idx !== -1) {
      shots[idx] = { ...shots[idx], bean, type, roast, method: selectedMethod, machine, grinder, grind: grindValue, dose, yield: yield_, yieldG, time, rating: selectedRating, notes, timestamp: shotDate.toISOString() };
    }
    editingId = null;
    saveData();
    vibrate([40, 30, 40]);
    showToast('Shot updated ✓');
    goTo('screen-home');
    return;
  }

  const shot = {
    id: generateId(),
    bean, type, roast,
    method: selectedMethod,
    machine, grinder,
    grind: grindValue,
    dose, yield: yield_, yieldG, time,
    rating: selectedRating,
    notes,
    timestamp: shotDate.toISOString()
  };

  shots.unshift(shot);
  saveData();
  vibrate([40, 30, 40]);
  showToast('Shot saved ✓');
  goTo('screen-home');
}

// ---------- DELETE SHOT ----------
function deleteCurrentShot() {
  if (!currentDetailId) return;
  if (!confirm('Delete this shot?')) return;
  shots = shots.filter(s => s.id !== currentDetailId);
  saveData();
  currentDetailId = null;
  showToast('Shot deleted');
  goBack();
}

// ---------- SHOW DETAIL ----------
function showDetail(id) {
  const shot = shots.find(s => s.id === id);
  if (!shot) return;
  currentDetailId = id;

  // Rating badge
  const ratingEmoji = { great:'🤩', good:'😊', okay:'😐', off:'😕', bad:'😬' };
  document.getElementById('detail-rating-badge').innerHTML =
    `<span class="shot-rating-badge badge-${shot.rating}">${ratingEmoji[shot.rating] || ''} ${capitalize(shot.rating)}</span>`;

  document.getElementById('detail-bean-name').textContent = shot.bean;
  document.getElementById('detail-bean-meta').textContent =
    [shot.method || 'Espresso', shot.type, shot.roast + ' Roast'].filter(Boolean).join(' · ');

  document.getElementById('dm-grind').textContent = shot.grind || '—';
  document.getElementById('dm-dose').textContent  = shot.dose  || '—';
  document.getElementById('dm-yield').textContent =
    shot.yield && shot.yieldG ? `${shot.yield}ml / ${shot.yieldG}g` :
    shot.yield ? `${shot.yield}ml` :
    shot.yieldG ? `${shot.yieldG}g` : '—';
  document.getElementById('dm-time').textContent  = shot.time  || '—';

  // Ratio
  const ratioBar = document.getElementById('ratio-bar');
  const ratioVal = document.getElementById('ratio-value');
  const ratioComment = document.getElementById('ratio-comment');
  if (shot.dose && shot.yield) {
    const r = (shot.yield / shot.dose).toFixed(1);
    ratioVal.textContent = '1:' + r;
    const pct = Math.min(100, Math.max(0, ((r - 1) / 3) * 100));
    ratioBar.style.width = pct + '%';
    if (r < 1.5)       ratioComment.textContent = 'Ristretto style — very concentrated.';
    else if (r < 2.0)  ratioComment.textContent = 'Classic espresso range.';
    else if (r < 2.5)  ratioComment.textContent = 'Balanced lungo territory.';
    else               ratioComment.textContent = 'Extended pull — lungo / americano style.';
  } else {
    ratioVal.textContent = '—';
    ratioBar.style.width = '0%';
    ratioComment.textContent = 'Enter dose + yield to see brew ratio.';
  }

  // Bean rows
  const rows = [
    ['Bean', shot.bean],
    ['Type', shot.type],
    ['Roast', shot.roast],
    ...(shot.machine ? [['Machine', shot.machine]] : []),
    ...(shot.grinder ? [['Grinder', shot.grinder]] : []),
  ];
  document.getElementById('detail-bean-rows').innerHTML = rows.map(([k,v]) =>
    `<div class="info-row"><span class="info-row-label">${k}</span><span class="info-row-value">${v || '—'}</span></div>`
  ).join('');

  // Notes
  const notesCard = document.getElementById('detail-notes-card');
  if (shot.notes) {
    document.getElementById('detail-notes').textContent = shot.notes;
    notesCard.classList.remove('hidden');
  } else {
    notesCard.classList.add('hidden');
  }

  // Timestamp
  const d = new Date(shot.timestamp);
  document.getElementById('detail-timestamp').textContent = formatDate(d) + ' at ' + formatTime(d);

  goTo('screen-detail');
}

// ---------- RENDER HOME ----------
function renderHome() {
  // Greeting + Date
  const greetEl = document.getElementById('home-greeting');
  if (greetEl) greetEl.textContent = getGreeting();
  document.getElementById('home-date').textContent = formatDateFull(new Date());

  // Today's shots
  const today = new Date().toDateString();
  const todayShots = shots.filter(s => new Date(s.timestamp).toDateString() === today);
  document.getElementById('today-shot-count').textContent = todayShots.length;

  if (todayShots.length > 0) {
    const beans = [...new Set(todayShots.map(s => s.bean))].join(', ');
    document.getElementById('today-bean-name').textContent = beans;
    const yields = todayShots.filter(s => s.yield).map(s => s.yield);
    const times  = todayShots.filter(s => s.time).map(s => s.time);
    document.getElementById('today-avg-yield').textContent =
      yields.length ? Math.round(avg(yields)) + 'ml' : '—';
    document.getElementById('today-avg-time').textContent =
      times.length ? Math.round(avg(times)) + 's' : '—';
  } else {
    document.getElementById('today-bean-name').textContent = 'No shots today yet';
    document.getElementById('today-avg-yield').textContent = '—';
    document.getElementById('today-avg-time').textContent  = '—';
  }

  // Stats
  document.getElementById('stat-total-shots').textContent = shots.length;
  const goodOrBetter = shots.filter(s => s.rating === 'great' || s.rating === 'good');
  const pct = shots.length ? Math.round((goodOrBetter.length / shots.length) * 100) + '%' : '—';
  document.getElementById('stat-good-pct').textContent = pct;
  const beanTypes = new Set(shots.map(s => s.bean)).size;
  document.getElementById('stat-bean-types').textContent = beanTypes;

  // Streak
  const streakEl = document.getElementById('banner-streak');
  if (streakEl) {
    const streak = getStreak();
    if (streak >= 2) {
      streakEl.textContent = `🔥 ${streak} days in a row`;
      streakEl.style.display = '';
    } else if (streak === 1) {
      streakEl.textContent = `☕ Streak started!`;
      streakEl.style.display = '';
    } else {
      streakEl.textContent = '';
      streakEl.style.display = 'none';
    }
  }

  // Repeat Last Shot button
  const repeatBtn = document.getElementById('btn-repeat-shot');
  if (repeatBtn) repeatBtn.style.display = shots.length > 0 ? '' : 'none';

  // Recent shots list
  const list = document.getElementById('recent-shots-list');
  const recent = shots.slice(0, 6);
  if (recent.length === 0) {
    list.innerHTML = `<div class="empty-state">
      <div class="empty-icon">☕</div>
      <div class="empty-title">No shots logged yet</div>
      <div class="empty-body">Tap "Log New Shot" to start tracking your espresso journey.</div>
    </div>`;
  } else {
    list.innerHTML = recent.map(s => shotItemHTML(s)).join('');
  }
}

// ---------- RENDER WEEKLY ----------
function renderWeekly() {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - dayOfWeek);
  startOfWeek.setHours(0,0,0,0);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23,59,59,999);

  // Period label
  document.getElementById('week-period').textContent =
    formatDateShort(startOfWeek) + ' – ' + formatDateShort(endOfWeek);

  const weekShots = shots.filter(s => {
    const d = new Date(s.timestamp);
    return d >= startOfWeek && d <= endOfWeek;
  });

  document.getElementById('week-subtitle').textContent =
    weekShots.length + ' shot' + (weekShots.length !== 1 ? 's' : '') + ' this week';

  // Stats
  document.getElementById('ws-total').textContent = weekShots.length;
  const good = weekShots.filter(s => s.rating === 'great' || s.rating === 'good').length;
  document.getElementById('ws-good').textContent = good;
  const yields = weekShots.filter(s => s.yield).map(s => s.yield);
  const times  = weekShots.filter(s => s.time).map(s => s.time);
  document.getElementById('ws-yield').innerHTML = yields.length
    ? Math.round(avg(yields)) + '<span class="stat-unit"> ml</span>' : '—';
  document.getElementById('ws-time').innerHTML = times.length
    ? Math.round(avg(times)) + '<span class="stat-unit"> s</span>' : '—';

  // Chart
  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const counts = Array(7).fill(0);
  weekShots.forEach(s => {
    const d = new Date(s.timestamp).getDay();
    counts[d]++;
  });
  const maxCount = Math.max(...counts, 1);

  const chart = document.getElementById('week-chart');
  chart.innerHTML = counts.map((c, i) => {
    const pct = Math.round((c / maxCount) * 100);
    const isToday = i === now.getDay();
    return `<div class="chart-col">
      <div class="chart-bar-wrap">
        <div class="chart-bar ${c > 0 ? (isToday ? 'filled' : 'good') : ''}"
          style="height:${Math.max(pct, c > 0 ? 10 : 4)}%"></div>
      </div>
    </div>`;
  }).join('');

  document.getElementById('week-chart-days').innerHTML = days.map((d, i) => {
    const isToday = i === now.getDay();
    return `<div style="flex:1;text-align:center;font-size:10px;font-weight:${isToday?'700':'500'};
      color:${isToday ? 'var(--c-accent)' : 'var(--c-text-muted)'}">${d}</div>`;
  }).join('');

  // Insight
  const insightBody = document.getElementById('insight-body');
  if (weekShots.length === 0) {
    insightBody.textContent = 'No shots this week yet. Start logging to see your trends.';
  } else if (good / weekShots.length >= 0.8) {
    insightBody.textContent = `${Math.round((good/weekShots.length)*100)}% of your shots this week were good or better. Excellent consistency!`;
  } else {
    const avgT = times.length ? Math.round(avg(times)) : null;
    if (avgT && (avgT < 20 || avgT > 35)) {
      insightBody.textContent = `Your average extraction time is ${avgT}s. ${avgT < 20 ? 'Try a finer grind for longer extraction.' : 'Try coarsening your grind slightly.'}`;
    } else {
      insightBody.textContent = `You've pulled ${weekShots.length} shots this week. Keep dialing in!`;
    }
  }

  // Shot list
  const wList = document.getElementById('weekly-shot-list');
  if (weekShots.length === 0) {
    wList.innerHTML = `<div class="text-muted text-center" style="padding:var(--s-10) 0">No shots logged this week.</div>`;
  } else {
    wList.innerHTML = weekShots.map(s => shotItemHTML(s)).join('');
  }
}

// ---------- BEAN HELPERS ----------
function getBestRecipe(beanName) {
  const order = { great: 5, good: 4, okay: 3, off: 2, bad: 1 };
  const beanShots = shots
    .filter(s => s.bean && s.bean.toLowerCase() === (beanName || '').toLowerCase())
    .sort((a, b) => (order[b.rating] || 0) - (order[a.rating] || 0));
  return beanShots[0] || null;
}

function isDialledIn(beanName) {
  const beanShots = shots
    .filter(s => s.bean && s.bean.toLowerCase() === (beanName || '').toLowerCase())
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  if (beanShots.length < 3) return false;
  return beanShots.slice(0, 3).every(s => s.rating === 'great' || s.rating === 'good');
}

function useBeanForShot(beanId) {
  const bean = beans.find(b => b.id === beanId);
  if (!bean) return;
  vibrate(20);
  goTo('screen-new-shot'); // resets form first
  // Pre-fill bean identity
  document.getElementById('input-bean').value  = bean.name  || '';
  document.getElementById('input-type').value  = bean.type  || 'Arabica';
  document.getElementById('input-roast').value = bean.roast || 'Medium';
  // Pre-fill best recipe params
  const best = getBestRecipe(bean.name);
  if (best) {
    if (best.grind) {
      grindValue = best.grind;
      document.getElementById('grind-display').textContent = grindValue;
    }
    if (best.dose)  document.getElementById('input-dose').value  = best.dose;
    if (best.yield) document.getElementById('input-yield').value = best.yield;
  }
}

// ---------- BEAN INVENTORY ----------
function renderBeans() {
  const list = document.getElementById('beans-list');
  if (!list) return;

  // Beans from shots that have no inventory entry
  const linkedNames = new Set(beans.map(b => b.name.toLowerCase()));
  const unlinked = [...new Set(shots.map(s => s.bean).filter(Boolean))]
    .filter(name => !linkedNames.has(name.toLowerCase()));

  if (beans.length === 0 && unlinked.length === 0) {
    list.innerHTML = `<div class="empty-state">
      <div class="empty-icon">🫘</div>
      <div class="empty-title">No beans yet</div>
      <div class="empty-body">Tap "+ Add" to log your first bag.</div>
    </div>`;
    return;
  }

  const active   = beans.filter(b => b.active !== false);
  const finished = beans.filter(b => b.active === false);

  const renderGroup = (label, group) => {
    if (group.length === 0) return '';
    return `<div class="history-group">
      <div class="history-group-label">${label}</div>
      ${group.map(b => beanCardHTML(b)).join('')}
    </div>`;
  };

  const unlinkedHTML = unlinked.length === 0 ? '' : `
    <div class="history-group">
      <div class="history-group-label">From Your Shots</div>
      ${unlinked.map(name => {
        const count = shots.filter(s => s.bean && s.bean.toLowerCase() === name.toLowerCase()).length;
        const best  = getBestRecipe(name);
        return `<div class="bean-unlinked-card">
          <div class="bean-unlinked-info">
            <div class="bean-card-name">${escapeHTML(name)}</div>
            <div class="bean-card-meta">☕ ${count} shot${count !== 1 ? 's' : ''}${best ? ' · Best: Grind ' + best.grind : ''}</div>
          </div>
          <button class="btn-add-to-inv" onclick="openBeanFormFromShot('${escapeHTML(name)}')">+ Add</button>
        </div>`;
      }).join('')}
    </div>`;

  list.innerHTML = renderGroup('In Use', active) + renderGroup('Finished', finished) + unlinkedHTML;
}

function beanCardHTML(bean) {
  const shotCount = shots.filter(s =>
    s.bean && s.bean.toLowerCase() === (bean.name || '').toLowerCase()).length;
  const hasWeight = bean.bagWeight && bean.bagWeight > 0;
  const remaining = bean.remaining ?? bean.bagWeight ?? 0;
  const pct = hasWeight ? Math.round((remaining / bean.bagWeight) * 100) : null;

  const best      = getBestRecipe(bean.name);
  const dialledIn = isDialledIn(bean.name);

  // Best recipe strip
  let recipeHTML = '';
  if (best) {
    const parts = [];
    if (best.grind) parts.push(`Grind ${best.grind}`);
    if (best.dose)  parts.push(`${best.dose}g`);
    if (best.yield) parts.push(`→ ${best.yield}ml`);
    if (best.time)  parts.push(`${best.time}s`);
    const ratingEmoji = { great:'🤩', good:'😊', okay:'😐', off:'😕', bad:'😬' };
    recipeHTML = `
    <div class="bean-recipe">
      <span class="bean-recipe-label">Best recipe</span>
      <span class="bean-recipe-vals">${parts.join(' · ')}</span>
      <span class="bean-recipe-rating">${ratingEmoji[best.rating] || ''}</span>
    </div>`;
  }

  return `<div class="bean-card" onclick="openBeanForm('${bean.id}')">
    <div class="bean-card-header">
      <div style="flex:1;min-width:0">
        <div class="bean-card-name">
          ${escapeHTML(bean.name || '—')}
          ${dialledIn ? '<span class="dialled-in-badge">✓ Dialled In</span>' : ''}
        </div>
        <div class="bean-card-meta">${[bean.roaster, bean.origin].filter(Boolean).join(' · ') || '&nbsp;'}</div>
      </div>
      <div class="bean-card-badge badge-${(bean.roast||'medium').toLowerCase().replace(/[^a-z]/g,'')}">
        ${escapeHTML(bean.roast || '')}
      </div>
    </div>
    <div class="bean-card-tags">
      <span class="bean-tag">${escapeHTML(bean.type || 'Arabica')}</span>
      ${shotCount > 0 ? `<span class="bean-tag">☕ ${shotCount} shot${shotCount !== 1 ? 's' : ''}</span>` : ''}
    </div>
    ${recipeHTML}
    ${hasWeight ? `
    <div class="bean-weight-row">
      <div class="progress-bar" style="flex:1">
        <div class="progress-fill" style="width:${Math.min(100,pct)}%;background:${pct > 30 ? 'var(--c-accent)' : 'var(--c-bad)'}"></div>
      </div>
      <span class="bean-weight-label">${remaining}g / ${bean.bagWeight}g</span>
    </div>` : ''}
    ${bean.notes ? `<div class="bean-card-notes">${escapeHTML(bean.notes)}</div>` : ''}
    <button class="btn-use-bean" onclick="event.stopPropagation(); useBeanForShot('${bean.id}')">
      Use this bean →
    </button>
  </div>`;
}

function openBeanForm(id) {
  editingBeanId = id;
  const titleEl = document.getElementById('bean-form-title');
  const deleteBtn = document.getElementById('btn-delete-bean');

  if (id) {
    const bean = beans.find(b => b.id === id);
    if (!bean) return;
    titleEl.textContent = 'Edit Bean';
    deleteBtn.style.display = '';
    document.getElementById('bf-name').value        = bean.name     || '';
    document.getElementById('bf-roaster').value     = bean.roaster  || '';
    document.getElementById('bf-origin').value      = bean.origin   || '';
    document.getElementById('bf-type').value        = bean.type     || 'Arabica';
    document.getElementById('bf-roast').value       = bean.roast    || 'Medium';
    document.getElementById('bf-bag-weight').value  = bean.bagWeight || '';
    document.getElementById('bf-remaining').value   = bean.remaining ?? bean.bagWeight ?? '';
    document.getElementById('bf-purchased').value   = bean.purchasedAt ? bean.purchasedAt.slice(0,10) : '';
    document.getElementById('bf-notes').value       = bean.notes    || '';
    document.getElementById('bf-active').checked    = bean.active !== false;
  } else {
    titleEl.textContent = 'Add Bean';
    deleteBtn.style.display = 'none';
    ['bf-name','bf-roaster','bf-origin','bf-bag-weight','bf-remaining','bf-notes'].forEach(i => {
      document.getElementById(i).value = '';
    });
    document.getElementById('bf-type').selectedIndex  = 0;
    document.getElementById('bf-roast').selectedIndex = 1;
    document.getElementById('bf-purchased').value = toLocalISO(new Date());
    document.getElementById('bf-active').checked  = true;
  }
  goTo('screen-bean-form');
}

function openBeanFormFromShot(name) {
  // Open Add Bean form pre-filled with the name from shot history
  openBeanForm(null);
  document.getElementById('bf-name').value = name;
  // Pre-fill type/roast from the most recent shot with this bean
  const shot = shots.find(s => s.bean && s.bean.toLowerCase() === name.toLowerCase());
  if (shot) {
    if (shot.type)  document.getElementById('bf-type').value  = shot.type;
    if (shot.roast) document.getElementById('bf-roast').value = shot.roast;
  }
}

function saveBeanForm() {
  const name = document.getElementById('bf-name').value.trim();
  if (!name) { showToast('Bean name is required'); return; }

  const bagW = parseFloat(document.getElementById('bf-bag-weight').value) || null;
  const rem  = parseFloat(document.getElementById('bf-remaining').value);
  const remaining = isNaN(rem) ? bagW : rem;

  const data = {
    name,
    roaster:    document.getElementById('bf-roaster').value.trim(),
    origin:     document.getElementById('bf-origin').value.trim(),
    type:       document.getElementById('bf-type').value,
    roast:      document.getElementById('bf-roast').value,
    bagWeight:  bagW,
    remaining,
    purchasedAt: document.getElementById('bf-purchased').value || null,
    notes:      document.getElementById('bf-notes').value.trim(),
    active:     document.getElementById('bf-active').checked,
  };

  if (editingBeanId) {
    const idx = beans.findIndex(b => b.id === editingBeanId);
    if (idx !== -1) beans[idx] = { ...beans[idx], ...data };
    showToast('Bean updated ✓');
  } else {
    beans.unshift({ id: generateId(), ...data });
    showToast('Bean added ✓');
  }
  saveBeans();
  vibrate([40, 30, 40]);
  editingBeanId = null;
  goTo('screen-beans');
}

function deleteCurrentBean() {
  if (!editingBeanId) return;
  if (!confirm('Delete this bean?')) return;
  beans = beans.filter(b => b.id !== editingBeanId);
  saveBeans();
  editingBeanId = null;
  showToast('Bean deleted');
  goBack();
}

// ---------- HISTORY ----------
function renderHistory(query) {
  const q = (query || document.getElementById('history-search')?.value || '').toLowerCase().trim();

  // Filter
  const filtered = q
    ? shots.filter(s =>
        (s.bean || '').toLowerCase().includes(q) ||
        (s.notes || '').toLowerCase().includes(q) ||
        (s.type || '').toLowerCase().includes(q) ||
        (s.roast || '').toLowerCase().includes(q) ||
        (s.machine || '').toLowerCase().includes(q) ||
        (s.grinder || '').toLowerCase().includes(q))
    : shots;

  // Badge
  const badge = document.getElementById('history-count-badge');
  if (badge) badge.textContent = filtered.length ? filtered.length + ' shots' : '';

  const list = document.getElementById('history-list');
  if (!list) return;

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-state">
      <div class="empty-icon">${q ? '🔍' : '☕'}</div>
      <div class="empty-title">${q ? 'No matches' : 'No shots logged yet'}</div>
      <div class="empty-body">${q ? 'Try a different search term.' : 'Tap "Log New Shot" to get started.'}</div>
    </div>`;
    return;
  }

  // Group by date label
  const groups = {};
  filtered.forEach(s => {
    const d = new Date(s.timestamp);
    const today     = new Date();
    const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
    let label;
    if (d.toDateString() === today.toDateString())     label = 'Today';
    else if (d.toDateString() === yesterday.toDateString()) label = 'Yesterday';
    else label = d.toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric', year:'numeric' });
    if (!groups[label]) groups[label] = [];
    groups[label].push(s);
  });

  list.innerHTML = Object.entries(groups).map(([label, groupShots]) =>
    `<div class="history-group">
      <div class="history-group-label">${label}</div>
      ${groupShots.map(s => shotItemHTML(s)).join('')}
    </div>`
  ).join('');
}

function filterHistory() {
  renderHistory();
}

// ---------- SHOT ITEM HTML ----------
function shotItemHTML(shot) {
  const ratingEmoji = { great:'🤩', good:'😊', okay:'😐', off:'😕', bad:'😬' };
  const d = new Date(shot.timestamp);
  return `<div class="shot-item" onclick="showDetail('${shot.id}')">
    <div class="shot-dot ${shot.rating}"></div>
    <div class="shot-info">
      <div class="shot-bean">${escapeHTML(shot.bean)}</div>
      <div class="shot-meta">${formatDate(d)} · Grind ${shot.grind}${shot.dose ? ' · ' + shot.dose + 'g' : ''}${shot.method && shot.method !== 'Espresso' ? ' · ' + shot.method : ''}</div>
    </div>
    <div class="shot-right">
      <div class="shot-time-display">${shot.time ? shot.time + 's' : '—'}</div>
      <div class="shot-rating-badge badge-${shot.rating}">${ratingEmoji[shot.rating] || ''} ${capitalize(shot.rating)}</div>
    </div>
  </div>`;
}

// ---------- UTILS ----------
function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
function avg(arr) { return arr.reduce((a,b) => a+b, 0) / arr.length; }
function escapeHTML(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function formatDate(d) {
  return d.toLocaleDateString('en-US', { month:'short', day:'numeric' });
}
function formatDateFull(d) {
  return d.toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric', year:'numeric' });
}
function formatDateShort(d) {
  return d.toLocaleDateString('en-US', { month:'short', day:'numeric' });
}
function formatTime(d) {
  return d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' });
}

// ---------- INIT ----------
document.addEventListener('DOMContentLoaded', () => {
  initAnalogClock();
  renderHome();

  // Demo data if empty
  if (shots.length === 0) {
    const demoShots = [
      { id:'demo1', bean:'Mt. Apo Natural', type:'Arabica', roast:'Medium', grind:32, dose:18, yield:36, time:27, rating:'great', notes:'Floral, blueberry notes. Silky body.', timestamp: new Date(Date.now() - 3600000).toISOString() },
      { id:'demo2', bean:'Mt. Apo Natural', type:'Arabica', roast:'Medium', grind:30, dose:18, yield:38, time:24, rating:'good', notes:'Slightly faster. Still tasty.', timestamp: new Date(Date.now() - 86400000).toISOString() },
      { id:'demo3', bean:'Sagada Typica', type:'Arabica', roast:'Light', grind:28, dose:17, yield:32, time:31, rating:'okay', notes:'A bit sour. Grind needs adjustment.', timestamp: new Date(Date.now() - 172800000).toISOString() },
    ];
    shots = demoShots;
    saveData();
    renderHome();
  }
});
