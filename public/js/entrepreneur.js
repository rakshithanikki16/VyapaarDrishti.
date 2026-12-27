const SKILL_OPTIONS = ['Baking', 'Cooking', 'Tailoring', 'Marketing', 'Accounting', 'Computer skills', 'Manufacturing', 'Sales', 'Repair & Electronics', 'Farming'];
const INFRA_OPTIONS = ['Shop', 'Land', 'Building', 'Office', 'Machinery', 'Vehicle', 'Computer', 'Internet', 'Electricity connection', 'Storage'];
const STEP_NAMES = ['Personal', 'Experience', 'Business', 'Requirements', 'Cost', 'Capital', 'Scale', 'Feasibility'];

const Wizard = {
  step: 1,
  skills: [],
  infrastructure: [],
  recommendedScale: 'small',

  init() {
    chipToggleGroup(document.getElementById('skillsChips'), SKILL_OPTIONS, this.skills);
    chipToggleGroup(document.getElementById('infraChips'), INFRA_OPTIONS, this.infrastructure);
    this.loadCategories();
    this.addEquipmentRow();
    document.getElementById('b_category').addEventListener('change', (e) => {
      document.getElementById('customCategoryField').classList.toggle('hidden', e.target.value !== 'Other / New Category');
    });
    this.renderStepLabels();
  },

  async loadCategories() {
    const { categories } = await apiGet('/api/meta/categories');
    const sel = document.getElementById('b_category');
    categories.forEach(c => { const o = document.createElement('option'); o.textContent = c; sel.appendChild(o); });
    const other = document.createElement('option'); other.textContent = 'Other / New Category'; sel.appendChild(other);
  },

  addCustomSkill() {
    const input = document.getElementById('customSkillInput');
    const v = input.value.trim();
    if (!v) return;
    if (!this.skills.includes(v)) this.skills.push(v);
    chipToggleGroup(document.getElementById('skillsChips'), [...new Set([...SKILL_OPTIONS, ...this.skills])], this.skills);
    input.value = '';
  },

  addEquipmentRow(vals) {
    const wrap = document.getElementById('equipmentRows');
    const row = document.createElement('div');
    row.className = 'field-row';
    row.style.gridTemplateColumns = '2fr 1fr 1fr 1.4fr 40px';
    row.style.display = 'grid'; row.style.gap = '8px'; row.style.marginBottom = '8px'; row.style.alignItems = 'center';
    row.innerHTML = `
      <input placeholder="Equipment name (e.g. Oven)" class="eq-name" value="${vals ? esc(vals.name) : ''}">
      <input placeholder="Qty" type="number" min="1" class="eq-qty" value="${vals ? vals.quantity : 1}">
      <input placeholder="Value ₹" type="number" min="0" class="eq-value" value="${vals ? vals.value : ''}">
      <select class="eq-status"><option${!vals || vals.status === 'Already owned' ? ' selected' : ''}>Already owned</option><option${vals && vals.status === 'Need to purchase' ? ' selected' : ''}>Need to purchase</option></select>
      <button type="button" class="btn btn-ghost btn-sm" onclick="this.parentElement.remove()">✕</button>`;
    wrap.appendChild(row);
  },

  renderStepLabels() {
    const el = document.getElementById('stepLabels');
    el.innerHTML = STEP_NAMES.map((n, i) => {
      const num = i + 1;
      const cls = num < this.step ? 'done' : (num === this.step ? 'current' : '');
      return `<span class="${cls}">${num}. ${n}</span>`;
    }).join('');
  },

  goTo(step) {
    this.step = step;
    document.querySelectorAll('.wizard-step').forEach(s => s.classList.add('hidden'));
    document.querySelector(`.wizard-step[data-step="${step}"]`).classList.remove('hidden');
    document.getElementById('progressFill').style.width = Math.round(step / 8 * 100) + '%';
    this.renderStepLabels();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (step === 5) this.loadCostEstimate();
    if (step === 7) this.loadScaleRecommendation();
    if (step === 8) document.getElementById('f_scale').value = this.recommendedScale || 'small';
  },

  submitPersonal() {
    const name = document.getElementById('p_name').value.trim();
    const phone = document.getElementById('p_phone').value.trim();
    if (!name || !phone) return toast('Full name and mobile number are required', 'error');
    this.goTo(2);
  },

  async submitExperience() {
    const payload = {
      name: document.getElementById('p_name').value.trim(),
      age: Number(document.getElementById('p_age').value) || null,
      gender: document.getElementById('p_gender').value,
      phone: document.getElementById('p_phone').value.trim(),
      email: document.getElementById('p_email').value.trim(),
      address: document.getElementById('p_address').value.trim(),
      city: document.getElementById('p_city').value.trim(),
      state: document.getElementById('p_state').value.trim(),
      pincode: document.getElementById('p_pincode').value.trim(),
      socialCategory: document.getElementById('p_socialcat').value,
      experience: {
        previousBusinessExperience: document.getElementById('e_prevbiz').value.trim(),
        workExperience: document.getElementById('e_work').value.trim(),
        certifications: document.getElementById('e_certs').value.trim(),
        yearsOfExperience: Number(document.getElementById('e_years').value) || 0
      },
      skills: this.skills
    };
    try {
      const { user } = await apiPost('/api/register', payload);
      Session.entrepreneurUserId = user.id;
      toast('Registered successfully');
      this.goTo(3);
    } catch (e) { toast(e.message, 'error'); }
  },

  async submitBusiness() {
    const idea = document.getElementById('b_idea').value.trim();
    const category = document.getElementById('b_category').value;
    const customCategory = category === 'Other / New Category' ? document.getElementById('b_customCategory').value.trim() : null;
    const city = document.getElementById('b_city').value.trim();
    const state = document.getElementById('b_state').value.trim();
    if (!idea || !category || !city || !state) return toast('Business idea, category, city and state are required', 'error');
    const payload = {
      userId: Session.entrepreneurUserId, businessIdea: idea,
      businessCategory: category === 'Other / New Category' ? null : category,
      customCategory, city, state,
      locality: document.getElementById('b_locality').value.trim(),
      pincode: document.getElementById('b_pincode').value.trim(),
      businessStage: document.getElementById('b_stage').value
    };
    try {
      const { business } = await apiPost('/api/business', payload);
      Session.businessId = business.id;
      this.goTo(4);
    } catch (e) { toast(e.message, 'error'); }
  },

  async submitRequirements() {
    const equipment = [...document.querySelectorAll('#equipmentRows > div')].map(row => ({
      name: row.querySelector('.eq-name').value.trim(),
      quantity: Number(row.querySelector('.eq-qty').value) || 1,
      value: Number(row.querySelector('.eq-value').value) || 0,
      status: row.querySelector('.eq-status').value
    })).filter(e => e.name);
    const payload = { equipment, employees: Number(document.getElementById('r_employees').value) || 0, infrastructure: this.infrastructure };
    try {
      await apiPost(`/api/business/${Session.businessId}/requirements`, payload);
      this.goTo(5);
    } catch (e) { toast(e.message, 'error'); }
  },

  async loadCostEstimate() {
    const el = document.getElementById('costCards');
    el.innerHTML = '<p class="muted">Calculating…</p>';
    try {
      const { costEstimate } = await apiGet(`/api/business/${Session.businessId}/cost-estimate`);
      el.innerHTML = ['small', 'medium', 'large'].map(scale => {
        const e = costEstimate[scale];
        return `<div class="card" style="margin-bottom:0;">
          <h3 style="text-transform:capitalize;">${scale} Scale</h3>
          <div class="stat" style="box-shadow:none; border:none; padding:0;">
            <div class="value">${fmt(e.estimatedTotal)}</div>
            <div class="muted">Estimated total business cost</div>
          </div>
          <div class="divider"></div>
          <div class="muted">Less: existing resources — <strong>${fmt(e.existingAssetValue)}</strong></div>
          <div style="margin-top:6px; font-weight:700; color:var(--navy);">Required additional investment: ${fmt(e.additionalRequired)}</div>
        </div>`;
      }).join('');
    } catch (e) { toast(e.message, 'error'); }
  },

  async submitCapital() {
    const declared = Number(document.getElementById('c_declared').value);
    if (!declared) return toast('Enter your available capital', 'error');
    const file = document.getElementById('c_file').files[0];
    const resultEl = document.getElementById('capitalResult');
    resultEl.innerHTML = '<p class="muted">Verifying…</p>';
    try {
      let data;
      if (file) {
        const fd = new FormData(); fd.append('proof', file); fd.append('declaredAmount', declared);
        data = await apiUpload(`/api/business/${Session.businessId}/capital/upload`, fd);
      } else {
        data = await apiPost(`/api/business/${Session.businessId}/capital`, { declaredAmount: declared });
      }
      const cap = data.capital;
      const badgeClass = cap.verification_status === 'Verified' ? 'badge-green' : (cap.verification_status === 'Requires Review' ? 'badge-amber' : 'badge-red');
      const dot = cap.verification_status === 'Verified' ? '🟢' : (cap.verification_status === 'Requires Review' ? '🟡' : '🔴');
      resultEl.innerHTML = `
        <div class="grid cols-2">
          <div><div class="muted">Declared Capital</div><div style="font-weight:800; font-size:18px;">${fmt(cap.declared_amount)}</div></div>
          <div><div class="muted">Supported Capital</div><div style="font-weight:800; font-size:18px;">${cap.verified_amount != null ? fmt(cap.verified_amount) : '—'}</div></div>
        </div>
        <div style="margin-top:10px;"><span class="badge ${badgeClass}">${dot} ${cap.verification_status}</span></div>
        <p class="muted" style="margin-top:8px;">${esc(cap.note)}</p>`;
      document.getElementById('capitalContinueBtn').classList.remove('hidden');
    } catch (e) { toast(e.message, 'error'); }
  },

  async loadScaleRecommendation() {
    const cardsEl = document.getElementById('scaleCards');
    const gapEl = document.getElementById('fundingGapArea');
    cardsEl.innerHTML = '<p class="muted">Loading…</p>';
    try {
      const data = await apiGet(`/api/business/${Session.businessId}/scale-recommendation`);
      this.recommendedScale = data.recommended || 'small';
      cardsEl.innerHTML = ['small', 'medium', 'large'].map(scale => {
        const s = data.scales[scale];
        const isRec = data.recommended === scale;
        const badge = s.status === 'green' ? '<span class="badge badge-green">🟢 Affordable</span>' :
          (s.status === 'yellow' ? `<span class="badge badge-amber">🟡 Additional ${fmt(s.shortfall)} required</span>` :
          `<span class="badge badge-red">🔴 Additional ${fmt(s.shortfall)} required</span>`);
        return `<div class="card" style="margin-bottom:0; ${isRec ? 'border:2px solid var(--teal);' : ''}">
          <h3 style="text-transform:capitalize;">${scale} Scale ${isRec ? '⭐' : ''}</h3>
          ${badge}
          <p class="muted" style="margin-top:10px;">${data.costEstimate[scale].estimatedTotal ? 'Estimated cost: ' + fmt(data.costEstimate[scale].estimatedTotal) : ''}</p>
        </div>`;
      }).join('');

      if (data.recommended) {
        gapEl.innerHTML = `<div class="callout success"><strong>Recommended Scale: ${data.recommended.toUpperCase()}</strong> — your verified capital of ${fmt(data.verifiedCapital)} covers this scale.</div>`;
      } else {
        gapEl.innerHTML = `<div class="callout warn">Your current capital is insufficient for any scale at full requirement, but you may continue by arranging additional funding.</div>`;
      }
      const alt = await apiGet(`/api/business/${Session.businessId}/alternatives`);
      if (alt.alternatives.length) {
        gapEl.innerHTML += `<h4 style="margin-top:16px;">Option 2 — Alternative Business Opportunities</h4>
          <p class="muted">Other businesses that fit your available capital (${fmt(alt.verifiedCapital)}):</p>
          <div class="grid cols-3">${alt.alternatives.map(a => `
            <div class="card" style="margin-bottom:0;">
              <strong>${esc(a.category)}</strong>
              <div class="muted">Estimated: ${fmt(a.estimatedCost)}</div>
              <p class="muted" style="margin-top:6px;">${esc(a.reason)}</p>
            </div>`).join('')}</div>`;
      }
      gapEl.innerHTML += `<h4 style="margin-top:16px;">Option 1 — Funding</h4>
        <p class="muted">Suitable loan/funding categories will be shown on the Government Schemes page once your feasibility assessment is complete (e.g. PMMY MUDRA Shishu/Kishor/Tarun, NSFDC/NSTFDC schemes, PMEGP, Stand-Up India).</p>`;
    } catch (e) { toast(e.message, 'error'); }
  },

  async runFeasibility() {
    const scale = document.getElementById('f_scale').value;
    const el = document.getElementById('feasibilityResult');
    el.innerHTML = '<p class="muted">Assessing demand, competition and infrastructure…</p>';
    try {
      const { feasibility, reasons } = await apiPost(`/api/business/${Session.businessId}/feasibility`, { scale });
      const rows = [
        ['Demand', feasibility.demand], ['Competition', feasibility.competition],
        ['Infrastructure', feasibility.infrastructure], ['Financial Capability', feasibility.financial],
        ['Risk (inverse)', feasibility.risk]
      ];
      el.innerHTML = `
        ${rows.map(([label, val]) => `
          <div class="score-row">
            <div class="score-label">${label}</div>
            <div class="score-bar-track"><div class="score-bar-fill" style="width:${val}%; background:${scoreColor(val)};"></div></div>
            <div class="score-value">${val}</div>
          </div>`).join('')}
        <div class="divider"></div>
        <div class="flex-between">
          <div><strong style="font-size:20px;">Feasibility Score: ${feasibility.overall}/100</strong></div>
          <span class="badge ${feasibility.feasible ? 'badge-green' : 'badge-red'}" style="font-size:14px;">${feasibility.feasible ? '🟢 BUSINESS FEASIBLE' : '🔴 BUSINESS NOT FEASIBLE'}</span>
        </div>
        <ul style="margin-top:12px;">${reasons.map(r => `<li class="muted">${esc(r)}</li>`).join('')}</ul>
        ${feasibility.feasible
          ? `<button class="btn btn-gold" style="margin-top:12px;" onclick="Wizard.generateId()">Generate Business ID 🎉</button>`
          : `<div style="display:flex; gap:10px; margin-top:12px; flex-wrap:wrap;">
               <button class="btn btn-outline" onclick="Wizard.goTo(4)">Adjust Requirements &amp; Retry</button>
               <button class="btn btn-outline" onclick="Wizard.goTo(7)">Explore Alternative Businesses</button>
             </div>`}
      `;
    } catch (e) { toast(e.message, 'error'); }
  },

  async generateId() {
    try {
      const { business_id } = await apiPost(`/api/business/${Session.businessId}/generate-id`, {});
      document.getElementById('feasibilityResult').innerHTML += `
        <div class="callout success" style="margin-top:16px; text-align:center;">
          <h3>🎉 Your business has successfully passed the feasibility assessment.</h3>
          <p style="font-size:20px; font-weight:800; font-family:monospace; color:var(--navy);">Business ID: ${business_id}</p>
          <button class="btn btn-navy" onclick="Dashboard.show()">Go to Main Dashboard →</button>
        </div>`;
    } catch (e) { toast(e.message, 'error'); }
  }
};

// ===========================================================================
// DASHBOARD
// ===========================================================================
const Dashboard = {
  business: null,
  currentView: 'overview',

  async show() {
    document.getElementById('onboarding').classList.add('hidden');
    document.getElementById('dashboardShell').classList.remove('hidden');
    document.querySelectorAll('.sidebar .nav-item').forEach(item => {
      item.onclick = () => this.setView(item.dataset.view);
    });
    await this.setView('overview');
  },

  async setView(view) {
    this.currentView = view;
    document.querySelectorAll('.sidebar .nav-item').forEach(i => i.classList.toggle('active', i.dataset.view === view));
    const panel = document.getElementById('mainPanel');
    panel.innerHTML = '<p class="muted">Loading…</p>';
    try {
      if (view === 'overview') await this.renderOverview(panel);
      else if (view === 'financial') await this.renderFinancial(panel);
      else if (view === 'competitors') await this.renderCompetitors(panel);
      else if (view === 'swot') await this.renderSwot(panel);
      else if (view === 'opportunities') await this.renderOpportunities(panel);
      else if (view === 'schemes') await this.renderSchemes(panel);
      else if (view === 'growth') await this.renderGrowth(panel);
      else if (view === 'profile') await this.renderProfile(panel);
    } catch (e) { panel.innerHTML = `<div class="callout danger">${esc(e.message)}</div>`; }
  },

  header(title, biz) {
    return `<div class="page-header"><h2>${title}</h2>${biz && biz.business_id ? `<span class="biz-id">${biz.business_id}</span>` : ''}</div>`;
  },

  async renderOverview(panel) {
    const { business, user, financialSummary } = await apiGet(`/api/business/${Session.businessId}/dashboard-summary`);
    this.business = business;
    const f = business.feasibility;
    panel.innerHTML = `
      ${this.header('Overview', business)}
      <p class="muted">Welcome, <strong>${esc(user ? user.name : '')}</strong> — ${esc(business.business_name)} (${esc(business.effective_category)}, ${esc(business.locality || business.city)})</p>
      <div class="grid cols-4" style="margin-top:16px;">
        <div class="stat pos"><div class="label">Total Sales</div><div class="value">${fmt(financialSummary.totalSales)}</div></div>
        <div class="stat"><div class="label">Business Expenses</div><div class="value">${fmt(financialSummary.businessExpenses)}</div></div>
        <div class="stat pos"><div class="label">Net Profit</div><div class="value">${fmt(financialSummary.netProfit)}</div></div>
        <div class="stat"><div class="label">Account Balance</div><div class="value">${fmt(financialSummary.accountBalance)}</div></div>
      </div>
      ${f ? `<div class="card" style="margin-top:18px;">
        <h3>Feasibility Snapshot (Scale: ${f.scale})</h3>
        <div class="flex-between"><strong style="font-size:22px;">${f.overall}/100</strong><span class="badge ${f.feasible ? 'badge-green' : 'badge-red'}">${f.feasible ? '🟢 Feasible' : '🔴 Not Feasible'}</span></div>
      </div>` : ''}
      <div class="card">
        <h3>Quick Links</h3>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" onclick="Dashboard.setView('financial')">Add a transaction</button>
          <button class="btn btn-outline btn-sm" onclick="Dashboard.setView('opportunities')">See opportunities</button>
          <button class="btn btn-outline btn-sm" onclick="Dashboard.setView('schemes')">Check schemes</button>
        </div>
      </div>`;
  },

  async renderFinancial(panel) {
    const [summary, txData] = await Promise.all([
      apiGet(`/api/business/${Session.businessId}/financial-summary`),
      apiGet(`/api/business/${Session.businessId}/transactions`)
    ]);
    panel.innerHTML = `
      ${this.header('Financial Dashboard', this.business)}
      <div class="grid cols-4">
        <div class="stat pos"><div class="label">Total Sales</div><div class="value">${fmt(summary.totalSales)}</div></div>
        <div class="stat"><div class="label">Business Expenses</div><div class="value">${fmt(summary.businessExpenses)}</div></div>
        <div class="stat"><div class="label">Owner Withdrawals</div><div class="value">${fmt(summary.ownerWithdrawals)}</div></div>
        <div class="stat pos"><div class="label">Net Profit</div><div class="value">${fmt(summary.netProfit)}</div></div>
      </div>
      <div class="card" style="margin-top:16px;"><div class="stat" style="box-shadow:none;"><div class="label">Cash / Account Balance</div><div class="value">${fmt(summary.accountBalance)}</div></div>
        <p class="muted" style="margin-top:8px;">Sales ≠ Bank Balance ≠ Profit — these are tracked separately.</p></div>
      <div class="card"><h3>Monthly Sales vs Expenses</h3><canvas id="finChart" height="90"></canvas></div>
      <div class="grid cols-2">
        <div class="card">
          <h3>Add Transaction</h3>
          <div class="field"><label>Date</label><input id="tx_date" type="date"></div>
          <div class="field"><label>Description</label><input id="tx_desc" placeholder="e.g. Customer payment"></div>
          <div class="field"><label>Amount (₹)</label><input id="tx_amount" type="number"></div>
          <button class="btn btn-primary btn-block" onclick="Dashboard.addTransaction()">Add &amp; Auto-classify</button>
        </div>
        <div class="card">
          <h3>Upload Transactions (CSV)</h3>
          <p class="muted">Columns: date, description, amount</p>
          <input id="tx_csv" type="file" accept=".csv">
          <button class="btn btn-outline btn-block" style="margin-top:10px;" onclick="Dashboard.uploadCsv()">Import CSV</button>
        </div>
      </div>
      <div class="card">
        <h3>Transactions <span class="muted" style="text-transform:none;">(review "Needs Review" items and correct classification if needed)</span></h3>
        <div style="max-height:420px; overflow:auto;">
        <table><thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Type</th><th>Status</th><th></th></tr></thead>
        <tbody id="txTableBody"></tbody></table>
        </div>
      </div>`;
    this.renderTxTable(txData.transactions);
    this.renderFinChart(summary.monthly);
  },

  renderTxTable(transactions) {
    const body = document.getElementById('txTableBody');
    const typeOptions = ['Sales', 'Business Expense', 'Owner Withdrawal', 'Other Income', 'Unknown / Requires Review'];
    body.innerHTML = transactions.map(t => `
      <tr>
        <td>${esc(t.date)}</td>
        <td>${esc(t.description)}</td>
        <td>${fmt(t.amount)}</td>
        <td><select onchange="Dashboard.reclassify('${t.id}', this.value)">${typeOptions.map(o => `<option ${o === t.transaction_type ? 'selected' : ''}>${o}</option>`).join('')}</select></td>
        <td><span class="badge ${t.verification_status === 'Verified' ? 'badge-green' : (t.verification_status === 'Needs Review' ? 'badge-amber' : 'badge-gray')}">${t.verification_status}</span></td>
        <td></td>
      </tr>`).join('') || '<tr><td colspan="6" class="muted">No transactions yet.</td></tr>';
  },

  renderFinChart(monthly) {
    const keys = Object.keys(monthly).sort();
    const ctx = document.getElementById('finChart');
    if (!ctx || !window.Chart) return;
    new Chart(ctx, {
      type: 'bar',
      data: {
        labels: keys,
        datasets: [
          { label: 'Sales', data: keys.map(k => monthly[k].sales), backgroundColor: '#14b8a6' },
          { label: 'Expenses', data: keys.map(k => monthly[k].expenses), backgroundColor: '#dc2626' }
        ]
      },
      options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
    });
  },

  async addTransaction() {
    const date = document.getElementById('tx_date').value;
    const description = document.getElementById('tx_desc').value.trim();
    const amount = Number(document.getElementById('tx_amount').value);
    if (!description || !amount) return toast('Description and amount are required', 'error');
    try {
      await apiPost(`/api/business/${Session.businessId}/transactions`, { date, description, amount });
      toast('Transaction added & classified');
      this.setView('financial');
    } catch (e) { toast(e.message, 'error'); }
  },

  async uploadCsv() {
    const file = document.getElementById('tx_csv').files[0];
    if (!file) return toast('Choose a CSV file first', 'error');
    const fd = new FormData(); fd.append('file', file);
    try {
      const { imported } = await apiUpload(`/api/business/${Session.businessId}/transactions/upload`, fd);
      toast(`${imported} transactions imported`);
      this.setView('financial');
    } catch (e) { toast(e.message, 'error'); }
  },

  async reclassify(txId, type) {
    try {
      await apiPatch(`/api/business/${Session.businessId}/transactions/${txId}`, { transaction_type: type });
      toast('Classification updated');
    } catch (e) { toast(e.message, 'error'); }
  },

  async renderCompetitors(panel) {
    const { competitors, competitionLevel } = await apiGet(`/api/business/${Session.businessId}/competitors`);
    panel.innerHTML = `
      ${this.header('Competitor Mapping', this.business)}
      <div class="callout info">Showing similar businesses within approximately 5–10 km of your business location. <strong>Nearby Competition: ${competitionLevel}</strong></div>
      <div class="card"><div id="compMap" style="height:340px; border-radius:8px;"></div></div>
      <div class="card">
        <h3>Nearby Businesses</h3>
        <table><thead><tr><th>Name</th><th>Category</th><th>Distance</th><th>Rating</th></tr></thead>
        <tbody>${competitors.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.category)}</td><td>${c.distanceKm} km</td><td>${c.rating} ★</td></tr>`).join('')}</tbody></table>
      </div>`;
    this.renderCompetitorMap(competitors);
  },

  renderCompetitorMap(competitors) {
    if (!window.L) return;
    const el = document.getElementById('compMap');
    const center = [17.4948 + (Math.random() - 0.5) * 0.001, 78.3996 + (Math.random() - 0.5) * 0.001];
    const map = L.map(el).setView(center, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    L.marker(center).addTo(map).bindPopup('Your business location').openPopup();
    competitors.forEach((c, i) => {
      const angle = (i / competitors.length) * 2 * Math.PI;
      const lat = center[0] + Math.cos(angle) * c.distanceKm * 0.009;
      const lng = center[1] + Math.sin(angle) * c.distanceKm * 0.009;
      L.circleMarker([lat, lng], { radius: 7, color: '#dc2626', fillColor: '#dc2626', fillOpacity: 0.7 })
        .addTo(map).bindPopup(`<strong>${esc(c.name)}</strong><br>${c.distanceKm} km away · ${c.rating}★`);
    });
  },

  async renderSwot(panel) {
    const swot = await apiGet(`/api/business/${Session.businessId}/swot`);
    const quad = (title, items, cls) => `
      <div class="card" style="margin-bottom:0; border-top:4px solid ${cls};">
        <h3>${title}</h3>
        <ul>${items.map(i => `<li style="margin-bottom:6px;">${esc(i)}</li>`).join('')}</ul>
      </div>`;
    panel.innerHTML = `
      ${this.header('SWOT Analysis', this.business)}
      <div class="grid cols-2">
        ${quad('Strengths', swot.strengths, 'var(--green)')}
        ${quad('Weaknesses', swot.weaknesses, 'var(--red)')}
        ${quad('Opportunities', swot.opportunities, 'var(--teal)')}
        ${quad('Threats', swot.threats, 'var(--amber)')}
      </div>`;
  },

  async renderOpportunities(panel) {
    const { communityOpportunities, alternativeBusinesses } = await apiGet(`/api/business/${Session.businessId}/opportunities`);
    panel.innerHTML = `
      ${this.header('Business Opportunities', this.business)}
      <h3>Community Opportunities</h3>
      ${communityOpportunities.length ? communityOpportunities.map(o => `
        <div class="opportunity-banner">
          <h4>Community Opportunity Detected</h4>
          <p>${esc(o.reason)}</p>
          <div class="need-meta"><span>Expected demand: <strong>${o.expectedDemand}</strong></span><span>Competition: <strong>${o.competitionLevel}</strong></span></div>
        </div>`).join('') : '<p class="muted">No strong community-reported opportunities identified yet for this business/location.</p>'}
      <h3 style="margin-top:20px;">Alternative / Additional Business Ideas</h3>
      <div class="grid cols-3">
        ${alternativeBusinesses.map(a => `
          <div class="card" style="margin-bottom:0;">
            <h4>${esc(a.businessName)}</h4>
            <div class="muted">Estimated investment: ${fmt(a.estimatedInvestment)}</div>
            <p style="margin-top:8px;"><strong>Why suitable:</strong></p>
            <p class="muted">${esc(a.reason)}</p>
            <div class="need-meta"><span>Demand: ${a.expectedDemand}</span><span>Competition: ${a.competitionLevel}</span></div>
            <div style="margin-top:6px;">${a.fundingOptions.map(f => `<span class="tag">${esc(f)}</span>`).join('')}</div>
          </div>`).join('') || '<p class="muted">No budget-fit alternatives found.</p>'}
      </div>`;
  },

  async renderSchemes(panel) {
    const { recommendations } = await apiGet(`/api/business/${Session.businessId}/schemes`);
    const group = (label, items, cls) => items.length ? `
      <h3 style="margin-top:18px;">${label}</h3>
      ${items.map(s => `
        <div class="card" style="margin-bottom:10px;">
          <div class="flex-between"><strong>${esc(s.name)}</strong><span class="badge ${cls}">${s.eligibility}</span></div>
          <p class="muted" style="margin-top:6px;">${esc(s.reason)}</p>
          <div class="need-meta"><span>Type: ${esc(s.fundingType)}</span><span>Max: ${fmt(s.maxAmount)}</span></div>
          <p class="muted" style="font-size:12px; margin-top:6px;">${esc(s.disclaimer)}</p>
          ${s.officialLink ? `<a href="${s.officialLink}" target="_blank" rel="noopener">Official scheme link →</a>` : ''}
        </div>`).join('')}` : '';
    panel.innerHTML = `
      ${this.header('Government Schemes', this.business)}
      ${group('🟢 Highly Suitable', recommendations.filter(r => r.eligibility === 'Highly Suitable'), 'badge-green')}
      ${group('🟡 Potentially Suitable', recommendations.filter(r => r.eligibility === 'Potentially Suitable'), 'badge-amber')}
      ${group('🔴 Not Currently Eligible', recommendations.filter(r => r.eligibility === 'Not Currently Eligible'), 'badge-red')}`;
  },

  async renderGrowth(panel) {
    const health = await apiGet(`/api/business/${Session.businessId}/health`);
    panel.innerHTML = `
      ${this.header('Business Growth & Expansion', this.business)}
      <div class="card">
        <h3>Business Health Score</h3>
        <div style="font-size:32px; font-weight:800; color:${scoreColor(health.healthScore)};">${health.healthScore}/100</div>
        <div class="score-row" style="margin-top:12px;"><div class="score-label">Sales growth</div><div class="score-bar-track"><div class="score-bar-fill" style="width:${Math.abs(health.factors.salesGrowthPct)}%; background:${scoreColor(50 + health.factors.salesGrowthPct)}"></div></div><div class="score-value">${health.factors.salesGrowthPct}%</div></div>
        <div class="score-row"><div class="score-label">Profit margin</div><div class="score-bar-track"><div class="score-bar-fill" style="width:${Math.min(100, Math.abs(health.factors.profitMarginPct))}%; background:${scoreColor(health.factors.profitMarginPct)}"></div></div><div class="score-value">${health.factors.profitMarginPct}%</div></div>
        <div class="score-row"><div class="score-label">Expense control</div><div class="score-bar-track"><div class="score-bar-fill" style="width:${health.factors.expenseControlPct}%; background:${scoreColor(health.factors.expenseControlPct)}"></div></div><div class="score-value">${health.factors.expenseControlPct}</div></div>
      </div>
      <div class="card">
        <h3>I want to expand my business</h3>
        <div class="field"><label>Expansion type</label>
          <select id="exp_type"><option>New branch / location</option><option>Additional equipment</option><option>More employees</option><option>Increased production</option><option>New product/service line</option></select>
        </div>
        <div class="field"><label>New location (if applicable)</label><input id="exp_location" placeholder="e.g. Madhapur"></div>
        <div class="field-row">
          <div class="field"><label>Additional equipment value (₹)</label><input id="exp_equipment" type="number" value="0"></div>
          <div class="field"><label>More employees</label><input id="exp_employees" type="number" value="0"></div>
        </div>
        <div class="field"><label>Increased production (%)</label><input id="exp_production" type="number" value="0"></div>
        <button class="btn btn-primary" onclick="Dashboard.calcExpansion()">Calculate Expansion Cost</button>
        <div id="expansionResult" style="margin-top:14px;"></div>
      </div>`;
  },

  async calcExpansion() {
    const payload = {
      expansionType: document.getElementById('exp_type').value,
      newLocation: document.getElementById('exp_location').value.trim(),
      additionalEquipmentValue: Number(document.getElementById('exp_equipment').value) || 0,
      moreEmployees: Number(document.getElementById('exp_employees').value) || 0,
      increasedProductionPct: Number(document.getElementById('exp_production').value) || 0
    };
    try {
      const { expansion, recommendedSchemes } = await apiPost(`/api/business/${Session.businessId}/expansion`, payload);
      document.getElementById('expansionResult').innerHTML = `
        <div class="grid cols-3">
          <div class="stat"><div class="label">Expansion Cost</div><div class="value">${fmt(expansion.expansionCost)}</div></div>
          <div class="stat"><div class="label">Available Business Funds</div><div class="value">${fmt(expansion.availableFunds)}</div></div>
          <div class="stat ${expansion.fundingGap > 0 ? 'neg' : 'pos'}"><div class="label">Funding Gap</div><div class="value">${fmt(expansion.fundingGap)}</div></div>
        </div>
        ${recommendedSchemes.length ? `<h4 style="margin-top:14px;">Suggested funding for this expansion</h4>
          ${recommendedSchemes.map(s => `<div class="tag" style="margin-bottom:6px;">${esc(s.name)} (${s.eligibility})</div>`).join('<br>')}` : ''}`;
    } catch (e) { toast(e.message, 'error'); }
  },

  async renderProfile(panel) {
    const { user } = await apiGet(`/api/users/${Session.entrepreneurUserId}`);
    const b = this.business || {};
    panel.innerHTML = `
      ${this.header('Profile', b)}
      <div class="card">
        <h3>Personal</h3>
        <p><strong>${esc(user.name)}</strong></p>
        <p class="muted">${esc(user.phone)} ${user.email ? '· ' + esc(user.email) : ''}</p>
        <p class="muted">${esc(user.address || '')}, ${esc(user.city)}, ${esc(user.state)} ${esc(user.pincode || '')}</p>
        <p class="muted">Social category: ${esc(user.socialCategory)}</p>
        <p class="muted">Skills: ${user.skills.map(s => `<span class="tag">${esc(s)}</span>`).join('') || '—'}</p>
      </div>
      <div class="card">
        <h3>Business</h3>
        <p><strong>${esc(b.business_name)}</strong> — ${esc(b.effective_category)}</p>
        <p class="muted">${esc(b.locality || '')}, ${esc(b.city)}, ${esc(b.state)}</p>
        <p class="muted">Business ID: <span class="biz-id">${esc(b.business_id || 'Not yet generated')}</span></p>
      </div>`;
  }
};

// ===========================================================================
// BOOT
// ===========================================================================
(async function boot() {
  if (location.hash === '#demo') {
    Session.entrepreneurUserId = 'USR-demo0001';
    Session.businessId = 'BIZ-demo0001';
  }
  if (Session.businessId) {
    try {
      const { business } = await apiGet(`/api/business/${Session.businessId}`);
      if (business.business_id) { Dashboard.business = business; return Dashboard.show(); }
    } catch (e) { Session.clearEntrepreneur(); }
  }
  Wizard.init();
})();

document.getElementById('resetDemoBtn').addEventListener('click', async () => {
  try {
    await apiPost('/api/admin/reseed', {});
    Session.clearEntrepreneur();
    location.hash = '#demo';
    location.reload();
  } catch (e) { toast(e.message, 'error'); }
});
