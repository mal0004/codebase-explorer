# Codebase Explorer

A web app that visualises any public GitHub repository — file treemap, contributor heatmap, dependency graph, and language stats — all in a single dark-mode interface.

## Features

| Panel | What it shows |
|---|---|
| **Treemap** | Files sized by byte-count, coloured by extension. Click folders to drill down. Filter with the search box. |
| **Contributors** | GitHub-style 52-week commit heatmap for the top 12 contributors. |
| **Dependencies** | Force-directed graph of `package.json` deps and devDeps (when present). |
| **Sidebar** | Stars, forks, issues, size, license, language donut chart. |

## Quick start

### 1. Install dependencies

```bash
npm install
```

### 2. (Recommended) Set a GitHub token

Without a token, GitHub's API allows **60 requests/hour**. With a token: **5 000 requests/hour**.

```bash
export GITHUB_TOKEN=ghp_xxxxxxxxxxxx
```

See [how to create a token](#getting-a-github-token) below.

### 3. Start the server

```bash
npm start
# or, for auto-reload during development:
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## Getting a GitHub token

1. Go to **GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)**
   (direct link: https://github.com/settings/tokens)
2. Click **Generate new token (classic)**
3. Give it a name (e.g. `codebase-explorer`)
4. Select **no scopes** — only public repo access is needed
5. Click **Generate token** and copy the value

Paste it into your shell before starting the server:

```bash
export GITHUB_TOKEN=ghp_your_token_here
npm start
```

Or create a `.env`-style file and source it:

```bash
echo "GITHUB_TOKEN=ghp_your_token_here" > .env.local
source .env.local && npm start
```

---

## Project structure

```
codebase-explorer/
├── server.js          # Express proxy — GitHub API + static serving
├── public/
│   ├── index.html     # App shell
│   ├── app.js         # All client logic (D3 visualisations)
│   └── style.css      # Dark theme styles
├── package.json
└── README.md
```

## API routes (server → GitHub)

| Route | Description |
|---|---|
| `GET /api/repo/:owner/:repo` | Repo metadata |
| `GET /api/repo/:owner/:repo/tree` | Full recursive file tree |
| `GET /api/repo/:owner/:repo/languages` | Language byte counts |
| `GET /api/repo/:owner/:repo/contributors` | Contributor weekly stats |
| `GET /api/repo/:owner/:repo/deps` | `package.json` contents |
| `GET /api/rate-limit` | Current API rate-limit status |

## Notes

- **Large repos**: GitHub truncates trees with more than 100 000 entries. A warning will appear in the console.
- **Contributor stats**: GitHub may return HTTP 202 (computing) on first request; the server retries automatically.
- **Port**: defaults to `3000`. Override with `PORT=8080 npm start`.
