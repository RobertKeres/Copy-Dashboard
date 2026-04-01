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

Build and run with Compose (serves on **http://localhost:8080** by default):

```bash
docker compose up --build
```

Override the host port: `COPY_DASHBOARD_PORT=3000 docker compose up --build`.

Or build and run the image directly:

```bash
docker build -t copy-dashboard .
docker run --rm -p 8080:80 copy-dashboard
```

The container serves the static production build with nginx. Data still lives in the **browser** (`localStorage`), not on the server.

## Export format

Settings can export a single dashboard or the full app state as JSON (`copyDashboard.v1` schema).
