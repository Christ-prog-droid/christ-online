import { getDb, FieldValue } from "./_firebase.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { orderId } = req.body || {};
  if (!orderId) return res.status(400).json({ error: "Missing orderId" });

  if (!process.env.PAYSTACK_SECRET_KEY) {
    return res.status(500).json({ error: "Payment is not configured" });
  }

  if (typeof orderId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(orderId)) {
    return res.status(400).json({ error: "Invalid orderId" });
  }

  try {
    const db = getDb();
    const ref = db.collection("orders").doc(orderId);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "Order not found" });

    const order = snap.data();
    if (order.status === "paid" || order.status === "completed") {
      return res.status(400).json({ error: "This order is already paid" });
    }
    if (!order.amount || Number(order.amount) <= 0) {
      return res.status(400).json({ error: "Price not set yet" });
    }
    if (!order.email) {
      return res.status(400).json({ error: "Customer email missing on order" });
    }

    const tx_ref = `christ_${orderId}_${Date.now()}`;
    const siteUrl = process.env.SITE_URL || "https://christ-online-indol.vercel.app";

    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: order.email,
        amount: Math.round(Number(order.amount) * 100),
        currency: "NGN",
        reference: tx_ref,
        callback_url: `${siteUrl}/dashboard.html`,
        metadata: { orderId, user_id: order.user_id || "" }
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.data?.authorization_url) {
      console.error("Paystack error:", data);
      return res.status(400).json({ error: data.message || "Could not start payment. Try again." });
    }

    await ref.update({
      tx_ref,
      status: "awaiting_payment",
      payment_started_at: FieldValue.serverTimestamp()
    });

    return res.status(200).json({ link: data.data.authorization_url, tx_ref });
  } catch (e) {
    console.error(e);
    if (e.code === "FIREBASE_CONFIG") {
      return res.status(503).json({ error: "Payments are temporarily unavailable. Please try again later." });
    }
    return res.status(500).json({ error: "Could not start payment. Try again." });
  }
}
