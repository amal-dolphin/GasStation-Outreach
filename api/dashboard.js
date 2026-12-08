// Vercel serverless function: GET /api/dashboard
// (also used by server.js on any other Node host)
const { getDashboardData, CACHE_MS } = require('../lib/sheet');

module.exports = async (req, res) => {
  try {
    const data = await getDashboardData();
    const secs = Math.floor(CACHE_MS / 1000);
    // CDN caches for 2 hours, so the sheet is read at most once every 2 hours.
    res.setHeader('Cache-Control', `public, s-maxage=${secs}, stale-while-revalidate=300`);
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = 200;
    res.end(JSON.stringify(data));
  } catch (err) {
    console.error(err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Could not read the Google Sheet. Check the service account key and that the sheet is shared with it.' }));
  }
};
