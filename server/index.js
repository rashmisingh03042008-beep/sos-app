import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";
import db from "./db.js";

const app = express();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET;
const production = process.env.NODE_ENV === "production";
const __dirname = path.dirname(fileURLToPath(import.meta.url));

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.warn("WARNING: Set JWT_SECRET to a random value of at least 32 characters in .env");
}
const secret = JWT_SECRET || "development-only-secret-change-before-deploy-123456789";

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false });
const sosLimiter = rateLimit({ windowMs: 60 * 1000, limit: 3, standardHeaders: "draft-7", legacyHeaders: false });

function signInCookie(res, user) {
  const token = jwt.sign({ id: user.id }, secret, { expiresIn: "7d" });
  res.cookie("safeher_token", token, {
    httpOnly: true, secure: production, sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000, path: "/"
  });
}
function requireAuth(req, res, next) {
  try {
    const token = req.cookies.safeher_token;
    if (!token) return res.status(401).json({ error: "Please sign in." });
    req.user = jwt.verify(token, secret);
    next();
  } catch {
    return res.status(401).json({ error: "Session expired. Please sign in again." });
  }
}
function validPhone(phone) {
  return /^\+[1-9]\d{7,14}$/.test(phone);
}
function sendSms(to, body) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER } = process.env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM_NUMBER) {
    return Promise.resolve({ mode: "demo", detail: "SMS provider is not configured; no SMS was sent." });
  }
  return import("twilio").then(({ default: twilio }) => {
    const client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
    return client.messages.create({ to, from: TWILIO_FROM_NUMBER, body });
  });
}

app.get("/api/health", (_req, res) => res.json({ ok: true, app: "SafeHer API" }));

app.post("/api/auth/register", authLimiter, async (req, res) => {
  const { name, email, password } = req.body || {};
  if (typeof name !== "string" || name.trim().length < 2 || name.length > 70)
    return res.status(400).json({ error: "Enter a name with at least 2 characters." });
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: "Enter a valid email address." });
  if (typeof password !== "string" || password.length < 10)
    return res.status(400).json({ error: "Password must be at least 10 characters." });
  try {
    const hash = await bcrypt.hash(password, 12);
    const info = db.prepare("INSERT INTO users (name,email,password_hash) VALUES (?,?,?)")
      .run(name.trim(), email.toLowerCase().trim(), hash);
    const user = { id: Number(info.lastInsertRowid), name: name.trim(), email: email.toLowerCase().trim() };
    signInCookie(res, user);
    res.status(201).json({ user });
  } catch (e) {
    if (String(e).includes("UNIQUE")) return res.status(409).json({ error: "That email is already registered." });
    res.status(500).json({ error: "Could not create account." });
  }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(String(email || "").toLowerCase().trim());
  if (!user || typeof password !== "string" || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ error: "Email or password is incorrect." });
  signInCookie(res, user);
  res.json({ user: { id: user.id, name: user.name, email: user.email } });
});

app.post("/api/auth/logout", (_req, res) => {
  res.clearCookie("safeher_token", { httpOnly: true, secure: production, sameSite: "lax", path: "/" });
  res.json({ ok: true });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  const user = db.prepare("SELECT id,name,email FROM users WHERE id = ?").get(req.user.id);
  if (!user) return res.status(401).json({ error: "Account not found." });
  res.json({ user });
});

app.get("/api/contacts", requireAuth, (req, res) => {
  const contacts = db.prepare("SELECT id,name,phone,created_at FROM contacts WHERE user_id = ? ORDER BY id DESC").all(req.user.id);
  res.json({ contacts });
});
app.post("/api/contacts", requireAuth, (req, res) => {
  const { name, phone } = req.body || {};
  if (typeof name !== "string" || name.trim().length < 2 || name.length > 70)
    return res.status(400).json({ error: "Enter a valid contact name." });
  if (typeof phone !== "string" || !validPhone(phone.trim()))
    return res.status(400).json({ error: "Use international phone format, e.g. +919876543210." });
  const count = db.prepare("SELECT COUNT(*) AS n FROM contacts WHERE user_id = ?").get(req.user.id).n;
  if (count >= 5) return res.status(400).json({ error: "You can add up to 5 trusted contacts." });
  const info = db.prepare("INSERT INTO contacts (user_id,name,phone) VALUES (?,?,?)")
    .run(req.user.id, name.trim(), phone.trim());
  res.status(201).json({ contact: db.prepare("SELECT id,name,phone FROM contacts WHERE id = ?").get(info.lastInsertRowid) });
});
app.delete("/api/contacts/:id", requireAuth, (req, res) => {
  const result = db.prepare("DELETE FROM contacts WHERE id = ? AND user_id = ?").run(Number(req.params.id), req.user.id);
  if (!result.changes) return res.status(404).json({ error: "Contact not found." });
  res.json({ ok: true });
});

app.get("/api/sos/history", requireAuth, (req, res) => {
  const events = db.prepare("SELECT id,latitude,longitude,accuracy,created_at,status,provider_message FROM sos_events WHERE user_id = ? ORDER BY id DESC LIMIT 30").all(req.user.id);
  res.json({ events });
});

app.post("/api/sos", requireAuth, sosLimiter, async (req, res) => {
  const { latitude, longitude, accuracy } = req.body || {};
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180)
    return res.status(400).json({ error: "A valid GPS location is required." });
  const contacts = db.prepare("SELECT name,phone FROM contacts WHERE user_id = ?").all(req.user.id);
  if (!contacts.length) return res.status(400).json({ error: "Add at least one trusted contact before activating SOS." });

  const user = db.prepare("SELECT name FROM users WHERE id = ?").get(req.user.id);
  const mapLink = `https://maps.google.com/?q=${latitude},${longitude}`;
  const message = `EMERGENCY SOS: ${user.name} may need help. Last shared location: ${mapLink}. Please contact them and check their safety.`;
  const results = [];
  for (const contact of contacts) {
    try {
      const result = await sendSms(contact.phone, message);
      results.push({ name: contact.name, status: result.mode === "demo" ? "demo" : "submitted" });
    } catch (err) {
      console.error("SMS send failed:", err.message);
      results.push({ name: contact.name, status: "failed" });
    }
  }
  const allDemo = results.every(r => r.status === "demo");
  const anySubmitted = results.some(r => r.status === "submitted");
  const status = anySubmitted ? "submitted" : allDemo ? "demo" : "failed";
  const detail = allDemo ? "Demo only: no SMS was sent. Configure Twilio to enable real SMS." :
    anySubmitted ? "SMS submitted to provider; delivery is not guaranteed." : "SMS could not be submitted.";
  const info = db.prepare(`INSERT INTO sos_events (user_id,latitude,longitude,accuracy,status,provider_message)
    VALUES (?,?,?,?,?,?)`).run(req.user.id, latitude, longitude, Number.isFinite(accuracy) ? accuracy : null, status, detail);
  res.status(201).json({ eventId: Number(info.lastInsertRowid), status, detail, mapLink, results });
});

if (production) {
  const dist = path.resolve(__dirname, "../dist");
  app.use(express.static(dist));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.listen(PORT, () => console.log(`SafeHer API running on http://localhost:${PORT}`));
