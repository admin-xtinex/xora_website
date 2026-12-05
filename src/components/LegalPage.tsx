import { useEffect } from "react";
import { linkClick } from "@/lib/router";
import { MERCHANT, type LegalDoc } from "@/lib/legal";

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

export function ContactPage() {
  return (
    <article className="legal container">
      <p className="kicker">XORA by XTINEX</p>
      <h1>Contact Us</h1>
      <p className="legal-intro">
        Reach XTINEX for billing support, refund requests, course questions, or account help on xora.xtinex.com.
      </p>

      <div className="contact-grid">
        <div className="contact-card">
          <span className="contact-label">Business & Legal Entity</span>
          <strong className="contact-value">{MERCHANT.legalName}</strong>
        </div>
        <div className="contact-card">
          <span className="contact-label">Operating Address</span>
          <strong className="contact-value">{MERCHANT.address}</strong>
        </div>
        <div className="contact-card">
          <span className="contact-label">Support Email</span>
          <a className="contact-value contact-link" href={`mailto:${MERCHANT.email}`}>
            {MERCHANT.email}
          </a>
        </div>
        <div className="contact-card">
          <span className="contact-label">Support Phone</span>
          <a className="contact-value contact-link" href={MERCHANT.phoneHref}>
            {MERCHANT.phone}
          </a>
          <span className="contact-sub">{MERCHANT.hours}</span>
        </div>
      </div>

      <section>
        <h2>Billing & refund support</h2>
        <p>
          For payment failures, duplicate charges, subscription cancellations, or refund queries, email{" "}
          <a href={`mailto:${MERCHANT.email}`}>{MERCHANT.email}</a> or call{" "}
          <a href={MERCHANT.phoneHref}>{MERCHANT.phone}</a> with your account email and payment reference ID. We aim to
          respond within 1 business day.
        </p>
      </section>

      <section>
        <h2>Account & data requests</h2>
        <p>
          To update or delete your account and learner records, email{" "}
          <a href={`mailto:${MERCHANT.email}`}>{MERCHANT.email}</a> from the email address registered on your XORA
          account.
        </p>
      </section>

      <section>
        <h2>Policies</h2>
        <ul>
          <li>
            <a href="/privacy" onClick={linkClick("/privacy")}>
              Privacy Policy
            </a>
          </li>
          <li>
            <a href="/terms" onClick={linkClick("/terms")}>
              Terms of Service
            </a>
          </li>
          <li>
            <a href="/refund" onClick={linkClick("/refund")}>
              Refund &amp; Cancellation Policy
            </a>
          </li>
        </ul>
      </section>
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
