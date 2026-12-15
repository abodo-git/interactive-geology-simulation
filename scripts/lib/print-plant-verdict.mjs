// A manual CI plant is evidence only when the intended defect was measured.
// Preserve local plant convention (0 means the negative control was detected).
export function printPlantVerdict({ ci, proven, incomplete, otherFailure }) {
  const evidence = proven ? "proved" : incomplete ? "unmeasured" : "not-proved";
  const code = ci ? (proven ? 1 : incomplete ? 2 : otherFailure ? 1 : 0) : (proven ? 0 : 1);
  return { evidence, code };
}
