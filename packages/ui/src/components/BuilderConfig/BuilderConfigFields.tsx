import type { JSX } from "react";
import { useEffect, useState } from "react";
import {
  Box,
  Button,
  Chip,
  Collapse,
  FormControl,
  FormControlLabel,
  FormLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { BuilderFormErrors, BuilderInput, OverrideInput, splitBuilderPublicKeys } from "../../utils/builderConfigForm";
import { formatBidAmount, formatBoostValue, MAX_BUILDER_BOOST } from "../../utils/builderConfigDisplay";

const boostPresets = [
  { key: "local", label: "Prefer local", value: "0", hint: "Always propose your own block when your node has one." },
  { key: "payment", label: "Highest payment", value: "100", hint: "No preference either way." },
  {
    key: "builders",
    label: "Prefer builders",
    value: MAX_BUILDER_BOOST,
    hint: "Always propose a builder’s block unless none is available or healthy."
  }
] as const;

const boostExplanation =
  "How strongly to favor builders’ blocks over the block your node builds itself. 100% picks whichever pays more. Lower values favor your own block (more independent, may earn less). Higher values favor builders. You’re always paid the real amount.";

const customBoostHint = "Enter a whole percentage.";

/** One always-selected choice for a bid boost: inherit, a named preset, or a custom percentage. */
function BoostOverrideField({
  label,
  input,
  onChange,
  inherited,
  inheritedValue,
  description,
  error
}: {
  label: string;
  input: OverrideInput;
  onChange: (input: OverrideInput) => void;
  inherited: string;
  inheritedValue?: string;
  description: string;
  error?: string;
}): JSX.Element {
  const preset = boostPresets.find(({ value }) => value === input.value);
  // Typing a preset's number into the custom field must not jump the selection to that preset.
  const [custom, setCustom] = useState(() => input.enabled && !preset);
  const selected = !input.enabled ? "inherited" : custom || !preset ? "custom" : preset.key;

  function select(key: string | null): void {
    if (key === null || key === selected) return;
    setCustom(key === "custom");
    if (key === "inherited") return onChange({ enabled: false, value: input.value });
    const chosen = boostPresets.find((option) => option.key === key);
    if (chosen) return onChange({ enabled: true, value: chosen.value });
    onChange({ enabled: true, value: !input.value || input.value === MAX_BUILDER_BOOST ? "100" : input.value });
  }

  const options = [
    { key: "inherited", label: inherited, detail: inheritedValue ? `currently ${inheritedValue}` : undefined },
    ...boostPresets.map(({ key, label, value }) => ({ key, label, detail: formatBoostValue(value) })),
    {
      key: "custom",
      label: "Custom",
      detail: selected === "custom" ? formatBoostValue(input.value) || "set %" : "set %"
    }
  ];
  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={0.5}>
        <Typography component="span" fontWeight={600}>
          {label}
        </Typography>
        <Tooltip title={boostExplanation} placement="right" enterTouchDelay={0} leaveTouchDelay={8000} arrow>
          <IconButton size="small" aria-label={`About ${label.toLowerCase()}`}>
            <InfoOutlinedIcon fontSize="inherit" />
          </IconButton>
        </Tooltip>
      </Stack>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        color="primary"
        value={selected}
        onChange={(_, key: string | null) => select(key)}
        aria-label={label}
        sx={{ mt: 1, display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(5, minmax(0, 1fr))" } }}
      >
        {options.map((option) => (
          <ToggleButton key={option.key} value={option.key} sx={{ textTransform: "none", lineHeight: 1.3, py: 0.75 }}>
            <Stack alignItems="center">
              <Typography variant="body2" fontWeight={600}>
                {option.label}
              </Typography>
              <Typography variant="caption" sx={{ opacity: 0.8 }}>
                {option.detail ?? "\u00a0"}
              </Typography>
            </Stack>
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {selected === "custom" && (
        <TextField
          size="small"
          sx={{ mt: 1.5, width: { xs: "100%", sm: 240 } }}
          label={`${label} percentage`}
          value={input.value}
          onChange={(event) => onChange({ enabled: true, value: event.target.value })}
          error={!!error}
          helperText={error}
          slotProps={{
            htmlInput: { inputMode: "numeric" },
            input: { endAdornment: <InputAdornment position="end">%</InputAdornment> }
          }}
        />
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        {selected === "inherited" ? description : selected === "custom" ? customBoostHint : preset?.hint}
      </Typography>
    </Box>
  );
}

export function NumberOverrideField({
  label,
  input,
  onChange,
  inherited,
  inheritedValue,
  description,
  unit,
  fallback = "0",
  error,
  presets = false
}: {
  label: string;
  input: OverrideInput;
  onChange: (input: OverrideInput) => void;
  inherited: string;
  /** What inheriting currently resolves to, when known, for example "0 Gwei". */
  inheritedValue?: string;
  description: string;
  unit?: string;
  fallback?: string;
  error?: string;
  presets?: boolean;
}): JSX.Element {
  if (presets)
    return (
      <BoostOverrideField
        label={label}
        input={input}
        onChange={onChange}
        inherited={inherited}
        inheritedValue={inheritedValue}
        description={description}
        error={error}
      />
    );
  return (
    <Box>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        alignItems={{ xs: "flex-start", sm: "center" }}
        justifyContent="space-between"
        spacing={1}
        sx={{ mb: 1 }}
      >
        <Typography component="span" fontWeight={600}>
          {label}
        </Typography>
        <FormControlLabel
          sx={{ mr: 0 }}
          label={
            <Typography variant="body2">
              {inherited}
              {inheritedValue && (
                <Typography component="span" variant="body2" color="text.secondary">
                  {" "}
                  (currently {inheritedValue})
                </Typography>
              )}
            </Typography>
          }
          control={
            <Switch
              size="small"
              checked={!input.enabled}
              onChange={(_, checked) => onChange({ enabled: !checked, value: input.value || fallback })}
              slotProps={{ input: { "aria-label": `${label}: ${inherited}` } }}
            />
          }
        />
      </Stack>
      {input.enabled ? (
        <TextField
          fullWidth
          size="small"
          label={label}
          value={input.value}
          onChange={(event) => onChange({ enabled: true, value: event.target.value })}
          error={!!error}
          helperText={error || description}
          slotProps={{
            htmlInput: { inputMode: "numeric" },
            input: { endAdornment: unit ? <InputAdornment position="end">{unit}</InputAdornment> : undefined }
          }}
        />
      ) : (
        <Typography variant="body2" color="text.secondary">
          {description}
        </Typography>
      )}
    </Box>
  );
}

export function BuilderCard({
  entry,
  index,
  onChange,
  onRemove,
  errors,
  globalMinBid,
  globalBoost,
  clientDefaults = {}
}: {
  entry: BuilderInput;
  index: number;
  onChange: (entry: BuilderInput) => void;
  onRemove: () => void;
  errors: BuilderFormErrors;
  globalMinBid: OverrideInput;
  globalBoost: OverrideInput;
  /** Client values for the global fields, when the client reports them. */
  clientDefaults?: { minBid?: string; boost?: string };
}): JSX.Element {
  const prefix = `builders.${entry.id}`;
  const hasErrors = Object.keys(errors).some((key) => key.startsWith(prefix + "."));
  const [expanded, setExpanded] = useState(() => !entry.url.trim());
  useEffect(() => {
    if (hasErrors) setExpanded(true);
  }, [hasErrors]);
  let title: string;
  try {
    title = new URL(entry.url).hostname;
  } catch {
    title = entry.url.trim() || "New builder";
  }
  const customCount = [
    entry.authData.enabled,
    entry.maxPayment.enabled,
    entry.minBid.enabled,
    entry.boost.enabled,
    (entry.publicKeys?.length ?? 0) > 0
  ].filter(Boolean).length;
  return (
    <Paper
      component="section"
      variant="outlined"
      sx={{ borderRadius: 2.5, overflow: "hidden" }}
      aria-label={`Direct builder ${index + 1}`}
    >
      <Stack direction="row" alignItems="center" sx={{ pr: 1 }}>
        <Button
          color="inherit"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
          aria-controls={`${entry.id}-settings`}
          sx={{
            flex: 1,
            minWidth: 0,
            p: 2,
            gap: 1,
            justifyContent: "flex-start",
            textTransform: "none",
            borderRadius: 0
          }}
        >
          <Box
            sx={{
              width: 26,
              height: 26,
              display: "grid",
              placeItems: "center",
              bgcolor: "action.selected",
              borderRadius: 1,
              fontSize: 13,
              fontWeight: 700
            }}
          >
            {index + 1}
          </Box>
          <Box sx={{ minWidth: 0, textAlign: "left" }}>
            <Typography component="span" fontWeight={600} sx={{ display: "block", overflowWrap: "anywhere" }}>
              {title}
            </Typography>
            <Typography component="span" variant="caption" color="text.secondary">
              Builder {index + 1}
            </Typography>
          </Box>
          {customCount > 0 && <Chip size="small" label={`${customCount} custom`} />}
          <ExpandMoreIcon sx={{ ml: "auto", transform: expanded ? "rotate(180deg)" : undefined, flexShrink: 0 }} />
        </Button>
        <Tooltip title="Remove builder">
          <IconButton aria-label={`Remove builder ${index + 1}`} onClick={onRemove} size="small">
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      <Collapse in={expanded} id={`${entry.id}-settings`}>
        <Box sx={{ p: 2.5, pt: 2 }}>
          <TextField
            fullWidth
            size="small"
            label="Builder URL"
            placeholder="https://builder.example.com"
            value={entry.url}
            onChange={(event) => onChange({ ...entry, url: event.target.value })}
            error={!!errors[`${prefix}.url`]}
            helperText={errors[`${prefix}.url`]}
            slotProps={{ htmlInput: { inputMode: "url", autoCapitalize: "none", spellCheck: false } }}
          />
        </Box>
        <Box sx={{ px: 2.5, pb: 2.5 }}>
          <Stack spacing={3}>
            <NumberOverrideField
              label="Execution payment limit"
              input={entry.maxPayment}
              onChange={(maxPayment) => onChange({ ...entry, maxPayment })}
              inherited="Use client default"
              unit="Gwei"
              error={errors[`${prefix}.maxPayment`]}
              description="Cap counted toward bid value. Zero counts none."
            />
            <NumberOverrideField
              label="Minimum bid"
              input={entry.minBid}
              onChange={(minBid) => onChange({ ...entry, minBid })}
              inherited="Use global"
              inheritedValue={
                globalMinBid.enabled
                  ? formatBidAmount(globalMinBid.value)
                  : clientDefaults.minBid && formatBidAmount(clientDefaults.minBid)
              }
              unit="Gwei"
              error={errors[`${prefix}.minBid`]}
              description="The minimum payment to accept from this builder."
            />
            <NumberOverrideField
              label="Bid boost"
              input={entry.boost}
              onChange={(boost) => onChange({ ...entry, boost })}
              inherited="Use global"
              inheritedValue={
                formatBoostValue(globalBoost.enabled ? globalBoost.value : (clientDefaults.boost ?? "")) || undefined
              }
              unit="%"
              fallback="100"
              error={errors[`${prefix}.boost`]}
              presets
              description="Follows the global bid boost."
            />
            <Box>
              <FormControl fullWidth size="small">
                <FormLabel sx={{ mb: 1, typography: "body2", fontWeight: 600 }} id={`${entry.id}-auth-label`}>
                  Request authorization
                </FormLabel>
                <Select
                  labelId={`${entry.id}-auth-label`}
                  value={entry.authData.enabled ? "custom" : "hostname"}
                  onChange={(event) =>
                    onChange({ ...entry, authData: { ...entry.authData, enabled: event.target.value === "custom" } })
                  }
                >
                  <MenuItem value="hostname">Use the builder’s hostname</MenuItem>
                  <MenuItem value="custom">Use authorization data from the builder</MenuItem>
                </Select>
              </FormControl>
              {entry.authData.enabled && (
                <TextField
                  fullWidth
                  size="small"
                  sx={{ mt: 1.5 }}
                  label="Authorization data"
                  value={entry.authData.value}
                  onChange={(event) => onChange({ ...entry, authData: { enabled: true, value: event.target.value } })}
                  placeholder="0x…"
                  error={!!errors[`${prefix}.authData`]}
                  helperText={errors[`${prefix}.authData`] || "Hex data from your builder (1–4096 bytes)."}
                  slotProps={{ htmlInput: { autoCapitalize: "none", spellCheck: false, autoComplete: "off" } }}
                />
              )}
            </Box>
            <Box>
              <FormControl fullWidth size="small">
                <FormLabel sx={{ mb: 1, typography: "body2", fontWeight: 600 }} id={`${entry.id}-keys-label`}>
                  Accepted builder public keys
                </FormLabel>
                <Select
                  labelId={`${entry.id}-keys-label`}
                  value={entry.publicKeys?.length ? "restricted" : "any"}
                  onChange={(event) => onChange({ ...entry, publicKeys: event.target.value === "any" ? [] : [""] })}
                >
                  <MenuItem value="any">Accept any builder public key</MenuItem>
                  <MenuItem value="restricted">Only accept specific public keys</MenuItem>
                </Select>
              </FormControl>
              {(entry.publicKeys?.length ?? 0) > 0 && (
                <Stack spacing={1.5} sx={{ mt: 1.5 }}>
                  {entry.publicKeys?.map((key, keyIndex) => (
                    <Stack key={keyIndex} direction="row" alignItems="flex-start" spacing={0.5}>
                      <TextField
                        fullWidth
                        size="small"
                        label={`Builder public key ${keyIndex + 1}`}
                        value={key}
                        placeholder="0x…"
                        error={!!errors[`${prefix}.publicKeys.${keyIndex}`]}
                        helperText={
                          errors[`${prefix}.publicKeys.${keyIndex}`] ||
                          (keyIndex === 0 ? "Paste builder BLS keys, separated by commas or spaces." : undefined)
                        }
                        onPaste={(event) => {
                          const pasted = splitBuilderPublicKeys(event.clipboardData.getData("text"));
                          if (pasted.length > 1) {
                            event.preventDefault();
                            onChange({
                              ...entry,
                              publicKeys: [
                                ...(entry.publicKeys ?? []).slice(0, keyIndex),
                                ...pasted,
                                ...(entry.publicKeys ?? []).slice(keyIndex + 1)
                              ]
                            });
                          }
                        }}
                        slotProps={{ htmlInput: { autoCapitalize: "none", spellCheck: false } }}
                        onChange={(event) =>
                          onChange({
                            ...entry,
                            publicKeys: entry.publicKeys?.map((value, current) =>
                              current === keyIndex ? event.target.value : value
                            )
                          })
                        }
                      />
                      <IconButton
                        aria-label={`Remove public key ${keyIndex + 1} from builder ${index + 1}`}
                        onClick={() =>
                          onChange({
                            ...entry,
                            publicKeys: entry.publicKeys?.filter((_, current) => current !== keyIndex)
                          })
                        }
                      >
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                  ))}
                  <Button
                    startIcon={<AddIcon />}
                    sx={{ alignSelf: "flex-start", textTransform: "none" }}
                    disabled={(entry.publicKeys?.length ?? 0) >= 64}
                    onClick={() => onChange({ ...entry, publicKeys: [...(entry.publicKeys ?? []), ""] })}
                  >
                    Add public key
                  </Button>
                  {errors[`${prefix}.publicKeys`] && (
                    <Typography color="error" variant="body2">
                      {errors[`${prefix}.publicKeys`]}
                    </Typography>
                  )}
                </Stack>
              )}
            </Box>
          </Stack>
        </Box>
      </Collapse>
    </Paper>
  );
}
