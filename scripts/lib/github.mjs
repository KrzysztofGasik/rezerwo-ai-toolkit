// Minimalny klient REST API GitHuba dla komentarzy w PR-ach (GITHUB_TOKEN, GITHUB_REPOSITORY).
const env = process.env;

export async function github(path, init = {}) {
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub API ${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

/** Komentarz w PR-ze oznaczony znacznikiem HTML albo null. */
export async function findComment(pr, marker) {
  for (let page = 1; page <= 10; page++) {
    const list = await github(`/issues/${pr}/comments?per_page=100&page=${page}`);
    // Tylko komentarz bota: znacznik wklejony przez człowieka nie może przejąć raportu.
    const found = list.find((c) => c.user?.type === "Bot" && c.body?.includes(marker));
    if (found) return found;
    if (list.length < 100) return null;
  }
  return null;
}

/** Tworzy komentarz albo aktualizuje istniejący z tym samym znacznikiem. */
export async function upsertComment(pr, marker, body) {
  const existing = await findComment(pr, marker);
  if (existing) await github(`/issues/comments/${existing.id}`, { method: "PATCH", body: JSON.stringify({ body }) });
  else await github(`/issues/${pr}/comments`, { method: "POST", body: JSON.stringify({ body }) });
}

/** Tekst z niezaufanego źródła w komentarzu: bez wzmianek @ i bez znaczników HTML. */
export const safe = (t) => redact(String(t ?? "")).replace(/@/g, "@​").replace(/</g, "&lt;").replace(/\n/g, " ");

/** Maskuje klucze API, gdyby model przepisał je do odpowiedzi. */
export function redact(text) {
  let out = text.replace(/sk-ant-[A-Za-z0-9_-]{10,}/g, "[ukryty klucz]").replace(/sk-lf-[A-Za-z0-9-]{10,}/g, "[ukryty klucz]");
  for (const name of ["ANTHROPIC_API_KEY", "LANGFUSE_SECRET_KEY", "GITHUB_TOKEN"]) {
    const v = process.env[name];
    if (v && v.length >= 8) out = out.split(v).join("[ukryty klucz]");
  }
  return out;
}
