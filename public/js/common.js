const API = '';

async function apiGet(url) {
  const r = await fetch(API + url);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
}
async function apiPost(url, body) {
  const r = await fetch(API + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
}
async function apiPatch(url, body) {
  const r = await fetch(API + url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
}
async function apiUpload(url, formData) {
  const r = await fetch(API + url, { method: 'POST', body: formData });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Upload failed');
  return data;
}

function fmt(n) {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return '\u20B9' + Math.round(n).toLocaleString('en-IN');
}
function esc(s) {
  const d = document.createElement('div');
  d.textContent = s == null ? '' : String(s);
  return d.innerHTML;
}
function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return '1 day ago';
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} week${Math.floor(days / 7) > 1 ? 's' : ''} ago`;
  return `${Math.floor(days / 30)} month${Math.floor(days / 30) > 1 ? 's' : ''} ago`;
}

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast' + (type ? ' ' + type : '');
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function demandBadgeClass(signal) {
  if (signal === 'High') return 'badge-green';
  if (signal === 'Moderate') return 'badge-amber';
  return 'badge-navy';
}
function statusBadgeClass(status) {
  if (status === 'Open') return 'badge-amber';
  if (status === 'Under Analysis') return 'badge-navy';
  if (status === 'Addressed') return 'badge-green';
  return 'badge-gray';
}
function statusDot(status) {
  return { Open: '🟡', 'Under Analysis': '🔵', Addressed: '🟢', Archived: '⚪' }[status] || '⚪';
}

function scoreColor(score) {
  if (score >= 70) return 'var(--green)';
  if (score >= 45) return 'var(--amber)';
  return 'var(--red)';
}

// ---- Session helpers (localStorage, per-browser demo "login") ----
const Session = {
  get entrepreneurUserId() { return localStorage.getItem('vd_user_id'); },
  set entrepreneurUserId(v) { localStorage.setItem('vd_user_id', v); },
  get businessId() { return localStorage.getItem('vd_business_id'); },
  set businessId(v) { localStorage.setItem('vd_business_id', v); },
  get publicUserId() { return localStorage.getItem('vd_public_user_id'); },
  set publicUserId(v) { localStorage.setItem('vd_public_user_id', v); },
  clearEntrepreneur() { localStorage.removeItem('vd_user_id'); localStorage.removeItem('vd_business_id'); },
  clearPublic() { localStorage.removeItem('vd_public_user_id'); }
};

function chipToggleGroup(container, options, selected, onChange) {
  container.innerHTML = '';
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-toggle' + (selected.includes(opt) ? ' selected' : '');
    btn.textContent = opt;
    btn.onclick = () => {
      const idx = selected.indexOf(opt);
      if (idx >= 0) selected.splice(idx, 1); else selected.push(opt);
      btn.classList.toggle('selected');
      onChange && onChange(selected);
    };
    container.appendChild(btn);
  });
}
