import { useEffect } from "react";
import { linkClick } from "@/lib/router";
import type { LegalDoc } from "@/lib/legal";

export function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <article className="legal container">
      <p className="kicker">XORA by XTINEX</p>
      <h1>{doc.title}</h1>
      <p className="legal-updated">Last updated {doc.updated}</p>
      <p className="legal-intro">{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.heading}>
          <h2>{s.heading}</h2>
          {s.items ? (
            <ul>
              {s.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          ) : null}
          {s.paragraphs?.map((p) => <p key={p}>{p}</p>)}
        </section>
      ))}
    </article>
  );
}

/** Shown for any address the site does not have. Marked noindex so search engines drop it. */
export function NotFoundPage() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  return (
    <section className="legal not-found container">
      <p className="kicker">404</p>
      <h1>This page does not exist</h1>
      <p className="legal-intro">The link may be old or mistyped.</p>
      <div className="not-found-actions">
        <a className="btn btn-primary" href="/" onClick={linkClick("/")}>
          Go to the XORA home page
        </a>
        <a className="btn btn-ghost" href="/learn/futures-edge" onClick={linkClick("/learn/futures-edge")}>
          Open the course
        </a>
      </div>
    </section>
  );
}
