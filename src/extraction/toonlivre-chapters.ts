export type PageChapters =
  | { status: "ready"; chapters: string[] }
  | { status: "login_required" }
  | { status: "unavailable" };

const TOONLIVRE_HOSTS = ["toonlivre.net", "www.toonlivre.net"];
const RESERVED_SEGMENTS = ["api", "admin", "assets", "cdn-cgi", "favorites", "manga", "password-reset", "profile", "read", "vip"];

/** Página de uma obra (ou de um capítulo dela) na ToonLivre. */
export function isToonLivreWorkPage(url: string): boolean {
  try {
    const parsed = new URL(url);
    const slug = parsed.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
    return parsed.protocol === "https:" && TOONLIVRE_HOSTS.includes(parsed.hostname) &&
      !!slug && /^[a-z0-9-]+$/u.test(slug) && !RESERVED_SEGMENTS.includes(slug);
  } catch {
    return false;
  }
}

/**
 * Executada na aba da ToonLivre por chrome.scripting.executeScript, só quando a pessoa pede.
 * Relê a lista que a própria página da obra carrega, com a sessão de quem está no site — por isso
 * também funciona em obras que só aparecem com login. Deve permanecer autocontida.
 */
export async function collectToonLivreChapters(): Promise<PageChapters> {
  const MAX_CHAPTERS = 2000;
  const PAGE_SIZE = 100;
  const MAX_PAGES = 20;
  const slug = window.location.pathname.split("/").filter(Boolean)[0];
  if (!slug || !/^[A-Za-z0-9-]+$/u.test(slug)) return { status: "unavailable" };

  type Entry = { id?: unknown; number?: unknown };
  const read = async (path: string): Promise<Record<string, unknown> | "login_required" | null> => {
    try {
      const response = await fetch(path, { credentials: "same-origin", headers: { accept: "application/json" } });
      if (response.status === 401 || response.status === 403) return "login_required";
      if (!response.ok) return null;
      const body: unknown = await response.json();
      return body && typeof body === "object" ? body as Record<string, unknown> : null;
    } catch {
      return null;
    }
  };
  const labels = (entries: unknown): string[] | null => {
    if (!Array.isArray(entries)) return null;
    const result: string[] = [];
    for (const entry of entries as Entry[]) {
      const value = entry?.number;
      if (typeof value !== "string" && typeof value !== "number") continue;
      const label = String(value).trim();
      if (label && label.length <= 64) result.push(label);
    }
    return result;
  };

  const series = await read(`/api/manga-by-slug/${slug}`);
  if (series === "login_required") return { status: "login_required" };
  if (!series || typeof series.id !== "string" || !/^[\w-]{1,100}$/u.test(series.id)) return { status: "unavailable" };
  let chapters = labels(series.chapters);
  const total = typeof series.totalChapters === "number" ? series.totalChapters : undefined;

  if (!chapters || (total !== undefined && chapters.length !== total)) {
    // Lista parcial: segue a mesma paginação que a página usa.
    const pages: string[] = [];
    let complete = false;
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const body = await read(`/api/mangas/${series.id}/chapters-paginated?page=${page}&limit=${PAGE_SIZE}&sort=asc&search=`);
      if (body === "login_required") return { status: "login_required" };
      const items = body && labels(body.chapters);
      const pagination = body?.pagination as { hasNextPage?: unknown } | undefined;
      if (!items) break;
      pages.push(...items);
      if (pagination?.hasNextPage !== true) { complete = true; break; }
    }
    if (!complete) return { status: "unavailable" };
    chapters = pages;
  }

  const unique = [...new Set(chapters)].slice(0, MAX_CHAPTERS);
  return unique.length ? { status: "ready", chapters: unique } : { status: "unavailable" };
}

/** Lê os capítulos na aba ativa. Usa a permissão activeTab dada pelo clique no ícone. */
export async function readActiveTabChapters(): Promise<PageChapters> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !isToonLivreWorkPage(tab.url)) return { status: "unavailable" };
  try {
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collectToonLivreChapters });
    return (injection?.result as PageChapters | undefined) ?? { status: "unavailable" };
  } catch (error) {
    if (import.meta.env.DEV) console.error("Falha ao ler os capítulos da página", error);
    return { status: "unavailable" };
  }
}
