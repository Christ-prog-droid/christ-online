import crypto from 'crypto';
import admin from 'firebase-admin';

export const config = { api: { bodyParser: false } };

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
    })
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString();

  const hash = crypto.createHmac('sha512', process.env.SQUAD_SECRET_KEY).update(raw).digest('hex');
  if (hash !== req.headers['x-squad-encrypted-body']) return res.status(401).json({ error: 'Invalid signature' });

  const event = JSON.parse(raw);
  const body = event.Body || {};
  const meta = body.meta || {};
  const status = (body.transaction_status || event.Event || '').toLowerCase();

  if (!status.includes('success') || !meta.user_id) return res.status(200).json({ received: true });

  const db = admin.firestore();
  const snap = await db.collection('orders')
    .where('user_id', '==', meta.user_id)
    .where('status', '==', 'pending')
    .get();

  if (snap.empty) return res.status(200).json({ received: true, note: 'No pending order' });

  const order = snap.docs.sort((a, b) =>
    (b.data().created_at?.toMillis?.() || 0) - (a.data().created_at?.toMillis?.() || 0)
  )[0];

  await order.ref.update({
    status: 'paid',
    payment_ref: body.transaction_ref,
    paid_at: admin.firestore.FieldValue.serverTimestamp()
  });

  return res.status(200).json({ received: true });
}
