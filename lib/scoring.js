const { seededRandom, clamp, round, daysSince } = require('./util');
const costDb = require('../data/costDatabase.json');

// ---------- Cost Estimation ----------
function getCostBand(category, scale) {
  const cat = costDb[category] || costDb['Other'];
  return cat[scale];
}

function estimateCosts(category, requirements) {
  const scales = ['small', 'medium', 'large'];
  const existingAssetValue = (requirements?.equipment || [])
    .filter(e => e.status === 'Already owned')
    .reduce((sum, e) => sum + (Number(e.value) || 0) * (Number(e.quantity) || 1), 0);

  const results = {};
  for (const scale of scales) {
    const band = getCostBand(category, scale);
    const estimatedTotal = round((band.min + band.max) / 2);
    const additionalRequired = Math.max(0, estimatedTotal - existingAssetValue);
    results[scale] = {
      scale,
      range: band,
      estimatedTotal,
      existingAssetValue: Math.min(existingAssetValue, estimatedTotal),
      additionalRequired
    };
  }
  return results;
}

// ---------- Capital Verification (mock OCR) ----------
function verifyCapital(declaredAmount, extractedAmount) {
  if (extractedAmount == null) {
    return { status: 'Requires Review', supportedAmount: null,
      note: 'No supporting document processed yet. Upload a bank statement, balance certificate, FD certificate, or other financial proof.' };
  }
  const diffRatio = Math.abs(extractedAmount - declaredAmount) / Math.max(declaredAmount, 1);
  if (extractedAmount >= declaredAmount * 0.9) {
    return { status: 'Verified', supportedAmount: extractedAmount,
      note: 'The uploaded document supports the declared capital amount.' };
  }
  if (diffRatio <= 0.4) {
    return { status: 'Requires Review', supportedAmount: extractedAmount,
      note: 'The uploaded document only partially supports the declared amount — manual review recommended.' };
  }
  return { status: 'Insufficient Proof', supportedAmount: extractedAmount,
    note: 'The uploaded document does not adequately support the declared capital amount.' };
}

// ---------- Scale Recommendation ----------
function recommendScale(costEstimates, verifiedCapital) {
  const out = {};
  for (const scale of ['small', 'medium', 'large']) {
    const required = costEstimates[scale].additionalRequired;
    if (verifiedCapital >= required) {
      out[scale] = { status: 'green', message: 'Affordable with verified capital', shortfall: 0 };
    } else {
      out[scale] = { status: (scale === 'small' ? 'yellow' : 'red'),
        message: `Additional funding required`, shortfall: round(required - verifiedCapital) };
    }
  }
  let recommended = null;
  if (out.large.status === 'green') recommended = 'large';
  else if (out.medium.status === 'green') recommended = 'medium';
  else if (out.small.status === 'green') recommended = 'small';
  return { scales: out, recommended };
}

// ---------- Alternative Businesses ----------
function suggestAlternativeBusinesses(capital, skills = [], excludeCategory) {
  const suggestions = [];
  for (const [category, bands] of Object.entries(costDb)) {
    if (category === excludeCategory) continue;
    const est = round((bands.small.min + bands.small.max) / 2);
    if (est <= capital) {
      const skillMatch = skills.some(s => category.toLowerCase().includes(String(s).toLowerCase()));
      suggestions.push({ category, estimatedCost: est, skillMatch,
        reason: skillMatch
          ? `Fits your available capital and matches skills you already have.`
          : `Fits your available capital at small scale with reasonable entry cost.` });
    }
  }
  return suggestions.sort((a, b) => (b.skillMatch - a.skillMatch) || (a.estimatedCost - b.estimatedCost)).slice(0, 5);
}

// ---------- Demand / Competition / Infrastructure (seeded demo) ----------
function baseDemandScore(category, city, locality) {
  const rnd = seededRandom(`demand:${category}:${city}:${locality}`);
  return clamp(round(55 + rnd() * 40), 20, 98);
}

function competitionScore(competitors) {
  // fewer / farther competitors -> higher score (less competition pressure)
  const n = competitors.length;
  const avgDist = n ? competitors.reduce((s, c) => s + c.distanceKm, 0) / n : 10;
  let score = 95 - n * 6 + avgDist * 2;
  return clamp(round(score), 15, 95);
}

function infrastructureScore(business) {
  const req = business._requirements;
  const infra = (req && req.infrastructure) || [];
  const positives = ['Electricity connection', 'Internet', 'Shop', 'Building', 'Storage'];
  let score = 55;
  for (const p of positives) if (infra.includes(p)) score += 8;
  const rnd = seededRandom(`infra:${business.city}:${business.locality || ''}`);
  score += round(rnd() * 10 - 5);
  return clamp(score, 25, 97);
}

function financialCapabilityScore(costEstimates, verifiedCapital, scale) {
  const required = costEstimates[scale].additionalRequired || 1;
  const ratio = costEstimates[scale].estimatedTotal === 0 ? 1 :
    clamp(verifiedCapital / (costEstimates[scale].estimatedTotal), 0, 1.5);
  return clamp(round(ratio * 70), 10, 98);
}

function riskScore(competitionScoreVal, demandScoreVal) {
  // higher competitionScore (less competition) and higher demand -> lower risk -> higher risk score(inverse of risk)
  return clamp(round((competitionScoreVal * 0.4 + demandScoreVal * 0.6)), 10, 95);
}

function blendCommunityDemand(baseScore, communityMatches) {
  if (!communityMatches || communityMatches.length === 0) return baseScore;
  const best = Math.max(...communityMatches.map(m => m.demandScore || 0));
  // community-reported demand nudges the base category demand, weighted 60/40
  return clamp(round(baseScore * 0.4 + best * 0.6), 10, 100);
}

function computeFeasibility({ demand, competition, infrastructure, financial, risk }) {
  const weights = { demand: 0.30, competition: 0.20, infrastructure: 0.20, financial: 0.20, risk: 0.10 };
  const overall = round(
    demand * weights.demand +
    competition * weights.competition +
    infrastructure * weights.infrastructure +
    financial * weights.financial +
    risk * weights.risk
  );
  return { overall, feasible: overall >= 60, weights };
}

// ---------- Competitor Mapping (seeded demo generator) ----------
const NAME_PREFIXES = ['Sri', 'New', 'Royal', 'City', 'Metro', 'Prime', 'Sai', 'Green', 'Star', 'Classic'];
function generateCompetitors(business) {
  const rnd = seededRandom(`comp:${business.id}:${business.city}:${business.locality || ''}:${business.businessCategory}`);
  const count = 3 + Math.floor(rnd() * 6); // 3-8
  const list = [];
  for (let i = 0; i < count; i++) {
    const distanceKm = round(0.4 + rnd() * 9.2, 1);
    const rating = round(3.0 + rnd() * 2, 1);
    list.push({
      id: `CMP-${business.id}-${i}`,
      name: `${NAME_PREFIXES[Math.floor(rnd() * NAME_PREFIXES.length)]} ${business.businessCategory.split(' ')[0]}`,
      category: business.businessCategory,
      distanceKm,
      rating: Math.min(5, rating),
      location: business.locality ? `${business.locality}, ${business.city}` : business.city
    });
  }
  return list.sort((a, b) => a.distanceKm - b.distanceKm);
}

function competitionLevel(competitors) {
  const within5 = competitors.filter(c => c.distanceKm <= 5).length;
  if (within5 >= 5) return 'High';
  if (within5 >= 2) return 'Medium';
  return 'Low';
}

// ---------- Community Demand Score (public need) ----------
const FREQUENCY_WEIGHT = { 'Daily': 1, 'Several times a week': 0.8, 'Weekly': 0.6, 'Monthly': 0.4, 'Occasionally': 0.2 };

function communityDemandScore(need, supportCount, duplicatesMerged = 0) {
  const freqW = FREQUENCY_WEIGHT[need.frequency] ?? 0.3;
  const age = daysSince(need.created_at);
  const recencyW = clamp(1 - age / 180, 0.1, 1); // decays over ~6 months
  const distanceKm = parseFloat(need.travel_distance) || 0;
  const score =
    40 * clamp(supportCount / 200, 0, 1) +
    20 * freqW +
    15 * clamp(duplicatesMerged / 5, 0, 1) +
    15 * recencyW +
    10 * clamp(distanceKm / 10, 0, 1);
  return clamp(round(score), 1, 100);
}

function needPriority(supportCount) {
  if (supportCount >= 150) return 'High Community Support';
  if (supportCount >= 50) return 'Moderate Community Support';
  return 'Emerging Need';
}

function demandSignalLabel(score) {
  if (score >= 65) return 'High';
  if (score >= 35) return 'Moderate';
  return 'Emerging';
}

// ---------- Business health ----------
function businessHealthScore({ salesGrowthPct, profitMarginPct, expenseControlPct, cashFlowStabilityPct, competitionScoreVal, demandScoreVal }) {
  const score =
    0.25 * clamp(50 + salesGrowthPct, 0, 100) +
    0.25 * clamp(profitMarginPct * 2, 0, 100) +
    0.2 * clamp(expenseControlPct, 0, 100) +
    0.15 * clamp(cashFlowStabilityPct, 0, 100) +
    0.15 * clamp((competitionScoreVal + demandScoreVal) / 2, 0, 100);
  return clamp(round(score), 5, 98);
}

module.exports = {
  estimateCosts, verifyCapital, recommendScale, suggestAlternativeBusinesses,
  baseDemandScore, competitionScore, infrastructureScore, financialCapabilityScore,
  riskScore, blendCommunityDemand, computeFeasibility, generateCompetitors, competitionLevel,
  communityDemandScore, needPriority, demandSignalLabel, businessHealthScore
};
