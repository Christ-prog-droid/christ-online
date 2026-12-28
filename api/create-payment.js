const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n")
    })
  });
}

const db = admin.firestore();

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { orderId, email } = req.body;
    if (!orderId || !email) {
      return res.status(400).json({ error: "Missing orderId or email" });
    }

    const doc = await db.collection("orders").doc(orderId).get();
    if (!doc.exists) {
      return res.status(404).json({ error: "Order not found" });
    }

    const order = doc.data();
    if (!order.amount || order.amount <= 0) {
      return res.status(400).json({ error: "Price not set yet" });
    }

    const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.PAYSTACK_SECRET_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: email,
        amount: Math.round(order.amount * 100),
        reference: orderId + "_" + Date.now(),
        metadata: { orderId: orderId }
      })
    });

    const data = await paystackRes.json();
    if (!data.status) {
      return res.status(400).json({ error: data.message || "Paystack error" });
    }

    await db.collection("orders").doc(orderId).update({
      payment_reference: data.data.reference,
      status: "awaiting_payment"
    });

    return res.status(200).json({ authorization_url: data.data.authorization_url });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
