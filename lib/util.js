const { randomUUID } = require('node:crypto');

function newId(prefix) {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

// deterministic string hash -> seeded PRNG (mulberry32), so the same
// business/location always generates the same "random" demo data.
function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function seededRandom(seedStr) {
  return hashSeed(String(seedStr));
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function round(n, d = 0) {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

const STOPWORDS = new Set(['a','an','the','is','are','we','our','no','not','in','on','at','of','to','for','and','or','there','this','that','have','has','need','needs','nearby','area','locality','i','us','my','me','it','with','any']);

// small synonym normalization so near-identical local needs (phrased differently
// by different residents) still overlap on keyword matching, e.g. "pharmacy" /
// "medical shop" / "medicine store" should all be treated as the same concept.
const SYNONYMS = {
  pharmacy: 'medshop', chemist: 'medshop', medical: 'medshop', medicine: 'medshop', medicines: 'medshop',
  vegetable: 'veggies', vegetables: 'veggies', veggie: 'veggies',
  repair: 'fixit', fixing: 'fixit', servicing: 'fixit',
  playground: 'playarea', play: 'playarea',
  delivery: 'deliver', deliveries: 'deliver'
};

function keywordSet(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2 && !STOPWORDS.has(w))
      .map(w => SYNONYMS[w] || w)
  );
}

function jaccardSimilarity(a, b) {
  const setA = keywordSet(a);
  const setB = keywordSet(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) if (setB.has(w)) intersection++;
  const union = new Set([...setA, ...setB]).size;
  return intersection / union;
}

function currency(n) {
  return '\u20B9' + Math.round(n).toLocaleString('en-IN');
}

function daysSince(dateStr) {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24));
}

function categoryCode(category) {
  const clean = String(category || 'GEN').replace(/[^a-zA-Z]/g, ' ').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'GEN';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.map(w => w[0]).join('').slice(0, 3).toUpperCase();
}

function locationCode(city) {
  return String(city || 'IND').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
}

module.exports = {
  newId, seededRandom, clamp, round, jaccardSimilarity, keywordSet,
  currency, daysSince, categoryCode, locationCode
};
