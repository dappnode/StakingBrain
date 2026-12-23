import { expect } from "chai";
import sinon from "sinon";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { Network } from "@stakingbrain/common";
import { BrainDataBase } from "../../../src/modules/db/index.js";
import { ValidatorApi, Web3SignerApi } from "../../../src/modules/apiClients/index.js";
import type { Web3signerHealthcheckResponse } from "../../../src/modules/apiClients/types.js";
import { reloadValidators } from "../../../src/modules/cron/reloadValidators/index.js";
import logger from "../../../src/modules/logger/index.js";
import { signerStatus } from "../../helpers/signer.js";

const [stored, alsoStored, onlyInSigner, onlyInClient] = ["11", "22", "33", "44"].map((byte) => "0x" + byte.repeat(48));
const recipient = "0x" + "ab".repeat(20);
const record = { tag: "solo" as const, feeRecipient: recipient, automaticImport: false };
const url = "http://signer";

describe("Reload and the signer key loading status", () => {
  let directory: string;
  let brainDb: BrainDataBase;
  let signerApi: sinon.SinonStubbedInstance<Web3SignerApi>;
  let validatorApi: sinon.SinonStubbedInstance<ValidatorApi>;
  let warn: sinon.SinonStub;
  let error: sinon.SinonStub;

  // Each store differs from the others, so a full pass uses every cleanup step.
  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "stakingbrain-status-"));
    brainDb = new BrainDataBase(path.join(directory, "db.json"));
    brainDb.addValidators({ validators: { [stored]: { ...record }, [alsoStored]: { ...record } } });
    signerApi = sinon.createStubInstance(Web3SignerApi);
    signerApi.upcheck.resolves();
    signerApi.listRemoteKeys.resolves({
      data: [stored, onlyInSigner].map((validating_pubkey) => ({
        validating_pubkey,
        derivation_path: "",
        readonly: false
      }))
    });
    signerApi.deleteRemoteKeys.resolves({ data: [{ status: "deleted", message: "" }] });
    validatorApi = sinon.createStubInstance(ValidatorApi);
    validatorApi.getRemoteKeys.resolves({ data: [{ pubkey: onlyInClient, readonly: false, url }] });
    validatorApi.postRemoteKeys.resolves({ data: [{ status: "imported", message: "" }] });
    validatorApi.deleteRemoteKeys.resolves({ data: [{ status: "deleted", message: "" }] });
    validatorApi.setFeeRecipient.resolves();
    sinon.stub(logger, "debug");
    sinon.stub(logger, "info");
    warn = sinon.stub(logger, "warn");
    error = sinon.stub(logger, "error");
  });

  afterEach(() => {
    sinon.restore();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const reload = () => reloadValidators(signerApi, url, validatorApi, brainDb);

  const expectListedKeysConfigured = () => {
    expect(validatorApi.postRemoteKeys.calledOnceWith({ remote_keys: [{ pubkey: stored, url }] })).to.equal(true);
    expect(validatorApi.setFeeRecipient.calledOnceWith(recipient, stored)).to.equal(true);
  };
  const expectFullPass = () => {
    expect(signerApi.deleteRemoteKeys.calledOnceWith({ pubkeys: [onlyInSigner] })).to.equal(true);
    expect(validatorApi.deleteRemoteKeys.calledOnceWith({ pubkeys: [onlyInClient] })).to.equal(true);
    expect(Object.keys(brainDb.getData())).to.deep.equal([stored]);
    expectListedKeysConfigured();
  };
  const expectCleanupSkipped = () => {
    expect(signerApi.deleteRemoteKeys.called).to.equal(false);
    expect(validatorApi.deleteRemoteKeys.called).to.equal(false);
    expect(brainDb.getData()).to.deep.equal({ [stored]: record, [alsoStored]: record });
    expectListedKeysConfigured();
  };

  it("runs every step when the signer reports all keys loaded", async () => {
    signerApi.getStatus.resolves(signerStatus({ loaded: 2 }));
    await reload();
    expectFullPass();
    expect(warn.called || error.called).to.equal(false);
  });

  it("runs every step when only an unrelated signer check is down", async () => {
    signerApi.getStatus.resolves(signerStatus({ loaded: 2, other: "DOWN" }));
    await reload();
    expectFullPass();
  });

  it("skips cleanup and logs the counts when keys failed to load", async () => {
    signerApi.getStatus.resolves(signerStatus({ loaded: 2, errors: 1 }));
    await reload();
    expectCleanupSkipped();
    expect(warn.calledOnce).to.equal(true);
    expect(warn.firstCall.args[0]).to.include('"keys-loaded":2,"error-count":1');
  });

  it("runs cleanup again on the first pass with a complete key list", async () => {
    signerApi.getStatus.onFirstCall().resolves(signerStatus({ loaded: 2, errors: 1 }));
    signerApi.getStatus.onSecondCall().resolves(signerStatus({ loaded: 2 }));
    await reload();
    expectCleanupSkipped();
    validatorApi.postRemoteKeys.resetHistory();
    validatorApi.setFeeRecipient.resetHistory();
    await reload();
    expectFullPass();
  });

  it("skips cleanup when the status request fails", async () => {
    signerApi.getStatus.rejects(new Error("timed out"));
    await reload();
    expectCleanupSkipped();
    expect(error.calledOnce).to.equal(true);
  });

  const unclear: [string, unknown][] = [
    ["has no keys check", { status: "UP", checks: [{ id: "default-check", status: "UP" }], outcome: "UP" }],
    ["has a keys check without a status", { status: "UP", checks: [{ id: "keys-check" }], outcome: "UP" }],
    ["has no checks", { status: "UP" }],
    ["is not JSON", "OK"],
    ["is empty", undefined]
  ];
  for (const [description, status] of unclear)
    it(`skips cleanup when the status ${description}`, async () => {
      signerApi.getStatus.resolves(status as Web3signerHealthcheckResponse);
      await reload();
      expectCleanupSkipped();
    });

  it("reads the status from a 200 or 503 answer and rejects other errors", async () => {
    let code = 200;
    const body = signerStatus({ loaded: 2, errors: 1 });
    const server = http.createServer((_req, res) => {
      res.writeHead(code, { "Content-Type": "application/json;charset=UTF-8" }).end(JSON.stringify(body));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const { port } = server.address() as AddressInfo;
      const api = new Web3SignerApi({ baseUrl: `http://127.0.0.1:${port}` }, Network.Hoodi);
      expect(await api.getStatus()).to.deep.equal(body);
      code = 503;
      expect(await api.getStatus()).to.deep.equal(body);
      // Other endpoints still treat 503 as a failure.
      expect(await api.listRemoteKeys().catch((e: Error) => e)).to.be.instanceOf(Error);
      code = 500;
      expect(await api.getStatus().catch((e: Error) => e)).to.be.instanceOf(Error);
    } finally {
      server.close();
    }
  });
});
