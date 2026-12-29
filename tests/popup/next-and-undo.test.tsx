import { CAPABILITIES, type ChaptersNextResult, type ChapterValue, type PageContext, type ProgressUndoParams, type ProgressUpdateParams, type WorkContextResult, type WorkResolveResult } from "@auri/protocol";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PopupView } from "../../src/popup/PopupApp";
import { TransportFailure } from "../../src/transport/auri-transport";
import { MockAuriTransport } from "../../src/transport/mock-auri-transport";
import { installChromeI18nMock } from "../helpers/chrome-i18n";

beforeEach(() => { installChromeI18nMock("pt_BR"); });

const chapter = (value: string): ChapterValue => ({ value, numericValue: Number(value) });
const page: PageContext = { url: "https://toonlivre.net/erudito/230", domain: "toonlivre.net", siteName: "ToonLivre", detectedChapter: { ...chapter("230"), confidence: "high", source: "url" } };
const next: ChaptersNextResult = { next: { url: "https://toonlivre.net/erudito/231", chapter: chapter("231") } };
const matched: Extract<WorkResolveResult, { status: "matched" }> = {
  status: "matched", work: { id: "work-1", title: "O Conto do Erudito", currentChapter: chapter("196") },
  source: { id: "source-1", name: "ToonLivre", domain: "toonlivre.net", status: "active", isPreferred: true },
  match: { matchedBy: "source_url", confidence: "exact" },
};

class Desktop extends MockAuriTransport {
  saved: ChapterValue | null = chapter("196");
  before: ChapterValue | null = null;
  updates: ProgressUpdateParams[] = [];
  undos: ProgressUndoParams[] = [];
  nextResult: ChaptersNextResult | Error = next;
  updateError?: Error;
  undoError?: Error;
  constructor() { super("context_ahead"); }
  override async getWorkContext(): Promise<WorkContextResult> { return contextOf(this.saved); }
  override async updateProgress(params: ProgressUpdateParams) {
    this.updates.push(params);
    if (this.updateError) throw this.updateError;
    this.before = this.saved; this.saved = params.chapter;
    return { updated: true as const };
  }
  override async undoProgress(params: ProgressUndoParams) {
    this.undos.push(params);
    if (this.undoError) throw this.undoError;
    this.saved = this.before;
    return { progress: this.saved };
  }
  override nextChapter = vi.fn(async () => { if (this.nextResult instanceof Error) throw this.nextResult; return this.nextResult; });
}
function contextOf(saved: ChapterValue | null): WorkContextResult {
  return {
    work: { id: "work-1", title: "O Conto do Erudito", userStatus: "reading", progress: saved },
    page: { detectedChapter: page.detectedChapter!, relation: saved?.value === "230" ? "same" : "ahead" },
    source: { state: "linked", matchedSourceId: "source-1", name: "ToonLivre", domain: "toonlivre.net" }, continueTarget: null,
  };
}
function show(desktop = new Desktop(), capabilities: readonly string[] = CAPABILITIES) {
  const navigate = vi.fn(async () => undefined);
  render(<PopupView state={{ status: "ready", context: page, result: matched, capabilities: capabilities as never, workContext: contextOf(desktop.saved) }}
    transport={desktop} onRetry={vi.fn()} navigateToUrl={navigate} />);
  return { desktop, navigate };
}
const button = (name: string) => screen.queryByRole("button", { name });
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

describe("próximo capítulo", () => {
  it("salva, confirma e só então abre o seguinte", async () => {
    const { desktop, navigate } = show();
    fireEvent.click(await screen.findByRole("button", { name: "Salvar e ir para o 231" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledExactlyOnceWith("https://toonlivre.net/erudito/231"));
    expect(desktop.updates).toHaveLength(1);
    expect(desktop.saved).toMatchObject({ value: "230" });
    expect(desktop.nextChapter).toHaveBeenCalledWith({ workId: "work-1", pageUrl: page.url, chapter: { value: "230" } });
  });

  it("fica na página quando o capítulo não foi salvo", async () => {
    const desktop = new Desktop();
    desktop.updateError = new TransportFailure("protocol", { code: "CONFLICT", message: "x" });
    const { navigate } = show(desktop);
    fireEvent.click(await screen.findByRole("button", { name: "Salvar e ir para o 231" }));
    expect(await screen.findByText("Atualização não realizada")).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("em dia, oferece ir direto sem salvar de novo", async () => {
    const desktop = new Desktop(); desktop.saved = chapter("230");
    const { navigate } = show(desktop);
    fireEvent.click(await screen.findByRole("button", { name: "Ir para o capítulo 231" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(desktop.updates).toHaveLength(0);
  });

  it.each([["sem próximo conhecido", { next: null }], ["com a consulta falhando", new Error("offline")]])("não mostra o botão %s", async (_name, result) => {
    const desktop = new Desktop(); desktop.nextResult = result as never;
    show(desktop); await settle();
    expect(button("Salvar e ir para o 231")).not.toBeInTheDocument();
    expect(button("Atualizar para capítulo 230")).toBeInTheDocument();
  });

  it("não consulta um Desktop anterior, que não anuncia o recurso", async () => {
    const { desktop } = show(new Desktop(), CAPABILITIES.filter((item) => !["chapters.next", "progress.undo"].includes(item)));
    fireEvent.click(button("Atualizar para capítulo 230")!);
    expect(await screen.findByText("Progresso confirmado")).toBeInTheDocument();
    expect(desktop.nextChapter).not.toHaveBeenCalled();
    expect(button("Desfazer")).not.toBeInTheDocument();
  });
});

describe("desfazer", () => {
  it("aparece só depois de confirmar e volta para o capítulo anterior", async () => {
    const { desktop } = show();
    expect(button("Desfazer")).not.toBeInTheDocument();
    fireEvent.click(button("Atualizar para capítulo 230")!);
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    expect(await screen.findByText("Desfeito. Seu progresso voltou para o capítulo 196.")).toBeInTheDocument();
    expect(desktop.undos).toEqual([{ workId: "work-1", from: { value: "230", numericValue: 230 } }]);
    expect(button("Desfazer")).not.toBeInTheDocument();
    expect(button("Atualizar para capítulo 230")).toBeInTheDocument();
    expect(screen.getByText("Cap. 196")).toBeInTheDocument();
  });

  it("explica quando o progresso mudou em outro lugar", async () => {
    const desktop = new Desktop();
    desktop.undoError = new TransportFailure("protocol", { code: "CONFLICT", message: "x" });
    show(desktop);
    fireEvent.click(button("Atualizar para capítulo 230")!);
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    expect(await screen.findByText("O progresso mudou depois desta atualização. Confira o histórico da obra no Auri.")).toBeInTheDocument();
  });

  it("sem capítulo anterior, avisa que a obra ficou sem progresso", async () => {
    const desktop = new Desktop(); desktop.saved = null;
    show(desktop);
    fireEvent.click(button("Marcar capítulo 230")!);
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    expect(await screen.findByText("Desfeito. A obra voltou a ficar sem capítulo registrado.")).toBeInTheDocument();
  });
});
