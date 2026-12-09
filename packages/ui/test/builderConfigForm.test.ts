import { expect } from "chai";
import { BuilderConfig, defaultBuilderAuthData } from "@stakingbrain/common";
import {
  builderConfigToForm,
  BuilderConfigForm,
  builderFormErrors,
  builderFormToConfig,
  createBuilderInput,
  matchesRelayPreset,
  toggleRelayPreset,
  sharedBuilderConfig,
  splitBuilderPublicKeys
} from "../src/utils/builderConfigForm.js";

const url = "https://builder.example.com";
const maximum = "18446744073709551615";

import { formatBoostValue, reportedClientDefault } from "../src/utils/builderConfigDisplay.js";

describe("Builder settings form", () => {
  const preset = { id: "aestus", name: "Aestus", url: "https://hoodi.aestus.live" };

  it("adds and removes relay presets with an explicit empty list after the last checkbox is cleared", () => {
    const original = builderConfigToForm();
    const selected = toggleRelayPreset(original, preset, true);
    expect(original.builders).to.deep.equal([]);
    expect(builderFormToConfig(selected)).to.deep.equal({ builders: [{ url: preset.url }] });
    expect(toggleRelayPreset(selected, preset, true).builders).to.have.length(1);
    expect(builderFormToConfig(toggleRelayPreset(selected, preset, false))).to.deep.equal({ builders: [] });
  });

  it("preserves custom endpoints and all advanced overrides when another relay is selected", () => {
    const config: BuilderConfig = {
      min_bid: "9007199254740993",
      builder_boost_factor: maximum,
      builders: [{ url, auth_data: "0xab", min_bid: "0", builder_pubkeys: ["0x" + "ab".repeat(48)] }]
    };
    const form = builderConfigToForm(config);
    const selected = toggleRelayPreset(form, preset, true);
    expect(builderFormToConfig(selected)).to.deep.equal({
      ...config,
      builders: [...config.builders!, { url: preset.url }]
    });
    expect(builderFormToConfig(toggleRelayPreset(selected, preset, false))).to.deep.equal(config);
    expect(builderFormToConfig(form)).to.deep.equal(config);
  });

  it("recognizes saved preset URLs and retains their custom options until unchecked", () => {
    const config = { builders: [{ url: preset.url + "/", auth_data: "0x01", max_execution_payment: "0" }] };
    const form = builderConfigToForm(config);
    expect(matchesRelayPreset(form.builders[0], preset)).to.equal(true);
    expect(builderFormToConfig(toggleRelayPreset(form, preset, true))).to.deep.equal(config);
    expect(builderFormToConfig(toggleRelayPreset(form, preset, false))).to.deep.equal({ builders: [] });
    for (const other of ["https://aestus.live", preset.url + "/other", preset.url + "?other", "invalid"]) {
      expect(matchesRelayPreset(createBuilderInput({ url: other }), preset)).to.equal(false);
    }
  });

  it("does not restore inactive custom cards when a preset is selected", () => {
    const form = builderConfigToForm({ builders: [{ url }] });
    form.buildersMode = "none";
    expect(builderFormToConfig(toggleRelayPreset(form, preset, true))).to.deep.equal({
      builders: [{ url: preset.url }]
    });
  });

  it("accepts pasted public-key lists without array syntax or numeric conversion", () => {
    const first = "0x" + "ab".repeat(48);
    const second = "0x" + "CD".repeat(48);
    const form = builderConfigToForm({ builders: [{ url }] });
    form.builders[0].publicKeys = splitBuilderPublicKeys(`  ${first},\n ${second}  `);
    expect(builderFormToConfig(form).builders?.[0].builder_pubkeys).to.deep.equal([first, second]);
  });
  it("round-trips explicit lists and per-builder options without resolving numeric defaults", () => {
    const configurations: BuilderConfig[] = [
      { builders: [] },
      { min_bid: "0", builder_boost_factor: maximum, builders: [] },
      { builders: [{ url }] },
      {
        min_bid: "9007199254740993",
        builders: [
          {
            url,
            auth_data: "0xaBcD",
            builder_pubkeys: [],
            max_execution_payment: "0",
            min_bid: maximum,
            builder_boost_factor: "0"
          },
          { url, auth_data: "0x01", builder_pubkeys: ["0x" + "ab".repeat(48)], max_execution_payment: maximum }
        ]
      }
    ];
    for (const config of configurations) {
      const form = builderConfigToForm(config);
      expect(builderFormErrors(form)).to.deep.equal({});
      expect(builderFormToConfig(form)).to.deep.equal(config);
    }
  });

  it("saves an explicit empty list for unmanaged, inherited, and reset configurations", () => {
    for (const config of [undefined, null, {}, { min_bid: "25" }]) {
      const form = builderConfigToForm(config);
      expect(form.buildersMode).to.equal("none");
      expect(builderFormToConfig(form)).to.deep.equal({ ...config, builders: [] });
    }
  });

  it("switches between explicit empty lists and custom builders without changing hidden cards", () => {
    const form = builderConfigToForm({ builders: [{ url }] });
    form.buildersMode = "none";
    expect(builderFormToConfig(form)).to.deep.equal({ builders: [] });
    form.buildersMode = "custom";
    expect(builderFormToConfig(form)).to.deep.equal({ builders: [{ url }] });
  });

  it("keeps explicit zero and full uint64 precision when a default is disabled or restored", () => {
    const form = builderConfigToForm();
    form.minBid = { enabled: true, value: "9007199254740993" };
    form.boost = { enabled: true, value: "0" };
    expect(builderFormToConfig(form)).to.deep.equal({
      min_bid: "9007199254740993",
      builder_boost_factor: "0",
      builders: []
    });
    form.minBid.enabled = false;
    expect(builderFormToConfig(form)).to.deep.equal({ builder_boost_factor: "0", builders: [] });
    form.boost = { enabled: true, value: maximum };
    expect(builderFormToConfig(form).builder_boost_factor).to.equal(maximum);
  });

  it("creates unique builder ids without crypto.randomUUID in non-secure contexts", () => {
    // DAppNode serves the UI over http://my.dappnode, where crypto.randomUUID is unavailable
    const original = globalThis.crypto.randomUUID;
    Object.defineProperty(globalThis.crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      const ids = Array.from({ length: 100 }, () => createBuilderInput().id);
      expect(new Set(ids).size).to.equal(ids.length);
      expect(builderFormErrors(builderConfigToForm())).to.deep.equal({});
    } finally {
      Object.defineProperty(globalThis.crypto, "randomUUID", { value: original, configurable: true });
    }
  });

  it("retains omitted authorization and public keys until the user explicitly configures them", () => {
    const form = builderConfigToForm({ builders: [{ url }] });
    const entry = form.builders[0];
    expect(builderFormToConfig(form).builders?.[0]).not.to.have.property("auth_data");
    expect(builderFormToConfig(form).builders?.[0]).not.to.have.property("builder_pubkeys");
    entry.authData = { enabled: true, value: "0xab" };
    entry.publicKeys = [];
    expect(builderFormToConfig(form).builders?.[0]).to.deep.equal({ url, auth_data: "0xab", builder_pubkeys: [] });
    entry.authData.enabled = false;
    expect(builderFormToConfig(form).builders?.[0]).not.to.have.property("auth_data");
  });

  it("associates all errors with their visible fields, including advanced public-key inputs", () => {
    const entry = createBuilderInput();
    entry.authData = { enabled: true, value: "0x1" };
    entry.maxPayment = { enabled: true, value: "18446744073709551616" };
    entry.publicKeys = ["not-a-public-key"];
    const form: BuilderConfigForm = {
      ...builderConfigToForm(),
      minBid: { enabled: true, value: "1.5" },
      boost: { enabled: true, value: "" },
      buildersMode: "custom",
      builders: [entry]
    };
    expect(Object.keys(builderFormErrors(form))).to.have.members([
      "minBid",
      "boost",
      `builders.${entry.id}.url`,
      `builders.${entry.id}.authData`,
      `builders.${entry.id}.maxPayment`,
      `builders.${entry.id}.publicKeys.0`
    ]);
    form.buildersMode = "none";
    expect(Object.keys(builderFormErrors(form))).to.have.members(["minBid", "boost"]);
  });

  it("identifies duplicate builder cards using effective authorization bytes", () => {
    const form = builderConfigToForm({ builders: [{ url }, { url, auth_data: defaultBuilderAuthData(url) }] });
    expect(builderFormErrors(form)[`builders.${form.builders[1].id}.url`]).to.include("Another builder");
    expect(() => builderFormToConfig(form)).to.throw("duplicates");
    form.builders[1].authData = { enabled: true, value: "0x01" };
    expect(builderFormErrors(form)).to.deep.equal({});
  });

  it("enforces array limits and does not modify the original saved arrays during edits", () => {
    const config: BuilderConfig = { builders: [{ url, builder_pubkeys: ["0x" + "ab".repeat(48)] }] };
    const form = builderConfigToForm(config);
    form.builders[0].publicKeys?.push("0x" + "cd".repeat(48));
    expect(config.builders?.[0].builder_pubkeys).to.have.length(1);
    form.builders = Array.from({ length: 65 }, (_, index) =>
      createBuilderInput({ url: `https://builder-${index}.example` })
    );
    expect(builderFormErrors(form).builders).to.include("64");
    expect(() => builderFormToConfig(form)).to.throw("64");
  });

  it("seeds a bulk edit from settings every selected validator shares, whatever the builder order", () => {
    const aestus = { url: "https://hoodi.aestus.live" };
    const titan = { url: "https://hoodi.titanrelay.xyz", builder_pubkeys: ["0xb", "0xa"], min_bid: "5" };
    const first: BuilderConfig = { min_bid: "1", builders: [aestus, titan] };
    const reordered: BuilderConfig = {
      builders: [{ min_bid: "5", builder_pubkeys: ["0xa", "0xb"], url: titan.url }, aestus],
      min_bid: "1"
    };
    const result = sharedBuilderConfig([first, reordered, first]);
    expect(result).to.deep.equal({ shared: true, config: first, configured: true });
    const form = builderConfigToForm(result.shared ? result.config : undefined);
    expect(form.builders.map(({ url }) => url)).to.deep.equal([aestus.url, titan.url]);
    expect(matchesRelayPreset(form.builders[0], preset)).to.equal(true);
  });

  it("reports differing settings instead of presenting one validator's choices as everyone's", () => {
    const aestus: BuilderConfig = { builders: [{ url: "https://hoodi.aestus.live" }] };
    const cases: (BuilderConfig | null | undefined)[][] = [
      [aestus, { builders: [{ url: "https://hoodi.titanrelay.xyz" }] }],
      [aestus, { builders: [{ url: "https://hoodi.aestus.live", min_bid: "1" }] }],
      [aestus, { ...aestus, builder_boost_factor: "100" }],
      [aestus, undefined],
      [aestus, null],
      [undefined, null],
      [{}, { builders: [] }]
    ];
    for (const configs of cases) expect(sharedBuilderConfig(configs)).to.deep.equal({ shared: false, variants: 2 });
    expect(sharedBuilderConfig([aestus, undefined, null, aestus])).to.deep.equal({ shared: false, variants: 3 });
  });

  it("treats a selection with no saved choices as shared but not configured", () => {
    for (const config of [undefined, null, {}, { builders: [] }] as (BuilderConfig | null | undefined)[])
      expect(sharedBuilderConfig([config, config])).to.deep.equal({ shared: true, config, configured: false });
    expect(sharedBuilderConfig([{ min_bid: "0" }, { min_bid: "0" }])).to.include({ shared: true, configured: true });
  });

  it("reads a client default only from validators that have no override and an applied state", () => {
    const resolved = { min_bid: "0", builder_boost_factor: "100" };
    const plain = { builderConfig: undefined, resolved };
    expect(reportedClientDefault([plain, { builderConfig: null, resolved }], "builder_boost_factor")).to.equal("100");
    expect(reportedClientDefault([{ builderConfig: { builders: [] }, resolved }], "min_bid")).to.equal("0");
    // An override hides the default for that field only.
    const overridden = {
      builderConfig: { builder_boost_factor: "50" },
      resolved: { ...resolved, builder_boost_factor: "50" }
    };
    expect(reportedClientDefault([overridden], "builder_boost_factor")).to.equal(undefined);
    expect(reportedClientDefault([overridden], "min_bid")).to.equal("0");
    expect(reportedClientDefault([plain, overridden], "builder_boost_factor")).to.equal(undefined);
    // Differing, missing, pending or malformed reports give no single default.
    expect(reportedClientDefault([plain, { resolved: { ...resolved, min_bid: "5" } }], "min_bid")).to.equal(undefined);
    expect(reportedClientDefault([plain, {}], "min_bid")).to.equal(undefined);
    expect(reportedClientDefault([{ ...plain, application: { status: "pending" } }], "min_bid")).to.equal(undefined);
    expect(reportedClientDefault([{ ...plain, application: { status: "applied" } }], "min_bid")).to.equal("0");
    expect(reportedClientDefault([{ resolved: { min_bid: "abc" } }], "min_bid")).to.equal(undefined);
    expect(reportedClientDefault([], "min_bid")).to.equal(undefined);
    expect([formatBoostValue("0"), formatBoostValue("1500"), formatBoostValue("18446744073709551615")]).to.deep.equal([
      "0%",
      (1500).toLocaleString() + "%",
      "MAX"
    ]);
  });
});
