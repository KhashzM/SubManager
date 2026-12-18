export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    service: 'subhub-vercel-relay',
    keyConfigured: Boolean((process.env.RELAY_KEY || '').trim()),
    region: process.env.VERCEL_REGION || 'local',
  });
}
