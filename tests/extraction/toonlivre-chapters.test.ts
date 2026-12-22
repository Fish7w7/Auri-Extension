import { afterEach, describe, expect, it, vi } from "vitest";

import { collectToonLivreChapters, isToonLivreWorkPage } from "../../src/extraction/toonlivre-chapters";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function onPage(path: string, routes: Record<string, () => Response>) {
  window.history.replaceState(null, "", path);
  const requested: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    requested.push(input);
    expect(init?.credentials).toBe("same-origin");
    const route = Object.keys(routes).find((prefix) => input.startsWith(prefix));
    return route ? routes[route]() : json({ error: "x" }, 404);
  }));
  return requested;
}

afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, "", "/"); });

describe("leitura dos capítulos na ToonLivre", () => {
  it("reconhece páginas de obra e de capítulo, nunca rotas do site nem outros domínios", () => {
    expect(isToonLivreWorkPage("https://toonlivre.net/casa-da-masmorra")).toBe(true);
    expect(isToonLivreWorkPage("https://www.toonlivre.net/casa-da-masmorra/58")).toBe(true);
    expect(isToonLivreWorkPage("https://toonlivre.net/profile")).toBe(false);
    expect(isToonLivreWorkPage("https://toonlivre.net/")).toBe(false);
    expect(isToonLivreWorkPage("http://toonlivre.net/obra")).toBe(false);
    expect(isToonLivreWorkPage("https://lycantoons.com/series/obra")).toBe(false);
    expect(isToonLivreWorkPage("https://toonlivre.net.example.com/obra")).toBe(false);
  });

  it("relê a lista completa que a página carrega e remove repetidos", async () => {
    const requested = onPage("/casa-da-masmorra/58", {
      "/api/manga-by-slug/casa-da-masmorra": () => json({ id: "obra-1", totalChapters: 4, chapters: [{ id: "a", number: 1 }, { id: "b", number: "2" }, { id: "c", number: "40.5" }, { id: "d", number: "2" }] }),
    });
    await expect(collectToonLivreChapters()).resolves.toEqual({ status: "ready", chapters: ["1", "2", "40.5"] });
    expect(requested).toEqual(["/api/manga-by-slug/casa-da-masmorra"]);
  });

  it("segue a paginação da página quando a lista vem parcial", async () => {
    const pages = [
      { chapters: [{ id: "1", number: 1 }, { id: "2", number: 2 }], pagination: { totalItems: 3, hasNextPage: true } },
      { chapters: [{ id: "3", number: 3 }], pagination: { totalItems: 3, hasNextPage: false } },
    ];
    let page = 0;
    const requested = onPage("/obra", {
      "/api/manga-by-slug/obra": () => json({ id: "obra-9", totalChapters: 3, chapters: [{ id: "3", number: 3 }] }),
      "/api/mangas/obra-9/chapters-paginated": () => json(pages[page++]),
    });
    await expect(collectToonLivreChapters()).resolves.toEqual({ status: "ready", chapters: ["1", "2", "3"] });
    expect(requested.slice(1)).toEqual([
      "/api/mangas/obra-9/chapters-paginated?page=1&limit=100&sort=asc&search=",
      "/api/mangas/obra-9/chapters-paginated?page=2&limit=100&sort=asc&search=",
    ]);
  });

  it("indica login quando a ToonLivre exige conta e indisponível em respostas inesperadas", async () => {
    onPage("/marques", { "/api/manga-by-slug/marques": () => json({ requiresAuth: true }, 403) });
    await expect(collectToonLivreChapters()).resolves.toEqual({ status: "login_required" });
    onPage("/vazia", { "/api/manga-by-slug/vazia": () => json({ id: "obra-2", totalChapters: 0, chapters: [] }) });
    await expect(collectToonLivreChapters()).resolves.toEqual({ status: "unavailable" });
    onPage("/quebrada", { "/api/manga-by-slug/quebrada": () => new Response("<html>", { status: 200 }) });
    await expect(collectToonLivreChapters()).resolves.toEqual({ status: "unavailable" });
  });
});
