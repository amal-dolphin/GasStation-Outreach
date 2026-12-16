// GET /api/config: settings the page needs in the browser.
// The Google Maps key is a browser key: restrict it to your website's address in Google Cloud.
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  res.statusCode = 200;
  res.end(JSON.stringify({ mapsKey: process.env.GOOGLE_MAPS_API_KEY || '' }));
};
