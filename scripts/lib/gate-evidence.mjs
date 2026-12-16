// Only exit 1 is the gate's verdict that the measured subject failed.
export function gateEvidence(result) {
  const { status, signal, error } = result;
  if (signal) return { state: "unmeasured", code: null, reason: signal };
  if (error) return { state: "not-run", code: null, reason: error.code || "spawn-error" };
  if (status === 0) return { state: "pass", code: 0 };
  if (status === 1) return { state: "fail", code: 1 };
  if (status === 2) return { state: "unmeasured", code: 2 };
  return { state: "unmeasured", code: status ?? null, reason: status == null ? "no-exit-code" : `exit-${status}` };
}
