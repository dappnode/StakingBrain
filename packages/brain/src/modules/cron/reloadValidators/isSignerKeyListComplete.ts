import { Web3SignerApi } from "../../apiClients/index.js";
import logger from "../../logger/index.js";
import { logPrefix } from "./logPrefix.js";

/** Groups the checks of every source the signer loads keys from. */
const KEYS_CHECK_ID = "keys-check";

/**
 * Whether the signer confirms that all its configured keys are loaded, so its key list is complete.
 *
 * Only the keys check counts: the overall status also covers checks that do not affect the key list. Without
 * a clear answer (no response, no keys check, unknown format) the list is not considered complete.
 */
export async function isSignerKeyListComplete(signerApi: Web3SignerApi): Promise<boolean> {
  try {
    const keysCheck = (await signerApi.getStatus()).checks.find(({ id }) => id === KEYS_CHECK_ID);
    if (keysCheck?.status === "UP") return true;

    const details = keysCheck ? JSON.stringify(keysCheck.checks ?? keysCheck.status) : "no keys check in its status";
    logger.warn(`${logPrefix}Signer does not report all keys as loaded; skipping cleanup in this pass: ${details}`);
  } catch (e) {
    logger.error(`${logPrefix}Unable to read the signer key loading status; skipping cleanup in this pass`, e);
  }
  return false;
}
