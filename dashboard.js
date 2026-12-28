<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Christ Online - Dashboard</title>
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
</head>
<body style="font-family: Arial; padding: 20px; max-width: 600px; margin: auto;">
  <h2>Christ Online</h2>
  <p id="welcome"></p>
  <button onclick="logout()">Logout</button>

  <h3>Submit a Task</h3>
  <select id="service" style="padding: 10px; width: 100%;">
    <option>Printing</option>
    <option>Photocopy</option>
    <option>Scanning</option>
    <option>Lamination</option>
    <option>Binding</option>
    <option>Typing</option>
    <option>Online Registration</option>
    <option>CAC Registration</option>
    <option>Other</option>
  </select>
  <br><br>
  <textarea id="description" placeholder="Describe your task" style="padding: 10px; width: 100%; height: 80px;"></textarea>
  <br><br>
  <button id="submitBtn" onclick="submitTask()" style="padding: 10px 20px;">Submit Task</button>
  <p id="msg"></p>

  <h3>My Tasks</h3>
  <div id="orders">Loading...</div>

  <script>
    const supabaseUrl = "https://zsfokwpdvucjwzhseesg.supabase.co";
    const supabaseKey = "sb_publishable_mDvXssQKS3FldQX_WOZdZQ_UmwK7ARl";
    let supabase = null;
    let currentUser = null;

    try {
      supabase = window.supabase.createClient(supabaseUrl, supabaseKey);
    } catch (e) {
      document.getElementById("msg").style.color = "red";
      document.getElementById("msg").textContent = "Could not load system. Check your internet and refresh.";
    }

    function showMsg(text, color) {
      const msg = document.getElementById("msg");
      msg.style.color = color;
      msg.textContent = text;
    }

    async function init() {
      if (!supabase) return;
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        window.location.href = "index.html";
        return;
      }
      currentUser = data.session.user;
      document.getElementById("welcome").textContent = "Welcome, " + currentUser.email;
      loadOrders();
    }

    async function submitTask() {
      const service = document.getElementById("service").value;
      const description = document.getElementById("description").value.trim();
      if (!description) {
        showMsg("Describe your task first.", "red");
        return;
      }
      const btn = document.getElementById("submitBtn");
      btn.disabled = true;
      showMsg("Submitting...", "black");

      const { error } = await supabase.from("orders").insert({
        user_id: currentUser.id,
        email: currentUser.email,
        service: service,
        description: description,
        status: "pending"
      });

      btn.disabled = false;
      if (error) {
        showMsg(error.message, "red");
      } else {
        showMsg("Task submitted. We will set the price soon.", "green");
        document.getElementById("description").value = "";
        loadOrders();
      }
    }

    async function loadOrders() {
      const box = document.getElementById("orders");
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false });

      if (error) {
        box.textContent = error.message;
        return;
      }
      if (!data || data.length === 0) {
        box.textContent = "No tasks yet.";
        return;
      }

      box.innerHTML = data.map(function (o) {
        let payBtn = "";
        if (o.status === "awaiting_payment" && o.amount) {
          payBtn = '<br><button onclick="pay(\'' + o.id + '\')">Pay ₦' + Number(o.amount).toLocaleString() + '</button>';
        }
        const desc = String(o.description || "").replace(/</g, "&lt;");
        return "<div style='border:1px solid #ccc; padding:10px; margin-bottom:10px;'>" +
          "<b>" + o.service + "</b><br>" + desc +
          "<br>Status: " + o.status + payBtn + "</div>";
      }).join("");
    }

    async function pay(orderId) {
      showMsg("Opening payment...", "black");
      try {
        const res = await fetch("/api/create-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: orderId, email: currentUser.email })
        });
        const data = await res.json();
        if (data.authorization_url) {
          window.location.href = data.authorization_url;
        } else {
          showMsg(data.error || "Could not start payment.", "red");
        }
      } catch (e) {
        showMsg(e.message, "red");
      }
    }

    async function logout() {
      await supabase.auth.signOut();
      window.location.href = "index.html";
    }

    init();
  </script>
</body>
</html>
