"use client";

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import {
  AlertCircle,
  Bot,
  Building2,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  Gauge,
  KeyRound,
  Loader2,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import { useAdminRole } from "@/components/admin/AdminRoleContext";
import {
  adminGetAiUsage,
  adminGetOrgAiSettings,
  adminUpdateOrgAiSettings,
  adminTestOrgAiSettings,
  getMyAiSettings,
  testMyAiSettings,
  updateMyAiSettings,
} from "@/lib/api/adminApi";
import type {
  AiKeySource,
  AiModel,
  AiOverrides,
  AiSettings,
  AiSettingsUpdate,
  AiStep,
  AiTeamUsageRow,
} from "@/lib/api/adminTypes";
import { formatAdminDateTime } from "@/lib/admin/listingStatus";
import { ApiError } from "@/lib/api/client";
import { getSupabaseAccessToken } from "@/lib/supabase/client";

const GET_KEY_URL = "https://aistudio.google.com/apikey";
const KEYS_NOT_CONFIGURED_MESSAGE =
  "The server isn't set up to store keys yet — ask the admin to set AI_KEY_ENCRYPTION_SECRET.";

const inputClass =
  "rounded-xl border border-[#0B4650]/15 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0B4650] outline-none transition-colors placeholder:text-[#0B4650]/35 focus:border-[#0B4650]/35 focus:ring-4 focus:ring-[#0B4650]/5 disabled:opacity-60";
const cardClass =
  "rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#0B4650]/8 md:p-6";
const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-full bg-[#0B4650] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#062E35] disabled:opacity-50";
const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[#0B4650]/20 bg-white px-4 py-2 text-xs font-semibold text-[#0B4650] transition-colors hover:bg-[#F9F8F6] disabled:opacity-50";

const STEPS: { step: AiStep; label: string; hint: string }[] = [
  {
    step: "fields",
    label: "Fields",
    hint: "Title, dates, cost, grades and the other listing fields.",
  },
  {
    step: "description",
    label: "Description",
    hint: "The formatted Markdown description.",
  },
  {
    step: "excerpt",
    label: "Long pages",
    hint: "Condenses very long pages before the other steps.",
  },
];

const TIER_LABEL: Record<string, string> = {
  quality: "Best",
  lite: "Lite",
  bulk: "Bulk",
};

const TIER_BADGE: Record<string, string> = {
  quality: "bg-[#0B4650] text-white",
  lite: "bg-[#A3E4D7]/60 text-[#0B4650]",
  bulk: "bg-[#0B4650]/8 text-[#0B4650]/75",
};

const SOURCE_META: Record<
  AiKeySource,
  { label: string; detail: string; tone: string }
> = {
  own: {
    label: "Using your key",
    detail: "Your extension submissions run on your own Gemini key.",
    tone: "bg-[#A3E4D7]/35 text-[#0B4650]",
  },
  org: {
    label: "Using the organization key",
    detail:
      "You haven't saved a working key, so your submissions use the organization's default Gemini key.",
    tone: "bg-[#D6ECFB] text-[#1F4F7A]",
  },
  openrouter: {
    label: "Using OpenRouter",
    detail:
      "No Gemini key is available, so submissions fall back to OpenRouter. Add a free Gemini key for better results.",
    tone: "bg-[#FFF3C9] text-[#7A5F10]",
  },
  none: {
    label: "No AI configured",
    detail:
      "Submissions are saved as Pending with only the scraped data. Add a Gemini key to turn AI on.",
    tone: "bg-[#FFE4C4]/70 text-[#8C3F24]",
  },
};

/** User-facing text for AI settings errors; never echoes request bodies. */
function aiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.code === "AI_KEYS_NOT_CONFIGURED") return KEYS_NOT_CONFIGURED_MESSAGE;
    if (err.code === "INVALID_AI_KEY") {
      return "Google didn't accept this key. Copy the whole key from Google AI Studio and try again.";
    }
    if (err.status === 404) {
      return "AI settings aren't available on this API server yet.";
    }
    if (err.status === 401) return "Your session expired. Sign in again.";
    if (err.status === 403) return "You don't have permission to do this.";
    return err.message || fallback;
  }
  return fallback;
}

function isKeysNotConfigured(err: unknown): boolean {
  return err instanceof ApiError && err.code === "AI_KEYS_NOT_CONFIGURED";
}

function maskKey(last4: string | null): string {
  return `••••${last4 ?? "????"}`;
}

function formatShortDateTime(iso: string | null | undefined): string | null {
  return formatAdminDateTime(iso);
}

function formatResetTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

/** Today's date (YYYY-MM-DD) in America/Los_Angeles, where quotas reset. */
function laToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function modelName(id: string, models: AiModel[] | undefined): string {
  return models?.find((m) => m.id === id)?.displayName ?? id;
}

/* ------------------------------------------------------------------ */

export default function AiSettingsPage() {
  const role = useAdminRole();
  const isAdmin = role === "admin";

  const [own, setOwn] = useState<AiSettings | null>(null);
  const [ownLoading, setOwnLoading] = useState(true);
  const [ownError, setOwnError] = useState<unknown>(null);

  const [org, setOrg] = useState<AiSettings | null>(null);
  const [orgError, setOrgError] = useState<unknown>(null);
  const [orgLoading, setOrgLoading] = useState(false);

  const [teamDay, setTeamDay] = useState(laToday);
  const [team, setTeam] = useState<AiTeamUsageRow[] | null>(null);
  const [teamError, setTeamError] = useState<unknown>(null);
  const [teamLoading, setTeamLoading] = useState(false);

  const [refreshing, setRefreshing] = useState(false);

  const loadOwn = useCallback(async () => {
    setOwnError(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await getMyAiSettings(token);
      setOwn(res.data);
    } catch (err) {
      setOwnError(err);
    } finally {
      setOwnLoading(false);
    }
  }, []);

  const loadOrg = useCallback(async () => {
    if (!isAdmin) return;
    setOrgLoading(true);
    setOrgError(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminGetOrgAiSettings(token);
      setOrg(res.data);
    } catch (err) {
      setOrgError(err);
    } finally {
      setOrgLoading(false);
    }
  }, [isAdmin]);

  const loadTeam = useCallback(async () => {
    if (!isAdmin) return;
    setTeamLoading(true);
    setTeamError(null);
    try {
      const token = await getSupabaseAccessToken();
      const res = await adminGetAiUsage(token, teamDay);
      setTeam(res.data);
    } catch (err) {
      setTeamError(err);
    } finally {
      setTeamLoading(false);
    }
  }, [isAdmin, teamDay]);

  useEffect(() => {
    loadOwn();
  }, [loadOwn]);
  useEffect(() => {
    loadOrg();
  }, [loadOrg]);
  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  async function refreshAll() {
    setRefreshing(true);
    try {
      await Promise.all([loadOwn(), loadOrg(), loadTeam()]);
    } finally {
      setRefreshing(false);
    }
  }

  async function saveOwn(body: AiSettingsUpdate): Promise<AiSettings> {
    const token = await getSupabaseAccessToken();
    const res = await updateMyAiSettings(token, body);
    setOwn(res.data);
    return res.data;
  }

  async function saveOrg(body: AiSettingsUpdate): Promise<AiSettings> {
    const token = await getSupabaseAccessToken();
    const res = await adminUpdateOrgAiSettings(token, body);
    setOrg(res.data);
    // The org key can change which source a user's own submissions use.
    void loadOwn();
    return res.data;
  }

  async function testOrg(): Promise<string> {
    const token = await getSupabaseAccessToken();
    const res = await adminTestOrgAiSettings(token);
    if (!res.data.ok) throw new Error("The test call did not succeed.");
    return res.data.model
      ? `Test passed with ${modelName(res.data.model, org?.models)}.`
      : "Test passed.";
  }

  async function testOwn(): Promise<string> {
    const token = await getSupabaseAccessToken();
    const res = await testMyAiSettings(token);
    void loadOwn();
    if (!res.data.ok) throw new Error("The test call did not succeed.");
    return res.data.model
      ? `Test passed with ${modelName(res.data.model, own?.models)}.`
      : "Test passed.";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/45">
            Extension
          </p>
          <h1 className="font-display text-2xl font-bold text-[#0B4650]">
            AI settings
          </h1>
          <p className="mt-1 max-w-xl text-sm text-[#0B4650]/65">
            Kytalist AI reads the pages you submit from the Chrome extension and
            fills in the listing. Save a free Gemini key once and it&rsquo;s used
            for all your submissions.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshAll}
          disabled={refreshing || ownLoading}
          className={secondaryButton}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden
          />
          Refresh
        </button>
      </div>

      {ownLoading ? (
        <LoadingCards />
      ) : ownError && !own ? (
        <LoadError
          err={ownError}
          what="your AI settings"
          onRetry={() => {
            setOwnLoading(true);
            loadOwn();
          }}
        />
      ) : own ? (
        <>
          {ownError ? (
            <LoadError err={ownError} what="the latest settings" onRetry={loadOwn} />
          ) : null}
          <ActiveSourceBanner settings={own} />

          <div className="grid gap-6 xl:grid-cols-2">
            <KeyCard
              idPrefix="own"
              icon={<KeyRound className="h-4.5 w-4.5" aria-hidden />}
              title="Your Gemini key"
              subject="your key"
              settings={own}
              onSave={saveOwn}
              onTest={testOwn}
            />
            <ModelsCard
              title="Models per step"
              description="Kytalist tries these models in order and moves on when one is busy or out of quota. Pick a first choice to override the automatic order."
              settings={own}
              onSave={saveOwn}
            />
          </div>

          <UsageCard settings={own} />
        </>
      ) : null}

      {isAdmin ? (
        <section className="space-y-6 border-t border-[#0B4650]/10 pt-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#0B4650]/45">
              Admins only
            </p>
            <h2 className="font-display text-xl font-bold text-[#0B4650]">
              Organization
            </h2>
            <p className="mt-1 max-w-xl text-sm text-[#0B4650]/65">
              The default key is used for anyone who hasn&rsquo;t saved their
              own working key.
            </p>
          </div>

          {orgLoading && !org ? (
            <LoadingCards count={1} />
          ) : orgError && !org ? (
            <LoadError
              err={orgError}
              what="the organization AI settings"
              onRetry={loadOrg}
            />
          ) : org ? (
            <div className="grid gap-6 xl:grid-cols-2">
              <KeyCard
                idPrefix="org"
                icon={<Building2 className="h-4.5 w-4.5" aria-hidden />}
                title="Organization default key"
                subject="the organization key"
                settings={org}
                onSave={saveOrg}
                onTest={org.own.hasKey || org.envKeyPresent ? testOrg : undefined}
                note={
                  org.envKeyPresent ? (
                    <>
                      The server also has a <code>GEMINI_API_KEY</code>{" "}
                      environment key.{" "}
                      {org.own.hasKey
                        ? "The key saved here takes priority over it."
                        : "It is used as the organization default until you save a key here."}
                    </>
                  ) : null
                }
              />
              <ModelsCard
                title="Organization models per step"
                description="Default first choices when the organization key is used."
                settings={org}
                onSave={saveOrg}
              />
            </div>
          ) : null}

          <TeamUsageCard
            day={teamDay}
            onDayChange={setTeamDay}
            rows={team}
            loading={teamLoading}
            error={teamError}
            onRetry={loadTeam}
            models={own?.models ?? org?.models}
          />
        </section>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function LoadingCards({ count = 2 }: { count?: number }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`${cardClass} space-y-3`}>
          <div className="h-4 w-40 animate-pulse rounded-full bg-[#0B4650]/8" />
          <div className="h-3 w-full animate-pulse rounded-full bg-[#0B4650]/6" />
          <div className="h-3 w-2/3 animate-pulse rounded-full bg-[#0B4650]/6" />
          <div className="h-10 w-full animate-pulse rounded-xl bg-[#0B4650]/6" />
        </div>
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  );
}

function LoadError({
  err,
  what,
  onRetry,
}: {
  err: unknown;
  what: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FFE4C4]/70 px-4 py-3 text-sm font-semibold text-[#8C3F24]"
    >
      <span className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
        Couldn&rsquo;t load {what}: {aiErrorMessage(err, "Request failed.")}
      </span>
      <button type="button" onClick={onRetry} className={secondaryButton}>
        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        Try again
      </button>
    </div>
  );
}

function Notice({
  kind,
  children,
}: {
  kind: "ok" | "error" | "warn";
  children: ReactNode;
}) {
  const tone =
    kind === "ok"
      ? "bg-[#A3E4D7]/35 text-[#0B4650]"
      : kind === "warn"
        ? "bg-[#FFF3C9] text-[#7A5F10]"
        : "bg-[#FFE4C4]/70 text-[#8C3F24]";
  return (
    <div
      role={kind === "ok" ? "status" : "alert"}
      className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-sm font-semibold ${tone}`}
    >
      {kind === "ok" ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B8A6B]" aria-hidden />
      ) : (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      )}
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}

function CardHeader({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0B4650]/8 text-[#0B4650]">
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold text-[#0B4650]">
            {title}
          </h3>
          {description ? (
            <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#0B4650]/60">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {action}
    </div>
  );
}

function ActiveSourceBanner({ settings }: { settings: AiSettings }) {
  const meta = SOURCE_META[settings.activeSource] ?? SOURCE_META.none;
  const invalidOwn =
    settings.own.hasKey &&
    settings.own.status === "invalid" &&
    settings.activeSource !== "own";
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-2xl px-4 py-3 ${meta.tone}`}
    >
      <Bot className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="min-w-0 text-sm">
        <p className="font-bold">{meta.label}</p>
        <p className="mt-0.5 font-medium opacity-80">
          {meta.detail}
          {invalidOwn
            ? " Your saved key is marked invalid, so it is skipped — save a new one."
            : ""}
        </p>
      </div>
    </div>
  );
}

/* ---------- Key card ---------- */

function KeyCard({
  idPrefix,
  icon,
  title,
  subject,
  settings,
  onSave,
  onTest,
  note,
}: {
  idPrefix: string;
  icon: ReactNode;
  title: string;
  /** "your key" / "the organization key" — used in notices. */
  subject: string;
  settings: AiSettings;
  onSave: (body: AiSettingsUpdate) => Promise<AiSettings>;
  onTest?: () => Promise<string>;
  note?: ReactNode;
}) {
  const inputId = useId();
  const [keyDraft, setKeyDraft] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState<"save" | "remove" | "test" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);

  const { own } = settings;
  const updated = formatShortDateTime(own.updatedAt);
  const trimmed = keyDraft.trim();

  function reset() {
    setNotice(null);
    setError(null);
    setWarn(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed || busy) return;
    reset();
    setBusy("save");
    try {
      const next = await onSave({ geminiApiKey: trimmed });
      setKeyDraft("");
      setShowKey(false);
      setNotice(
        `Saved ${subject} ${maskKey(next.own.keyLast4)}. It won't be shown again.`,
      );
    } catch (err) {
      if (isKeysNotConfigured(err)) setWarn(KEYS_NOT_CONFIGURED_MESSAGE);
      else setError(aiErrorMessage(err, "Could not save the key."));
    } finally {
      setBusy(null);
    }
  }

  async function onRemove() {
    if (busy) return;
    if (
      !globalThis.confirm(
        `Remove ${subject} ${maskKey(own.keyLast4)}? AI will fall back to the next available source.`,
      )
    ) {
      return;
    }
    reset();
    setBusy("remove");
    try {
      await onSave({ geminiApiKey: null });
      setNotice(`Removed ${subject}.`);
    } catch (err) {
      if (isKeysNotConfigured(err)) setWarn(KEYS_NOT_CONFIGURED_MESSAGE);
      else setError(aiErrorMessage(err, "Could not remove the key."));
    } finally {
      setBusy(null);
    }
  }

  async function runTest() {
    if (!onTest || busy) return;
    reset();
    setBusy("test");
    try {
      setNotice(await onTest());
    } catch (err) {
      setError(
        err instanceof ApiError
          ? aiErrorMessage(err, "The test call failed.")
          : err instanceof Error
            ? err.message
            : "The test call failed.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={`${cardClass} space-y-4`}>
      <CardHeader
        icon={icon}
        title={title}
        description="Stored encrypted and never shown again — the Chrome extension uses it automatically."
      />

      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F9F8F6] px-4 py-3 text-sm">
        {own.hasKey ? (
          <>
            <span className="font-semibold text-[#0B4650]">
              Saved key{" "}
              <span className="font-mono tracking-wider">
                {maskKey(own.keyLast4)}
              </span>
            </span>
            {own.status ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  own.status === "valid"
                    ? "bg-[#A3E4D7]/45 text-[#0B8A6B]"
                    : "bg-[#FFE4C4]/70 text-[#8C3F24]"
                }`}
              >
                {own.status === "valid" ? "Valid" : "Invalid"}
              </span>
            ) : null}
            {updated ? (
              <span className="text-xs font-medium text-[#0B4650]/55">
                Updated {updated}
              </span>
            ) : null}
          </>
        ) : (
          <span className="font-medium text-[#0B4650]/60">No key saved.</span>
        )}
      </div>

      {note ? (
        <p className="rounded-2xl bg-[#D6ECFB]/60 px-4 py-2.5 text-xs font-medium leading-relaxed text-[#1F4F7A]">
          {note}
        </p>
      ) : null}

      <form onSubmit={onSubmit} autoComplete="off" className="space-y-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={inputId}
              className="text-xs font-semibold text-[#0B4650]/70"
            >
              {own.hasKey ? "Replace with a new key" : "Gemini API key"}
            </label>
            <a
              href={GET_KEY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F6FB2] hover:underline"
            >
              Get a free key
              <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <span className="relative block min-w-0 flex-1">
              <input
                id={inputId}
                name={`${idPrefix}-gemini-api-key`}
                type={showKey ? "text" : "password"}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                data-1p-ignore
                data-lpignore="true"
                data-form-type="other"
                placeholder="Paste your key (starts with AIza…)"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                disabled={busy !== null}
                className={`${inputClass} w-full pr-11 font-mono`}
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "Hide key" : "Show key"}
                aria-pressed={showKey}
                title={showKey ? "Hide key" : "Show key"}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[#0B4650]/45 transition-colors hover:bg-[#0B4650]/8 hover:text-[#0B4650]"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" aria-hidden />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden />
                )}
              </button>
            </span>
            <button
              type="submit"
              disabled={!trimmed || busy !== null}
              className={primaryButton}
            >
              {busy === "save" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : null}
              {busy === "save" ? "Checking key…" : "Save"}
            </button>
          </div>
        </div>
      </form>

      {notice ? <Notice kind="ok">{notice}</Notice> : null}
      {warn ? <Notice kind="warn">{warn}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}

      {onTest || own.hasKey ? (
        <div className="flex flex-wrap items-center gap-2">
          {onTest ? (
            <button
              type="button"
              onClick={runTest}
              disabled={busy !== null || settings.activeSource === "none"}
              title={
                settings.activeSource === "none"
                  ? "No AI source is configured"
                  : "Runs one tiny AI call with the active key"
              }
              className={secondaryButton}
            >
              {busy === "test" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <FlaskConical className="h-3.5 w-3.5" aria-hidden />
              )}
              {busy === "test" ? "Testing…" : "Test"}
            </button>
          ) : null}
          {own.hasKey ? (
            <button
              type="button"
              onClick={onRemove}
              disabled={busy !== null}
              className={`${secondaryButton} text-[#8C3F24] hover:bg-[#FFE4C4]/40`}
            >
              {busy === "remove" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              )}
              Remove key
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Models per step ---------- */

function ModelsCard({
  title,
  description,
  settings,
  onSave,
}: {
  title: string;
  description: string;
  settings: AiSettings;
  onSave: (body: AiSettingsUpdate) => Promise<AiSettings>;
}) {
  const [savingStep, setSavingStep] = useState<AiStep | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { models, routing, overrides } = settings;
  const hasModels = models.length > 0;

  async function setOverride(step: AiStep, modelId: string) {
    setSavingStep(step);
    setNotice(null);
    setError(null);
    // Send the complete set; a step left out means "Auto".
    const next: AiOverrides = {};
    for (const { step: s } of STEPS) {
      const value = s === step ? modelId : overrides[s];
      if (value) next[s] = value;
    }
    try {
      await onSave({ overrides: next });
      const label = STEPS.find((s) => s.step === step)?.label ?? step;
      setNotice(
        modelId
          ? `${label} now starts with ${modelName(modelId, models)}.`
          : `${label} is back to automatic.`,
      );
    } catch (err) {
      setError(aiErrorMessage(err, "Could not save the model choice."));
    } finally {
      setSavingStep(null);
    }
  }

  return (
    <div className={`${cardClass} space-y-4`}>
      <CardHeader
        icon={<Bot className="h-4.5 w-4.5" aria-hidden />}
        title={title}
        description={description}
      />

      {!hasModels ? (
        <p className="rounded-2xl bg-[#F9F8F6] px-4 py-3 text-sm font-medium text-[#0B4650]/60">
          Models appear here once a valid Gemini key is active.
        </p>
      ) : (
        <ul className="divide-y divide-[#0B4650]/8">
          {STEPS.map(({ step, label, hint }) => {
            const order = routing?.[step] ?? [];
            const selectId = `model-${title}-${step}`.replace(/\s+/g, "-");
            return (
              <li key={step} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <label
                      htmlFor={selectId}
                      className="text-sm font-bold text-[#0B4650]"
                    >
                      {label}
                    </label>
                    <p className="text-xs font-medium text-[#0B4650]/55">
                      {hint}
                    </p>
                  </div>
                  <span className="flex items-center gap-2 sm:shrink-0">
                    {savingStep === step ? (
                      <Loader2
                        className="h-4 w-4 animate-spin text-[#0B4650]/50"
                        aria-hidden
                      />
                    ) : null}
                    <select
                      id={selectId}
                      value={overrides[step] ?? ""}
                      onChange={(e) => setOverride(step, e.target.value)}
                      disabled={savingStep !== null}
                      className={`${inputClass} w-full cursor-pointer py-2 text-xs sm:w-56`}
                    >
                      <option value="">Auto</option>
                      {models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName} ({TIER_LABEL[m.tier] ?? m.tier})
                        </option>
                      ))}
                    </select>
                  </span>
                </div>
                {order.length > 0 ? (
                  <ol
                    aria-label={`${label} model order`}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {order.map((id, i) => (
                      <li
                        key={`${id}-${i}`}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          i === 0
                            ? "bg-[#0B4650] text-white"
                            : "bg-[#0B4650]/6 text-[#0B4650]/70"
                        }`}
                      >
                        <span className="opacity-60">{i + 1}.</span>
                        {modelName(id, models)}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-[11px] font-medium text-[#0B4650]/45">
                    No models available for this step.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {notice ? <Notice kind="ok">{notice}</Notice> : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
    </div>
  );
}

/* ---------- Usage ---------- */

function UsageBar({
  used,
  limit,
  limited,
}: {
  used: number;
  limit: number | null;
  limited: boolean;
}) {
  if (!limit) {
    return (
      <span className="text-sm font-semibold text-[#0B4650]">
        {used}
        <span className="font-medium text-[#0B4650]/45"> / no limit</span>
      </span>
    );
  }
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const hot = limited || pct >= 90;
  return (
    <div className="min-w-[140px] space-y-1">
      <span className="text-sm font-semibold text-[#0B4650]">
        {used}
        <span className="font-medium text-[#0B4650]/45"> / {limit}</span>
      </span>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        aria-label={`${used} of ${limit} requests used`}
        className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B4650]/8"
      >
        <div
          className={`h-full rounded-full ${hot ? "bg-[#F28F6B]" : "bg-[#0B8A6B]"}`}
          style={{ width: `${limited ? 100 : pct}%` }}
        />
      </div>
    </div>
  );
}

function UsageCard({ settings }: { settings: AiSettings }) {
  const resets = formatResetTime(settings.resetsAt);
  const rows = settings.usage;
  return (
    <div className={`${cardClass} space-y-4`}>
      <CardHeader
        icon={<Gauge className="h-4.5 w-4.5" aria-hidden />}
        title="Today's usage"
        description={
          <>
            Requests made with the active Gemini key today.
            {resets ? ` Resets at ${resets}.` : ""}
          </>
        }
      />
      {rows.length === 0 ? (
        <p className="rounded-2xl bg-[#F9F8F6] px-4 py-3 text-sm font-medium text-[#0B4650]/60">
          {settings.activeSource === "own" || settings.activeSource === "org"
            ? "No AI requests yet today."
            : "Usage is tracked once a Gemini key is active."}
        </p>
      ) : (
        <div className="-mx-5 overflow-x-auto md:-mx-6">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#0B4650]/8 text-[11px] font-bold uppercase tracking-wider text-[#0B4650]/50">
                <th className="px-5 py-2.5 md:px-6">Model</th>
                <th className="px-3 py-2.5">Tier</th>
                <th className="px-3 py-2.5">Used / daily limit</th>
                <th className="px-5 py-2.5 text-right md:px-6">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.model}
                  className="border-b border-[#0B4650]/5 last:border-0"
                >
                  <td className="px-5 py-3 md:px-6">
                    <p className="font-semibold text-[#0B4650]">
                      {row.displayName || row.model}
                    </p>
                    {row.rpm ? (
                      <p className="text-[11px] font-medium text-[#0B4650]/45">
                        {row.rpm} per minute
                      </p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        TIER_BADGE[row.tier] ?? TIER_BADGE.bulk
                      }`}
                    >
                      {TIER_LABEL[row.tier] ?? row.tier}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <UsageBar
                      used={row.usedToday}
                      limit={row.rpd}
                      limited={row.limitedToday}
                    />
                  </td>
                  <td className="px-5 py-3 text-right md:px-6">
                    {row.limitedToday ? (
                      <span className="rounded-full bg-[#FFE4C4]/70 px-2.5 py-0.5 text-[11px] font-bold text-[#8C3F24]">
                        Limit reached
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-[#0B4650]/45">
                        Available
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TeamUsageCard({
  day,
  onDayChange,
  rows,
  loading,
  error,
  onRetry,
  models,
}: {
  day: string;
  onDayChange: (day: string) => void;
  rows: AiTeamUsageRow[] | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  models: AiModel[] | undefined;
}) {
  const dayId = useId();
  return (
    <div className={`${cardClass} space-y-4`}>
      <CardHeader
        icon={<Users className="h-4.5 w-4.5" aria-hidden />}
        title="Team usage"
        description="AI requests per saved key (days follow Pacific time)."
        action={
          <span className="flex items-center gap-2">
            <label htmlFor={dayId} className="sr-only">
              Day
            </label>
            <input
              id={dayId}
              type="date"
              value={day}
              max={laToday()}
              onChange={(e) => e.target.value && onDayChange(e.target.value)}
              className={`${inputClass} py-1.5 text-xs`}
            />
          </span>
        }
      />

      {error && !loading ? (
        <LoadError err={error} what="team usage" onRetry={onRetry} />
      ) : loading && !rows ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-10 animate-pulse rounded-xl bg-[#0B4650]/6"
            />
          ))}
        </div>
      ) : !rows || rows.length === 0 ? (
        <p className="rounded-2xl bg-[#F9F8F6] px-4 py-3 text-sm font-medium text-[#0B4650]/60">
          No AI requests on this day.
        </p>
      ) : (
        <div
          className={`-mx-5 overflow-x-auto md:-mx-6 ${loading ? "opacity-60" : ""}`}
        >
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#0B4650]/8 text-[11px] font-bold uppercase tracking-wider text-[#0B4650]/50">
                <th className="px-5 py-2.5 md:px-6">Person</th>
                <th className="px-3 py-2.5">Key</th>
                <th className="px-3 py-2.5 text-right">Requests</th>
                <th className="px-5 py-2.5 md:px-6">By model</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.scope}
                  className="border-b border-[#0B4650]/5 align-top last:border-0"
                >
                  <td className="px-5 py-3 md:px-6">
                    {row.user ? (
                      <>
                        <p className="font-semibold text-[#0B4650]">
                          {row.user.name || row.user.email}
                        </p>
                        {row.user.name ? (
                          <p className="text-[11px] font-medium text-[#0B4650]/50">
                            {row.user.email}
                          </p>
                        ) : null}
                      </>
                    ) : (
                      <p className="flex items-center gap-1.5 font-semibold text-[#0B4650]">
                        <Building2 className="h-3.5 w-3.5" aria-hidden />
                        {row.scope === "org" ? "Organization default" : row.scope}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs tracking-wider text-[#0B4650]/70">
                    {row.keyLast4 ? maskKey(row.keyLast4) : "—"}
                  </td>
                  <td className="px-3 py-3 text-right font-display text-base font-bold text-[#0B4650]">
                    {row.totalRequests}
                  </td>
                  <td className="px-5 py-3 md:px-6">
                    <div className="flex flex-wrap gap-1.5">
                      {row.byModel.map((m) => (
                        <span
                          key={m.model}
                          className="rounded-full bg-[#0B4650]/6 px-2.5 py-1 text-[11px] font-semibold text-[#0B4650]/75"
                        >
                          {modelName(m.model, models)} · {m.requests}
                          {m.rpd ? `/${m.rpd}` : ""}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
