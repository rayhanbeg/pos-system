# Counterpoint POS

A single shop point of sale built with React, Vite, Redux Toolkit, Express, MongoDB and Mongoose. Client and server install and run independently. Prices and balances are stored as integer paisa; report dates use `Asia/Dhaka`.

## Requirements

- Node.js and npm supported by Vite 7
- MongoDB Atlas or a MongoDB replica set (transactions do not work on a standalone server)
- Cloudinary credentials for signed product and shop logo uploads

## Local development

Install each app and copy its own environment template. Replace the server placeholders before starting it. To enable image uploads, set the Cloudinary cloud name in both env files and the API key and secret in the server env file. On a new database, open the client to create the first administrator; the setup page is available only while the users collection is empty.

**Terminal 1 - server:**

```powershell
cd server
npm install
Copy-Item .env.example .env
# Edit .env: set MONGO_URI and a random JWT_SECRET with at least 32 characters.
npm run dev
```

**Terminal 2 - client:**

```powershell
cd client
npm install
Copy-Item .env.local.example .env.local
# Edit .env.local if the API or Cloudinary cloud name differs from its local value.
npm run dev
```

The client opens at `http://localhost:5173`; the server listens at `http://localhost:5000`. The default client API URL is `http://localhost:5000/api`; the server CORS URL must be `http://localhost:5173`. The first administrator is created through the one-time setup form. User passwords are hashed with bcrypt. Administrators can create staff accounts and issue one-time temporary passwords from User management. Temporary passwords require a change at first sign-in; password changes and resets invalidate existing sessions.

For bash shells, use `cp .env.example .env` in `server` and `cp .env.local.example .env.local` in `client`.

MongoDB must be Atlas or a replica set. For local MongoDB, start `mongod` with `--replSet rs0` and run `rs.initiate()` once in `mongosh`.

## Environment variables

`server/.env.example` documents the server settings, including the replica-set URI, session cookie, CORS origin, rate limits, trusted proxy count and Cloudinary secrets. `MONGODB_TEST_URI` is only for integration tests.

`client/.env.local.example` contains only browser-safe values: `VITE_API_URL` and the public Cloudinary cloud name. Never put JWT, Cloudinary API key or Cloudinary API secret values in a client env file. Vite embeds `VITE_` values in the browser bundle.

## Production deployment

1. Create an Atlas database or replica set. Use a dedicated database user with access only to this database, restrict its IP allowlist to the API host, and configure automated backups.

2. Build the client independently. Set production values in the ignored `client/.env.local` before building:

   ```dotenv
   VITE_API_URL=https://pos.example.com/api
   VITE_CLOUDINARY_CLOUD_NAME=your_public_cloud_name
   ```

   ```sh
   cd client
   npm install
   npm run build
   ```

   Publish `client/dist` to a static web server with the SPA fallback shown below.

3. Configure `server/.env` on the API host. Use HTTPS, a fresh random JWT secret, and the exact browser origin for `CLIENT_URL`:

   ```dotenv
   NODE_ENV=production
   PORT=5000
   MONGO_URI=mongodb+srv://pos_user:URL_ENCODED_PASSWORD@cluster.example.mongodb.net/retail_pos?retryWrites=true&w=majority
   JWT_SECRET=REPLACE_WITH_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS
   JWT_EXPIRES_IN=8h
   CLIENT_URL=https://pos.example.com
   COOKIE_SECURE=true
   TRUST_PROXY=1
   API_RATE_LIMIT=1200
   LOGIN_RATE_LIMIT=10
   CLOUDINARY_CLOUD_NAME=your_public_cloud_name
   CLOUDINARY_API_KEY=server_only_api_key
   CLOUDINARY_API_SECRET=server_only_api_secret
   ```

   `TRUST_PROXY=1` is appropriate only with exactly one trusted reverse proxy. Configure the correct hop count for your topology. Production startup rejects non-HTTPS client origins and insecure cookies.

4. Install and run the server independently, under a process manager such as systemd:

   ```sh
   cd server
   npm install --omit=dev
   npm start
   ```

   MongoDB transaction support is checked during server startup. Create the first administrator through the one-time setup page after deploying the client.

5. Terminate TLS at the trusted proxy, serve the client and proxy `/api/` to the server. Keep the client and API on the same site for the session cookie, restrict API access at the firewall, and forward the real client IP and HTTPS protocol headers.

6. Check `/api/health`, sign in, print an invoice, and test a sale and return with a dedicated product before opening the shop.

### Example Nginx routing

Replace the domain and certificate paths with your values:

```nginx
server {
    listen 80;
    server_name pos.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name pos.example.com;
    ssl_certificate /etc/letsencrypt/live/pos.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/pos.example.com/privkey.pem;
    root /var/www/counterpoint/client/dist;
    index index.html;

    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    add_header Content-Security-Policy "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://api.cloudinary.com; upgrade-insecure-requests" always;

    location /api/ {
        proxy_pass http://127.0.0.1:5000/api/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## Tests

Run the server and shared logic test suite from the server directory:

```sh
cd server
npm test
```

MongoDB integration tests cover simultaneous first-admin setup from an empty users collection, temporary-password changes and resets, API role enforcement, last-active-admin protection, competing sales for the final unit, returns/voids and reporting. Set `MONGODB_TEST_URI` to a disposable replica-set database whose name contains `test` to run them; they are skipped when it is unset. The auth flow test clears the User collection and setup lock in that database before and after it runs.

Report **sales** include VAT and are reduced by returns and voids on the day those actions are recorded. **Revenue** excludes VAT and applies discounts across item snapshots. **Profit** is revenue less purchase-snapshot cost for net units. Payment totals are collections less refunds by method. Stock value and due lists show current balances regardless of the selected sales date range.

## Known gaps and operational risks

- There are no npm lockfiles yet. Generate and commit a separate lockfile in each app before production so installs are repeatable and dependency updates can be reviewed.
- MongoDB-backed tests require a dedicated replica-set URI and should pass before live sales are enabled.
- Tablet/mobile breakpoints are implemented, but check the production build in a browser on target devices before rollout.
- Payment methods are recorded manually; there is no provider integration or payment reconciliation feed.
- Rate limiting uses process memory. Keep one API process or add a shared store before scaling beyond one process.
- Configure Cloudinary account access and retention, and test the database backup restore procedure.

