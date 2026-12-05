import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, X } from "lucide-react";
import { navigate, usePath } from "@/lib/router";
import { onTestDialogOpen, openTestDialog, TESTING, TESTING_COPY } from "@/lib/testing";

/**
 * "Test the XORA app": the three steps that put a Google account into the Play closed test
 * (join the testers Google Group → accept the test on Google Play → install). Mounted once per page;
 * opened by any TestAppButton, or by visiting /test (a link that can be shared).
 */
export function TestAppDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const path = usePath();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<boolean[]>([false, false, false]);

  useEffect(() => onTestDialogOpen(() => setOpen(true)), []);
  useEffect(() => {
    if (path === TESTING.path) setOpen(true);
  }, [path]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  if (!TESTING.enabled) return null;

  const close = () => {
    setOpen(false);
    // /test is only a way in: once the dialog closes, leave the visitor on the home page.
    if (location.pathname === TESTING.path) navigate("/", true);
  };
  const urls = [TESTING.groupUrl, TESTING.optInUrl, TESTING.storeUrl];
  const mark = (i: number) => setDone((d) => d.map((v, j) => (j === i ? true : v)));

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
        <p className="test-intro">{TESTING_COPY.intro}</p>
        <ol className="test-steps">
          {TESTING_COPY.steps.map((s, i) => (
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
                  onClick={() => mark(i)}
                >
                  {s.action}
                  <ExternalLink size={15} aria-hidden />
                </a>
              </div>
            </li>
          ))}
        </ol>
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

/** A button that opens the dialog; renders nothing until closed testing is configured. */
export function TestAppButton({ className = "btn btn-ghost", onClick, children }: { className?: string; onClick?: () => void; children?: React.ReactNode }) {
  if (!TESTING.enabled) return null;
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
