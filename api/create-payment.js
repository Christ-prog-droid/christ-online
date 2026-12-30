export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { orderId, amount, user_id, email } = req.body || {};

  if (!orderId || !amount || !email) {
    return res.status(400).json({ error: 'Missing orderId, amount or email' });
  }

  const tx_ref = `christ_${orderId}_${Date.now()}`;
  const baseUrl = process.env.SQUAD_BASE_URL || 'https://sandbox-api-d.squadco.com';

  try {
    const response = await fetch(`${baseUrl}/transaction/initiate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.SQUAD_SECRET_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: email,
        amount: Math.round(Number(amount) * 100),
        initiate_type: 'inline',
        currency: 'NGN',
        transaction_ref: tx_ref,
        callback_url: 'https://christ-online-indol.vercel.app/dashboard.html',
        payment_channels: ['card', 'bank', 'ussd', 'transfer'],
        metadata: {
          order_id: orderId,
          user_id: user_id || ''
        }
      })
    });

    const data = await response.json();

    if (!response.ok || !data.data?.checkout_url) {
      return res.status(400).json({
        error: data.message || 'Squad payment failed'
      });
    }

    return res.status(200).json({
      link: data.data.checkout_url,
      tx_ref: tx_ref
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
