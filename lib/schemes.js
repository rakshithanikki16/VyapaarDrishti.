const schemesDb = require('../data/schemes.json');

function matchScheme(scheme, profile) {
  const rules = scheme.eligibilityRules || {};
  const reasons = [];
  const misses = [];

  if (rules.casteCategory) {
    if (profile.socialCategory === rules.casteCategory) reasons.push(`Your registered social category (${rules.casteCategory}) matches this scheme's target group.`);
    else misses.push(`This scheme targets ${rules.casteCategory} entrepreneurs.`);
  }
  if (rules.minFundingRequired != null && profile.fundingRequired < rules.minFundingRequired) {
    misses.push(`This scheme is designed for funding needs above ${rules.minFundingRequired}.`);
  }
  if (rules.maxFundingRequired != null && profile.fundingRequired > rules.maxFundingRequired) {
    misses.push(`Your funding requirement exceeds this scheme's maximum of ${rules.maxFundingRequired}.`);
  }
  if (rules.minFundingRequired != null && rules.maxFundingRequired != null &&
      profile.fundingRequired >= rules.minFundingRequired && profile.fundingRequired <= rules.maxFundingRequired) {
    reasons.push('Your funding requirement falls within this scheme\'s supported range.');
  } else if (rules.maxFundingRequired != null && rules.minFundingRequired == null && profile.fundingRequired <= rules.maxFundingRequired) {
    reasons.push('Your funding requirement fits within this scheme\'s maximum limit.');
  }
  if (rules.businessStage && !rules.businessStage.includes(profile.businessStage)) {
    misses.push(`This scheme is available for ${rules.businessStage.join('/')} businesses, not "${profile.businessStage}".`);
  } else if (rules.businessStage) {
    reasons.push(`Your business stage ("${profile.businessStage}") is supported.`);
  }
  if (rules.categoryIn && !rules.categoryIn.includes(profile.businessCategory)) {
    misses.push(`This scheme currently focuses on: ${rules.categoryIn.join(', ')}.`);
  } else if (rules.categoryIn) {
    reasons.push('Your business category is covered by this scheme.');
  }
  if (rules.minVerifiedAnnualSales != null) {
    if ((profile.verifiedAnnualSales || 0) >= rules.minVerifiedAnnualSales) {
      reasons.push('Your verified annual sales meet this scheme\'s minimum requirement.');
    } else {
      misses.push(`This scheme expects verified annual sales of at least ${rules.minVerifiedAnnualSales}.`);
    }
  }

  let eligibility = 'Highly Suitable';
  if (misses.length >= 2) eligibility = 'Not Currently Eligible';
  else if (misses.length === 1) eligibility = 'Potentially Suitable';

  const reason = eligibility === 'Not Currently Eligible'
    ? misses.join(' ')
    : (reasons.join(' ') || 'Most available criteria appear to match your profile.') +
      (misses.length ? ' ' + misses.join(' ') : '');

  return { schemeId: scheme.id, name: scheme.name, group: scheme.group, fundingType: scheme.fundingType,
    maxAmount: scheme.maxAmount, officialLink: scheme.officialLink, eligibility, reason,
    disclaimer: 'Eligibility subject to official scheme guidelines and verification.' };
}

function recommendSchemes(profile) {
  return schemesDb.map(s => matchScheme(s, profile))
    .sort((a, b) => {
      const rank = { 'Highly Suitable': 0, 'Potentially Suitable': 1, 'Not Currently Eligible': 2 };
      return rank[a.eligibility] - rank[b.eligibility];
    });
}

module.exports = { recommendSchemes };
