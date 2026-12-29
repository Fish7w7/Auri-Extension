import { t } from "../i18n";
import type { AuriTransport } from "../transport/auri-transport";
import { createWorkContextParams } from "./page-context";
import { useNextChapter } from "./use-next-chapter";
import type { ChaptersReportResult, ChapterValue } from "@auri/protocol";
import { isToonLivreWorkPage } from "../extraction/toonlivre-chapters";
import { TransportFailure } from "../transport/auri-transport";
import type { NavigateToUrl, PopupViewProps, ReadPageChapters, ReadyState } from "./popup-state";
import { ProgressFeedback } from "./ProgressFeedback";
import { ReadingView } from "./ReadingView";
import { getReadingModel } from "./reading-model";
import { ActionMessageError, type PopupAction, type PopupActions } from "./use-popup-actions";
import { useProgressConfirmation } from "./use-progress-confirmation";
import { hasTrustedWorkIdentity, type TrustedWorkMatch } from "./work-identity";

export interface ReadingSessionProps {
  state: ReadyState;
  transport: AuriTransport;
  actions: PopupActions;
  identity: string;
  navigate: NavigateToUrl;
  readContext?: PopupViewProps["onRefreshContext"];
  readChapters?: ReadPageChapters;
}

function chaptersReported(result: unknown): string {
  const { availableChapters, pendingChapters } = result as ChaptersReportResult;
  if (pendingChapters === null) return t("chaptersReportedTotal", String(availableChapters));
  if (pendingChapters === 0) return t("chaptersReportedUpToDate");
  return pendingChapters === 1 ? t("chaptersReportedOne") : t("chaptersReportedMany", String(pendingChapters));
}

export function MatchedWork({ state, match, transport, actions, identity, readContext, navigate, readChapters }:
  ReadingSessionProps & { match: TrustedWorkMatch }) {
  const { context, capabilities } = state;
  const workId = match.work.id;
  const progress = useProgressConfirmation({ identity, workId, resolution: match, transport, context, capabilities, readContext });
  const observed = progress.observed;
  const resolved = observed?.kind === "resolve" && hasTrustedWorkIdentity(observed.result, workId) ? observed.result : match;
  const detail = observed?.kind === "context" ? observed.result : state.workContext;
  const reading = getReadingModel(state, resolved, detail);
  const { update, resume } = reading;
  const phase = progress.confirmation?.phase;
  const next = useNextChapter({ enabled: capabilities.includes("chapters.next") && Boolean(reading.sourceLinked), workId, context, detected: reading.detected, transport });
  const commands: PopupAction[] = [];

  if (update && reading.updateLabel && phase !== "confirmed" && phase !== "unavailable") {
    commands.push({ id: "progress", label: reading.updateLabel,
      execute: actions.withWork(workId, () => progress.update(update, reading.saved ?? null)) });
    if (next) commands.push({ id: "save-next", label: t("saveAndNext", next.chapter.value),
      execute: actions.withWork(workId, async () => {
        // Só sai da página depois de confirmar que o capítulo foi salvo.
        if (await progress.update(update, reading.saved ?? null)) await navigate(next.url);
      }) });
  } else if (next && (phase === "confirmed" || reading.relation === "same")) {
    commands.push({ id: "next", label: t("nextChapter", next.chapter.value), execute: () => navigate(next.url) });
  }
  if (reading.addSource) {
    commands.push({ id: "source", label: t("addSource"), success: t("addSourceSuccess"),
      execute: actions.withWork(workId, async () => {
        await transport.addSource({ workId, url: context.url, ...(context.siteName && { name: context.siteName }) });
        if (detail) await progress.refreshContext(createWorkContextParams(workId, context));
      }) });
  }
  if (resume) {
    const chapter = resume.chapter?.value ?? reading.saved?.value;
    commands.push({ id: "continue", label: chapter ? t("continueChapter", chapter) : t("continueReading"),
      execute: () => navigate(resume.url) });
  }
  // Só a ToonLivre, e só a fonte que o Auri acompanha nesta obra; o Desktop confere de novo.
  const linked = detail ? detail.source.state === "linked" : Boolean(resolved.source);
  if (readChapters && linked && capabilities.includes("chapters.report") && isToonLivreWorkPage(context.url)) {
    commands.push({ id: "chapters", label: t("reportChapters"), successFrom: chaptersReported,
      execute: actions.withWork(workId, async () => {
        const page = await readChapters();
        if (page.status === "login_required") throw new ActionMessageError(t("chaptersLoginRequired"));
        if (page.status !== "ready") throw new ActionMessageError(t("chaptersUnavailable"));
        try {
          return await transport.reportChapters({ workId, pageUrl: context.url, chapters: page.chapters });
        } catch (error) {
          if (error instanceof TransportFailure && error.protocolError?.code === "SOURCE_NOT_FOUND") throw new ActionMessageError(t("chaptersWrongSource"));
          throw error;
        }
      }) });
  }
  if (capabilities.includes("work.open")) {
    commands.push({ id: "open", label: t("openWork"), success: t("openWorkSuccess"),
      execute: () => transport.openWork({ workId }) });
  }

  const undo: PopupAction = { id: "undo", label: t("undoProgress"),
    successFrom: (result) => result ? t("undoSuccess", (result as ChapterValue).value) : t("undoSuccessEmpty"),
    execute: actions.withWork(workId, async () => {
      try { return await progress.undo(); } catch (error) {
        if (error instanceof TransportFailure && error.protocolError?.code === "CONFLICT") throw new ActionMessageError(t("undoConflict"));
        throw error;
      }
    }) };
  const verify: PopupAction = { id: "verify", label: t("progressVerifyAgain"), execute: progress.verify };
  return <ReadingView reading={reading} commands={commands} actions={actions} confirmation={
    <ProgressFeedback value={progress.confirmation} busy={actions.pending !== undefined}
      onVerify={() => void actions.run(verify)}
      onUndo={capabilities.includes("progress.undo") ? () => void actions.run(undo) : undefined} />
  } />;
}
