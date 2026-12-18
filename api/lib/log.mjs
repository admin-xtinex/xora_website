// Failure logging for the website API (Application Insights picks up context.error / context.warn).
// Logs the step, HTTP status, error code and message only: never tokens, card or payment-method data.
export function logFail(context, step, err, extra = {}) {
  const status = typeof err?.status === "number" ? err.status : 500;
  const line = {
    step,
    status,
    code: err?.code ?? null,
    message: err instanceof Error ? err.message : String(err),
    ...extra,
  };
  try {
    (status >= 500 ? context?.error : context?.warn)?.call(context, `[xora-api] ${step} failed ${JSON.stringify(line)}`);
  } catch {
    console.error(`[xora-api] ${step} failed`, line);
  }
}
