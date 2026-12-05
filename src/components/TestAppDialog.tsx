import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ExternalLink, LoaderCircle, X } from "lucide-react";
import { navigate, usePath } from "@/lib/router";
import { joinTesters, onTestDialogOpen, openTestDialog, TESTING_COPY, TESTING_PATH, useTestingConfig, type TestingConfig } from "@/lib/testing";

type GsiId = {
  initialize: (o: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: string; auto_select?: boolean }) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
};
declare global {
  interface Window {
    google?: { accounts?: { id?: GsiId } };
  }
}

let gsiScript: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gsiScript) {
    gsiScript = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        gsiScript = null;
        reject(new Error("gsi"));
      };
      document.head.appendChild(s);
    });
  }
  return gsiScript;
}

type Stage =
  | { name: "ask" }
  | { name: "work"; step: number }
  | { name: "done"; alreadyMember: boolean; email: string; playUrl: string; storeUrl: string }
  | { name: "error"; message: string };

/**
 * "Test the XORA app": puts a Google account into the Play closed test. Mounted once per page; opened by any
 * TestAppButton or by visiting /test (a link that can be shared). See src/lib/testing.ts for the two modes.
 */
export function TestAppDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const path = usePath();
  const cfg = useTestingConfig();
  const [open, setOpen] = useState(false);

  useEffect(() => onTestDialogOpen(() => setOpen(true)), []);
  useEffect(() => {
    if (path === TESTING_PATH) setOpen(true);
  }, [path]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  const close = () => {
    setOpen(false);
    // /test is only a way in: once the dialog closes, leave the visitor on the home page.
    if (location.pathname === TESTING_PATH) navigate("/", true);
  };

  return (
    <dialog
      ref={ref}
      className="overview test-dialog"
      aria-labelledby="test-dialog-title"
      onClose={close}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className="test-card">
        <button type="button" className="overview-close" onClick={close} aria-label="Close">
          <X size={20} />
        </button>
        <p className="kicker">{TESTING_COPY.kicker}</p>
        <h2 id="test-dialog-title">{TESTING_COPY.title}</h2>
        {!cfg ? (
          <p className="test-intro" role="status">Loading…</p>
        ) : cfg.mode === "auto" ? (
          open ? <AutoJoin cfg={cfg} /> : null
        ) : cfg.mode === "links" ? (
          <LinkSteps cfg={cfg} />
        ) : (
          <p className="test-intro">Testing sign-up for the XORA app isn’t open yet. Please check back soon.</p>
        )}
        <p className="test-note">
          {TESTING_COPY.note}{" "}
          <a href="/privacy" target="_blank" rel="noopener">
            Privacy
          </a>
        </p>
      </div>
    </dialog>
  );
}

/** Sign in with Google → POST /api/testers/join → open Google Play's opt-in page. */
function AutoJoin({ cfg }: { cfg: TestingConfig }) {
  const btn = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage>({ name: "ask" });
  const [gsiFailed, setGsiFailed] = useState(false);

  const onCredential = useCallback(async (r: { credential?: string }) => {
    if (!r?.credential) {
      setStage({ name: "error", message: "We couldn't verify your Google account. Please try again." });
      return;
    }
    setStage({ name: "work", step: 1 });
    const res = await joinTesters(r.credential);
    if (!res.ok) {
      setStage({ name: "error", message: res.message });
      return;
    }
    setStage({ name: "work", step: 2 });
    window.setTimeout(() => {
      setStage({ name: "done", alreadyMember: res.alreadyMember, email: res.email, playUrl: res.playUrl, storeUrl: res.storeUrl });
    }, 600);
    // Same tab, like a normal link: a pop-up opened after the network call would be blocked. On a phone the
    // address opens the Play Store app; the "done" panel stays behind with both links in case it doesn't.
    window.setTimeout(() => window.location.assign(res.playUrl), 1800);
  }, []);

  useEffect(() => {
    if (stage.name !== "ask") return;
    let live = true;
    loadGsi()
      .then(() => {
        const id = window.google?.accounts?.id;
        if (!live || !id || !btn.current) return;
        id.initialize({ client_id: cfg.googleClientId, callback: onCredential, ux_mode: "popup", auto_select: false });
        id.renderButton(btn.current, { type: "standard", theme: "filled_black", size: "large", text: "continue_with", shape: "pill", width: 300 });
      })
      .catch(() => live && setGsiFailed(true));
    return () => {
      live = false;
    };
  }, [stage.name, cfg.googleClientId, onCredential]);

  if (stage.name === "ask") {
    return (
      <>
        <p className="test-intro">{TESTING_COPY.intro}</p>
        <div className="test-google" ref={btn} />
        {gsiFailed ? <p className="test-error">Google sign-in didn’t load. Check your connection or turn off blockers for this site, then reopen this window.</p> : null}
        <p className="test-fine">Takes less than a minute. We only use your email to give it test access.</p>
      </>
    );
  }
  if (stage.name === "work") {
    return (
      <ul className="test-progress" aria-live="polite">
        {TESTING_COPY.autoSteps.map((s, i) => (
          <li key={s} className={i < stage.step ? "is-done" : i === stage.step ? "is-now" : undefined}>
            {i < stage.step ? <Check size={16} aria-hidden /> : i === stage.step ? <LoaderCircle size={16} className="spin" aria-hidden /> : <span aria-hidden>·</span>}
            {s}
          </li>
        ))}
      </ul>
    );
  }
  if (stage.name === "done") {
    const line = (stage.alreadyMember ? TESTING_COPY.doneExisting : TESTING_COPY.doneNew).replace("{email}", stage.email || "your Google account");
    return (
      <div className="test-done" aria-live="polite">
        <h3>{TESTING_COPY.doneTitle}</h3>
        <p>{line}</p>
        <div className="test-done-actions">
          <a className="btn btn-primary test-action" href={stage.playUrl} target="_blank" rel="noopener noreferrer">
            Open Google Play testing
            <ExternalLink size={15} aria-hidden />
          </a>
          <a className="btn btn-ghost test-action" href={stage.storeUrl} target="_blank" rel="noopener noreferrer">
            Install XORA
            <ExternalLink size={15} aria-hidden />
          </a>
        </div>
        <p className="test-fine">{TESTING_COPY.doneHint}</p>
      </div>
    );
  }
  return (
    <div className="test-done" role="alert">
      <h3>That didn’t work</h3>
      <p>{stage.message}</p>
      <button type="button" className="btn btn-primary test-action" onClick={() => setStage({ name: "ask" })}>
        Try again
      </button>
    </div>
  );
}

/** Fallback without the endpoint: join the Google Group yourself → become a tester → install. */
function LinkSteps({ cfg }: { cfg: TestingConfig }) {
  const [done, setDone] = useState<boolean[]>([false, false, false]);
  const urls = [cfg.groupUrl, cfg.optInUrl, cfg.storeUrl];
  return (
    <>
      <p className="test-intro">{TESTING_COPY.intro}</p>
      <ol className="test-steps">
        {TESTING_COPY.linkSteps.map((s, i) => (
          <li key={s.title} className={done[i] ? "is-done" : undefined}>
            <span className="test-num" aria-hidden>
              {done[i] ? <Check size={16} /> : i + 1}
            </span>
            <div>
              <h3>{s.title}</h3>
              <p>{s.line}</p>
              <a
                className={i === 0 ? "btn btn-primary test-action" : "btn btn-ghost test-action"}
                href={urls[i]}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setDone((d) => d.map((v, j) => (j === i ? true : v)))}
              >
                {s.action}
                <ExternalLink size={15} aria-hidden />
              </a>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

/** A button that opens the dialog; renders nothing while closed testing is off. */
export function TestAppButton({ className = "btn btn-ghost", onClick, children }: { className?: string; onClick?: () => void; children?: React.ReactNode }) {
  const cfg = useTestingConfig();
  if (!cfg || cfg.mode === "off") return null;
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        onClick?.();
        openTestDialog();
      }}
    >
      {children ?? TESTING_COPY.cta}
    </button>
  );
}
