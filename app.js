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
let currentScreen = 'screen-onboarding';
let screenHistory = [];
let currentDetailId = null;
let timerInterval = null;
let timerRunning = false;
let timerSeconds = 0;
let grindValue = 30;
let selectedRating = 'okay';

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
  if (id === 'screen-home')   renderHome();
  if (id === 'screen-weekly') renderWeekly();
  if (id === 'screen-new-shot') resetNewShotForm();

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

  if (prev === 'screen-home')   renderHome();
  if (prev === 'screen-weekly') renderWeekly();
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

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ---------- GRIND CONTROL ----------
function adjustGrind(delta) {
  grindValue = Math.max(1, Math.min(100, grindValue + delta));
  document.getElementById('grind-display').textContent = grindValue;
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
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const s = String(timerSeconds % 60).padStart(2, '0');
  const el = document.getElementById('timer-display');
  el.textContent = m + ':' + s;
  el.className = 'timer-value' + (timerRunning ? ' running' : '');
}

// ---------- RESET FORM ----------
function resetNewShotForm() {
  resetTimer();
  grindValue = 30;
  document.getElementById('grind-display').textContent = grindValue;
  ['input-bean','input-time','input-dose','input-yield','input-notes'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('input-type').selectedIndex = 0;
  document.getElementById('input-roast').selectedIndex = 1;
  selectedRating = 'okay';
  document.querySelectorAll('.rating-btn').forEach(b => b.className = 'rating-btn');
  document.querySelector('[data-rating="okay"]').classList.add('selected-okay');
}

// ---------- SAVE SHOT ----------
function saveShot() {
  const bean  = document.getElementById('input-bean').value.trim() || 'Unknown Bean';
  const type  = document.getElementById('input-type').value;
  const roast = document.getElementById('input-roast').value;
  const dose  = parseFloat(document.getElementById('input-dose').value) || null;
  const yield_= parseFloat(document.getElementById('input-yield').value) || null;
  const time  = parseInt(document.getElementById('input-time').value) || timerSeconds || null;
  const notes = document.getElementById('input-notes').value.trim();

  const shot = {
    id: generateId(),
    bean, type, roast,
    grind: grindValue,
    dose, yield: yield_, time,
    rating: selectedRating,
    notes,
    timestamp: new Date().toISOString()
  };

  shots.unshift(shot);
  saveData();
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
    [shot.type, shot.roast + ' Roast'].filter(Boolean).join(' · ');

  document.getElementById('dm-grind').textContent = shot.grind || '—';
  document.getElementById('dm-dose').textContent  = shot.dose  || '—';
  document.getElementById('dm-yield').textContent = shot.yield || '—';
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
  // Date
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

// ---------- SHOT ITEM HTML ----------
function shotItemHTML(shot) {
  const ratingEmoji = { great:'🤩', good:'😊', okay:'😐', off:'😕', bad:'😬' };
  const d = new Date(shot.timestamp);
  return `<div class="shot-item" onclick="showDetail('${shot.id}')">
    <div class="shot-dot ${shot.rating}"></div>
    <div class="shot-info">
      <div class="shot-bean">${escapeHTML(shot.bean)}</div>
      <div class="shot-meta">${formatDate(d)} · Grind ${shot.grind}${shot.dose ? ' · ' + shot.dose + 'g' : ''}</div>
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
