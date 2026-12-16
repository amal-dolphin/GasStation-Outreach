// For any Node host (Render, Railway, a VPS, etc.): `npm start`
const express = require('express');
const path = require('path');
const dashboard = require('./api/dashboard');
const { getDashboardData, CACHE_MS } = require('./lib/sheet');

const app = express();
app.get('/api/dashboard', dashboard);
app.get('/api/config', require('./api/config'));
app.use(express.static(path.join(__dirname, 'public')));

// Background sync: read the sheet every 2 hours even if nobody has the page open.
const sync = () => getDashboardData({ force: true })
  .then((d) => console.log('Synced from sheet at', d.syncedAt))
  .catch((e) => console.error('Sync failed:', e.message));
sync();
setInterval(sync, CACHE_MS);

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Outreach dashboard on http://localhost:${port}`));
