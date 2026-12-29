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

    const tx_ref = orderId + "_" + Date.now();
    const origin = "https://" + req.headers.host;

    const flwRes = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.FLUTTERWAVE_SECRET_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        tx_ref: tx_ref,
        amount: Number(order.amount),
        currency: "NGN",
        redirect_url: origin + "/dashboard.html",
        payment_options: "card,banktransfer",
        customer: { email: email },
        meta: { orderId: orderId },
        customizations: {
          title: "Christ Online",
          description: order.service || "Task payment"
        }
      })
    });

    const data = await flwRes.json();
    if (data.status !== "success") {
      return res.status(400).json({ error: data.message || "Flutterwave error" });
    }

    await db.collection("orders").doc(orderId).update({
      payment_reference: tx_ref,
      status: "awaiting_payment"
    });

    return res.status(200).json({ link: data.data.link });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
