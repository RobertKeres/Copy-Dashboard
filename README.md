# Copy Dashboard

Local-first web dashboard for copy-to-clipboard widgets: basic text blocks, variable templates, and list tables. Data is stored in the browser (`localStorage`).

## Requirements

- Node.js 18+ recommended (tested with Vite 5)

## Commands

```bash
npm install
npm run dev
```

Open the URL shown in the terminal (usually `http://localhost:5173`).

```bash
npm run build   # production build to dist/
npm run preview # serve dist locally
```

## Docker

### Image on GitHub Container Registry (GHCR)

This repo includes [`.github/workflows/docker-publish.yml`](.github/workflows/docker-publish.yml). It **builds and pushes** `ghcr.io/<lowercase-owner>/copy-dashboard:latest` when you push to **`main`** or **`master`**, or when you run the workflow manually (**Actions → Publish Docker image to GHCR → Run workflow**).

1. Push these files to GitHub and wait for the workflow to finish (green check on the commit).
2. Optional: on GitHub open **Packages** → **copy-dashboard** → **Package settings** → set visibility to **Public** so `docker pull` works without `docker login`.
3. On your machine:

```bash
export GHCR_OWNER=your-github-username   # lowercase, same as in the package URL
docker compose pull && docker compose up -d
```

Open **http://localhost:8081** (change with `COPY_DASHBOARD_PORT`). See [`.env.example`](.env.example).

If the package is **private**, run `docker login ghcr.io` first (GitHub PAT with `read:packages`).

### Build locally (no GitHub registry)

```bash
docker compose -f docker-compose.build.yml up --build
```

Or: `docker build -t copy-dashboard .` then `docker run --rm -p 8081:80 copy-dashboard`.

The container serves the static production build with nginx. Data still lives in the **browser** (`localStorage`), not on the server.

## Export format

Settings can export a single dashboard or the full app state as JSON (`copyDashboard.v1` schema).
