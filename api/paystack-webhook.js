import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  const body = JSON.stringify(req.body);
  const hash = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(body)
    .digest("hex");

  if (hash !== req.headers["x-paystack-signature"]) {
    return res.status(401).send("Bad signature");
  }

  if (req.body.event === "charge.success") {
    const orderId = req.body.data.metadata.orderId;
    await supabase.from("orders")
      .update({ status: "paid" })
      .eq("id", orderId);
  }

  return res.send("OK");
}
