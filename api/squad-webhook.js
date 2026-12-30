import crypto from "crypto";
import { db, FieldValue } from "./_firebase.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const signature = req.headers["x-squad-encrypted-body"];
  const hash = crypto
    .createHmac("sha512", process.env.SQUAD_SECRET_KEY || "")
    .update(JSON.stringify(req.body))
    .digest("hex")
    .toUpperCase();

  if (!signature || hash !== String(signature).toUpperCase()) {
    console.error("Invalid Squad signature");
    return res.status(401).json({ error: "Invalid signature" });
  }

  try {
    const body = req.body?.Body || req.body?.body || req.body || {};
    const event = req.body?.Event || req.body?.event || "";
    const txRef = body.transaction_ref || body.TransactionRef || req.body?.TransactionRef || "";
    const meta = body.meta || body.metadata || {};
    const orderId = meta.order_id || txRef.split("_")[1];
    const amountPaid = Number(body.amount || 0) / 100;

    if (event && !String(event).toLowerCase().includes("success")) {
      return res.status(200).json({ received: true, ignored: event });
    }
    if (!orderId) {
      return res.status(200).json({ received: true, ignored: "no order id" });
    }

    const ref = db.collection("orders").doc(orderId);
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
      paid_at: FieldValue.serverTimestamp()
    });

    return res.status(200).json({ received: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Webhook failed" });
  }
}
