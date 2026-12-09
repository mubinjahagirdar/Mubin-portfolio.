# Portfolio Setup, OAuth Credentials & Deployment Guide

This portfolio runs as a **Node.js + SQLite (`node:sqlite`)** full-stack application with zero external `npm` dependencies (requires Node.js v22+ — verified on Node v26.14.0), and also falls back cleanly to `portfolio.json` / `portfolio-data.js` when served statically.

---

## 1. Quick Local Start

1. Open `vanilla-portfolio/` and copy `.env.example` to `.env`:
   ```powershell
   copy .env.example .env
   ```
2. Edit `.env` and set a strong `ADMIN_PASSWORD` and `SESSION_SECRET` (32+ random characters).
3. Start the backend server:
   ```powershell
   node server.js
   ```
   (Or double-click `start-portfolio.bat`.)
4. Open `http://localhost:8080` for the portfolio and `http://localhost:8080/admin.html` for the Owner Admin Dashboard.

On first boot, `db.js` automatically creates `data/portfolio.db`, seeds your existing content from `portfolio.json`, and runs an initial public repository sync for `GITHUB_USERNAME` (`mubinjahagirdar`).

---

## 2. GitHub OAuth, Two-Way Writes & Webhooks

Public repository reading (`GET /users/mubinjahagirdar/repos`) works immediately without credentials. To enable **GitHub OAuth login**, **creating repositories**, **uploading files**, **pushing updates**, and **webhooks**:

1. Go to **GitHub -> Settings -> Developer settings -> OAuth Apps -> New OAuth App**.
2. Set:
   - **Homepage URL**: `http://localhost:8080` (or your deployed HTTPS URL)
   - **Authorization callback URL**: `http://localhost:8080/api/oauth/github/callback` (or `https://your-domain.com/api/oauth/github/callback`)
3. Copy **Client ID** and **Client Secret** into `.env`:
   ```env
   GITHUB_USERNAME=mubinjahagirdar
   GITHUB_CLIENT_ID=your_client_id
   GITHUB_CLIENT_SECRET=your_client_secret
   GITHUB_WEBHOOK_SECRET=your_random_webhook_secret
   ```
4. Restart `node server.js`, sign in at `/admin.html`, and click **Connect GitHub OAuth**.
5. **Webhooks**: GitHub requires a publicly reachable HTTPS URL (`PUBLIC_BASE_URL=https://your-domain.com`) to deliver webhook events to `POST /api/webhooks/github`. When `PUBLIC_BASE_URL` and `GITHUB_WEBHOOK_SECRET` are set, you can register a repo webhook directly from the Projects tab in `/admin.html`. While running locally without a public URL, scheduled background sync (`SYNC_INTERVAL_MINUTES=30`) acts as the automatic fallback.

---

## 3. LinkedIn OAuth & API Restrictions

1. Go to the [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps) and create an app.
2. Under **Products**, request:
   - **Sign In with LinkedIn using OpenID Connect** (provides `openid`, `profile`, `email`)
   - *(Optional)* **Share on LinkedIn** (provides `w_member_social` for publishing feed posts)
3. Under **Auth -> Authorized redirect URLs**, add:
   - `http://localhost:8080/api/oauth/linkedin/callback` (or `https://your-domain.com/api/oauth/linkedin/callback`)
4. Put your credentials in `.env`:
   ```env
   LINKEDIN_CLIENT_ID=your_linkedin_client_id
   LINKEDIN_CLIENT_SECRET=your_linkedin_client_secret
   LINKEDIN_SCOPES=openid profile email
   ```
   *(If you enabled Share on LinkedIn, use `LINKEDIN_SCOPES=openid profile email w_member_social`.)*

### What LinkedIn Officially Allows vs Restricts
- **Supported**: OAuth sign-in, verifying basic identity (`name`, `email`, `picture`), and publishing share posts (`w_member_social`) or launching the official LinkedIn share dialog.
- **Restricted by LinkedIn**: Public LinkedIn developer apps cannot read or write a member's **Certifications**, **Education**, **Experience**, or **Skills** sections directly. This portfolio never scrapes LinkedIn pages or fakes profile mutations. Instead, `/admin.html` provides **Certificate PDF/Image upload**, **JSON/CSV certificate import with duplicate prevention**, and **Share on LinkedIn** post workflows.

---

## 4. Security & Deployment Notes

- **Never commit `.env`, `data/`, or `uploads/`** — `.gitignore` already excludes them.
- **GitHub Pages vs Dynamic Backend**:
  - `https://mubinjahagirdar.github.io/Mubin-portfolio./` is hosted on **GitHub Pages**, which only serves **static** files and cannot run `server.js`, SQLite, or store OAuth client secrets.
  - To run the full dynamic portfolio + Admin Dashboard + OAuth + Webhooks in production, deploy `vanilla-portfolio/` to a Node.js host with persistent storage (e.g., **Render**, **Railway**, **Fly.io**, or a VPS), set your `.env` environment variables in that host's dashboard, and point `PUBLIC_BASE_URL` to your deployed HTTPS URL.
  - If you still want to keep GitHub Pages updated with your latest static snapshot, click **Export portfolio.json** inside `/admin.html` and commit the updated static files (`*.html`, `styles.css`, `app.js`, `portfolio.json`, `assets/`) to your `Mubin-portfolio.` repository (never committing `.env`, `data/`, or secrets).
