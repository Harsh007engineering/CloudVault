# CloudVault deployment checklist

Run commands from the repository root using PowerShell and Node 24. The existing Vercel project `cloud-vault` deploys `main` from `Harsh007engineering/CloudVault` at `https://cloud-vault-file-storage.vercel.app`. Vercel shows Vite, Node 24, the repository root and `client/dist`. Recheck these settings if the project moves. Update both the API allowlist and the bucket CORS policy if the domain changes.

**Before pushing or deploying**, review the scope of existing environment variables. A branch push may trigger a Preview build. Give previews their own database, session secret and private bucket or disable preview deployments until they can be isolated. Never expose production data to a preview build. Do not print or download production secrets to compare them. Check the new deployment's health before sending users to it. The previous build served the homepage but returned 404 for `/api/health`.

## 1. Authenticate and inspect before creating resources

```powershell
npm ci
npm run setup:env
git check-ignore server/.env
gh auth status
gh auth login --web
npx vercel login
npx vercel whoami
npx vercel link
# Only for the Cloudflare R2 option
npx wrangler login
npx wrangler whoami
npx wrangler r2 bucket list
```

Skip login for already authenticated services. Select the existing CloudVault Vercel project at the repository root. If none exists, create one without changing DNS. Check **Settings → Domains**. Complete challenges, MFA and account selection yourself. Stop for approval before accepting billing, changing DNS, rotating credentials, removing resources or replacing existing policies.

The local setup helper uses `crypto.randomBytes(48).toString('hex')` for each missing secret. Existing nonempty values are preserved. Keep secrets only in an ignored private `server/.env` and Vercel's encrypted secret settings. This working directory is under OneDrive. Check sync policy before adding credentials. Never print the file, include it in a support bundle or pass secrets as command arguments.

## 2. Prepare MongoDB Atlas

1. Sign in at [Atlas](https://cloud.mongodb.com/). Use an existing suitable replica set or an approved free cluster. Select a region near the function. Do not switch to paid capacity without approval.
2. Give one dedicated database user `readWrite` only on the `cloudvault` database. Allow the workstation's current IP for provisioning and approved Vercel egress addresses for runtime. Avoid unrestricted network access. If fixed egress requires a paid feature, pause for approval.
3. Choose **Connect → Drivers → Node.js**. Store the connection URI with the database name `cloudvault`, escaped credentials, TLS and retryable writes as `MONGODB_URI`. The driver supports the Atlas SRV form. A standalone MongoDB instance cannot provide the transactions required by this version.
4. For an existing deployment, back up metadata and objects. Review accounts with `role: "admin"`. The old signup logic granted this role to the first account and to the username `admin`. Confirm each administrator independently. Promote a verified account by its specific `_id` in Atlas Data Explorer by setting `role` to `admin` and incrementing `sessionVersion`. Never grant roles based on a public signup name.
5. Previous session documents used a different serialization format. Plan a signed-out migration window. Ensure users have recovery codes. If former files are on local disk, copy them to the private bucket at their recorded keys and verify sizes before switching providers. Missing ephemeral files cannot be recovered from metadata. Run the admin storage check before accepting uploads.

## 3. Choose one private storage provider

Use a separate database and bucket for each environment. Object keys in MongoDB refer to a single provider. Before switching a populated database, freeze writes, drain pending transfers and cleanup, back up the source, migrate every referenced key including trashed files, verify the copies and test on a separate deployment. Never point an existing database at a blank bucket. Keep the old bucket until verification and explicit approval for removal. The server never falls back to disk or the other provider.

### Option A. Backblaze B2 without a payment card

1. Use [Backblaze B2 signup](https://www.backblaze.com/sign-up/s3) or sign in to an existing B2 account. Complete account verification directly with Backblaze. Skip any paid plan, payment details and optional upgrades. Review [usage limits and alerts](https://www.backblaze.com/docs/cloud-storage-data-caps-and-alerts) in the account. The [free allowance](https://www.backblaze.com/cloud-storage/pricing) is shared across the account. A per-student limit does not reserve capacity with Backblaze. Leave headroom for in-flight uploads, versions and Trash.
2. Under **B2 Cloud Storage → Buckets** create a dedicated **Private** bucket. Use a unique lowercase name such as `cloudvault-files-<random-suffix>`. Enable Backblaze-managed encryption (SSE-B2) and leave Object Lock off so permanent deletion works. Record the S3 endpoint with HTTPS, for example `https://s3.us-west-004.backblazeb2.com`. The app derives the signing region from this origin.
3. Set a **custom S3 CORS policy**. The dashboard's single-origin preset allowed GET and HEAD but denied the PUT preflight in this deployment. Use [infra/b2-cors.json](infra/b2-cors.json) to allow PUT, GET and HEAD from exactly `https://cloud-vault-file-storage.vercel.app`. Inspect existing [CORS rules](https://www.backblaze.com/docs/cloud-storage-cross-origin-resource-sharing-rules) before applying the policy in step 6. Keep other required rules if the bucket already exists. Use a separate development bucket for `http://localhost:5173`. Keep the production bucket private.
4. For a new dedicated bucket, set lifecycle rules to keep only the latest version and cancel unfinished large uploads after one day where available. Never expire current files under `users/`. This client uses single PUTs. The maintenance job separately sweeps abandoned uploads. The B2 adapter lists [file versions](https://www.backblaze.com/docs/cloud-storage-s3-compatible-api-bucket-versions) and [deletes specific version IDs](https://www.backblaze.com/apidocs/s3-delete-object), including hide markers, before a permanent deletion releases quota.
5. Under **Application Keys → Add a New Application Key**, choose the one bucket, **Read and Write**, file name prefix `users/` and disable account-wide bucket listing. Use a dedicated [standard key](https://www.backblaze.com/docs/cloud-storage-application-keys) with file listing, read, write and delete access. Do not use the master key. Keep access to other buckets disabled. Copy the key ID and application key only into encrypted Vercel secrets or the ignored local environment file. Keep credentials out of source, logs, screenshots and chat.
6. For a **new dedicated bucket**, configure the B2 settings from step 4 in a private ignored environment file. The following PowerShell commands use the installed AWS SDK. Set `$vaultEnv` to the file location. Inspect the current policy first. Apply the update only after checking that it replaces no needed rules. The scoped key issued by the dashboard here had the bucket-specific `writeBuckets` permission required for this operation. If your runtime key lacks this permission, use an authorized bucket administrator for this step. Do not grant broader access to the application.

```powershell
$vaultEnv = "$HOME\.cloudvault-dev\b2\.env"
node --env-file="$vaultEnv" -e "const s=require('./server/src/services/storage/storageService'); if(process.env.STORAGE_PROVIDER!=='b2')throw Error('Set B2 first'); s.send(require('@aws-sdk/client-s3').GetBucketCorsCommand).then(r=>console.log(r.CORSRules)).catch(e=>console.error(e.name))"
# Only after reviewing the previous command and infra/b2-cors.json
node --env-file="$vaultEnv" -e "const s=require('./server/src/services/storage/storageService'); if(process.env.STORAGE_PROVIDER!=='b2')throw Error('Set B2 first'); s.send(require('@aws-sdk/client-s3').PutBucketCorsCommand,undefined,{CORSConfiguration:require('./infra/b2-cors.json')}).then(()=>console.log('CORS saved')).catch(e=>console.error(e.name))"
```

7. Use the common settings and **B2 only** commands in step 4. Skip the R2 subscription and Wrangler commands. Browser downloads apply the original filename after fetching the short-lived signed URL. B2's [documented GET overrides](https://www.backblaze.com/apidocs/s3-get-object) include content type and cache control. Allow one file's worth of browser memory per individual download.

### Option B. Cloudflare R2

Use [Cloudflare R2](https://dash.cloudflare.com/) → **Object Storage → R2**. Cloudflare requires an [active R2 subscription](https://developers.cloudflare.com/r2/get-started/). Checkout can require a payment method even with free monthly allowances. If billing is not approved, leave R2 inactive and use option A or local development. Keep public development URLs and public custom bucket domains disabled. Skip creation for an existing dedicated bucket. Do not overwrite existing rules without comparing and merging them first.

```powershell
npx wrangler r2 bucket create cloudvault-files
npx wrangler r2 bucket cors list cloudvault-files
npx wrangler r2 bucket lifecycle list cloudvault-files
npx wrangler r2 bucket cors set cloudvault-files --file infra/r2-cors.json
npx wrangler r2 bucket lifecycle set cloudvault-files --file infra/r2-lifecycle.json
npx wrangler r2 bucket cors list cloudvault-files
npx wrangler r2 bucket lifecycle list cloudvault-files
```

Edit the origin array in [infra/r2-cors.json](infra/r2-cors.json) first. The Wrangler format uses lowercase `rules` and `allowed`. The [dashboard CORS editor](https://developers.cloudflare.com/r2/buckets/cors/) uses the following equivalent JSON.

```json
[
  {
    "AllowedOrigins": ["http://localhost:5173", "https://cloud-vault-file-storage.vercel.app"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type", "Range"],
    "ExposeHeaders": ["ETag", "Content-Length", "Content-Disposition", "Content-Range"],
    "MaxAgeSeconds": 600
  }
]
```

Use exact origins without paths or trailing slashes. The browser sends no CloudVault cookies to R2. The SDK signs Content-Type and Content-Length. Browsers derive Content-Length from the file. Avoid transparent compression, URL rewriting or custom delivery domains on this path. See [R2 signed requests](https://developers.cloudflare.com/r2/api/s3/presigned-urls/).

[Lifecycle policy](infra/r2-lifecycle.json) aborts incomplete multipart uploads after 86,400 seconds across the bucket and deletes `temp/` objects after 86,400 seconds. **Do not add a blanket expiry to `users/`.** Current single PUTs use UUIDs under `users/<id>/`, then copy to a different UUID after validation. MongoDB tracks these transfers. Cleanup rechecks old PUT keys after their URLs expire. The `temp/` policy covers separately prefixed temporary data only. See [R2 lifecycle rules](https://developers.cloudflare.com/r2/buckets/object-lifecycles/).

In **R2 → Manage API tokens**, create a dedicated R2 token with **Object Read & Write → Apply to specific buckets only → cloudvault-files**. Copy the S3 Access Key ID and Secret Access Key directly into secure settings. Do not use the bearer token string or a Global API Key. Bucket management is performed separately through your authenticated CLI. The app only needs object operations and the bucket readiness/list checks.

## 4. Configure Vercel

Use **Project → Settings → Environment Variables**. Store sensitive values as secrets. The following commands prompt for input if using the [Vercel CLI](https://vercel.com/docs/cli/env). Skip existing entries. Do not replace an existing secret without approval.

```powershell
npx vercel env ls production
npx vercel env add MONGODB_URI --environment production --sensitive
npx vercel env add SESSION_SECRET --environment production --sensitive
npx vercel env add CRON_SECRET --environment production --sensitive
npx vercel env add CLIENT_URL --environment production --no-sensitive
npx vercel env add STORAGE_PROVIDER --environment production --no-sensitive

# B2 only
npx vercel env add B2_KEY_ID --environment production --sensitive
npx vercel env add B2_APPLICATION_KEY --environment production --sensitive
npx vercel env add B2_ENDPOINT --environment production --no-sensitive
npx vercel env add B2_BUCKET --environment production --no-sensitive

# R2 only
npx vercel env add R2_ACCESS_KEY_ID --environment production --sensitive
npx vercel env add R2_SECRET_ACCESS_KEY --environment production --sensitive
npx vercel env add R2_ENDPOINT --environment production --no-sensitive
npx vercel env add R2_BUCKET --environment production --no-sensitive
npx vercel env add R2_REGION --environment production --no-sensitive
```

| Name | Value |
| --- | --- |
| `CLIENT_URL` | Verified HTTPS app origin. Additional trusted origins must be listed individually, comma-separated. Prefer separate preview and production databases and buckets. |
| `STORAGE_PROVIDER` | `b2` or `r2`, selected explicitly for the build and runtime |
| `B2_ENDPOINT`, `B2_BUCKET` | Regional S3 HTTPS origin without a trailing slash, private bucket name |
| `B2_KEY_ID`, `B2_APPLICATION_KEY` | The dedicated B2 key ID and application key from option A |
| `R2_ENDPOINT` | `https://<32-hex-account-id>.r2.cloudflarestorage.com`, without bucket or trailing slash |
| `R2_BUCKET`, `R2_REGION` | `cloudvault-files`, `auto` |
| `MONGODB_URI`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Atlas URI and scoped S3 credentials from steps 2 and 3 |
| `SESSION_SECRET`, `CRON_SECRET` | Two independent 48-byte random secrets, hex encoded. Keep stable across instances. |
| `SESSION_MAX_AGE` | Optional, defaults to `1800000` ms |
| `MAX_FILE_SIZE`, `DEFAULT_STORAGE_LIMIT` | Optional byte limits, defaults `26214400` and `524288000` |
| `VITE_API_URL` | Optional, defaults to `/api` for the unified app |
| `VITE_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Optional matched pair. Only the site key is public. |
| `NODE_ENV`, `VERCEL` | Platform-provided production flags. For self-hosting use `NODE_ENV=production`. `PORT` defaults to 5000. `LOCAL_STORAGE_PATH` is development-only. |

The Vite build reads only the selected provider's storage origin for the HTML Content Security Policy. The endpoint is public. Never prefix storage credentials or any secret with `VITE_`. Rebuild after changing the endpoint or site key. A production deployment must be served over HTTPS. Do not trust arbitrary `*.vercel.app` previews.

**Optional Turnstile.** In Cloudflare Turnstile create a Managed widget restricted to the actual app hostnames. Add the public site key and encrypted secret together, then redeploy. With local Vite use the same pair in `server/.env`. The app challenges signup, login and each recovery request and validates tokens through [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) against the configured hostname. Test all flows before requiring it for students.

**Optional custom domain.** Obtain approval before editing DNS or buying any feature. Use Vercel's domain verification records, verify HTTPS and select Full (strict) if proxying through Cloudflare. Bypass caching for `/api/*`. Match WAF rate limits to the auth, recovery, share and upload-init paths. Test shared campus NAT addresses for false positives. Avoid caching or logging signed query strings, passwords, request bodies and share tokens.

## 5. Verify, publish and monitor

Set the Vercel project root to the repository root. Use Node 24, `npm ci --include=dev`, `npm run build` and `client/dist`. The API entry is `api/index.js`. Do not deploy the client folder as a second project. With [clean URLs enabled](https://vercel.com/docs/frameworks/frontend/vite), the rewrite destinations must be `/api` and `/`. After deployment, verify that direct navigation to `/login` returns the app, `/api/auth/me` without a cookie returns a JSON 401 and `/api/health` returns JSON. A successful response at `/api` alone does not verify nested routes.

```powershell
npm run lint
npm run format:check
npm test
npm run build
npm run test:browser
npm audit
git status --short --branch
git diff --cached --name-only
git diff --cached --check
git ls-files -- '*/.env' '.env' 'uploads/*' '*/uploads/*' '*.pem' '*.key'
git push -u origin refactor/cloudvault-production
```

Check the outgoing commits before the push. Merge through review and the Git integration, or deploy the verified local branch explicitly with `npx vercel --prod`. Do not use both deployment paths for the same release. Production secrets must never be shared with untrusted previews. The checked-in GitHub workflow runs on push and pull request.

For the live check, configure the ignored `server/.env` with the verified production origin as `CLIENT_URL`, the selected storage provider, its dedicated endpoint, bucket and credentials, and an authorized replica set URI. A separate local replica set is sufficient for the temporary smoke-test owner. The deployed MongoDB is checked independently through readiness. Keep the local HTTP origin out of production's API allowlist. The runner writes and removes its own temporary account and object. It does not change existing accounts or keys.

```powershell
$origin = 'https://cloud-vault-file-storage.vercel.app'
Invoke-RestMethod "$origin/api/health"
# Run only the command matching the selected provider
npm run smoke:b2 -- $origin
# If B2 settings are in a separate private file, use this instead
# node --env-file="$vaultEnv" server/scripts/smoke.js b2 $origin
# npm run smoke:r2 -- $origin
```

Expect HTTP 200, `data.database=connected`, `data.storageProvider` matching `b2` or `r2` and `data.storageReady=true`. The smoke test exercises CORS preflight, a signed 5 MiB PUT, HEAD, signature sniffing, verified copy, a signed GET, sample preview, removal and quota accounting. It checks the deployed health endpoint separately. Finally, in a real browser, register a test student, save the five codes privately, upload a 5–25 MiB PDF, preview, download, permanently delete, confirm the quota, and sign out. Test a reused recovery code and a revoked link. Never record credentials or signed URLs in screenshots.

### Operations

- `GET /api/maintenance` accepts only a matching Bearer `CRON_SECRET`. [Vercel Cron](https://vercel.com/docs/cron-jobs/manage-cron-jobs) invokes it daily at 03:18 UTC. Check cron logs for 401 or 5xx. On self-hosting configure an equivalent scheduler.
- Each pass retries stale delete locks, releases expired reservations, processes queued object cleanup and purges eligible trash in bounded batches. Restore closes after 30 days. Physical deletion can lag until the next successful run. Repeat maintenance for a backlog and tune frequency only within approved plan limits.
- The administrator storage check compares file and reservation totals and scans dedicated bucket keys older than one day. Review results before reconciliation. Repair queues orphan deletion and adjusts usage. Recovery and administrative request events retain identifiers and action names for 90 days. Large scans and account erasure may require retries within function time limits.
- Share links are read-only. Revocation stops new requests. Issued object URLs expire in 60 seconds and cannot retract saved copies. Counts measure authorized view and download requests.
- If probes fail, check Atlas network access and replica-set support, account endpoint, bucket scope, build-time CSP and CORS. Do not fall back to local production disk. Keep the last reviewed deployment and a backup available for rollback.
