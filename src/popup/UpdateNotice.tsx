import { useEffect } from "react";
import { t } from "../i18n";
import { UPDATE_NOTICE_MS, type PendingUpdate } from "./self-update";

export function UpdateNotice({ update }: { update: PendingUpdate }) {
  useEffect(() => {
    const timer = window.setTimeout(update.apply, UPDATE_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [update]);
  return (
    <main className="popup-shell">
      <header className="brand-header">
        <div className="brand-lockup">
          <img src="/icons/auri-48.png" alt="" width="36" height="36" />
          <span className="brand-name">{t("extensionName")}</span>
        </div>
      </header>
      <div className="content">
        <section className="message-card" role="status">
          <span className="spinner" aria-hidden="true" />
          <h1>{update.title}</h1>
          <p>{update.description}</p>
        </section>
      </div>
    </main>
  );
}
