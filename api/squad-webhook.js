import crypto from 'crypto';

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString();

  const hash = crypto.createHmac('sha512', process.env.SQUAD_SECRET_KEY).update(raw).digest('hex');
  if (hash !== req.headers['x-squad-encrypted-body']) return res.status(401).json({ error: 'Invalid signature' });

  const event = JSON.parse(raw);
  const body = event.Body || event.data || {};
  const meta = body.meta || body.metadata || {};
  const status = (body.transaction_status || body.status || event.Event || '').toLowerCase();

  if (!status.includes('success')) return res.status(200).json({ received: true });
  if (!meta.user_id) return res.status(200).json({ received: true, note: 'No user_id' });

  const days = meta.plan === 'yearly' ? 365 : 30;
  const expires = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/profiles?id=eq.${meta.user_id}`, {
    method: 'PATCH',
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({
      plan: meta.plan,
      subscription_status: 'active',
      subscription_expires_at: expires
    })
  });

  if (!r.ok) return res.status(500).json({ error: await r.text() });
  return res.status(200).json({ received: true });
}
