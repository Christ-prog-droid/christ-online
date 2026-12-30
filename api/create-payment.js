import { db, FieldValue } from "./_firebase.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { orderId } = req.body || {};
  if (!orderId) return res.status(400).json({ error: "Missing orderId" });
  if (!process.env.SQUAD_SECRET_KEY) {
    return res.status(500).json({ error: "Payment is not configured" });
  }

  try {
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

    const tx_ref = `christ_${orderId}_${Date.now()}`;
    const baseUrl = process.env.SQUAD_BASE_URL || "https://sandbox-api-d.squadco.com";
    const siteUrl = process.env.SITE_URL || "https://christ-online-indol.vercel.app";

    const response = await fetch(`${baseUrl}/transaction/initiate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.SQUAD_SECRET_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: order.email,
        amount: Math.round(Number(order.amount) * 100),
        initiate_type: "inline",
        currency: "NGN",
        transaction_ref: tx_ref,
        callback_url: `${siteUrl}/dashboard.html`,
        payment_channels: ["card", "bank", "ussd", "transfer"],
        metadata: { order_id: orderId, user_id: order.user_id || "" }
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.data?.checkout_url) {
      console.error("Squad error:", data);
      return res.status(400).json({ error: "Could not start payment. Try again." });
    }

    await ref.update({
      tx_ref,
      status: "awaiting_payment",
      payment_started_at: FieldValue.serverTimestamp()
    });

    return res.status(200).json({ link: data.data.checkout_url, tx_ref });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Could not start payment. Try again." });
  }
}
