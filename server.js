const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const axios = require("axios");
const path = require("path");

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname)));

// ✅ MongoDB Connection
mongoose.connect("mongodb://127.0.0.1:27017/ai-map-app")
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.error("❌ MongoDB Error:", err.message));

// ✅ Models
const User = mongoose.model("User", new mongoose.Schema({
  username: { type: String, unique: true },
  email: String,
  password: String
}));

const Chat = mongoose.model("Chat", new mongoose.Schema({
  username: String,
  message: String,
  isAI: Boolean,
  timestamp: { type: Date, default: Date.now }
}));

const Appointment = mongoose.model("Appointment", new mongoose.Schema({
  username: String,
  patient: String,
  provider: String,
  date: String,
  time: String
}));

// 🔐 Register — FIX: catch duplicate username error
app.post("/register", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.json({ msg: "Username and password required" });

    const existing = await User.findOne({ username });
    if (existing) return res.json({ msg: "Username already exists" });

    await new User({ username, password }).save();
    res.json({ msg: "Registered successfully! Please login." });
  } catch (err) {
    console.error("Register error:", err.message);
    res.json({ msg: "Registration failed" });
  }
});

// 🔐 Login — FIX: only match username+password, not entire body
app.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username, password });
    res.json({ success: !!user });
  } catch (err) {
    console.error("Login error:", err.message);
    res.json({ success: false });
  }
});

// 💬 Save Chat — FIX: wrapped in try/catch
app.post("/save-chat", async (req, res) => {
  try {
    if (req.body.username) await new Chat(req.body).save();
    res.json({ success: true });
  } catch (err) {
    console.error("Save chat error:", err.message);
    res.json({ success: false });
  }
});

// 💬 Chat History
app.get("/chat-history/:username", async (req, res) => {
  try {
    const chats = await Chat.find({ username: req.params.username }).sort({ timestamp: 1 });
    res.json(chats);
  } catch (err) {
    res.json([]);
  }
});

// 🤖 AI via LM Studio
app.post("/chat", async (req, res) => {
  try {
    const response = await axios.post(
      "http://localhost:1234/v1/chat/completions",
      {
        model: "qwen/qwen3-4b-2507",
        messages: [
          {
            role: "system",
            content: "You are a helpful healthcare assistant. Give clear, concise medical information. Always recommend seeing a doctor for serious symptoms. Do not use markdown formatting like ** or \n\n — reply in plain readable sentences."
          },
          {
            role: "user",
            content: req.body.symptoms || "hello"
          }
        ],
        max_tokens: 600,
        temperature: 0.7,
        stream: false
      },
      {
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        timeout: 120000
      }
    );

    console.log("✅ LM Studio raw response:", JSON.stringify(response.data).slice(0, 200));

    const reply = response.data?.choices?.[0]?.message?.content;

    if (!reply) {
      console.error("❌ No content in response:", response.data);
      return res.json({ reply: "AI returned an empty response. Please try again." });
    }

    // Clean up markdown formatting from Qwen
    const cleaned = reply
      .replace(/\*\*/g, "")
      .replace(/\n\n/g, "\n")
      .trim();

    res.json({ reply: cleaned });

  } catch (err) {
    console.error("❌ AI ERROR:", err.response?.data || err.message);
    if (err.code === "ECONNREFUSED") {
      res.json({ reply: "LM Studio is not running. Please open LM Studio and start the server on port 1234." });
    } else if (err.code === "ETIMEDOUT" || err.code === "ECONNABORTED") {
      res.json({ reply: "AI took too long to respond. Try a shorter question." });
    } else {
      res.json({ reply: "AI error: " + (err.response?.data?.error?.message || err.message) });
    }
  }
});

// 🏥 Nearby Hospitals — FIX: proper Overpass query + headers to avoid 406 error
app.post("/nearby", async (req, res) => {
  try {
    const { lat, lng } = req.body;
    const userLat = parseFloat(lat) || 9.9252;   // Madurai default
    const userLng = parseFloat(lng) || 78.1198;

    const query = `
      [out:json][timeout:30];
      (
        node(around:20000,${userLat},${userLng})["amenity"="hospital"];
        way(around:20000,${userLat},${userLng})["amenity"="hospital"];
      );
      out center 30;
    `;

    const response = await axios.post(
      "https://overpass-api.de/api/interpreter",
      `data=${encodeURIComponent(query)}`,
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Accept": "application/json",
          "User-Agent": "HealthAI-App/1.0 (healthcare demo)"
        },
        timeout: 30000
      }
    );

    const places = response.data.elements
      .filter(el => el.lat || el.center)
      .map(el => ({
        name: el.tags?.name || "Unnamed Hospital",
        lat: el.lat || el.center?.lat,
        lng: el.lon || el.center?.lon,
        specialty: el.tags?.["healthcare:speciality"] || "General",
        phone: el.tags?.phone || el.tags?.["contact:phone"] || null
      }))
      .filter(p => p.name !== "Unnamed Hospital" || true); // keep all

    res.json({ places });
  } catch (error) {
    console.error("❌ Overpass error:", error.response?.status, error.message);
    res.json({ places: [] });
  }
});

// 📅 Booking — FIX: try/catch
app.post("/add", async (req, res) => {
  try {
    await new Appointment(req.body).save();
    res.json({ msg: "Appointment booked!" });
  } catch (err) {
    console.error("Booking error:", err.message);
    res.json({ msg: "Booking failed" });
  }
});

app.get("/appointments/:username", async (req, res) => {
  try {
    const data = await Appointment.find({ username: req.params.username }).sort({ date: 1 });
    res.json(data);
  } catch (err) {
    res.json([]);
  }
});

// 🚀 Server
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`\n🚀 HealthAI Server running at http://localhost:${PORT}`);
  console.log("📋 Make sure:");
  console.log("   1. MongoDB is running  → mongod");
  console.log("   2. LM Studio is open   → Load any model → Start Server on port 1234");
  console.log("   3. Open browser        → http://localhost:3000\n");
});