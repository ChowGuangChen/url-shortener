# URL Shortener (system design practice)

A URL shortener built to learn system design with real infrastructure. You give it a long URL, it gives back a short code, and visiting `/{code}` redirects to the original URL.

The app is small on purpose. The point is the pieces around it:

```
client → Nginx :8080 → app1 :8001 / app2 :8002 / app3 :8003 → Redis (cache) → Postgres
```

| Piece | Job |
|---|---|
| **Nginx** | load balancer: spreads requests over 3 app instances, retries if one dies, rate limits by IP |
| **3 Next.js instances** | the same code running three times, each with its own name and port |
| **Redis (Memurai)** | shared cache so most redirects never touch the database |
| **PostgreSQL** | the permanent copy of all data (links, users, API keys) |

What it demonstrates: load balancing, caching and cache invalidation, surviving a dead cache, REST API design, API key authentication, owner-only authorization, rate limiting and CORS.

## API

| Method | URL | Does | Success |
|---|---|---|---|
| GET | `/{code}` | redirect (public, no key) | 302 |
| POST | `/api/v1/links` | create a link | 201 |
| GET | `/api/v1/links?page&limit&sort&order` | list your links | 200 |
| GET | `/api/v1/links/{code}` | one link | 200 |
| PATCH | `/api/v1/links/{code}` | change the URL | 200 |
| DELETE | `/api/v1/links/{code}` | delete | 204 |

All `/api/v1` calls need the header `Authorization: Bearer sk_...`.
Errors: 400 bad input, 401 no or bad key, 403 not yours, 404 missing, 429 rate limited.

---

## Setup (one time)

### 1. Install

- **Node.js** and this project's dependencies: `npm install`
- **PostgreSQL** (remember the password you choose)
- **Memurai Developer** (Redis for Windows): `winget install -e --id Memurai.MemuraiDeveloper`, run from an **admin** PowerShell
- **Nginx**: zip from nginx.org, extracted to `C:\nginx\nginx-1.30.9`

### 2. Config file

Create `.env.local` in the project root (no quotes, no spaces around `=`):

```
DATABASE_URL=postgres://postgres:YOUR_PASSWORD@localhost:5432/shortener
REDIS_URL=redis://127.0.0.1:6379
```

### 3. Create the database

Open **SQL Shell (psql)** from the Start menu, press Enter through the prompts, type your password, then:

```sql
CREATE DATABASE shortener;
\c shortener
```

Then create the tables (`users`, `api_keys`, `links`) with the SQL from your notes.

### 4. Create users and API keys

```powershell
node --env-file=.env.local scripts/create-key.mjs alice
node --env-file=.env.local scripts/create-key.mjs bob
node --env-file=.env.local scripts/create-key.mjs boss admin
```

Each prints a key starting with `sk_`. **It is shown once**, so save all three somewhere.

### 5. Nginx config

Replace `C:\nginx\nginx-1.30.9\conf\nginx.conf` with:

```nginx
events {}
http {
  limit_req_zone $binary_remote_addr zone=per_ip:10m rate=50r/s;
  limit_req_status 429;

  upstream PORTS {
    # least_conn;
    server 127.0.0.1:8001;
    server 127.0.0.1:8002;
    server 127.0.0.1:8003;
    keepalive 32;
  }
  server {
    listen 8080;
    location / {
      # limit_req zone=per_ip burst=100 nodelay;   # comment out before benchmarking
      proxy_pass http://PORTS;
      proxy_http_version 1.1;
      proxy_set_header Connection "";
    }
  }
}
```

Use `127.0.0.1`, not `localhost`. `#` starts a comment.

---

## Run it (every time)

You need **5 things running**. Postgres and Memurai are Windows services (they start by themselves). The rest need terminals.

| # | What | Where | Command |
|---|---|---|---|
| 1 | Postgres | background service | check: `Get-Service postgresql*` |
| 2 | Memurai (Redis) | background service | check: `Get-Service Memurai` (start with `Start-Service Memurai` in an **admin** PowerShell) |
| 3 | app1 | terminal 1 (project folder) | `$env:INSTANCE="app1"; npx next start -p 8001` |
| 4 | app2 | terminal 2 | `$env:INSTANCE="app2"; npx next start -p 8002` |
| 5 | app3 | terminal 3 | `$env:INSTANCE="app3"; npx next start -p 8003` |
| 6 | Nginx | terminal 4 (`C:\nginx\nginx-1.30.9`) | `.\nginx.exe -t` then `start nginx` (**once**) |
| 7 | Your commands | terminal 5 (project folder) | everything under "See it work" |

**Before the apps:** run `npm run build` in the project folder. After **any code change**, rebuild and restart all 3 apps. `$env:` values last as long as that terminal is open.

Nginx: `.\nginx.exe -s reload` applies config changes, `.\nginx.exe -s stop` stops it, `taskkill /F /IM nginx.exe` kills stray copies.

---

## See it work

Save a key first. Use `curl.exe`, not `curl`, in PowerShell:

```powershell
$key = "sk_...paste alice's key..."
```

Put `{"url":"https://example.com"}` in a file called `body.json` (JSON in files avoids PowerShell quote problems).

**Create a link** (expect 201, and a `code` in the body):
```powershell
curl.exe -i -X POST localhost:8080/api/v1/links -H "Authorization: Bearer $key" -H "Content-Type: application/json" -d "@body.json"
```

**Follow the redirect** (expect 302 and `Location: https://example.com`):
```powershell
curl.exe -i localhost:8080/CODE
```

**Watch load balancing and the cache.** Six requests: `X-Served-By` should rotate app1, app2, app3, and `X-Cache` should go MISS once, then HIT:
```powershell
1..6 | % { curl.exe -s -i localhost:8080/CODE | Select-String "X-Served-By","X-Cache" }
```

**List, update, delete:**
```powershell
curl.exe -i "localhost:8080/api/v1/links?page=1&limit=5" -H "Authorization: Bearer $key"
curl.exe -i -X PATCH localhost:8080/api/v1/links/CODE -H "Authorization: Bearer $key" -H "Content-Type: application/json" -d "@patch.json"
curl.exe -i -X DELETE localhost:8080/api/v1/links/CODE -H "Authorization: Bearer $key"
```

**Security checks:**
```powershell
curl.exe -i localhost:8080/api/v1/links                      # no key: 401
curl.exe -i localhost:8080/api/v1/links/BOBS_CODE -H "Authorization: Bearer $key"   # alice on bob's link: 403
1..70 | % { curl.exe -s -o NUL -w "%{http_code}`n" localhost:8080/api/v1/links -H "Authorization: Bearer $key" } | Group-Object | Select-Object Name, Count   # ~60 x 200, rest 429
curl.exe -i -X OPTIONS localhost:8080/api/v1/links -H "Origin: http://localhost:3001" -H "Access-Control-Request-Method: GET"   # CORS headers present
```

### Break things on purpose

| Experiment | How | What you should see |
|---|---|---|
| Kill an app | Ctrl+C in the app2 terminal during a load test | 0 failed requests, Nginx retries elsewhere |
| Kill the cache | `Stop-Service Memurai` (admin) | redirects still work, `X-Cache: BYPASS` |
| Slow server | restart app3 with `$env:DELAY_MS="5000"` | round-robin collapses, `least_conn` copes |
| Stale cache | redirect, PATCH, redirect again | new URL immediately (invalidated on write) |

### Load test

Comment out `limit_req` in Nginx first, and run it twice (the first run is warm-up):
```powershell
npx autocannon -c 50 -d 10 --renderStatusCodes http://localhost:8080/CODE
```
Read **Req/Sec Avg** (throughput) and the **50%** and **99%** latency columns (p50 and p99).

### Inspect the cache and database

```powershell
memurai-cli ping            # PONG
```
Inside `memurai-cli`: `KEYS *`, `GET link:CODE`, `TTL link:CODE`, `DEL link:CODE`.
In psql: `\dt`, `SELECT * FROM links;`, `SELECT * FROM users;`.

---

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| 500 on any route | read the error in the **app terminals**, not in curl |
| `X-Cache: BYPASS` | Memurai stopped, or restart the apps so they reconnect |
| `nginx.pid` not found | Nginx isn't running: run `.\nginx.exe -t`, check `logs\error.log` |
| Loop prints nothing | wrong (case-sensitive) code, or Nginx down: run one `curl.exe -i` without the filter |
| Still slow after removing `DELAY_MS` | the variable stays set in that terminal: `Remove-Item Env:DELAY_MS` or open a new one |
| Code change has no effect | `npm run build` and restart all 3 apps |