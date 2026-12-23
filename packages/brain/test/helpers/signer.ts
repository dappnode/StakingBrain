import type { Web3signerHealthcheckResponse } from "../../src/modules/apiClients/types.js";

/** Status body as Web3Signer reports it for keys loaded from configuration files. */
export function signerStatus({
  loaded = 0,
  errors = 0,
  other = "UP"
}: { loaded?: number; errors?: number; other?: "UP" | "DOWN" } = {}): Web3signerHealthcheckResponse {
  const keys = errors > 0 ? "DOWN" : "UP";
  const status = keys === "UP" && other === "UP" ? "UP" : "DOWN";
  return {
    status,
    checks: [
      { id: "default-check", status: "UP" },
      {
        id: "keys-check",
        status: keys,
        checks: [{ id: "config-files-loading", status: keys, data: { "keys-loaded": loaded, "error-count": errors } }]
      },
      { id: "other-check", status: other }
    ],
    outcome: status
  };
}
