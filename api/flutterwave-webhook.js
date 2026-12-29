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

  const hash = req.headers["verif-hash"];
  if (!hash || hash !== process.env.FLUTTERWAVE_WEBHOOK_HASH) {
    return res.status(401).json({ error: "Invalid hash" });
  }

  try {
    const event = req.body;
    const data = event.data;

    if (event.event === "charge.completed" && data && data.status === "successful") {
      const orderId = (data.meta && data.meta.orderId) || String(data.tx_ref).split("_")[0];

      const verifyRes = await fetch(
        "https://api.flutterwave.com/v3/transactions/" + data.id + "/verify",
        { headers: { Authorization: "Bearer " + process.env.FLUTTERWAVE_SECRET_KEY } }
      );
      const verify = await verifyRes.json();

      if (verify.data && verify.data.status === "successful" && verify.data.currency === "NGN") {
        const doc = await db.collection("orders").doc(orderId).get();
        if (doc.exists && Number(verify.data.amount) >= Number(doc.data().amount)) {
          await db.collection("orders").doc(orderId).update({
            status: "paid",
            paid_at: admin.firestore.FieldValue.serverTimestamp(),
            payment_reference: data.tx_ref
          });
        }
      }
    }

    return res.status(200).json({ received: true });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
