# SafeHer — Women Safety SOS PWA (SW-18)

A hackathon-ready full-stack Progressive Web App with:
- User registration and sign-in (bcrypt password hashing, httpOnly session cookie)
- Trusted contacts (up to 5, international phone format)
- Browser GPS location check
- SOS flow with confirmation, location link and emergency message
- SOS history
- Installable PWA shell and basic offline app-shell caching
- Optional Twilio SMS integration; without Twilio the app explicitly runs in demo mode

## Requirements
- Node.js 20 LTS or newer
- npm
- A modern browser
- HTTPS for GPS outside localhost

## Setup (Windows / macOS / Linux)

1. Extract the ZIP and open the `women-safety-sos` folder in VS Code.
2. Open a terminal in that folder.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Copy `.env.example` to `.env`.

   Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```

   macOS/Linux:
   ```bash
   cp .env.example .env
   ```

5. Edit `.env`. Set `JWT_SECRET` to a long random secret (at least 32 characters). Keep Twilio values blank for demo mode.
6. Start frontend and backend:

   ```bash
   npm run dev
   ```

7. Open http://localhost:5173

The SQLite database is created automatically at `data/safeher.sqlite`.

## Test the app
1. Register an account with a valid email and password (minimum 10 characters).
2. Open **Trusted contacts** and add a contact using E.164 format, e.g. `+919876543210`.
3. Open **Overview** and select **Check my location**. Allow browser location permission.
4. Press SOS and confirm. The event will be saved in SOS history.
5. With no Twilio credentials, the result must say **Demo only: no SMS was sent**. This is intentional and prevents a fake delivery claim.

## Enable real SMS (optional)
Create/configure a Twilio account and a sender number that is permitted to send to your destination countries. Add these server-side values to `.env`:
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_FROM_NUMBER`

Restart the server. Never put these secrets in React code, GitHub, or the browser. Provider acceptance is not the same as handset delivery; the UI says "submitted" rather than "delivered".

For an actual hackathon demo, use your own test number or numbers whose owners have explicitly agreed to receive test alerts. Do not repeatedly send test messages.

## Production build

```bash
npm run build
```

Set `NODE_ENV=production`, a strong `JWT_SECRET`, and `PORT` on your hosting provider, then run:

```bash
npm start
```

Deploy the Node server and built frontend together on a host that supports persistent disk storage. SQLite needs a persistent volume; ephemeral serverless filesystems can lose the database. Use HTTPS in production.

## Important limitations / safety notes
- This MVP sends a one-time location snapshot when SOS is activated. It does not provide continuous live tracking or guaranteed background location updates.
- A PWA cannot guarantee delivery while offline, closed, or suspended by the operating system.
- Browser GPS requires user permission and HTTPS (localhost is allowed for development).
- The app does not automatically call emergency services. In India, call 112 directly when safe and appropriate.
- Test with consenting contacts only. Protect the database and backups because they contain personal contact and location information.
- Before real public deployment, add email verification, account recovery, stronger CSRF protections, audit logging, retention/deletion controls, privacy policy, consent screens, monitoring, and security review.
- This is a support tool, not a substitute for emergency services.
