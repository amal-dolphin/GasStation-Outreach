// Reads the outreach tracker's Dashboard tab with a Google service account
// and returns only summary numbers (no lead names, phones or emails).
const { JWT } = require('google-auth-library');

const SPREADSHEET_ID = process.env.SPREADSHEET_ID || '1M4NS2nasSENiV8lo6x1Xe93xeh8zpGuZ7oMoL6dKqHM';
const TAB = process.env.SUMMARY_TAB || 'Dashboard';
const CACHE_MS = Number(process.env.CACHE_MINUTES || 120) * 60 * 1000;

const RANGES = {
  kpi: `${TAB}!A7:G7`,
  dma: `${TAB}!A10:I27`,
  funnel: `${TAB}!A32:B38`,
  unmapped: `${TAB}!D33:E60`,
};

function loadCredentials() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!raw) throw new Error('GOOGLE_SERVICE_ACCOUNT_KEY is not set');
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  const creds = JSON.parse(text);
  return { email: creds.client_email, key: creds.private_key.replace(/\\n/g, '\n') };
}

let client;
function getClient() {
  if (!client) {
    const { email, key } = loadCredentials();
    client = new JWT({ email, key, scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] });
  }
  return client;
}

const num = (v) => (typeof v === 'number' ? v : Number(String(v ?? '0').replace(/[,%]/g, '')) || 0);

function shape(valueRanges) {
  const [kpiR, dmaR, funnelR, unmappedR] = valueRanges.map((r) => r.values || []);
  const k = kpiR[0] || [];
  return {
    kpi: { baseline: num(k[0]), positive: num(k[1]), current: num(k[2]), target: num(k[3]), gap: num(k[4]), pct: num(k[5]), startgap: num(k[6]) },
    dma: dmaR.filter((r) => r[0] && r[0] !== 'Total').map((r) => ({
      dma: String(r[0]), baseline: num(r[1]), positive: num(r[2]), current: num(r[3]), target: num(r[4]),
      gap: num(r[5]), pct: num(r[6]), leads: num(r[7]), startgap: num(r[8]),
    })),
    funnel: funnelR.filter((r) => r[0]).map((r) => ({ stage: String(r[0]), count: num(r[1]) })),
    unmapped: unmappedR.filter((r) => r[0] && r[0] !== 'None').map((r) => ({ city: String(r[0]), positive: num(r[1]) })),
  };
}

let cache = null; // { data, at }

async function fetchFromSheet() {
  const params = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE' });
  Object.values(RANGES).forEach((r) => params.append('ranges', r));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values:batchGet?${params}`;
  const res = await getClient().request({ url });
  return { ...shape(res.data.valueRanges || []), syncedAt: new Date().toISOString() };
}

// Returns cached data if it's newer than CACHE_MS, otherwise reads the sheet again.
async function getDashboardData({ force = false } = {}) {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.data;
  const data = await fetchFromSheet();
  cache = { data, at: Date.now() };
  return data;
}

module.exports = { getDashboardData, shape, CACHE_MS };
