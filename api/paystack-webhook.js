import crypto from "crypto";
import { getDb, FieldValue } from "./_firebase.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const signature = req.headers["x-paystack-signature"];
  const hash = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY || "")
    .update(JSON.stringify(req.body))
    .digest("hex");

  if (!signature || hash !== signature) {
    console.error("Invalid Paystack signature");
    return res.status(401).json({ error: "Invalid signature" });
  }

  try {
    const event = req.body?.event || "";
    const data = req.body?.data || {};

    if (event !== "charge.success") {
      return res.status(200).json({ received: true, ignored: event });
    }

    const txRef = data.reference || "";
    const meta = data.metadata || {};
    const orderId = meta.orderId || meta.order_id || txRef.split("_")[1] || "";
    const amountPaid = Number(data.amount || 0) / 100;

    if (!orderId) {
      return res.status(200).json({ received: true, ignored: "no order id" });
    }

    const ref = getDb().collection("orders").doc(orderId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(200).json({ received: true, ignored: "order not found" });
    }

    const order = snap.data();
    if (order.status === "paid" || order.status === "completed") {
      return res.status(200).json({ received: true, alreadyPaid: true });
    }

    if (amountPaid && Number(order.amount) > amountPaid) {
      console.error("Underpayment", orderId, order.amount, amountPaid);
      return res.status(200).json({ received: true, ignored: "underpaid" });
    }

    await ref.update({
      status: "paid",
      tx_ref: txRef,
      amount_paid: amountPaid,
      paid_at: FieldValue.serverTimestamp()
    });

    return res.status(200).json({ received: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Webhook failed" });
  }
}
