const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'db.json');

const EMPTY = {
  users: [],
  skills: [],
  businesses: [],
  requirements: [],
  costEstimates: [],
  capital: [],
  financial_transactions: [],
  competitors: [],
  swot: [],
  schemeRecommendations: [],
  publicUsers: [],
  publicNeeds: [],
  needVotes: [],
  needReports: [],
  communityInsights: [],
  needBusinessMatches: [],
  counters: { business: 0 }
};

function load() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(EMPTY, null, 2));
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  const parsed = JSON.parse(raw);
  // ensure all collections exist even if db.json predates a schema addition
  for (const key of Object.keys(EMPTY)) {
    if (!(key in parsed)) parsed[key] = Array.isArray(EMPTY[key]) ? [] : EMPTY[key];
  }
  return parsed;
}

function save(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

module.exports = { load, save, DB_PATH, EMPTY };
