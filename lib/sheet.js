// Reads the outreach tracker's Dashboard tab with a Google service account
// and returns only summary numbers (no lead names, phones or emails).
const { JWT } = require('google-auth-library');

const SPREADSHEET_ID = process.env.SPREADSHEET_ID || '1M4NS2nasSENiV8lo6x1Xe93xeh8zpGuZ7oMoL6dKqHM';
const TAB = process.env.SUMMARY_TAB || 'Dashboard';
const CACHE_MS = Number(process.env.CACHE_MINUTES || 120) * 60 * 1000;

const RANGES = {
  kpi: `${TAB}!A7:G7`,
  dma: `${TAB}!A10:I39`,
  funnel: `${TAB}!A43:B49`,
  unmapped: `${TAB}!D44:F150`,
  report: `'${process.env.REPORT_TAB || 'Campaign Report'}'!A4:J60`,
  city: `'City Breakdown'!A2:H`,
  // Leads tab read in column ranges that skip Full Name (B), Phone (E), Email (F),
  // Comments (L) and Address of Stores (M), so contact details never leave the sheet.
  leadsA: 'Leads!A2:A',
  leadsCD: 'Leads!C2:D',
  leadsGK: 'Leads!G2:K',
  leadsN: 'Leads!N2:O',
  cityMap: "'City Map'!A2:D500",
  // External Leads: only Contacted By, Response (G:H) and DMA (L). No names, phones or emails.
  extGH: "'External Leads'!G2:H",
  extL: "'External Leads'!L2:L",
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

// Campaign Report tab: Metric/Value (A:B), Response/Leads (D:E), and breakdown tables in G:J
// (Team member, Platform, Ad), each starting with its own header row.
function parseReport(rows) {
  const metrics = [], responses = [], groups = [];
  let group = null;
  rows.forEach((r, i) => {
    if (i > 0 && r[0] !== undefined && r[0] !== '' && r[1] !== undefined && r[1] !== '') {
      metrics.push({ metric: String(r[0]), value: num(r[1]), percent: /rate/i.test(String(r[0])) });
    }
    if (i > 0 && r[3] !== undefined && r[3] !== '' && r[4] !== undefined && r[4] !== '') {
      responses.push({ response: String(r[3]), leads: num(r[4]) });
    }
    const g = r[6], h = r[7];
    if (g !== undefined && g !== '') {
      if (h === 'Contacted' || h === 'Leads') {
        group = { title: String(g), columns: [String(g), String(h), String(r[8] || ''), String(r[9] || '')], rows: [] };
        groups.push(group);
      } else if (group) {
        group.rows.push({ name: String(g), count: num(h), positive: num(r[8]), rate: num(r[9]) });
      }
    }
  });
  return { metrics, responses, groups };
}

function shape(valueRanges) {
  const [kpiR, dmaR, funnelR, unmappedR, reportR, cityR, aR, cdR, gkR, nR, cmR, egR, elR] = valueRanges.map((r) => r.values || []);
  const s = (x) => (x === undefined || x === null ? '' : String(x));
  const nRows = Math.max(aR.length, cdR.length, gkR.length, nR.length);
  const leads = [];
  for (let i = 0; i < nRows; i++) {
    const a = aR[i] || [], cd = cdR[i] || [], gk = gkR[i] || [], n = nR[i] || [];
    const r = { row: i + 2, date: s(a[0]), company: s(cd[0]), city: s(cd[1]), platform: s(gk[0]), ad: s(gk[1]),
      status: s(gk[2]), by: s(gk[3]), response: s(gk[4]), stage: s(n[0]), dma: s(n[1]) };
    if (r.date || r.company || r.city || r.status) leads.push(r);
  }
  const k = kpiR[0] || [];
  return {
    kpi: { baseline: num(k[0]), positive: num(k[1]), current: num(k[2]), target: num(k[3]), gap: num(k[4]), pct: num(k[5]), startgap: num(k[6]) },
    dma: dmaR.filter((r) => r[0] && r[0] !== 'Total').map((r) => ({
      dma: String(r[0]), baseline: num(r[1]), positive: num(r[2]), current: num(r[3]), target: num(r[4]),
      gap: num(r[5]), pct: num(r[6]), leads: num(r[7]), startgap: num(r[8]),
    })),
    funnel: funnelR.filter((r) => r[0]).map((r) => ({ stage: String(r[0]), count: num(r[1]) })),
    unmapped: unmappedR.filter((r) => r[0] && r[0] !== 'None').map((r) => ({ city: String(r[0]), positive: num(r[1]), dma: String(r[2] || '') })),
    report: parseReport(reportR || []),
    cityBreakdown: cityR.filter((r) => r[0]).map((r) => ({
      city: String(r[0]), leads: num(r[1]), contacted: num(r[2]), positive: num(r[3]), rate: num(r[4]),
      interested: num(r[5]), signed: num(r[6]), dma: s(r[7]),
    })),
    cityMap: (cmR || []).filter((r) => r[0]).map((r) => ({ city: String(r[0]).trim(), dma: s(r[1]).trim(), leads: num(r[2]) || 0, positive: num(r[3]) || 0 })),
    external: (egR || []).map((r, i) => ({ by: s(r[0]).trim(), response: s(r[1]).trim(), dma: s((elR[i] || [])[0]).trim() })).filter((r) => r.by || r.response),
    leads,
  };
}

let cache = null; // { data, at }

async function fetchFromSheet() {
  const params = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'FORMATTED_STRING' });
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
