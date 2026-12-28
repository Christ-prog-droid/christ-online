const crypto = require("crypto");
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

module.exports.config = {
  api: { bodyParser: false }
};

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", chunk => { data += chunk; });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).send("Method not allowed");
  }

  try {
    const rawBody = await readRawBody(req);

    const hash = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(rawBody)
      .digest("hex");

    if (hash !== req.headers["x-paystack-signature"]) {
      return res.status(401).send("Invalid signature");
    }

    const event = JSON.parse(rawBody);

    if (event.event === "charge.success") {
      const orderId = event.data.metadata && event.data.metadata.orderId;
      if (orderId) {
        await db.collection("orders").doc(orderId).update({
          status: "paid",
          payment_reference: event.data.reference,
          amount_paid: event.data.amount / 100,
          paid_at: admin.firestore.FieldValue.serverTimestamp()
        });
      }
    }

    return res.status(200).send("OK");
  } catch (e) {
    return res.status(500).send(e.message);
  }
};
