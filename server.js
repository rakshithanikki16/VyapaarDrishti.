const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const { load, save } = require('./data/db');
const { newId, jaccardSimilarity, currency, categoryCode, locationCode, seededRandom, round, clamp } = require('./lib/util');
const scoring = require('./lib/scoring');
const { recommendSchemes } = require('./lib/schemes');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function findBusiness(db, id) {
  return db.businesses.find(b => b.id === id);
}
function requireBusiness(req, res, db) {
  const b = findBusiness(db, req.params.id);
  if (!b) { res.status(404).json({ error: 'Business not found' }); return null; }
  return b;
}
function attachRequirements(db, business) {
  business._requirements = db.requirements.find(r => r.business_id === business.id) || null;
  return business;
}
function ok(res, data) { res.json(data); }

// ===========================================================================
// ENTREPRENEUR PORTAL
// ===========================================================================

// --- Registration ---
app.post('/api/register', (req, res) => {
  const db = load();
  const { name, age, gender, phone, email, address, city, state, pincode,
    socialCategory, experience, skills } = req.body;
  if (!name || !phone) return res.status(400).json({ error: 'Name and mobile number are required' });

  const user = {
    id: newId('USR'), name, age, gender, phone, email, address, city, state, pincode,
    socialCategory: socialCategory || 'General',
    experience: experience || {},
    created_at: new Date().toISOString()
  };
  db.users.push(user);
  (skills || []).forEach(s => db.skills.push({ id: newId('SKL'), user_id: user.id, skill_name: s }));
  save(db);
  ok(res, { user });
});

app.get('/api/users/:id', (req, res) => {
  const db = load();
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const skills = db.skills.filter(s => s.user_id === user.id).map(s => s.skill_name);
  ok(res, { ...user, skills });
});

// --- Business creation ---
app.post('/api/business', (req, res) => {
  const db = load();
  const { userId, businessIdea, city, state, locality, pincode, businessCategory,
    customCategory, businessStage } = req.body;
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(400).json({ error: 'Unknown userId — register first' });

  const business = {
    id: newId('BIZ'), user_id: userId, business_id: null, business_name: businessIdea,
    business_category: customCategory ? 'Other' : businessCategory,
    custom_category: customCategory || null,
    effective_category: customCategory || businessCategory,
    city, state, locality: locality || '', pincode,
    business_stage: businessStage || 'new',
    status: 'draft', feasibility_score: null, feasible: null,
    created_at: new Date().toISOString()
  };
  db.businesses.push(business);
  save(db);
  ok(res, { business });
});

app.get('/api/business/:id', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const capital = db.capital.filter(c => c.business_id === b.id).slice(-1)[0] || null;
  const requirements = db.requirements.find(r => r.business_id === b.id) || null;
  const costEstimate = db.costEstimates.filter(c => c.business_id === b.id).slice(-1)[0] || null;
  ok(res, { business: b, capital, requirements, costEstimate });
});

// --- Requirements analysis ---
app.post('/api/business/:id/requirements', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const { equipment, employees, infrastructure } = req.body;
  let r = db.requirements.find(x => x.business_id === b.id);
  if (!r) { r = { id: newId('REQ'), business_id: b.id }; db.requirements.push(r); }
  r.equipment = equipment || [];
  r.employees = employees || 0;
  r.infrastructure = infrastructure || [];
  save(db);
  ok(res, { requirements: r });
});

// --- Cost estimation ---
app.get('/api/business/:id/cost-estimate', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const requirements = db.requirements.find(r => r.business_id === b.id) || { equipment: [] };
  const estimate = scoring.estimateCosts(b.effective_category, requirements);

  const existing = db.costEstimates.find(c => c.business_id === b.id);
  const record = existing || { id: newId('CST'), business_id: b.id };
  record.estimates = estimate;
  record.created_at = record.created_at || new Date().toISOString();
  if (!existing) db.costEstimates.push(record);
  save(db);
  ok(res, { costEstimate: estimate, categoryUsed: b.effective_category in require('./data/costDatabase.json') ? b.effective_category : 'Other (using generic cost band)' });
});

// --- Capital declaration & verification ---
app.post('/api/business/:id/capital', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const { declaredAmount } = req.body;
  const verification = scoring.verifyCapital(Number(declaredAmount), null);
  const record = { id: newId('CAP'), business_id: b.id, declared_amount: Number(declaredAmount),
    verified_amount: null, verification_status: verification.status, note: verification.note,
    proof_document: null, created_at: new Date().toISOString() };
  db.capital.push(record);
  save(db);
  ok(res, { capital: record });
});

app.post('/api/business/:id/capital/upload', upload.single('proof'), (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const declaredAmount = Number(req.body.declaredAmount);
  if (!declaredAmount) return res.status(400).json({ error: 'declaredAmount is required' });

  // MOCK OCR: for the prototype we simulate document processing with a
  // seeded pseudo-random extraction close to the declared value. A real
  // deployment would call an authorized banking/document OCR integration.
  const rnd = seededRandom(`ocr:${b.id}:${req.file ? req.file.originalname : 'none'}:${declaredAmount}`);
  const extractedAmount = req.file ? round(declaredAmount * (0.82 + rnd() * 0.34)) : null;
  const verification = scoring.verifyCapital(declaredAmount, extractedAmount);

  const record = {
    id: newId('CAP'), business_id: b.id, declared_amount: declaredAmount,
    verified_amount: verification.supportedAmount, verification_status: verification.status,
    note: verification.note,
    proof_document: req.file ? { name: req.file.originalname, size: req.file.size, mimetype: req.file.mimetype } : null,
    created_at: new Date().toISOString()
  };
  db.capital.push(record);
  save(db);
  ok(res, { capital: record, disclaimer: 'Document upload does not guarantee authenticity. Real financial verification requires authorized banking integrations.' });
});

// --- Scale recommendation & funding gap ---
app.get('/api/business/:id/scale-recommendation', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const requirements = db.requirements.find(r => r.business_id === b.id) || { equipment: [] };
  const costEstimate = scoring.estimateCosts(b.effective_category, requirements);
  const capital = db.capital.filter(c => c.business_id === b.id).slice(-1)[0];
  const verifiedCapital = capital ? (capital.verified_amount ?? capital.declared_amount) : 0;
  const rec = scoring.recommendScale(costEstimate, verifiedCapital);
  ok(res, { costEstimate, verifiedCapital, ...rec });
});

app.get('/api/business/:id/alternatives', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const user = db.users.find(u => u.id === b.user_id);
  const skills = db.skills.filter(s => s.user_id === b.user_id).map(s => s.skill_name);
  const capital = db.capital.filter(c => c.business_id === b.id).slice(-1)[0];
  const verifiedCapital = capital ? (capital.verified_amount ?? capital.declared_amount) : 0;
  const alternatives = scoring.suggestAlternativeBusinesses(verifiedCapital, skills, b.effective_category);
  ok(res, { verifiedCapital, alternatives });
});

// --- Competitors ---
app.get('/api/business/:id/competitors', (req, res) => {
  const db = load();
  let b = requireBusiness(req, res, db); if (!b) return;
  b = attachRequirements(db, b);
  let comps = db.competitors.filter(c => c.business_id === b.id);
  if (comps.length === 0) {
    const generated = scoring.generateCompetitors({ id: b.id, city: b.city, locality: b.locality, businessCategory: b.effective_category });
    comps = generated.map(g => ({ ...g, business_id: b.id }));
    db.competitors.push(...comps);
    save(db);
  }
  ok(res, { competitors: comps, competitionLevel: scoring.competitionLevel(comps) });
});

// --- Feasibility assessment ---
app.post('/api/business/:id/feasibility', (req, res) => {
  const db = load();
  let b = requireBusiness(req, res, db); if (!b) return;
  b = attachRequirements(db, b);
  const scale = req.body.scale || 'small';

  const requirements = db.requirements.find(r => r.business_id === b.id) || { equipment: [] };
  const costEstimate = scoring.estimateCosts(b.effective_category, requirements);
  const capital = db.capital.filter(c => c.business_id === b.id).slice(-1)[0];
  const verifiedCapital = capital ? (capital.verified_amount ?? capital.declared_amount) : 0;

  let comps = db.competitors.filter(c => c.business_id === b.id);
  if (comps.length === 0) {
    comps = scoring.generateCompetitors({ id: b.id, city: b.city, locality: b.locality, businessCategory: b.effective_category })
      .map(g => ({ ...g, business_id: b.id }));
    db.competitors.push(...comps);
  }

  // community demand matches from the public portal
  const matches = findCommunityMatches(db, b);
  const baseDemand = scoring.baseDemandScore(b.effective_category, b.city, b.locality);
  const demand = scoring.blendCommunityDemand(baseDemand, matches);
  const competition = scoring.competitionScore(comps);
  const infrastructure = scoring.infrastructureScore({ ...b, _requirements: requirements });
  const financial = scoring.financialCapabilityScore(costEstimate, verifiedCapital, scale);
  const risk = scoring.riskScore(competition, demand);

  const result = scoring.computeFeasibility({ demand, competition, infrastructure, financial, risk });

  b.feasibility = {
    scale, demand, competition, infrastructure, financial, risk,
    overall: result.overall, feasible: result.feasible, weights: result.weights,
    communityMatches: matches.length,
    assessed_at: new Date().toISOString()
  };
  b.feasibility_score = result.overall;
  b.feasible = result.feasible;
  save(db);
  ok(res, { feasibility: b.feasibility, reasons: feasibilityReasons(b.feasibility) });
});

function feasibilityReasons(f) {
  const reasons = [];
  if (f.demand < 50) reasons.push('Customer demand in this location appears limited.');
  if (f.competition < 50) reasons.push('High existing competition nearby.');
  if (f.infrastructure < 50) reasons.push('Some required infrastructure may not yet be available.');
  if (f.financial < 50) reasons.push('Verified capital is low relative to the estimated cost for this scale.');
  if (f.risk < 50) reasons.push('Overall risk profile is elevated for this scale.');
  if (reasons.length === 0) reasons.push('All major feasibility factors are within a healthy range.');
  return reasons;
}

// --- Business ID generation ---
app.post('/api/business/:id/generate-id', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  if (!b.feasible) return res.status(400).json({ error: 'Business has not passed the feasibility assessment yet.' });
  if (b.business_id) return ok(res, { business_id: b.business_id, alreadyGenerated: true });

  db.counters.business += 1;
  const seq = String(db.counters.business).padStart(6, '0');
  b.business_id = `VDR-${categoryCode(b.effective_category)}-${locationCode(b.city)}-${seq}`;
  b.status = 'active';
  save(db);
  ok(res, { business_id: b.business_id });
});

// --- Dashboard summary ---
app.get('/api/business/:id/dashboard-summary', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const user = db.users.find(u => u.id === b.user_id);
  const txns = db.financial_transactions.filter(t => t.business_id === b.id);
  const summary = financialSummary(txns);
  ok(res, { business: b, user: user ? { name: user.name } : null, financialSummary: summary,
    transactionCount: txns.length });
});

// ===========================================================================
// FINANCIAL DASHBOARD
// ===========================================================================
const EXPENSE_HINTS = ['rent', 'supplier', 'purchase', 'flour', 'ingredient', 'electricity bill', 'wages', 'salary', 'maintenance', 'raw material', 'utility', 'fuel'];
const SALES_HINTS = ['customer payment', 'sale', 'sold', 'payment received', 'order', 'invoice', 'upi received'];
const WITHDRAWAL_HINTS = ['owner', 'personal', 'withdrawal', 'self transfer', 'drawings'];

function classifyTransaction(description, amount) {
  const d = String(description || '').toLowerCase();
  if (WITHDRAWAL_HINTS.some(h => d.includes(h))) return 'Owner Withdrawal';
  if (SALES_HINTS.some(h => d.includes(h))) return 'Sales';
  if (EXPENSE_HINTS.some(h => d.includes(h))) return 'Business Expense';
  if (amount > 0 && /paid|received|credit/.test(d)) return 'Sales';
  return 'Unknown / Requires Review';
}

app.post('/api/business/:id/transactions', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const { date, description, amount, type } = req.body;
  const classification = type || classifyTransaction(description, Number(amount));
  const txn = {
    id: newId('TXN'), business_id: b.id, date: date || new Date().toISOString().slice(0, 10),
    description, amount: Number(amount), transaction_type: classification,
    verification_status: type ? 'Verified' : (classification === 'Unknown / Requires Review' ? 'Needs Review' : 'Unverified'),
    source: 'manual'
  };
  db.financial_transactions.push(txn);
  save(db);
  ok(res, { transaction: txn });
});

app.post('/api/business/:id/transactions/upload', upload.single('file'), (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  if (!req.file) return res.status(400).json({ error: 'CSV file is required (columns: date,description,amount)' });
  const text = req.file.buffer.toString('utf-8');
  const lines = text.split(/\r?\n/).filter(l => l.trim().length);
  const header = lines[0].toLowerCase();
  const startIdx = header.includes('date') && header.includes('amount') ? 1 : 0;
  const added = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',');
    if (cols.length < 3) continue;
    const [date, description, amountStr] = cols;
    const amount = Number(String(amountStr).replace(/[^\d.-]/g, ''));
    if (!amount && amount !== 0) continue;
    const classification = classifyTransaction(description, amount);
    const txn = { id: newId('TXN'), business_id: b.id, date: date.trim(), description: description.trim(),
      amount, transaction_type: classification,
      verification_status: classification === 'Unknown / Requires Review' ? 'Needs Review' : 'Verified',
      source: 'upload' };
    db.financial_transactions.push(txn);
    added.push(txn);
  }
  save(db);
  ok(res, { imported: added.length, transactions: added });
});

app.patch('/api/business/:id/transactions/:txId', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const txn = db.financial_transactions.find(t => t.id === req.params.txId && t.business_id === b.id);
  if (!txn) return res.status(404).json({ error: 'Transaction not found' });
  if (req.body.transaction_type) { txn.transaction_type = req.body.transaction_type; txn.verification_status = 'Verified'; }
  save(db);
  ok(res, { transaction: txn });
});

app.get('/api/business/:id/transactions', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  let txns = db.financial_transactions.filter(t => t.business_id === b.id);
  txns = filterByRange(txns, req.query.range);
  ok(res, { transactions: txns.sort((a, c) => new Date(c.date) - new Date(a.date)) });
});

function filterByRange(txns, range) {
  if (!range || range === 'all') return txns;
  const now = new Date();
  let cutoff = null;
  if (range === 'month') cutoff = new Date(now.getFullYear(), now.getMonth(), 1);
  else if (range === '3m') cutoff = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  else if (range === '6m') cutoff = new Date(now.getFullYear(), now.getMonth() - 6, 1);
  else if (range === 'year') cutoff = new Date(now.getFullYear(), 0, 1);
  if (!cutoff) return txns;
  return txns.filter(t => new Date(t.date) >= cutoff);
}

function financialSummary(txns) {
  const sum = (type) => txns.filter(t => t.transaction_type === type).reduce((s, t) => s + t.amount, 0);
  const sales = sum('Sales');
  const expenses = sum('Business Expense');
  const withdrawals = sum('Owner Withdrawal');
  const netProfit = sales - expenses;
  const balance = sales - expenses - withdrawals;
  const monthly = {};
  txns.forEach(t => {
    const m = String(t.date).slice(0, 7);
    monthly[m] = monthly[m] || { sales: 0, expenses: 0 };
    if (t.transaction_type === 'Sales') monthly[m].sales += t.amount;
    if (t.transaction_type === 'Business Expense') monthly[m].expenses += t.amount;
  });
  return { totalSales: round(sales), businessExpenses: round(expenses), ownerWithdrawals: round(withdrawals),
    netProfit: round(netProfit), accountBalance: round(balance), monthly };
}

app.get('/api/business/:id/financial-summary', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  let txns = db.financial_transactions.filter(t => t.business_id === b.id);
  txns = filterByRange(txns, req.query.range);
  ok(res, financialSummary(txns));
});

// ===========================================================================
// SWOT / OPPORTUNITIES / SCHEMES / GROWTH
// ===========================================================================

function findCommunityMatches(db, business) {
  const cat = (business.effective_category || '').toLowerCase();
  return db.publicNeeds
    .filter(n => n.city && business.city && n.city.toLowerCase() === business.city.toLowerCase())
    .filter(n => {
      const localityMatch = business.locality && n.locality &&
        n.locality.toLowerCase() === business.locality.toLowerCase();
      const categoryMatch = n.category && cat && (n.category.toLowerCase().includes(cat.split(' ')[0]) || cat.includes(n.category.toLowerCase().split(' ')[0]));
      return localityMatch || categoryMatch;
    })
    .map(n => {
      const votes = db.needVotes.filter(v => v.need_id === n.id && v.vote_type === 'yes').length;
      return { need: n, supportCount: votes, demandScore: n.demand_score || 0 };
    })
    .filter(m => m.supportCount > 0 || m.demandScore > 0)
    .sort((a, b) => b.demandScore - a.demandScore)
    .slice(0, 6);
}

app.get('/api/business/:id/swot', (req, res) => {
  const db = load();
  let b = requireBusiness(req, res, db); if (!b) return;
  b = attachRequirements(db, b);
  const user = db.users.find(u => u.id === b.user_id);
  const skills = db.skills.filter(s => s.user_id === b.user_id).map(s => s.skill_name);
  const requirements = db.requirements.find(r => r.business_id === b.id) || { equipment: [], infrastructure: [] };
  const capital = db.capital.filter(c => c.business_id === b.id).slice(-1)[0];
  let comps = db.competitors.filter(c => c.business_id === b.id);
  if (comps.length === 0) comps = scoring.generateCompetitors({ id: b.id, city: b.city, locality: b.locality, businessCategory: b.effective_category }).map(g => ({ ...g, business_id: b.id }));
  const compLevel = scoring.competitionLevel(comps);
  const matches = findCommunityMatches(db, b);

  const strengths = [];
  if (skills.length) strengths.push(`Relevant skills: ${skills.join(', ')}.`);
  if ((requirements.equipment || []).some(e => e.status === 'Already owned')) strengths.push('Already owns some required equipment, reducing setup cost.');
  if (user && user.experience && user.experience.yearsOfExperience > 1) strengths.push(`${user.experience.yearsOfExperience} years of relevant experience.`);
  if (capital && capital.verification_status === 'Verified') strengths.push('Verified capital gives a credible financial foundation.');
  if (strengths.length === 0) strengths.push('Motivated first-time entrepreneur entering the market.');

  const weaknesses = [];
  if (!capital || (capital.verified_amount ?? capital.declared_amount) < 200000) weaknesses.push('Limited verified capital available.');
  if (!(requirements.equipment || []).length) weaknesses.push('No equipment currently owned — full setup investment required.');
  if (!user || !user.experience || !user.experience.yearsOfExperience) weaknesses.push('Limited prior business experience.');
  if (compLevel === 'High') weaknesses.push('High existing competition in the selected location.');
  if (weaknesses.length === 0) weaknesses.push('No major weaknesses identified from the information provided.');

  const opportunities = [];
  matches.forEach(m => opportunities.push(
    `Strong unmet demand reported by residents: "${m.need.title}" in ${m.need.locality || m.need.city} (${m.supportCount} supporters).`));
  const alternatives = scoring.suggestAlternativeBusinesses(capital ? (capital.verified_amount ?? capital.declared_amount) : 0, skills, b.effective_category);
  if (alternatives.length) opportunities.push(`Possible expansion into related categories such as ${alternatives.slice(0, 2).map(a => a.category).join(' or ')}.`);
  if (compLevel !== 'High') opportunities.push('Relatively open local market with room for a new entrant.');
  if (opportunities.length === 0) opportunities.push('No strong community-reported opportunities identified yet — check back as more local needs are submitted.');

  const threats = [];
  if (compLevel === 'High') threats.push(`High competition — ${comps.length} similar businesses found nearby.`);
  const baseDemand = scoring.baseDemandScore(b.effective_category, b.city, b.locality);
  if (baseDemand < 45) threats.push('Underlying category demand in this location appears below average.');
  threats.push('Rising input/operating costs are a general risk for small businesses.');
  if (threats.length === 0) threats.push('No major threats identified from the information provided.');

  const swotRecord = { id: newId('SWT'), business_id: b.id, strengths, weaknesses, opportunities, threats,
    created_at: new Date().toISOString() };
  const idx = db.swot.findIndex(s => s.business_id === b.id);
  if (idx >= 0) db.swot[idx] = swotRecord; else db.swot.push(swotRecord);
  save(db);
  ok(res, swotRecord);
});

app.get('/api/business/:id/opportunities', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const skills = db.skills.filter(s => s.user_id === b.user_id).map(s => s.skill_name);
  const capital = db.capital.filter(c => c.business_id === b.id).slice(-1)[0];
  const verifiedCapital = capital ? (capital.verified_amount ?? capital.declared_amount) : 0;
  let comps = db.competitors.filter(c => c.business_id === b.id);
  if (comps.length === 0) comps = scoring.generateCompetitors({ id: b.id, city: b.city, locality: b.locality, businessCategory: b.effective_category }).map(g => ({ ...g, business_id: b.id }));

  const alternatives = scoring.suggestAlternativeBusinesses(verifiedCapital, skills, b.effective_category)
    .map(a => ({
      businessName: a.category, estimatedInvestment: a.estimatedCost,
      reason: a.reason, expectedDemand: scoring.demandSignalLabel(scoring.baseDemandScore(a.category, b.city, b.locality)),
      competitionLevel: scoring.competitionLevel(comps), requiredSkills: skills.length ? skills : ['General business skills'],
      fundingOptions: ['PMMY MUDRA (Shishu/Kishor)', 'Local bank micro-loan']
    }));

  const communityMatches = findCommunityMatches(db, b).map(m => ({
    businessName: `Address community need: ${m.need.title}`,
    estimatedInvestment: null,
    reason: `${m.supportCount} residents in ${m.need.locality || m.need.city} reported this need; category "${m.need.category}" relates to your business profile.`,
    expectedDemand: scoring.demandSignalLabel(m.demandScore),
    competitionLevel: scoring.competitionLevel(comps),
    requiredSkills: skills.length ? skills : ['General business skills'],
    communityDemandScore: m.demandScore,
    needId: m.need.id
  }));

  ok(res, { communityOpportunities: communityMatches, alternativeBusinesses: alternatives });
});

app.get('/api/business/:id/community-opportunities', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const matches = findCommunityMatches(db, b);
  const out = matches.map(m => ({
    needId: m.need.id, title: m.need.title, locality: m.need.locality, category: m.need.category,
    supportCount: m.supportCount, demandScore: m.demandScore,
    demandSignal: scoring.demandSignalLabel(m.demandScore),
    whyIdentified: [
      m.supportCount >= 50 ? 'Strong community support' : 'Emerging community support',
      'Existing local demand signal',
      m.need.locality && b.locality && m.need.locality.toLowerCase() === b.locality.toLowerCase() ? 'Location matches your business area' : 'Nearby / related location',
      'Business category is relevant'
    ],
    possibleAction: b.business_stage === 'existing'
      ? `Consider adding this to your existing business or expanding into ${m.need.locality || m.need.city}.`
      : `Consider addressing this need as a new business opportunity.`,
    disclaimer: 'Community demand signal ≠ guaranteed business success. Feasibility, competition, capital and infrastructure must still be evaluated.'
  }));
  ok(res, { opportunities: out });
});

app.get('/api/business/:id/schemes', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const user = db.users.find(u => u.id === b.user_id);
  const costEstimate = scoring.estimateCosts(b.effective_category, db.requirements.find(r => r.business_id === b.id) || { equipment: [] });
  const capital = db.capital.filter(c => c.business_id === b.id).slice(-1)[0];
  const verifiedCapital = capital ? (capital.verified_amount ?? capital.declared_amount) : 0;
  const scale = (b.feasibility && b.feasibility.scale) || 'small';
  const fundingRequired = Math.max(0, costEstimate[scale].additionalRequired - 0); // gap already reflects existing assets
  const txns = db.financial_transactions.filter(t => t.business_id === b.id);
  const verifiedAnnualSales = txns.filter(t => t.transaction_type === 'Sales' && t.verification_status !== 'Unverified').reduce((s, t) => s + t.amount, 0);

  const profile = {
    socialCategory: user ? user.socialCategory : 'General',
    fundingRequired: fundingRequired || 1,
    businessStage: b.business_stage,
    businessCategory: b.effective_category,
    verifiedAnnualSales
  };
  const recs = recommendSchemes(profile);
  ok(res, { profile, recommendations: recs });
});

// --- Growth & Expansion ---
app.post('/api/business/:id/expansion', (req, res) => {
  const db = load();
  const b = requireBusiness(req, res, db); if (!b) return;
  const { expansionType, newLocation, additionalEquipmentValue, moreEmployees, increasedProductionPct, estimatedInvestmentOverride } = req.body;

  const band = scoring.estimateCosts(b.effective_category, { equipment: [] }).medium;
  let expansionCost = estimatedInvestmentOverride
    ? Number(estimatedInvestmentOverride)
    : round(band.estimatedTotal * 0.4
        + (Number(additionalEquipmentValue) || 0)
        + (Number(moreEmployees) || 0) * 15000
        + (band.estimatedTotal * (Number(increasedProductionPct) || 0) / 100 * 0.3));

  const txns = db.financial_transactions.filter(t => t.business_id === b.id);
  const summary = financialSummary(txns);
  const availableFunds = summary.accountBalance;
  const fundingGap = Math.max(0, round(expansionCost - availableFunds));

  const expansion = { id: newId('EXP'), business_id: b.id, expansionType, newLocation,
    expansionCost, availableFunds, fundingGap, created_at: new Date().toISOString() };
  b.latestExpansion = expansion;
  save(db);

  const profile = { socialCategory: (db.users.find(u => u.id === b.user_id) || {}).socialCategory || 'General',
    fundingRequired: fundingGap || 1, businessStage: 'existing', businessCategory: b.effective_category,
    verifiedAnnualSales: summary.totalSales };
  const schemeRecs = recommendSchemes(profile).filter(s => s.eligibility !== 'Not Currently Eligible').slice(0, 4);

  ok(res, { expansion, recommendedSchemes: schemeRecs });
});

app.get('/api/business/:id/health', (req, res) => {
  const db = load();
  let b = requireBusiness(req, res, db); if (!b) return;
  const txns = db.financial_transactions.filter(t => t.business_id === b.id);
  const months = {};
  txns.forEach(t => {
    const m = String(t.date).slice(0, 7);
    months[m] = months[m] || { sales: 0, expenses: 0 };
    if (t.transaction_type === 'Sales') months[m].sales += t.amount;
    if (t.transaction_type === 'Business Expense') months[m].expenses += t.amount;
  });
  const keys = Object.keys(months).sort();
  let salesGrowthPct = 0, expenseControlPct = 70, cashFlowStabilityPct = 65;
  if (keys.length >= 2) {
    const first = months[keys[0]].sales || 1;
    const last = months[keys[keys.length - 1]].sales || 1;
    salesGrowthPct = clamp(round(((last - first) / first) * 100), -50, 50);
    const expenseRatios = keys.map(k => months[k].expenses / (months[k].sales || 1));
    const avgRatio = expenseRatios.reduce((a, c) => a + c, 0) / expenseRatios.length;
    expenseControlPct = clamp(round(100 - avgRatio * 100), 10, 100);
  }
  const summary = financialSummary(txns);
  const profitMarginPct = summary.totalSales ? clamp(round((summary.netProfit / summary.totalSales) * 100), -50, 80) : 0;
  let comps = db.competitors.filter(c => c.business_id === b.id);
  if (comps.length === 0) comps = scoring.generateCompetitors({ id: b.id, city: b.city, locality: b.locality, businessCategory: b.effective_category });
  const competitionScoreVal = scoring.competitionScore(comps);
  const demandScoreVal = scoring.baseDemandScore(b.effective_category, b.city, b.locality);

  const health = scoring.businessHealthScore({ salesGrowthPct, profitMarginPct, expenseControlPct, cashFlowStabilityPct, competitionScoreVal, demandScoreVal });
  ok(res, { healthScore: health, factors: { salesGrowthPct, profitMarginPct, expenseControlPct, cashFlowStabilityPct, competitionScoreVal, demandScoreVal } });
});

// ===========================================================================
// PUBLIC PORTAL
// ===========================================================================

app.post('/api/public/register', (req, res) => {
  const db = load();
  const { name, mobile, email, state, city, locality, pincode, mapLocation } = req.body;
  if (!name || !mobile || !city || !locality) return res.status(400).json({ error: 'Name, mobile, city and locality are required' });
  const user = { id: newId('PUB'), name, mobile, email: email || null, state, city, locality, pincode, mapLocation: mapLocation || null, created_at: new Date().toISOString() };
  db.publicUsers.push(user);
  save(db);
  ok(res, { user });
});

app.get('/api/public/users/:id', (req, res) => {
  const db = load();
  const user = db.publicUsers.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  ok(res, { user });
});

function recomputeDemand(db, need) {
  const votes = db.needVotes.filter(v => v.need_id === need.id && v.vote_type === 'yes').length;
  const duplicates = db.needReports.filter(r => r.need_id === need.id).length;
  need.demand_score = scoring.communityDemandScore(need, votes, duplicates);
  need.support_count = votes;
  if (need.status === 'Open' && votes >= 30) need.status = 'Under Analysis';
  return need;
}

app.post('/api/public/needs/check-duplicate', (req, res) => {
  const db = load();
  const { title, description, category, locality, city } = req.body;
  const text = `${title} ${description}`;
  const candidates = db.publicNeeds.filter(n =>
    n.status !== 'Archived' &&
    ((locality && n.locality && n.locality.toLowerCase() === String(locality).toLowerCase()) ||
     (city && n.city && n.city.toLowerCase() === String(city).toLowerCase())) &&
    (!category || n.category === category)
  );
  // Candidates are already scoped to the same locality/city + category, which is
  // itself a strong duplicate signal, so a modest keyword-overlap threshold is
  // enough to flag likely duplicates (e.g. "no medical shop" vs "need a pharmacy").
  const scored = candidates.map(n => ({ need: n, similarity: jaccardSimilarity(text, `${n.title} ${n.description}`) }))
    .filter(x => x.similarity >= 0.1)
    .sort((a, b) => b.similarity - a.similarity);
  ok(res, { possibleDuplicates: scored.slice(0, 3).map(s => ({ need: s.need, similarity: round(s.similarity, 2) })) });
});

app.post('/api/public/needs', (req, res) => {
  const db = load();
  const { userId, title, description, category, customCategory, needType, state, city, locality,
    pincode, landmark, mapLocation, frequency, travelDistance, photoNote, forceNew } = req.body;
  const user = db.publicUsers.find(u => u.id === userId);
  if (!user) return res.status(400).json({ error: 'Unknown userId — register in the Public Portal first' });
  if (!title || !description) return res.status(400).json({ error: 'Need title and description are required' });

  const need = {
    id: newId('NEED'), user_id: userId, title, description,
    category: customCategory || category, need_type: needType,
    state, city, locality, pincode, landmark: landmark || null, mapLocation: mapLocation || null,
    frequency: frequency || null, travel_distance: travelDistance || null, photo_note: photoNote || null,
    status: 'Open', demand_score: 0, support_count: 0, created_at: new Date().toISOString()
  };
  db.publicNeeds.push(need);
  // reporter automatically counts as first supporter
  db.needVotes.push({ id: newId('VOTE'), need_id: need.id, user_id: userId, vote_type: 'yes', created_at: new Date().toISOString() });
  recomputeDemand(db, need);
  save(db);
  ok(res, { need });
});

app.post('/api/public/needs/:id/support-existing', (req, res) => {
  const db = load();
  const need = db.publicNeeds.find(n => n.id === req.params.id);
  if (!need) return res.status(404).json({ error: 'Need not found' });
  const { userId, description } = req.body;
  if (!db.needVotes.find(v => v.need_id === need.id && v.user_id === userId)) {
    db.needVotes.push({ id: newId('VOTE'), need_id: need.id, user_id: userId, vote_type: 'yes', created_at: new Date().toISOString() });
  }
  db.needReports.push({ id: newId('RPT'), need_id: need.id, user_id: userId, description: description || '', created_at: new Date().toISOString() });
  recomputeDemand(db, need);
  save(db);
  ok(res, { need });
});

app.get('/api/public/needs', (req, res) => {
  const db = load();
  let needs = db.publicNeeds.map(n => ({ ...n }));
  const { locality, category, needType, demand, sort, search, city } = req.query;
  if (locality) needs = needs.filter(n => n.locality && n.locality.toLowerCase().includes(locality.toLowerCase()));
  if (city) needs = needs.filter(n => n.city && n.city.toLowerCase().includes(city.toLowerCase()));
  if (category) needs = needs.filter(n => n.category === category);
  if (needType) needs = needs.filter(n => n.need_type === needType);
  if (search) {
    const s = search.toLowerCase();
    needs = needs.filter(n => n.title.toLowerCase().includes(s) || n.description.toLowerCase().includes(s));
  }
  needs = needs.map(n => ({ ...n, demandSignal: scoring.demandSignalLabel(n.demand_score), priority: scoring.needPriority(n.support_count) }));
  if (demand) needs = needs.filter(n => n.demandSignal === demand);

  if (sort === 'supported') needs.sort((a, b) => b.support_count - a.support_count);
  else if (sort === 'recent') needs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  else needs.sort((a, b) => b.demand_score - a.demand_score);

  ok(res, { needs });
});

app.get('/api/public/needs/:id', (req, res) => {
  const db = load();
  const need = db.publicNeeds.find(n => n.id === req.params.id);
  if (!need) return res.status(404).json({ error: 'Need not found' });
  const insights = db.communityInsights.filter(i => i.need_id === need.id && i.moderation_status !== 'removed');
  const combinedReports = db.needReports.filter(r => r.need_id === need.id).length + 1;
  ok(res, {
    need: { ...need, demandSignal: scoring.demandSignalLabel(need.demand_score), priority: scoring.needPriority(need.support_count) },
    combinedReports, insights
  });
});

app.post('/api/public/needs/:id/vote', (req, res) => {
  const db = load();
  const need = db.publicNeeds.find(n => n.id === req.params.id);
  if (!need) return res.status(404).json({ error: 'Need not found' });
  const { userId, voteType } = req.body;
  if (!db.publicUsers.find(u => u.id === userId)) return res.status(400).json({ error: 'Unknown userId' });
  if (db.needVotes.find(v => v.need_id === need.id && v.user_id === userId)) {
    return res.status(409).json({ error: 'You have already voted on this need.' });
  }
  db.needVotes.push({ id: newId('VOTE'), need_id: need.id, user_id: userId, vote_type: voteType || 'yes', created_at: new Date().toISOString() });
  recomputeDemand(db, need);
  save(db);
  ok(res, { need });
});

app.post('/api/public/needs/:id/insights', (req, res) => {
  const db = load();
  const need = db.publicNeeds.find(n => n.id === req.params.id);
  if (!need) return res.status(404).json({ error: 'Need not found' });
  const { userId, insight } = req.body;
  if (!insight || !insight.trim()) return res.status(400).json({ error: 'Insight text is required' });
  const record = { id: newId('INS'), need_id: need.id, user_id: userId, insight: insight.trim(),
    created_at: new Date().toISOString(), moderation_status: 'approved' };
  db.communityInsights.push(record);
  save(db);
  ok(res, { insight: record });
});

app.get('/api/public/dashboard/:userId', (req, res) => {
  const db = load();
  const user = db.publicUsers.find(u => u.id === req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const myReports = db.publicNeeds.filter(n => n.user_id === user.id);
  const votedIds = db.needVotes.filter(v => v.user_id === user.id).map(v => v.need_id);
  const mySupported = db.publicNeeds.filter(n => votedIds.includes(n.id));
  const localityNeeds = db.publicNeeds.filter(n => n.locality === user.locality).sort((a, b) => b.demand_score - a.demand_score).slice(0, 5);
  const recent = [...db.publicNeeds].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5);
  ok(res, {
    myReports, mySupported, localityNeeds, recent,
    communityImpact: { totalParticipants: db.publicUsers.length, totalNeeds: db.publicNeeds.length, totalVotes: db.needVotes.length }
  });
});

app.get('/api/public/locality/:city/:locality', (req, res) => {
  const db = load();
  const { city, locality } = req.params;
  const needs = db.publicNeeds
    .filter(n => n.city.toLowerCase() === city.toLowerCase() && n.locality.toLowerCase() === locality.toLowerCase())
    .map(n => ({ ...n, demandSignal: scoring.demandSignalLabel(n.demand_score), priority: scoring.needPriority(n.support_count) }))
    .sort((a, b) => b.demand_score - a.demand_score);
  ok(res, { city, locality, topNeeds: needs });
});

// ===========================================================================
// ADMIN / MODERATION
// ===========================================================================
app.get('/api/admin/needs', (req, res) => {
  const db = load();
  const needs = db.publicNeeds.map(n => ({ ...n, demandSignal: scoring.demandSignalLabel(n.demand_score) }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  ok(res, { needs });
});

app.post('/api/admin/needs/:id/status', (req, res) => {
  const db = load();
  const need = db.publicNeeds.find(n => n.id === req.params.id);
  if (!need) return res.status(404).json({ error: 'Need not found' });
  const valid = ['Open', 'Under Analysis', 'Addressed', 'Archived'];
  if (!valid.includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
  need.status = req.body.status;
  save(db);
  ok(res, { need });
});

app.post('/api/admin/needs/:id/merge', (req, res) => {
  const db = load();
  const source = db.publicNeeds.find(n => n.id === req.params.id);
  const target = db.publicNeeds.find(n => n.id === req.body.intoNeedId);
  if (!source || !target) return res.status(404).json({ error: 'Need(s) not found' });
  db.needVotes.filter(v => v.need_id === source.id).forEach(v => {
    if (!db.needVotes.find(x => x.need_id === target.id && x.user_id === v.user_id)) {
      db.needVotes.push({ ...v, id: newId('VOTE'), need_id: target.id });
    }
  });
  db.needReports.push({ id: newId('RPT'), need_id: target.id, user_id: source.user_id, description: `Merged from: ${source.title}`, created_at: new Date().toISOString() });
  source.status = 'Archived';
  recomputeDemand(db, target);
  save(db);
  ok(res, { target, merged: source.id });
});

app.post('/api/admin/insights/:id/moderate', (req, res) => {
  const db = load();
  const insight = db.communityInsights.find(i => i.id === req.params.id);
  if (!insight) return res.status(404).json({ error: 'Insight not found' });
  insight.moderation_status = req.body.status || 'removed';
  save(db);
  ok(res, { insight });
});

// ---------------------------------------------------------------------------
app.get('/api/meta/categories', (req, res) => {
  ok(res, { categories: Object.keys(require('./data/costDatabase.json')) });
});

app.post('/api/admin/reseed', (req, res) => {
  delete require.cache[require.resolve('./data/seed')];
  const seed = require('./data/seed');
  seed();
  ok(res, { reseeded: true });
});

app.listen(PORT, () => {
  console.log(`VyapaarDrishti server running at http://localhost:${PORT}`);
});
