import { CAPABILITIES, type ChaptersReportParams, type PageContext, type WorkContextResult, type WorkResolveResult } from "@auri/protocol";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PageChapters } from "../../src/extraction/toonlivre-chapters";
import { PopupView } from "../../src/popup/PopupApp";
import { TransportFailure } from "../../src/transport/auri-transport";
import { MockAuriTransport } from "../../src/transport/mock-auri-transport";
import { installChromeI18nMock } from "../helpers/chrome-i18n";

beforeEach(() => { installChromeI18nMock("pt_BR"); });

const seriesPage: PageContext = { url: "https://toonlivre.net/lendario-filho", title: "Lendário Filho", siteName: "ToonLivre", domain: "toonlivre.net" };
const matched: Extract<WorkResolveResult, { status: "matched" }> = {
  status: "matched",
  work: { id: "work-1", title: "Lendário Filho", currentChapter: { value: "134", numericValue: 134 } },
  source: { id: "source-1", name: "ToonLivre", domain: "toonlivre.net", status: "active", isPreferred: true },
  match: { matchedBy: "source_url", confidence: "exact" },
};
const linked: WorkContextResult = {
  work: { id: "work-1", title: "Lendário Filho", userStatus: "reading", progress: { value: "134", numericValue: 134 } },
  page: { detectedChapter: null, relation: "series_page" },
  source: { state: "linked", matchedSourceId: "source-1", name: "ToonLivre", domain: "toonlivre.net", seriesUrl: seriesPage.url },
  continueTarget: null,
};

class ReportingTransport extends MockAuriTransport {
  reports: ChaptersReportParams[] = [];
  failure?: TransportFailure;
  override async reportChapters(params: ChaptersReportParams) {
    this.reports.push(params);
    if (this.failure) throw this.failure;
    return { sourceId: "source-1", availableChapters: params.chapters.length, pendingChapters: 7 };
  }
}

function show(options: { context?: PageContext; workContext?: WorkContextResult; capabilities?: string[]; readChapters?: () => Promise<PageChapters>; transport?: ReportingTransport } = {}) {
  const transport = options.transport ?? new ReportingTransport("context_series");
  const readChapters = vi.fn(options.readChapters ?? (async () => ({ status: "ready", chapters: ["139", "140", "141"] }) as PageChapters));
  render(<PopupView
    state={{ status: "ready", context: options.context ?? seriesPage, result: matched, capabilities: (options.capabilities ?? [...CAPABILITIES]) as never, workContext: options.workContext ?? linked }}
    transport={transport} onRetry={vi.fn()} readChapters={readChapters} />);
  return { transport, readChapters };
}

describe("Enviar capítulos ao Auri", () => {
  it("lê a lista só no clique, envia para a obra desta página e mostra quantos há pra ler", async () => {
    const { transport, readChapters } = show();
    expect(readChapters).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Enviar capítulos ao Auri" }));
    expect(await screen.findByText("Capítulos atualizados no Auri: 7 capítulos pra ler.")).toBeInTheDocument();
    expect(transport.reports).toEqual([{ workId: "work-1", pageUrl: seriesPage.url, chapters: ["139", "140", "141"] }]);
  });

  it("não aparece sem a capability, fora da ToonLivre nem sem a fonte vinculada", () => {
    const button = () => screen.queryByRole("button", { name: "Enviar capítulos ao Auri" });
    show({ capabilities: CAPABILITIES.filter((capability) => capability !== "chapters.report") });
    expect(button()).not.toBeInTheDocument();
    document.body.innerHTML = "";
    show({ context: { ...seriesPage, url: "https://lycantoons.com/series/lendario-filho", domain: "lycantoons.com" } });
    expect(button()).not.toBeInTheDocument();
    document.body.innerHTML = "";
    show({ workContext: { ...linked, source: { state: "unlinked" } } });
    expect(button()).not.toBeInTheDocument();
  });

  it("explica quando a ToonLivre pede login e quando a página não é a fonte acompanhada", async () => {
    show({ readChapters: async () => ({ status: "login_required" }) });
    fireEvent.click(screen.getByRole("button", { name: "Enviar capítulos ao Auri" }));
    expect(await screen.findByText(/só mostra os capítulos desta obra com login/u)).toBeInTheDocument();

    document.body.innerHTML = "";
    const transport = new ReportingTransport("context_series");
    transport.failure = new TransportFailure("protocol", { code: "SOURCE_NOT_FOUND", message: "x" });
    show({ transport });
    fireEvent.click(screen.getByRole("button", { name: "Enviar capítulos ao Auri" }));
    expect(await screen.findByText("Esta página não é a fonte que o Auri acompanha nesta obra.")).toBeInTheDocument();
    await waitFor(() => expect(transport.reports).toHaveLength(1));
  });
});
