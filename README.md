# <img src="./client/public/cloudvault.svg" width="36" height="36" align="absmiddle" alt=""> CloudVault

[![CloudVault CI](https://github.com/Harsh007engineering/CloudVault/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Harsh007engineering/CloudVault/actions/workflows/ci.yml)

CloudVault lets students open coursework on a shared lab PC without signing in to personal email. Use a username and password, preview an assignment in the browser, and share just the file your lab partner needs.

**[Open CloudVault](https://cloud-vault-file-storage.vercel.app)** · [Try the demo](https://cloud-vault-file-storage.vercel.app/#demo) · [Run locally](#run-locally) · [Deploy your own](VERCEL_DEPLOYMENT.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/images/vault-dark.png">
  <img alt="CloudVault dashboard with course folders, starred files, search and storage usage" src="./docs/images/vault-light.png" width="100%">
</picture>

Choose [Modern Light](docs/images/vault-light.png), [Modern Dark](docs/images/vault-dark.png), or **Windows XP Professional** from the theme switcher. All three use the same files, folders and account.

<details>
<summary>See the Windows XP Professional desktop</summary>

![CloudVault in XP mode with an Explorer folder tree, address bar, file tasks and Recycle Bin](docs/images/vault-xp.png)

</details>

## Try it in a lab

1. **Explore without an account.** In the [interactive demo](https://cloud-vault-file-storage.vercel.app/#demo), search for `Graph traversal.py`, star it, move it to Trash and restore it. The demo uses sample files.
2. **[Create a vault](https://cloud-vault-file-storage.vercel.app/signup).** Save the five single-use recovery codes somewhere private before leaving the signup screen. If you forget your password, you'll need an unused code to reset it.
3. **Organize your work.** Create a folder for each course. Drag files into a folder or onto a breadcrumb. When names collide, keep both copies, rename the upload or replace the existing file.
4. **Share one file.** Choose a read-only link that expires in 1 hour, 24 hours or 7 days. Add a password, check view and download counts, or revoke access early.
5. **Sign out before you leave.** Close the browser, remove downloaded copies and clear the clipboard. Use **Security Center** to sign out other devices or regenerate recovery codes.

> [!IMPORTANT]
> CloudVault ends the session and asks the browser to clear site data on sign-out. It cannot erase local downloads, print jobs, OS history or monitoring records. Files are not end-to-end encrypted.

## Working with files

| Task | What to expect |
| --- | --- |
| Upload | Track progress, cancel or retry each file. The default limits are **25 MiB per file** and **500 MiB per account**. Replacements require space for the full new file until verification finishes. |
| Preview | Read PDFs, code, Markdown and CSV, zoom or rotate images, and play supported audio and video. Text previews show up to 1 MiB. CSV tables show up to 100 rows and 40 columns. |
| Recover | Trash, called Recycle Bin in XP mode, keeps files restorable for **30 days**. They count toward quota until permanently deleted. You can also empty Trash or permanently delete an individual file. |
| Manage folders | Delete an empty folder or merge its contents into its parent. A merge keeps both files on name collisions and stops if two subfolders conflict. |
| Export | Download selected files as a ZIP or export the entire vault with its metadata from Security Center. ZIP creation uses memory on the current device. |

**Keyboard shortcuts** — `Ctrl/Cmd + K` opens commands, `/` focuses search, `Ctrl/Cmd + A` selects all, `Delete` opens the removal dialog, and `Esc` clears the selection or dismisses a dialog.

## How CloudVault works

The [React 18 client](client/src/) uses Vite and Tailwind CSS. The [Express API](server/src/app.js) uses Mongoose for account, file and quota records. Production runs on Vercel with a private Backblaze B2 bucket. Cloudflare R2 is also supported.

1. The [upload service](server/src/services/uploads.js) validates the proposed file and reserves quota atomically in MongoDB.
2. The [browser](client/src/services/transfer.js) sends the bytes straight to the bucket using a five-minute signed PUT URL. The file body bypasses the Vercel function.
3. The API checks size, content type and file signatures where applicable. It copies the verified object to a separate key before committing the file record. Failed or abandoned transfers release their reservations through rollback or scheduled cleanup.

The API checks ownership before issuing a 60-second download URL. Revoking a share blocks new requests, but an already issued URL can work until it expires. HTML, SVG and script previews are served as plain text. File signatures help identify format mismatches and do not scan for malware.

Sessions use a MongoDB-backed HTTP-only `cv.sid` cookie. The default inactivity timeout is 30 minutes, with a warning before sign-out. The admin console provides account search, quota controls, storage reconciliation, service health and audit events. Public signup creates a regular student account.

## Run locally

Use **Node.js 24**, npm and a MongoDB replica set. A standalone MongoDB server cannot run the quota transactions. The development setup works without cloud credentials.

```sh
git clone https://github.com/Harsh007engineering/CloudVault.git
cd CloudVault
npm ci
npm run setup:env
docker compose up -d --wait mongo
npm run dev
```

Open [localhost:5173](http://localhost:5173). Vite proxies `/api` to Express on port 5000. Check [local service health](http://localhost:5173/api/health) if the dashboard cannot connect.

<details>
<summary>Run MongoDB without Docker</summary>

After `npm run setup:env`, add this line to `server/.env` in place of any existing `MONGODB_URI`.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27028/cloudvault?replicaSet=rs0
```

Run `npm run db:local` instead of the Docker command. Leave it running and start `npm run dev` in a second terminal at the repository root. The helper downloads MongoDB and keeps data in `~/.cloudvault-dev/mongo-27028`. This loopback-only database has no password. Use it only on a trusted development machine.

</details>

The [setup script](scripts/prepare-env.cjs) generates missing session and maintenance secrets in the ignored `server/.env` file. See [server settings](server/.env.example) and [client settings](client/.env.example) for overrides. Local file storage uses the ignored `uploads/` directory. Keep secrets out of Git, shared folders and browser-exposed `VITE_*` variables.

## Test and deploy

Run these commands at the repository root. The browser suite uses the compiled client, so build it first.

```sh
npm run lint
npm run format:check
npm test
npm run build
npm audit
npm run test:browser
```

The [server tests](server/test/) use a real temporary MongoDB replica set and simulate S3 network responses. The [browser suite](e2e/browser.cjs) checks Modern Light, Modern Dark and XP at 320, 375, 768, 1024 and 1440 pixels. It uses Chrome on Windows and Playwright Chromium elsewhere. Install Chromium with `npx playwright install --with-deps chromium` if needed. [GitHub Actions](.github/workflows/ci.yml) also runs automated accessibility checks.

For production, follow the **[deployment checklist](VERCEL_DEPLOYMENT.md)**. It covers MongoDB Atlas, private buckets, CORS, encrypted Vercel settings, optional Turnstile, scheduled maintenance and live transfer tests. Use one provider per database and verify existing objects before switching. Production rejects local disk storage.

[Check production health](https://cloud-vault-file-storage.vercel.app/api/health) · [B2 CORS policy](infra/b2-cors.json) · [R2 CORS policy](infra/r2-cors.json) · [R2 lifecycle rules](infra/r2-lifecycle.json)
