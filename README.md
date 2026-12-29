# CloudVault

CloudVault is a React 18 and Express coursework vault for shared computers. Sign up with a username and password, store five recovery codes privately, and use either the Modern light/dark interface or Windows XP Professional mode.

**Sharing a lab machine:** avoid saving passwords. Browser previews reduce downloads. Signing out destroys the session and asks the browser to clear site data. Delete local copies, clear clipboard history and close the browser yourself. The app cannot erase OS history, print jobs or monitoring records. This service does not offer end-to-end encryption.

## Run locally

Use Node 24 and npm workspaces. Run all commands at the repository root. Transactions require a MongoDB replica set. Use Atlas or the supplied development Compose service.

```powershell
npm ci
npm run setup:env
docker compose up -d --wait mongo
npm run dev
```

Without Docker, run `npm run db:local` instead of the Compose command in a second terminal and leave it running. For this option, set `MONGODB_URI=mongodb://127.0.0.1:27028/cloudvault?replicaSet=rs0` in `server/.env`. The command downloads and starts a real MongoDB replica set on loopback with data under `~/.cloudvault-dev/mongo-27028`. Use it only on a trusted development machine. It has no database password.

Open [localhost:5173](http://localhost:5173). The dev proxy connects to 127.0.0.1:5000. The setup script creates or fills missing session and cron secrets in `server/.env`. See [server/.env.example](server/.env.example) for overrides. Avoid shared or synced folders when handling secrets. Development uploads use the ignored `uploads/` directory unless R2 is configured.

Production requires a private Backblaze B2 or Cloudflare R2 bucket, MongoDB and explicit environment settings. Select one provider per database and migrate objects before switching. [Follow the deployment checklist](VERCEL_DEPLOYMENT.md) before enabling production traffic. No account becomes an administrator through public signup.

## Where things live

| Area | Implementation |
| --- | --- |
| Unified routing | `vercel.json`, `api/index.js`, `server/src/app.js` |
| Authentication | `server/src/controllers/authController.js`, `server/src/config/session.js`, `server/src/middleware/` |
| Transfers | `client/src/services/transfer.js`, `server/src/services/uploads.js` and `storage/` |
| Organization | `server/src/routes/folders.js`, `services/trash.js`, `routes/shares.js` |
| User interface | `client/src/vault/useVault.js`, `Explorer.jsx`, `ModernVault.jsx`, `XPVault.jsx`, `client/src/landing/` |
| Operations | `server/src/services/reconcile.js`, `routes/adminRoutes.js`, `server/scripts/smoke.js` |

## Workflows

- Create nested folders, drag files or folders onto a folder or breadcrumb, or use the action menu. Deleting a folder requires it to be empty. Merging removes the folder and moves its contents to its parent. File collisions keep both copies. Conflicting subfolders stop the operation.
- Uploads have individual progress, cancellation and retry. Rename before uploading, keep both, or explicitly replace. Replacement reserves the full new size, then swaps metadata and queues the old object for removal. Replacing or trashing invalidates existing shares.
- Trash counts toward quota. Restore for 30 days, empty the bin or delete permanently. Use Security Center to manage sessions, regenerate codes, export account and file data, or delete an account.
- Use Ctrl/Cmd+K for commands, / for search, Ctrl/Cmd+A for selection, Delete to review removals and Escape to leave a dialog where dismissal is safe.
- ZIP export assembles data on the device. Use a trusted machine with enough free memory. Text previews show up to 1 MiB. Large text uses plain rendering, CSV tables are capped at 100 rows and 40 columns. File signatures check format consistency, not malware.

## Verification

```powershell
npm run lint
npm run format:check
npm test
npm run build
npm audit
npm run test:browser
```

`npm run format` applies Prettier. Tests download a temporary MongoDB binary on first use. Server integration tests use a real replica set and substitute the AWS client's network responses. Browser tests use compiled assets, an isolated local storage directory and MongoDB, and Chrome on Windows or Playwright Chromium elsewhere. Install the latter with `npx playwright install --with-deps chromium`. No cloud credentials are needed. See the deployment checklist for the separate live tests with `npm run smoke:b2` and `npm run smoke:r2`.
