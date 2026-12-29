import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../public/_locales/en/messages.json";
import ptBR from "../../public/_locales/pt_BR/messages.json";
import { findPendingUpdate, UPDATE_NOTICE_MS } from "../../src/popup/self-update";
import { UpdateNotice } from "../../src/popup/UpdateNotice";
import { installChromeI18nMock } from "../helpers/chrome-i18n";

const reload = vi.fn();

function install(running: string, onDisk: unknown, locale = "pt-BR") {
  installChromeI18nMock(locale);
  vi.stubGlobal("chrome", {
    ...globalThis.chrome,
    runtime: { getManifest: () => ({ version: running }), getURL: (path: string) => `chrome-extension://auri/${path}`, reload },
  });
  const files: Record<string, unknown> = {
    "manifest.json": onDisk, "_locales/en/messages.json": en, "_locales/pt_BR/messages.json": ptBR,
  };
  const fetchMock = vi.fn(async (url: string) => {
    const file = files[url.replace("chrome-extension://auri/", "")];
    if (file instanceof Error) throw file;
    return { json: async () => file };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => { localStorage.clear(); reload.mockReset(); });
afterEach(() => { vi.useRealTimers(); });

describe("atualização da extensão instalada pela pasta", () => {
  it("não faz nada quando a versão da pasta é a que está rodando", async () => {
    const fetchMock = install("0.5.1", { version: "0.5.1" });
    expect(await findPendingUpdate()).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("chrome-extension://auri/manifest.json", { cache: "no-store" });
  });

  it("avisa com os textos da pasta e recarrega depois do aviso", async () => {
    install("0.5.0", { version: "0.5.1" });
    const update = await findPendingUpdate();
    vi.useFakeTimers();
    render(<UpdateNotice update={update!} />);
    expect(screen.getByRole("heading", { name: ptBR.selfUpdateTitle.message })).toBeInTheDocument();
    expect(screen.getByText(ptBR.selfUpdateDescription.message)).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(UPDATE_NOTICE_MS); });
    expect(reload).toHaveBeenCalledOnce();
  });

  it("fechar o popup durante o aviso deixa a atualização para a próxima abertura", async () => {
    install("0.5.0", { version: "0.5.1" });
    const update = await findPendingUpdate();
    vi.useFakeTimers();
    render(<UpdateNotice update={update!} />).unmount();
    vi.advanceTimersByTime(UPDATE_NOTICE_MS);
    vi.useRealTimers();
    expect(reload).not.toHaveBeenCalled();
    expect(await findPendingUpdate()).toBeDefined();
  });

  it("não entra em ciclo quando o navegador não aplica a versão, mas aceita a seguinte", async () => {
    install("0.5.0", { version: "0.5.1" });
    (await findPendingUpdate())!.apply();
    expect(await findPendingUpdate()).toBeUndefined();
    install("0.5.0", { version: "0.5.2" });
    expect(await findPendingUpdate()).toBeDefined();
  });

  it("também acompanha a pasta quando o Auri volta para uma versão anterior", async () => {
    install("0.5.1", { version: "0.5.0" }, "en");
    expect(await findPendingUpdate()).toMatchObject({ title: en.selfUpdateTitle.message });
  });

  it.each([[new Error("arquivo em troca")], [{}], [null]])("abre o popup normalmente se o manifest da pasta não puder ser lido", async (onDisk) => {
    install("0.5.0", onDisk);
    expect(await findPendingUpdate()).toBeUndefined();
  });
});
