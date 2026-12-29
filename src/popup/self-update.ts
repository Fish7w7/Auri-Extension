import { t } from "../i18n";
import type messages from "../../public/_locales/en/messages.json";

const ATTEMPT_KEY = "auri:self-update-attempt";
export const UPDATE_NOTICE_MS = 2_000;

export interface PendingUpdate {
  title: string;
  description: string;
  apply(): void;
}

async function readPackaged<T>(path: string): Promise<T> {
  const response = await fetch(chrome.runtime.getURL(path), { cache: "no-store" });
  return await response.json() as T;
}

/**
 * Na instalação manual, o Auri Desktop troca os arquivos da pasta, mas o navegador mantém o manifest
 * e os textos antigos até a extensão ser recarregada. Nas lojas as duas versões são sempre iguais.
 */
export async function findPendingUpdate(): Promise<PendingUpdate | undefined> {
  try {
    const running = chrome.runtime.getManifest().version;
    const { version } = await readPackaged<{ version?: unknown }>("manifest.json");
    if (typeof version !== "string" || !version || version === running) {
      localStorage.removeItem(ATTEMPT_KEY);
      return undefined;
    }
    // Se o navegador não aplicou esta troca, segue com o popup em vez de recarregar sem parar.
    const attempt = `${running}>${version}`;
    if (localStorage.getItem(ATTEMPT_KEY) === attempt) return undefined;

    // Os textos carregados ainda são os da versão antiga; os novos vêm da pasta.
    const locale = t("documentLanguage").startsWith("pt") ? "pt_BR" : "en";
    const catalog = await readPackaged<Partial<typeof messages>>(`_locales/${locale}/messages.json`);
    return {
      title: catalog.selfUpdateTitle?.message || t("selfUpdateTitle"),
      description: catalog.selfUpdateDescription?.message || t("selfUpdateDescription"),
      apply() {
        localStorage.setItem(ATTEMPT_KEY, attempt);
        chrome.runtime.reload();
      },
    };
  } catch {
    return undefined;
  }
}
