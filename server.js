const express = require('express');
const axios = require('axios');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

const github = axios.create({
  baseURL: 'https://api.github.com',
  headers: {
    Accept: 'application/vnd.github.v3+json',
    'User-Agent': 'codebase-explorer/1.0',
    ...(GITHUB_TOKEN && { Authorization: `token ${GITHUB_TOKEN}` }),
  },
  timeout: 30000,
});

app.use(express.static(path.join(__dirname, 'public')));

// Wrap handler: forward rate-limit headers, normalize errors
function wrap(fn) {
  return async (req, res) => {
    try {
      const result = await fn(req);
      const RATE_HEADERS = [
        'x-ratelimit-limit',
        'x-ratelimit-remaining',
        'x-ratelimit-reset',
        'x-ratelimit-used',
      ];
      RATE_HEADERS.forEach((h) => {
        if (result.headers[h]) res.setHeader(h, result.headers[h]);
      });
      res.json(result.data);
    } catch (err) {
      const status = err.response?.status || 500;
      const message = err.response?.data?.message || err.message;
      console.error(`[GitHub API] ${status} ${message}`);
      res.status(status).json({ error: message });
    }
  };
}

// GET /api/repo/:owner/:repo  →  repo metadata
app.get('/api/repo/:owner/:repo', wrap(({ params: { owner, repo } }) =>
  github.get(`/repos/${owner}/${repo}`)
));

// GET /api/repo/:owner/:repo/tree  →  full recursive file tree
app.get('/api/repo/:owner/:repo/tree', wrap(async ({ params: { owner, repo } }) => {
  const { data } = await github.get(`/repos/${owner}/${repo}`);
  return github.get(`/repos/${owner}/${repo}/git/trees/${data.default_branch}?recursive=1`);
}));

// GET /api/repo/:owner/:repo/languages  →  { JavaScript: 12345, ... }
app.get('/api/repo/:owner/:repo/languages', wrap(({ params: { owner, repo } }) =>
  github.get(`/repos/${owner}/${repo}/languages`)
));

// GET /api/repo/:owner/:repo/contributors  →  contributor stats (52 weeks)
// GitHub may return 202 while it computes; retry up to 3 times
app.get('/api/repo/:owner/:repo/contributors', wrap(async ({ params: { owner, repo } }) => {
  const url = `/repos/${owner}/${repo}/stats/contributors`;
  for (let i = 0; i < 4; i++) {
    const r = await github.get(url);
    if (r.status !== 202) return r;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return github.get(url);
}));

// GET /api/repo/:owner/:repo/deps  →  raw package.json content (base64)
app.get('/api/repo/:owner/:repo/deps', wrap(({ params: { owner, repo } }) =>
  github.get(`/repos/${owner}/${repo}/contents/package.json`)
));

// GET /api/rate-limit  →  current rate limit info
app.get('/api/rate-limit', wrap(() => github.get('/rate_limit')));

app.listen(PORT, () => {
  const tokenStatus = GITHUB_TOKEN
    ? '✓ token set → 5 000 req/h'
    : '✗ no token → 60 req/h  (set GITHUB_TOKEN to increase limit)';
  console.log(`\n  Codebase Explorer  →  http://localhost:${PORT}`);
  console.log(`  GitHub API: ${tokenStatus}\n`);
});
