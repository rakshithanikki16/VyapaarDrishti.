const { load, save, EMPTY } = require('./db');
const { newId } = require('../lib/util');
const scoring = require('../lib/scoring');

function seed() {
  const db = JSON.parse(JSON.stringify(EMPTY));

  // ---- Synthetic demo entrepreneur (placeholder contact details) ----
  const user = {
    id: 'USR-demo0001', name: 'Demo Entrepreneur', age: 34, gender: 'Female',
    phone: '0000000000', email: 'demo.entrepreneur@example.com',
    address: 'Sample address, KPHB Phase 6', city: 'Hyderabad', state: 'Telangana', pincode: '500072',
    socialCategory: 'General',
    experience: { previousBusinessExperience: 'Ran a home bakery for 2 years', workExperience: '3 years in a hotel kitchen', certifications: 'Basic Food Safety (FoSTaC)', yearsOfExperience: 3 },
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 60).toISOString()
  };
  db.users.push(user);
  ['Baking', 'Cooking', 'Marketing'].forEach(s => db.skills.push({ id: newId('SKL'), user_id: user.id, skill_name: s }));

  const business = {
    id: 'BIZ-demo0001', user_id: user.id, business_id: 'VDR-BKR-HYD-000124',
    business_name: 'Sunrise Bakery', business_category: 'Food & Bakery', custom_category: null,
    effective_category: 'Food & Bakery', city: 'Hyderabad', state: 'Telangana', locality: 'KPHB Phase 6',
    pincode: '500072', business_stage: 'existing', status: 'active',
    feasibility_score: 77, feasible: true,
    feasibility: { scale: 'small', demand: 82, competition: 68, infrastructure: 80, financial: 74, risk: 74,
      overall: 77, feasible: true, weights: { demand: 0.3, competition: 0.2, infrastructure: 0.2, financial: 0.2, risk: 0.1 },
      communityMatches: 0, assessed_at: new Date().toISOString() },
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 55).toISOString()
  };
  db.businesses.push(business);
  db.counters.business = 124;

  db.requirements.push({ id: newId('REQ'), business_id: business.id,
    equipment: [
      { name: 'Oven', quantity: 1, value: 60000, status: 'Already owned' },
      { name: 'Refrigerator', quantity: 1, value: 25000, status: 'Already owned' },
      { name: 'Mixer', quantity: 1, value: 15000, status: 'Already owned' }
    ],
    employees: 2,
    infrastructure: ['Shop', 'Electricity connection', 'Internet', 'Storage']
  });

  db.costEstimates.push({ id: newId('CST'), business_id: business.id,
    estimates: scoring.estimateCosts('Food & Bakery', db.requirements[0]), created_at: new Date().toISOString() });

  db.capital.push({ id: newId('CAP'), business_id: business.id, declared_amount: 400000, verified_amount: 420000,
    verification_status: 'Verified', note: 'The uploaded bank statement supports the declared capital amount.',
    proof_document: { name: 'bank_statement_demo.pdf', size: 128000, mimetype: 'application/pdf' },
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 50).toISOString() });

  // ---- Demo financial transactions (last ~4 months) ----
  const months = ['2026-06', '2026-07', '2026-08', '2026-09'];
  const salesByMonth = [110000, 125000, 145000, 160000];
  const expenseByMonth = [70000, 75000, 85000, 90000];
  months.forEach((m, i) => {
    for (let d = 1; d <= 3; d++) {
      db.financial_transactions.push({ id: newId('TXN'), business_id: business.id, date: `${m}-0${d}`,
        description: 'Customer payment', amount: Math.round(salesByMonth[i] / 3), transaction_type: 'Sales',
        verification_status: 'Verified', source: 'seed' });
    }
    db.financial_transactions.push({ id: newId('TXN'), business_id: business.id, date: `${m}-05`,
      description: 'Flour & ingredient supplier', amount: Math.round(expenseByMonth[i] * 0.5), transaction_type: 'Business Expense',
      verification_status: 'Verified', source: 'seed' });
    db.financial_transactions.push({ id: newId('TXN'), business_id: business.id, date: `${m}-10`,
      description: 'Shop rent', amount: Math.round(expenseByMonth[i] * 0.35), transaction_type: 'Business Expense',
      verification_status: 'Verified', source: 'seed' });
    db.financial_transactions.push({ id: newId('TXN'), business_id: business.id, date: `${m}-15`,
      description: 'Electricity bill', amount: Math.round(expenseByMonth[i] * 0.15), transaction_type: 'Business Expense',
      verification_status: 'Verified', source: 'seed' });
    db.financial_transactions.push({ id: newId('TXN'), business_id: business.id, date: `${m}-20`,
      description: 'Transfer to owner personal account', amount: 10000, transaction_type: 'Owner Withdrawal',
      verification_status: 'Verified', source: 'seed' });
  });

  // ---- Demo competitors ----
  const competitors = scoring.generateCompetitors({ id: business.id, city: business.city, locality: business.locality, businessCategory: business.effective_category });
  db.competitors.push(...competitors.map(c => ({ ...c, business_id: business.id })));

  // ---- Public portal demo users ----
  const pubUsers = [];
  for (let i = 1; i <= 6; i++) {
    const u = { id: `PUB-demo000${i}`, name: `Resident ${i}`, mobile: String(i).padStart(10, '0'), email: null,
      state: 'Telangana', city: 'Hyderabad', locality: 'KPHB Phase 6', pincode: '500072', mapLocation: null,
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * (40 - i)).toISOString() };
    pubUsers.push(u);
    db.publicUsers.push(u);
  }
  // pad community participant count for the dashboard "impact" stat
  for (let i = 7; i <= 40; i++) {
    db.publicUsers.push({ id: `PUB-demoauto${i}`, name: `Resident ${i}`, mobile: String(i).padStart(10, '0'),
      email: null, state: 'Telangana', city: 'Hyderabad', locality: i % 2 === 0 ? 'KPHB Phase 6' : 'Madhapur',
      pincode: '500072', created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 30).toISOString() });
  }

  // ---- Demo public needs ----
  const needsSeed = [
    { title: 'No affordable pharmacy nearby', description: 'Residents have to travel about 3-4 km to buy medicines at a reasonable price.',
      category: 'Healthcare', need_type: 'Missing Business', locality: 'KPHB Phase 6', frequency: 'Weekly', travel_distance: '3-4 km', votes: 28 },
    { title: 'No affordable fresh vegetable shop in our locality', description: 'Residents have to travel approximately 4-5 km to purchase fresh vegetables at reasonable prices.',
      category: 'Food & Grocery', need_type: 'Missing Business', locality: 'KPHB Phase 6', frequency: 'Daily', travel_distance: '4-5 km', votes: 6 },
    { title: 'No affordable home appliance repair service', description: 'There is no reliable, affordable repair service for appliances like washing machines and refrigerators nearby.',
      category: 'Repair & Maintenance', need_type: 'Missing Service', locality: 'KPHB Phase 6', frequency: 'Monthly', travel_distance: '5-6 km', votes: 5 },
    { title: "No children's play area", description: 'There is no safe play area for children in this part of the locality.',
      category: 'Entertainment', need_type: 'Missing Facility', locality: 'KPHB Phase 6', frequency: 'Occasionally', travel_distance: '2 km', votes: 3 },
    { title: 'No affordable cake delivery service', description: 'Residents want affordable, on-time home delivery for birthday and custom cakes in this locality.',
      category: 'Food & Grocery', need_type: 'Missing Service', locality: 'KPHB Phase 6', frequency: 'Occasionally', travel_distance: '3 km', votes: 4 },
    { title: 'Poor road connectivity to main market', description: 'The internal roads connecting to the main market are poorly maintained.',
      category: 'Infrastructure', need_type: 'Infrastructure Problem', locality: 'Madhapur', frequency: 'Daily', travel_distance: '2 km', votes: 12 }
  ];

  needsSeed.forEach((n, idx) => {
    const need = { id: `NEED-demo000${idx + 1}`, user_id: pubUsers[idx % pubUsers.length].id, title: n.title,
      description: n.description, category: n.category, need_type: n.need_type,
      state: 'Telangana', city: 'Hyderabad', locality: n.locality, pincode: '500072', landmark: null, mapLocation: null,
      frequency: n.frequency, travel_distance: n.travel_distance, photo_note: null,
      status: 'Open', demand_score: 0, support_count: 0,
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * (21 - idx * 2)).toISOString() };
    db.publicNeeds.push(need);

    // register the requested vote count from distinct auto-generated residents
    const voters = db.publicUsers.slice(0, Math.min(n.votes, db.publicUsers.length));
    voters.forEach(v => {
      if (!db.needVotes.find(x => x.need_id === need.id && x.user_id === v.id)) {
        db.needVotes.push({ id: newId('VOTE'), need_id: need.id, user_id: v.id, vote_type: 'yes',
          created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * Math.random() * 15).toISOString() });
      }
    });
    const votes = db.needVotes.filter(v => v.need_id === need.id && v.vote_type === 'yes').length;
    need.demand_score = scoring.communityDemandScore(need, votes, 0);
    need.support_count = votes;
    if (votes >= 30) need.status = 'Under Analysis';
  });

  // one community insight example
  db.communityInsights.push({ id: newId('INS'), need_id: 'NEED-demo0001', user_id: pubUsers[0].id,
    insight: 'There are around 200 houses in this area and no nearby pharmacy.', created_at: new Date().toISOString(), moderation_status: 'approved' });

  save(db);
  console.log('Seed complete: demo entrepreneur (Business ID VDR-BKR-HYD-000124) and public portal demo data created.');
}

if (require.main === module) seed();
module.exports = seed;
