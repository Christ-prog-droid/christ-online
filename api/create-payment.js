<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Christ Online - Admin</title>
<style>
  *{box-sizing:border-box;font-family:Arial,sans-serif}
  body{margin:0;background:#f5f6fa;padding:20px}
  .wrap{max-width:760px;margin:auto}
  .card{background:#fff;padding:24px;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.08);margin-bottom:16px}
  .row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
  .muted{color:#666;word-break:break-all}
  button{padding:10px 14px;border:0;border-radius:10px;background:#111;color:#fff;cursor:pointer}
  button.secondary{background:#eee;color:#111}
  button.active{background:#111;color:#fff}
  input{padding:10px;border:1px solid #ddd;border-radius:10px;width:150px;font-size:15px}
  .order{border:1px solid #e5e5e5;border-radius:12px;padding:16px;margin-bottom:12px}
  .status{display:inline-block;background:#f0f0f0;padding:4px 10px;border-radius:20px;font-size:13px;margin:8px 0}
  .actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <div class="row">
      <div><h2 style="margin:0">Christ Online Admin</h2><p class="muted" id="welcome">Loading...</p></div>
      <button onclick="logout()">Logout</button>
    </div>
    <p id="msg"></p>
  </div>

  <div class="card">
    <div class="row">
      <h3 style="margin:0">All Tasks</h3>
      <button class="secondary" onclick="loadOrders()">Refresh</button>
    </div>
    <div class="actions" id="filters">
      <button data-filter="all" class="active">All</button>
      <button data-filter="quote_requested" class="secondary">Quote Requested</button>
      <button data-filter="awaiting_payment" class="secondary">Awaiting Payment</button>
      <button data-filter="paid" class="secondary">Paid</button>
      <button data-filter="in_progress" class="secondary">In Progress</button>
      <button data-filter="completed" class="secondary">Completed</button>
    </div>
    <p class="muted" id="count"></p>
    <div id="orders">Loading...</div>
  </div>
</div>

<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
<script>
const ADMIN_EMAIL = "brainboostit@gmail.com";
const firebaseConfig = {
  apiKey: "AIzaSyD_XkZRRYgoVhAle0M9xzT7vG2NkcCro-k",
  authDomain: "christ-online.firebaseapp.com",
  projectId: "christ-online",
  storageBucket: "christ-online.firebasestorage.app",
  messagingSenderId: "881876242960",
  appId: "1:881876242960:web:84b7d4266ee44919043095"
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(), db = firebase.firestore();
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let allOrders = [], currentFilter = "all";

function showMsg(text, color="green"){ $("msg").style.color=color; $("msg").textContent=text; }

auth.onAuthStateChanged(user => {
  if (!user) return location.href = "index.html";
  if (user.email !== ADMIN_EMAIL) return location.href = "dashboard.html";
  $("welcome").textContent = "Admin: " + user.email;
  loadOrders();
});

document.querySelectorAll("#filters button").forEach(btn => {
  btn.onclick = () => {
    currentFilter = btn.dataset.filter;
    document.querySelectorAll("#filters button").forEach(b => b.className = "secondary");
    btn.className = "active";
    renderOrders();
  };
});

async function loadOrders(){
  $("orders").textContent = "Loading...";
  try {
    const snap = await db.collection("orders").get();
    allOrders = snap.docs.map(d => ({ id:d.id, ...d.data() }))
      .sort((a,b) => (b.created_at?.seconds||0) - (a.created_at?.seconds||0));
    renderOrders();
  } catch(e){ $("orders").textContent = e.message; }
}

function renderOrders(){
  const orders = currentFilter === "all" ? allOrders : allOrders.filter(o => o.status === currentFilter);
  $("count").textContent = orders.length + " task(s)";
  if (!orders.length) return $("orders").textContent = "No tasks here.";

  $("orders").innerHTML = orders.map(o => `
    <div class="order">
      <b>${esc(o.service)}</b><br>${esc(o.description)}
      ${o.pages ? `<br>Pages: ${esc(o.pages)}` : ""}
      <br><span class="muted">Customer: ${esc(o.email)}</span>
      <br>Amount: <b>${o.amount ? "₦" + Number(o.amount).toLocaleString() : "Not set"}</b>
      <br><span class="status">${esc(o.status)}</span>
      <div class="actions">
        <input id="amt-${o.id}" type="number" min="1" placeholder="Price e.g. 2000" value="${o.amount || ""}">
        <button onclick="setPrice('${o.id}')">Set Price</button>
        <button class="secondary" onclick="setStatus('${o.id}','in_progress')">In Progress</button>
        <button class="secondary" onclick="setStatus('${o.id}','completed')">Completed</button>
      </div>
    </div>`).join("");
}

async function setPrice(id){
  const amount = Number($("amt-" + id).value);
  if (!amount || amount <= 0) return showMsg("Enter a valid price first.", "red");
  try {
    await db.collection("orders").doc(id).update({ amount, status:"awaiting_payment" });
    showMsg("Price set: ₦" + amount.toLocaleString());
    loadOrders();
  } catch(e){ showMsg(e.message, "red"); }
}

async function setStatus(id, status){
  try {
    await db.collection("orders").doc(id).update({ status });
    showMsg("Status updated to " + status);
    loadOrders();
  } catch(e){ showMsg(e.message, "red"); }
}

async function logout(){ await auth.signOut(); location.href = "index.html"; }
</script>
</body>
</html>
