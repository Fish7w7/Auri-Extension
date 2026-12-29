import type { ChaptersNextResult, ChapterValue, PageContext } from "@auri/protocol";
import { useEffect, useState } from "react";
import type { AuriTransport } from "../transport/auri-transport";
import { normalizeProgressChapter } from "./progress-confirmation";

type NextChapter = NonNullable<ChaptersNextResult["next"]>;

/** Complemento da tela: se a consulta falhar, o botão só não aparece. */
export function useNextChapter({ enabled, workId, context, detected, transport }: {
  enabled: boolean;
  workId: string;
  context: PageContext;
  detected: ChapterValue | null | undefined;
  transport: AuriTransport;
}): NextChapter | undefined {
  const chapter = enabled && normalizeProgressChapter(detected && {
    value: detected.value, ...(detected.numericValue === undefined ? {} : { numericValue: detected.numericValue }),
  })?.kind === "numeric" ? detected?.value : undefined;
  const key = chapter === undefined ? undefined : JSON.stringify([workId, context.url, chapter]);
  const [found, setFound] = useState<{ key: string; next: NextChapter }>();
  useEffect(() => {
    if (key === undefined || chapter === undefined) return;
    let active = true;
    transport.nextChapter({ workId, pageUrl: context.url, chapter: { value: chapter } })
      .then(({ next }) => { if (active && next && next.url !== context.url) setFound({ key, next }); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [key, chapter, workId, context.url, transport]);
  return found && found.key === key ? found.next : undefined;
}
