import { Network } from "./types/index.js";

/**
 * Networks where Gloas/ePBS is scheduled or live, so validator clients serve the Keymanager
 * builder_config routes. Add a network here when its Gloas fork is scheduled.
 */
export const builderConfigNetworks: readonly Network[] = [Network.Hoodi];

/** Whether per-validator builder configuration is offered on this network. */
export function isBuilderConfigNetwork(network: string): boolean {
  return builderConfigNetworks.some((enabled) => enabled === network);
}

/**
 * Features shipped in code but switched off unless enabled for the running network. Turning one on
 * needs no data migration: the Brain keeps persisted settings (e.g. each validator's `builderConfig`)
 * while a feature is off. The Brain sets these once at startup from its network; tests may also set
 * them. No other code may write the object. The UI runs in another process and must derive the same
 * answer from the network (`isBuilderConfigNetwork`).
 */
export const featureFlags = {
  /** Gloas/ePBS per-validator builder configuration: RPCs, reload re-apply and BUILDER_IDS import. */
  builderConfig: false
};

export class FeatureDisabledError extends Error {
  constructor(feature: string) {
    super(`${feature} is not available on this network in this version of the Staking Brain`);
    this.name = "FeatureDisabledError";
  }
}
