const CATEGORIES = ['Food & Grocery', 'Healthcare', 'Education', 'Transportation', 'Banking & Financial Services', 'Retail',
  'Repair & Maintenance', 'Agriculture', 'Childcare', 'Elderly Care', 'Fitness & Wellness', 'Beauty & Personal Care',
  'Technology', 'Internet & Connectivity', 'Manufacturing', 'Waste Management', 'Water', 'Electricity', 'Infrastructure', 'Entertainment', 'Other'];

const App = {
  pendingNav: null,

  init() {
    document.querySelectorAll('[data-nav]').forEach(btn => btn.addEventListener('click', () => this.nav(btn.dataset.nav)));
    document.getElementById('rp_category').addEventListener('change', e => {
      document.getElementById('rp_customCatField').classList.toggle('hidden', e.target.value !== 'Other');
    });
    const catSel = document.getElementById('ex_category');
    CATEGORIES.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; catSel.appendChild(o); });
    this.nav('landing');
  },

  requiresAuth(view) { return ['report', 'dashboard'].includes(view); },

  nav(view) {
    if (this.requiresAuth(view) && !Session.publicUserId) {
      this.pendingNav = view;
      view = 'register';
    }
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    document.getElementById('view-' + view).classList.remove('hidden');
    document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === view));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (view === 'explore') this.loadExplore();
    if (view === 'dashboard') this.loadDashboard();
    if (view === 'report') this.prefillReportLocation();
  },

  async prefillReportLocation() {
    if (!Session.publicUserId) return;
    try {
      const { user } = await apiGet(`/api/public/users/${Session.publicUserId}`);
      document.getElementById('rp_state').value = user.state || '';
      document.getElementById('rp_city').value = user.city || '';
      document.getElementById('rp_locality').value = user.locality || '';
      document.getElementById('rp_pincode').value = user.pincode || '';
    } catch (e) {}
  },

  async register() {
    const payload = {
      name: document.getElementById('reg_name').value.trim(),
      mobile: document.getElementById('reg_mobile').value.trim(),
      email: document.getElementById('reg_email').value.trim(),
      state: document.getElementById('reg_state').value.trim(),
      city: document.getElementById('reg_city').value.trim(),
      locality: document.getElementById('reg_locality').value.trim(),
      pincode: document.getElementById('reg_pincode').value.trim()
    };
    if (!payload.name || !payload.mobile || !payload.city || !payload.locality) return toast('Name, mobile, city and locality are required', 'error');
    try {
      const { user } = await apiPost('/api/public/register', payload);
      Session.publicUserId = user.id;
      toast('Welcome to Community Voice!');
      this.nav(this.pendingNav || 'explore');
      this.pendingNav = null;
    } catch (e) { toast(e.message, 'error'); }
  },

  gatherReport() {
    const category = document.getElementById('rp_category').value;
    return {
      userId: Session.publicUserId,
      title: document.getElementById('rp_title').value.trim(),
      description: document.getElementById('rp_desc').value.trim(),
      category, customCategory: category === 'Other' ? document.getElementById('rp_customCategory').value.trim() : null,
      needType: document.getElementById('rp_needtype').value,
      state: document.getElementById('rp_state').value.trim(),
      city: document.getElementById('rp_city').value.trim(),
      locality: document.getElementById('rp_locality').value.trim(),
      pincode: document.getElementById('rp_pincode').value.trim(),
      landmark: document.getElementById('rp_landmark').value.trim(),
      frequency: document.getElementById('rp_frequency').value,
      travelDistance: document.getElementById('rp_distance').value.trim()
    };
  },

  async checkDuplicate() {
    const rep = this.gatherReport();
    if (!rep.title || !rep.description || !rep.city || !rep.locality) return toast('Title, description, city and locality are required', 'error');
    try {
      const { possibleDuplicates } = await apiPost('/api/public/needs/check-duplicate', rep);
      if (possibleDuplicates.length) this.showDuplicateModal(possibleDuplicates, rep);
      else this.submitNeed(rep);
    } catch (e) { toast(e.message, 'error'); }
  },

  showDuplicateModal(duplicates, rep) {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `<div class="modal">
      <h3>A similar need already exists in your locality</h3>
      ${duplicates.map(d => `
        <div class="need-card">
          <h4>${esc(d.need.title)}</h4>
          <p class="muted">${esc(d.need.description)}</p>
          <div class="need-meta"><span>👥 ${d.need.support_count || 0} supporters</span><span>${esc(d.need.locality)}</span></div>
          <button class="btn btn-primary btn-sm" data-need="${d.need.id}">Support Existing Need</button>
        </div>`).join('')}
      <div class="divider"></div>
      <div style="display:flex; justify-content:space-between;">
        <button class="btn btn-ghost btn-sm" id="closeDupModal">Cancel</button>
        <button class="btn btn-outline btn-sm" id="reportDifferentBtn">Report as a Different Need</button>
      </div>
    </div>`;
    document.body.appendChild(backdrop);
    backdrop.querySelectorAll('button[data-need]').forEach(b => b.onclick = async () => {
      try {
        await apiPost(`/api/public/needs/${b.dataset.need}/support-existing`, { userId: Session.publicUserId, description: rep.description });
        toast('Thanks — you now support this need!');
        backdrop.remove();
        this.nav('explore');
      } catch (e) { toast(e.message, 'error'); }
    });
    backdrop.querySelector('#closeDupModal').onclick = () => backdrop.remove();
    backdrop.querySelector('#reportDifferentBtn').onclick = () => { backdrop.remove(); this.submitNeed(rep); };
  },

  async submitNeed(rep) {
    try {
      const { need } = await apiPost('/api/public/needs', rep);
      document.getElementById('reportMsg').innerHTML = `<div class="callout success">Thank you — your need "${esc(need.title)}" has been submitted for ${esc(need.locality)}.</div>`;
      toast('Need reported successfully');
      setTimeout(() => this.nav('explore'), 900);
    } catch (e) { toast(e.message, 'error'); }
  },

  async loadExplore() {
    const params = new URLSearchParams();
    const search = document.getElementById('ex_search').value.trim();
    const locality = document.getElementById('ex_locality').value.trim();
    const category = document.getElementById('ex_category').value;
    const sort = document.getElementById('ex_sort').value;
    if (search) params.set('search', search);
    if (locality) params.set('locality', locality);
    if (category) params.set('category', category);
    if (sort) params.set('sort', sort);
    const listEl = document.getElementById('exploreList');
    listEl.innerHTML = '<p class="muted">Loading…</p>';
    try {
      const { needs } = await apiGet('/api/public/needs?' + params.toString());
      listEl.innerHTML = needs.map(n => this.needCard(n)).join('') || '<p class="muted">No local needs reported yet for these filters.</p>';
    } catch (e) { listEl.innerHTML = `<div class="callout danger">${esc(e.message)}</div>`; }
  },

  needCard(n) {
    return `<div class="need-card">
      <div class="top-row">
        <div>
          <h4>${esc(n.title)}</h4>
          <div class="need-meta">
            <span>📍 ${esc(n.locality)}</span><span>🏷️ ${esc(n.category)}</span>
            <span>👥 ${n.support_count} residents</span><span>${statusDot(n.status)} ${esc(n.status)}</span>
          </div>
        </div>
        <span class="badge ${demandBadgeClass(n.demandSignal)}">${n.demandSignal} Demand</span>
      </div>
      <p class="muted">Reported ${timeAgo(n.created_at)}</p>
      <div style="display:flex; gap:8px; margin-top:8px;">
        <button class="btn btn-primary btn-sm" onclick="App.vote('${n.id}')">👍 I Need This Too</button>
        <button class="btn btn-outline btn-sm" onclick="App.viewDetail('${n.id}')">View Details</button>
      </div>
    </div>`;
  },

  async vote(needId) {
    if (!Session.publicUserId) { this.pendingNav = 'explore'; this.nav('register'); return; }
    try {
      await apiPost(`/api/public/needs/${needId}/vote`, { userId: Session.publicUserId, voteType: 'yes' });
      toast('Thanks for your support!');
      if (!document.getElementById('view-detail').classList.contains('hidden')) this.viewDetail(needId);
      else this.loadExplore();
    } catch (e) { toast(e.message, e.message.includes('already') ? '' : 'error'); }
  },

  async viewDetail(needId) {
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    document.getElementById('view-detail').classList.remove('hidden');
    const el = document.getElementById('detailContent');
    el.innerHTML = '<p class="muted">Loading…</p>';
    try {
      const { need, combinedReports, insights } = await apiGet(`/api/public/needs/${needId}`);
      el.innerHTML = `
        <div class="card">
          <div class="flex-between"><h2 style="margin:0;">${esc(need.title)}</h2><span class="badge ${demandBadgeClass(need.demandSignal)}">${need.demandSignal} Demand</span></div>
          <p style="margin-top:10px;">${esc(need.description)}</p>
          <div class="grid cols-4" style="margin-top:14px;">
            <div class="stat" style="box-shadow:none;"><div class="label">Locality</div><div class="value" style="font-size:16px;">${esc(need.locality)}</div></div>
            <div class="stat" style="box-shadow:none;"><div class="label">Category</div><div class="value" style="font-size:16px;">${esc(need.category)}</div></div>
            <div class="stat" style="box-shadow:none;"><div class="label">Need Type</div><div class="value" style="font-size:16px;">${esc(need.need_type)}</div></div>
            <div class="stat" style="box-shadow:none;"><div class="label">Community Support</div><div class="value" style="font-size:16px;">👥 ${need.support_count}</div></div>
          </div>
          <div class="grid cols-4" style="margin-top:6px;">
            <div class="muted">Reports combined: ${combinedReports}</div>
            <div class="muted">Frequency: ${esc(need.frequency || '—')}</div>
            <div class="muted">Avg. distance travelled: ${esc(need.travel_distance || '—')}</div>
            <div class="muted">Reported: ${timeAgo(need.created_at)}</div>
          </div>
          <div class="divider"></div>
          <p><strong>Priority:</strong> ${esc(need.priority)} &nbsp; <strong>Status:</strong> ${statusDot(need.status)} ${esc(need.status)}</p>
          <div class="callout info"><strong>Why this matters:</strong> Residents in ${esc(need.locality)} report this need ${need.frequency ? esc(need.frequency).toLowerCase() : 'regularly'}${need.travel_distance ? `, currently travelling ${esc(need.travel_distance)} for it` : ''}.</div>
          <button class="btn btn-primary" onclick="App.vote('${need.id}')">👍 Support This Need</button>
        </div>
        <div class="card">
          <h3>Community Insights</h3>
          ${insights.map(i => `<p class="muted" style="border-left:3px solid var(--teal); padding-left:10px; margin-bottom:8px;">"${esc(i.insight)}"</p>`).join('') || '<p class="muted">No additional insights yet.</p>'}
          <div class="field"><textarea id="insightText" rows="2" placeholder="e.g. I currently travel 4 km to purchase medicines."></textarea></div>
          <button class="btn btn-outline btn-sm" onclick="App.addInsight('${need.id}')">Add Insight</button>
        </div>`;
    } catch (e) { el.innerHTML = `<div class="callout danger">${esc(e.message)}</div>`; }
  },

  async addInsight(needId) {
    if (!Session.publicUserId) { this.pendingNav = 'explore'; this.nav('register'); return; }
    const text = document.getElementById('insightText').value.trim();
    if (!text) return;
    try {
      await apiPost(`/api/public/needs/${needId}/insights`, { userId: Session.publicUserId, insight: text });
      toast('Insight added');
      this.viewDetail(needId);
    } catch (e) { toast(e.message, 'error'); }
  },

  async loadDashboard() {
    const el = document.getElementById('dashboardContent');
    el.innerHTML = '<p class="muted">Loading…</p>';
    try {
      const data = await apiGet(`/api/public/dashboard/${Session.publicUserId}`);
      el.innerHTML = `
        <div class="grid cols-3">
          <div class="stat"><div class="label">My Reports</div><div class="value">${data.myReports.length}</div></div>
          <div class="stat"><div class="label">My Supported Needs</div><div class="value">${data.mySupported.length}</div></div>
          <div class="stat"><div class="label">Community Participants</div><div class="value">${data.communityImpact.totalParticipants}</div></div>
        </div>
        <div class="card" style="margin-top:16px;">
          <h3>Community Impact</h3>
          <p><strong>${data.communityImpact.totalParticipants.toLocaleString('en-IN')}</strong> residents have participated in identifying local needs, across <strong>${data.communityImpact.totalNeeds}</strong> needs and <strong>${data.communityImpact.totalVotes}</strong> votes.</p>
        </div>
        <div class="grid cols-2">
          <div class="card"><h3>Top Locality Needs</h3>${data.localityNeeds.map(n => this.needCard(n)).join('') || '<p class="muted">No needs yet.</p>'}</div>
          <div class="card"><h3>Recently Reported</h3>${data.recent.map(n => this.needCard(n)).join('') || '<p class="muted">No needs yet.</p>'}</div>
        </div>
        <div class="card"><h3>My Reports</h3>${data.myReports.map(n => this.needCard(n)).join('') || '<p class="muted">You haven\'t reported any needs yet.</p>'}</div>
        <div class="card"><h3>My Supported Needs</h3>${data.mySupported.map(n => this.needCard(n)).join('') || '<p class="muted">You haven\'t supported any needs yet.</p>'}</div>
      `;
    } catch (e) { el.innerHTML = `<div class="callout danger">${esc(e.message)}</div>`; }
  }
};

App.init();
