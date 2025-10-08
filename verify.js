// api/verify.js
const fetch = require('node-fetch');

async function ipReputation(ip, ipqsKey) {
  if (ipqsKey) {
    try {
      const url = `https://ipqualityscore.com/api/json/ip/${encodeURIComponent(ipqsKey)}/${encodeURIComponent(ip)}`;
      const r = await fetch(url, { timeout: 5000 });
      if (!r.ok) return { error: 'ipqs_error', ok: false };
      const j = await r.json();
      return { provider: 'ipqs', raw: j, proxy: !!j.proxy || !!j.vpn || !!j.tor, hosting: !!j.hosting || !!j.active_vpn, fraud_score: j.fraud_score || 0 };
    } catch (e) {
      return { error: 'ipqs_fetch_failed', ok: false };
    }
  }

  try {
    const r = await fetch('https://ipapi.co/json/', { timeout: 5000 });
    if (!r.ok) return { error: 'ipapi_error', ok: false };
    const j = await r.json();
    const org = (j.org || '').toLowerCase();
    const hosting = /amazon|google|microsoft|digitalocean|linode|ovh|vultr|hetzner|aws|azure/.test(org);
    return { provider: 'ipapi', raw: j, proxy: false, hosting, org: j.org || '' };
  } catch (e) {
    return { error: 'ipapi_fetch_failed', ok: false };
  }
}

function computeScore(signals, ipInfo) {
  let score = 0;
  if (signals.hasMouse) score += 25;
  if (signals.hasTouch) score += 25;
  if (signals.hasScroll) score += 20;
  if (signals.durationMs && signals.durationMs >= 1500) score += 15;
  if (signals.webdriver) score -= 60;
  const ua = (signals.ua || '').toLowerCase();
  if (ua.includes('headless') || ua.includes('phantom') || ua.includes('puppeteer') || ua.includes('selenium')) score -= 50;
  if (signals.canvasHash) score += 5;
  if (ipInfo) {
    if (ipInfo.proxy) score -= 50;
    if (ipInfo.hosting) score -= 40;
    if (ipInfo.fraud_score && ipInfo.fraud_score > 60) score -= 60;
  }
  return Math.max(-100, Math.min(100, score));
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    const signals = body.signals || {};
    const clientIP = req.headers['x-forwarded-for'] ? req.headers['x-forwarded-for'].split(',')[0].trim() : (req.connection && req.connection.remoteAddress) || body.ipOverride;
    const ipqsKey = process.env.IPQS_KEY || null;
    const ipInfo = await ipReputation(clientIP, ipqsKey);
    const score = computeScore(signals, ipInfo);
    let decision = { allow: false, reason: 'unknown', score };
    if (score >= 20) {
      decision = { allow: true, reason: 'good_score', score };
    } else if (score >= -10) {
      decision = { allow: true, reason: 'soft_allow', score };
    } else {
      decision = { allow: false, reason: 'low_score', score };
    }
    console.log('[verify] ip=', clientIP, 'score=', score, 'signals=', signals, 'ipInfo=', ipInfo && ipInfo.provider);
    return res.status(200).json({
      allow: decision.allow,
      reason: decision.reason,
      score,
      ipInfoSummary: { provider: ipInfo && ipInfo.provider, hosting: ipInfo && ipInfo.hosting, proxy: ipInfo && ipInfo.proxy, org: (ipInfo && ipInfo.raw && ipInfo.raw.org) || '' }
    });
  } catch (err) {
    console.error('verify_err', err);
    return res.status(500).json({ error: 'internal_error' });
  }
};
