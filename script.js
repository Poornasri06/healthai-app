const API_BASE = "http://localhost:3000";

// 🔐 Login
async function login() {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();

  if (!username || !password) return alert("Please enter username and password.");

  try {
    const res = await fetch(`${API_BASE}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });

    const data = await res.json();
    if (data.success) {
      alert(`✅ Welcome back, ${username}!`);
      localStorage.setItem("username", username);
      loadAppointments();
      loadChatHistory();
    } else {
      alert("❌ Login Failed. Check your username and password.");
    }
  } catch (err) {
    console.error("Login error:", err);
    alert("❌ Could not connect to server. Make sure server is running on port 3000.");
  }
}

// 🔐 Register
async function register() {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();

  if (!username || !password) return alert("Please enter username and password.");

  try {
    const res = await fetch(`${API_BASE}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });

    const data = await res.json();
    alert(data.msg || "Registered Successfully");
  } catch (err) {
    console.error("Register error:", err);
    alert("❌ Could not connect to server.");
  }
}

// 💬 Load Chat History
async function loadChatHistory() {
  const username = localStorage.getItem("username");
  if (!username) return;

  try {
    const res = await fetch(`${API_BASE}/chat-history/${username}`);
    const chats = await res.json();
    const chatDisplay = document.getElementById("chat-display");

    chatDisplay.innerHTML = `<div class="message ai">👋 Welcome back, <b>${username}</b>! Describe your symptoms and I'll help you.</div>`;

    chats.forEach(chat => {
      chatDisplay.innerHTML += `<div class="message ${chat.isAI ? 'ai' : 'user'}">${chat.message.replace(/\n/g, '<br>')}</div>`;
    });

    chatDisplay.scrollTop = chatDisplay.scrollHeight;
  } catch (e) {
    console.error("Failed to load history", e);
  }
}

// 🤖 AI Chat
async function askAI() {
  const symptomsInput = document.getElementById("symptoms");
  const symptoms = symptomsInput.value.trim();
  const chatDisplay = document.getElementById("chat-display");

  if (!symptoms) return;

  chatDisplay.innerHTML += `<div class="message user">${symptoms}</div>`;
  symptomsInput.value = "";
  chatDisplay.scrollTop = chatDisplay.scrollHeight;

  const aiMessageDiv = document.createElement("div");
  aiMessageDiv.className = "message ai";
  aiMessageDiv.innerHTML = `<i>🤔 Thinking...</i>`;
  chatDisplay.appendChild(aiMessageDiv);
  chatDisplay.scrollTop = chatDisplay.scrollHeight;

  try {
    const username = localStorage.getItem("username");

    // Save user message
    if (username) {
      fetch(`${API_BASE}/save-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, message: symptoms, isAI: false })
      }).catch(() => {});
    }

    const res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({ symptoms })
    });

    const data = await res.json();
    // Format line breaks from AI
    aiMessageDiv.innerHTML = (data.reply || "No response").replace(/\n/g, "<br>");
    chatDisplay.scrollTop = chatDisplay.scrollHeight;

    // Save AI reply
    if (username && data.reply) {
      fetch(`${API_BASE}/save-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, message: data.reply, isAI: true })
      }).catch(() => {});
    }

  } catch (err) {
    console.error("Chat error:", err);
    aiMessageDiv.innerHTML = "❌ AI server not responding. Check LM Studio is running.";
  }
}

// ⌨️ Press Enter to send
document.addEventListener("DOMContentLoaded", () => {
  const input = document.getElementById("symptoms");
  if (input) {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") askAI();
    });
  }
});

// 📞 Simulate Call
function simulateCall(hospitalName, specialty) {
  alert(`📞 Calling ${hospitalName}...\n\nReception: ${specialty || "General"} doctor available.\n\nFilling in appointment form for you!`);
  document.getElementById("provider").value = hospitalName;
  document.getElementById("appointments").scrollIntoView({ behavior: "smooth" });
}

// 📐 Haversine distance helper
function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return (R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))).toFixed(1);
}

// 🗺️ Map
let mapInstance = null;
let markersLayer = [];

async function loadMap() {
  navigator.geolocation.getCurrentPosition(
    pos => fetchHospitals(pos.coords.latitude, pos.coords.longitude),
    () => {
      console.warn("Geolocation denied, using Madurai default");
      fetchHospitals(9.9252, 78.1198); // Madurai, Tamil Nadu default
    }
  );
}

async function fetchHospitals(lat, lng) {
  // Hide placeholder
  const placeholder = document.getElementById("mapPlaceholder");
  if (placeholder) placeholder.style.display = "none";

  // Init map only once
  if (!mapInstance) {
    mapInstance = L.map("map").setView([lat, lng], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors"
    }).addTo(mapInstance);
  } else {
    mapInstance.setView([lat, lng], 13);
  }

  // Add user marker
  L.marker([lat, lng], {
    icon: L.divIcon({ className: "", html: "📍", iconSize: [30, 30] })
  }).addTo(mapInstance).bindPopup("📍 You are here").openPopup();

  const list = document.getElementById("nearby-list");
  list.innerHTML = "<h4>Available Hospitals</h4><p><i>Loading nearby hospitals...</i></p>";

  try {
    const res = await fetch(`${API_BASE}/nearby`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat, lng })
    });

    const data = await res.json();
    const places = data.places || [];

    list.innerHTML = `<h4>Available Hospitals (${places.length} found)</h4>`;

    if (places.length === 0) {
      list.innerHTML += `<p class="text-muted">No hospitals found nearby. Try again or check network.</p>`;
      return;
    }

    places.forEach(p => {
      const distance = getDistance(lat, lng, p.lat, p.lng);

      // Add map marker
      const marker = L.marker([p.lat, p.lng]).addTo(mapInstance);
      marker.bindPopup(`<b>${p.name}</b><br>${p.specialty || "General"}<br>${distance} km away`);
      markersLayer.push(marker);

      // Add to sidebar list
      list.innerHTML += `
        <div class="hospital-card">
          <h5>🏥 ${p.name}</h5>
          <p>📍 ${distance} km away · ${p.specialty || "General"}</p>
          ${p.phone ? `<p>📞 ${p.phone}</p>` : ""}
          <button class="btn btn-primary btn-sm" onclick="simulateCall('${p.name.replace(/'/g, "\\'")}', '${p.specialty || "General"}')">
            📞 Call & Book
          </button>
        </div>`;
    });

  } catch (err) {
    console.error("Map error:", err);
    list.innerHTML = `<h4>Hospitals</h4><p class="text-muted">❌ Failed to load hospitals. Check server connection.</p>`;
  }
}

// 📅 Book Appointment
async function book() {
  const patient = document.getElementById("patient").value.trim();
  const provider = document.getElementById("provider").value.trim();
  const date = document.getElementById("date").value;
  const time = document.getElementById("time").value;
  const username = localStorage.getItem("username");

  if (!patient || !provider || !date || !time) {
    return alert("⚠️ Please fill all fields before booking.");
  }

  try {
    const res = await fetch(`${API_BASE}/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, patient, provider, date, time })
    });
    const data = await res.json();
    alert(`✅ ${data.msg || "Appointment booked!"}`);
    loadAppointments();

    // Clear fields
    document.getElementById("patient").value = "";
    document.getElementById("provider").value = "";
    document.getElementById("date").value = "";
    document.getElementById("time").value = "";
  } catch (err) {
    console.error("Booking error:", err);
    alert("❌ Booking failed. Check server connection.");
  }
}

// 📄 Load Appointments
async function loadAppointments() {
  const username = localStorage.getItem("username");
  const list = document.getElementById("list");

  if (!username) {
    list.innerHTML = `<p class="text-muted">Please login to see appointments.</p>`;
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/appointments/${username}`);
    const data = await res.json();

    if (!data.length) {
      list.innerHTML = `<p class="text-muted">No appointments yet.</p>`;
      return;
    }

    list.innerHTML = data.map(a => `
      <div class="appointment-card">
        <div class="appointment-info">
          <h4>🏥 ${a.provider}</h4>
          <p>👤 ${a.patient} · 📅 ${a.date} · ⏰ ${a.time}</p>
        </div>
        <span class="badge bg-success">Confirmed</span>
      </div>
    `).join("");
  } catch (err) {
    console.error("Appointments error:", err);
    list.innerHTML = `<p class="text-muted">Could not load appointments.</p>`;
  }
}

// 📜 Show Chat History Modal
function showHistory() {
  const username = localStorage.getItem("username");
  if (!username) return alert("Please login first to see history.");
  document.getElementById("ai-assistant").scrollIntoView({ behavior: "smooth" });
}

// 🚀 Init on page load
loadAppointments();
loadChatHistory();