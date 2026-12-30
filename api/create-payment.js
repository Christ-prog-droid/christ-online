export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { email, user_id, plan } = req.body || {};
  if (!email || !user_id || !plan) return res.status(400).json({ error: 'Missing email, user_id or plan' });

  const prices = { monthly: 1600, yearly: 12000 }; // change to your prices
  const amount = prices[plan];
  if (!amount) return res.status(400).json({ error: 'Invalid plan' });

  const tx_ref = `christ_${user_id}_${Date.now()}`;
  const baseUrl = process.env.SQUAD_BASE_URL || 'https://sandbox-api-d.squadco.com';

  try {
    const response = await fetch(`${baseUrl}/transaction/initiate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.SQUAD_SECRET_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email,
        amount: amount * 100, // Squad uses kobo
        initiate_type: 'inline',
        currency: 'NGN',
        transaction_ref: tx_ref,
        callback_url: 'https://christ-online-indol.vercel.app/dashboard.html',
        payment_channels: ['card', 'bank', 'ussd', 'transfer'],
        metadata: { user_id, plan }
      })
    });

    const data = await response.json();
    if (!response.ok || !data.data?.checkout_url) {
      return res.status(400).json({ error: data.message || 'Squad payment failed', data });
    }

    return res.status(200).json({ checkout_url: data.data.checkout_url, tx_ref });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
