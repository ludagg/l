// Génère icône, icône adaptative, splash et favicon depuis le symbole du logo.
// Usage : NODE_PATH=$(npm root -g) node scripts/make-assets.js   (nécessite playwright)
const { chromium } = require('playwright');
const path = require('path');
const MARK = (r) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f7bff"/><stop offset="1" stop-color="#2bd0e0"/></linearGradient></defs>${r ? '<rect width="64" height="64" rx="18" fill="url(#g)"/>' : ''}<path d="M18 47V30a14 14 0 0 1 28 0v17" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="38" r="4.2" fill="#fff"/></svg>`;
const jobs = [
  { file: 'icon.png', size: 1024, bg: '#0a0919', html: `<div style="width:1024px;height:1024px;padding:112px;box-sizing:border-box">${MARK(true)}</div>` },
  // Zone sûre adaptative : le symbole occupe le tiers central, le fond est uni.
  { file: 'adaptive-icon.png', size: 1024, bg: null, html: `<div style="width:1024px;height:1024px;padding:236px;box-sizing:border-box">${MARK(true)}</div>` },
  { file: 'splash-icon.png', size: 1024, bg: null, html: `<div style="width:1024px;height:1024px;padding:312px;box-sizing:border-box">${MARK(true)}</div>` },
  { file: 'favicon.png', size: 64, bg: null, html: `<div style="width:64px;height:64px">${MARK(true)}</div>` },
];
(async () => {
  const b = await chromium.launch();
  for (const j of jobs) {
    const p = await b.newPage({ viewport: { width: j.size, height: j.size } });
    await p.setContent(`<body style="margin:0;background:${j.bg ?? 'transparent'}">${j.html}</body>`);
    await p.screenshot({ path: path.join(__dirname, '..', 'assets', j.file), omitBackground: !j.bg });
    await p.close();
  }
  await b.close();
})();
