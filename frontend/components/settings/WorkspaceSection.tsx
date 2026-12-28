"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PhoneNumberInput } from "@/components/ui/PhoneNumberInput";
import {
  WEEKDAYS,
  hasOverlappingIntervals,
  type BusinessDayHours,
  type HolidayEntry,
  type TimeInterval,
  type Weekday,
} from "@whatsapp-crm/shared";
import {
  Building2,
  CalendarOff,
  Check,
  Copy,
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/shared/CrmPrimitives";
import {
  settingsApi,
  SettingsApiError,
  type WorkspaceSettings,
} from "@/lib/settings-api";
import {
  FieldError,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  SectionErrorBanner,
  SectionSkeleton,
  ToggleSwitch,
} from "./SettingsShared";

const TIMEZONES = [
  "Asia/Colombo",
  "UTC",
  "America/New_York",
  "Europe/London",
  "Asia/Dubai",
  "Asia/Singapore",
];
const LANGUAGES = ["English", "Sinhala", "Tamil", "Spanish", "Arabic"];
const CURRENCIES = ["USD", "LKR", "EUR", "GBP", "AED", "SGD"];
const DATE_FORMATS = ["MMM d, yyyy", "dd/MM/yyyy", "MM/dd/yyyy", "yyyy-MM-dd"];
const NUMBER_FORMATS = ["1,234.56", "1.234,56", "1 234.56"];

const DAY_LABELS: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

function getIntervals(day: BusinessDayHours): TimeInterval[] {
  if (day.intervals && day.intervals.length > 0) return day.intervals;
  return [{ start: day.open, end: day.close }];
}

function validateDay(day: BusinessDayHours): string | null {
  if (day.closed || day.is24Hours) return null;
  const intervals = getIntervals(day);
  for (const iv of intervals) {
    if (iv.start >= iv.end) {
      return "End time must be after start time";
    }
  }
  if (hasOverlappingIntervals(intervals)) {
    return "Intervals cannot overlap";
  }
  return null;
}

export function WorkspaceSection({
  onDirtyChange,
}: {
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [data, setData] = useState<WorkspaceSettings | null>(null);
  const [draft, setDraft] = useState<WorkspaceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ field?: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [holidayClosed, setHolidayClosed] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await settingsApi.getWorkspace();
      setData(res);
      setDraft(JSON.parse(JSON.stringify(res)) as WorkspaceSettings);
      onDirtyChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workspace settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    settingsApi
      .getWorkspace()
      .then((res) => {
        if (!active) return;
        setData(res);
        setDraft(JSON.parse(JSON.stringify(res)) as WorkspaceSettings);
        onDirtyChange(false);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load workspace settings");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isDirty = useMemo(
    () => Boolean(data && draft && JSON.stringify(data) !== JSON.stringify(draft)),
    [data, draft],
  );

  const dayErrors = useMemo(() => {
    if (!draft) return {} as Partial<Record<Weekday, string>>;
    const errs: Partial<Record<Weekday, string>> = {};
    for (const day of WEEKDAYS) {
      const msg = validateDay(draft.businessHours[day]);
      if (msg) errs[day] = msg;
    }
    return errs;
  }, [draft]);

  const hasValidationErrors = Object.keys(dayErrors).length > 0;

  const updateDraft = (updater: (prev: WorkspaceSettings) => WorkspaceSettings) => {
    if (!draft) return;
    const next = updater(draft);
    setDraft(next);
    onDirtyChange(JSON.stringify(next) !== JSON.stringify(data));
  };

  const handleReset = () => {
    if (!data) return;
    setDraft(JSON.parse(JSON.stringify(data)) as WorkspaceSettings);
    setFieldError(null);
    setError(null);
    onDirtyChange(false);
  };

  const handleCancel = () => {
    if (!isDirty) return;
    if (window.confirm("Discard all unsaved workspace changes?")) {
      handleReset();
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setFieldError({ field: "logoUrl", message: "Logo must be smaller than 2 MB" });
      return;
    }
    setUploadingLogo(true);
    setFieldError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsDataURL(file);
      });
      const updated = await settingsApi.uploadWorkspaceLogo(dataUrl);
      setData(updated);
      setDraft((prev) => (prev ? { ...prev, logoUrl: updated.logoUrl } : updated));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload logo");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setUploadingLogo(true);
    setError(null);
    try {
      const updated = await settingsApi.removeWorkspaceLogo();
      setData(updated);
      setDraft((prev) => (prev ? { ...prev, logoUrl: "" } : updated));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove logo");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || hasValidationErrors) return;
    setSaving(true);
    setError(null);
    setFieldError(null);
    try {
      const updated = await settingsApi.updateWorkspace({
        workspaceName: draft.workspaceName,
        workspaceSlug: draft.workspaceSlug,
        logoUrl: draft.logoUrl,
        description: draft.description,
        website: draft.website,
        contactEmail: draft.contactEmail,
        contactPhone: draft.contactPhone,
        timezone: draft.timezone,
        language: draft.language,
        currency: draft.currency,
        dateFormat: draft.dateFormat,
        timeFormat: draft.timeFormat,
        weekStartDay: draft.weekStartDay,
        numberFormat: draft.numberFormat,
        businessHours: draft.businessHours,
        holidays: draft.holidays,
        afterHoursConfig: draft.afterHoursConfig,
      });
      setData(updated);
      setDraft(JSON.parse(JSON.stringify(updated)) as WorkspaceSettings);
      onDirtyChange(false);
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2500);
    } catch (err) {
      if (err instanceof SettingsApiError && err.field) {
        setFieldError({ field: err.field, message: err.message });
      } else {
        setError(err instanceof Error ? err.message : "Failed to save workspace settings");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <SectionSkeleton />;
  if (error && !draft) return <SectionErrorBanner message={error} onRetry={load} />;
  if (!draft) return null;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <PageHeader
        breadcrumb={["Settings", "Workspace"]}
        title="Workspace Settings"
        description="Configure your organization profile, regional defaults, weekly schedule, holidays, and WhatsApp after-hours automation."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isDirty ? <StatusBadge label="Unsaved changes" tone="warning" /> : null}
            <button
              type="button"
              disabled={!isDirty || saving}
              onClick={handleReset}
              className={secondaryBtnCls}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              disabled={!isDirty || saving}
              onClick={handleCancel}
              className={secondaryBtnCls}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || hasValidationErrors}
              className={primaryBtnCls}
            >
              {savedOk ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {saving ? "Saving..." : savedOk ? "Saved" : "Save Changes"}
            </button>
          </div>
        }
      />

      {error ? <SectionErrorBanner message={error} /> : null}

      {/* 1. Organization Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-4 rounded-xl border border-white/[0.08] bg-[#0E151F] p-6 flex flex-col items-center justify-center text-center gap-3">
          {draft.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={draft.logoUrl}
              alt={draft.workspaceName}
              width={80}
              height={80}
              decoding="async"
              className="h-20 w-20 rounded-xl object-cover border border-white/[0.1]"
            />
          ) : (
            <div className="h-20 w-20 rounded-xl bg-[#00D6A0]/15 border border-[#00D6A0]/25 flex items-center justify-center text-[#00D6A0]">
              <Building2 className="h-9 w-9" />
            </div>
          )}
          <div>
            <p className="text-base font-semibold text-[#F1F5F9]">{draft.workspaceName}</p>
            <p className="text-xs text-[#8996A8]">Organization Logo</p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            aria-label="Upload organization logo"
            className="hidden"
            onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => fileInputRef.current?.click()}
              className={primaryBtnCls}
            >
              <Upload className="h-3.5 w-3.5" />
              {draft.logoUrl ? "Replace Logo" : "Upload Logo"}
            </button>
            {draft.logoUrl ? (
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => void handleRemoveLogo()}
                className={secondaryBtnCls}
              >
                Remove
              </button>
            ) : null}
          </div>
          <FieldError message={fieldError?.field === "logoUrl" ? fieldError.message : undefined} />
        </div>

        <div className="xl:col-span-8 rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">Organization Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="ws-name" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Workspace Name
              </label>
              <input
                id="ws-name"
                aria-label="Workspace name"
                className={inputCls}
                value={draft.workspaceName}
                onChange={(e) => updateDraft((p) => ({ ...p, workspaceName: e.target.value }))}
                required
              />
              <FieldError message={fieldError?.field === "workspaceName" ? fieldError.message : undefined} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ws-desc" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Description
              </label>
              <textarea
                id="ws-desc"
                rows={2}
                placeholder="Brief summary of your business and support desk..."
                className={inputCls}
                value={draft.description}
                onChange={(e) => updateDraft((p) => ({ ...p, description: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="ws-website" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Website
              </label>
              <input
                id="ws-website"
                type="url"
                placeholder="https://company.com"
                className={inputCls}
                value={draft.website}
                onChange={(e) => updateDraft((p) => ({ ...p, website: e.target.value }))}
              />
              <FieldError message={fieldError?.field === "website" ? fieldError.message : undefined} />
            </div>

            <div>
              <label htmlFor="ws-email" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Contact Email
              </label>
              <input
                id="ws-email"
                type="email"
                placeholder="support@company.com"
                className={inputCls}
                value={draft.contactEmail}
                onChange={(e) => updateDraft((p) => ({ ...p, contactEmail: e.target.value }))}
              />
              <FieldError message={fieldError?.field === "contactEmail" ? fieldError.message : undefined} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ws-phone" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Contact Phone (E.164)
              </label>
              <PhoneNumberInput
                id="ws-phone"
                value={draft.contactPhone}
                onChange={(val) => updateDraft((p) => ({ ...p, contactPhone: val }))}
                error={fieldError?.field === "contactPhone" ? fieldError.message : undefined}
                aria-label="Contact Phone (E.164)"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Regional Preferences */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#F1F5F9]">Regional Preferences</h3>
          <p className="text-xs text-[#8996A8]">
            Controls date, time, currency, and number formatting across the workspace.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="ws-tz" className="block text-xs font-medium text-[#8996A8] mb-1.5">Timezone</label>
            <select
              id="ws-tz"
              className={inputCls}
              value={draft.timezone}
              onChange={(e) => updateDraft((p) => ({ ...p, timezone: e.target.value }))}
            >
              {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ws-currency" className="block text-xs font-medium text-[#8996A8] mb-1.5">Currency</label>
            <select
              id="ws-currency"
              className={inputCls}
              value={draft.currency}
              onChange={(e) => updateDraft((p) => ({ ...p, currency: e.target.value }))}
            >
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ws-lang" className="block text-xs font-medium text-[#8996A8] mb-1.5">Default Language</label>
            <select
              id="ws-lang"
              className={inputCls}
              value={draft.language}
              onChange={(e) => updateDraft((p) => ({ ...p, language: e.target.value }))}
            >
              {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ws-datefmt" className="block text-xs font-medium text-[#8996A8] mb-1.5">Date Format</label>
            <select
              id="ws-datefmt"
              className={inputCls}
              value={draft.dateFormat}
              onChange={(e) => updateDraft((p) => ({ ...p, dateFormat: e.target.value }))}
            >
              {DATE_FORMATS.map((fmt) => <option key={fmt} value={fmt}>{fmt}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ws-timefmt" className="block text-xs font-medium text-[#8996A8] mb-1.5">Time Format</label>
            <select
              id="ws-timefmt"
              className={inputCls}
              value={draft.timeFormat}
              onChange={(e) =>
                updateDraft((p) => ({ ...p, timeFormat: e.target.value as "12h" | "24h" }))
              }
            >
              <option value="12h">12-hour (09:00 AM)</option>
              <option value="24h">24-hour (09:00)</option>
            </select>
          </div>
          <div>
            <label htmlFor="ws-weekstart" className="block text-xs font-medium text-[#8996A8] mb-1.5">Week Start Day</label>
            <select
              id="ws-weekstart"
              className={inputCls}
              value={draft.weekStartDay}
              onChange={(e) =>
                updateDraft((p) => ({
                  ...p,
                  weekStartDay: e.target.value as "monday" | "sunday" | "saturday",
                }))
              }
            >
              <option value="monday">Monday</option>
              <option value="sunday">Sunday</option>
              <option value="saturday">Saturday</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="ws-numfmt" className="block text-xs font-medium text-[#8996A8] mb-1.5">Number Format</label>
            <select
              id="ws-numfmt"
              className={inputCls}
              value={draft.numberFormat}
              onChange={(e) => updateDraft((p) => ({ ...p, numberFormat: e.target.value }))}
            >
              {NUMBER_FORMATS.map((nf) => <option key={nf} value={nf}>{nf}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* 3. Weekly Business Hours */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#F1F5F9]">
              Weekly Business Hours ({draft.timezone})
            </h3>
            <p className="text-xs text-[#8996A8]">
              Supports multiple shifts per day, 24-hour operation, and schedule copying.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const source = draft.businessHours.monday;
              updateDraft((p) => {
                const nextHours = { ...p.businessHours };
                for (const d of ["tuesday", "wednesday", "thursday", "friday"] as Weekday[]) {
                  nextHours[d] = JSON.parse(JSON.stringify(source)) as BusinessDayHours;
                }
                return { ...p, businessHours: nextHours };
              });
            }}
            className={secondaryBtnCls}
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Monday to Weekdays
          </button>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {WEEKDAYS.map((day) => {
            const dayCfg = draft.businessHours[day];
            const intervals = getIntervals(dayCfg);
            const dayErr = dayErrors[day];

            return (
              <div key={day} className="py-3 space-y-2">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="w-32 pt-1.5">
                    <span className="text-sm font-medium text-[#F1F5F9]">{DAY_LABELS[day]}</span>
                  </div>

                  <div className="flex-1 space-y-2">
                    {dayCfg.closed ? (
                      <p className="text-xs text-[#64748B] pt-1.5">Closed all day</p>
                    ) : dayCfg.is24Hours ? (
                      <p className="text-xs text-[#00D6A0] pt-1.5">Open 24 hours</p>
                    ) : (
                      intervals.map((iv, idx) => (
                        <div key={idx} className="flex flex-wrap items-center gap-2">
                          <input
                            aria-label={`${DAY_LABELS[day]} interval ${idx + 1} start`}
                            type="time"
                            value={iv.start}
                            onChange={(e) => {
                              const nextIvs = intervals.map((item, i) =>
                                i === idx ? { ...item, start: e.target.value } : item,
                              );
                              updateDraft((p) => ({
                                ...p,
                                businessHours: {
                                  ...p.businessHours,
                                  [day]: {
                                    ...p.businessHours[day],
                                    open: nextIvs[0]!.start,
                                    close: nextIvs[0]!.end,
                                    intervals: nextIvs,
                                  },
                                },
                              }));
                            }}
                            className="rounded-md border border-[#263545] bg-[#0B111A] px-2.5 py-1.5 text-xs text-[#F1F5F9] tabular-nums"
                          />
                          <span className="text-xs text-[#8996A8]">to</span>
                          <input
                            aria-label={`${DAY_LABELS[day]} interval ${idx + 1} end`}
                            type="time"
                            value={iv.end}
                            onChange={(e) => {
                              const nextIvs = intervals.map((item, i) =>
                                i === idx ? { ...item, end: e.target.value } : item,
                              );
                              updateDraft((p) => ({
                                ...p,
                                businessHours: {
                                  ...p.businessHours,
                                  [day]: {
                                    ...p.businessHours[day],
                                    open: nextIvs[0]!.start,
                                    close: nextIvs[0]!.end,
                                    intervals: nextIvs,
                                  },
                                },
                              }));
                            }}
                            className="rounded-md border border-[#263545] bg-[#0B111A] px-2.5 py-1.5 text-xs text-[#F1F5F9] tabular-nums"
                          />
                          {intervals.length > 1 ? (
                            <button
                              type="button"
                              aria-label={`Remove ${DAY_LABELS[day]} interval ${idx + 1}`}
                              onClick={() => {
                                const nextIvs = intervals.filter((_, i) => i !== idx);
                                updateDraft((p) => ({
                                  ...p,
                                  businessHours: {
                                    ...p.businessHours,
                                    [day]: {
                                      ...p.businessHours[day],
                                      open: nextIvs[0]!.start,
                                      close: nextIvs[0]!.end,
                                      intervals: nextIvs,
                                    },
                                  },
                                }));
                              }}
                              className="p-1 text-red-400 hover:bg-red-500/15 rounded"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      ))
                    )}
                    {dayErr ? <p className="text-xs text-red-400">{dayErr}</p> : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {!dayCfg.closed && !dayCfg.is24Hours ? (
                      <button
                        type="button"
                        onClick={() => {
                          const lastEnd = intervals[intervals.length - 1]?.end ?? "12:00";
                          const nextIvs = [...intervals, { start: lastEnd, end: "19:00" }];
                          updateDraft((p) => ({
                            ...p,
                            businessHours: {
                              ...p.businessHours,
                              [day]: { ...p.businessHours[day], intervals: nextIvs },
                            },
                          }));
                        }}
                        className="inline-flex items-center gap-1 text-xs text-[#00D6A0] hover:underline"
                      >
                        <Plus className="h-3 w-3" />
                        Add shift
                      </button>
                    ) : null}
                    <label className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(dayCfg.is24Hours)}
                        disabled={dayCfg.closed}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            businessHours: {
                              ...p.businessHours,
                              [day]: { ...p.businessHours[day], is24Hours: e.target.checked },
                            },
                          }))
                        }
                        className="accent-[#00D6A0]"
                      />
                      24h
                    </label>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={dayCfg.closed}
                      aria-label={`${DAY_LABELS[day]} closed`}
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          businessHours: {
                            ...p.businessHours,
                            [day]: { ...p.businessHours[day], closed: !dayCfg.closed },
                          },
                        }))
                      }
                      className={
                        dayCfg.closed
                          ? "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent bg-[#00D6A0] transition-colors"
                          : "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent bg-[#2A394A] transition-colors"
                      }
                    >
                      <span
                        className={
                          dayCfg.closed
                            ? "pointer-events-none inline-block h-5 w-5 translate-x-5 transform rounded-full bg-[#080C12] shadow transition"
                            : "pointer-events-none inline-block h-5 w-5 translate-x-0 transform rounded-full bg-[#080C12] shadow transition"
                        }
                      />
                    </button>
                    <span className="w-12 text-xs text-[#8996A8]">
                      {dayCfg.closed ? "Closed" : "Open"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Holidays & Special Hours + 5. WhatsApp CRM Integration */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CalendarOff className="h-4 w-4 text-[#00D6A0]" />
            <h3 className="text-sm font-semibold text-[#F1F5F9]">Holidays &amp; Special Hours</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              aria-label="Holiday date"
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
              className={inputCls}
            />
            <input
              aria-label="Holiday name"
              placeholder="Holiday name"
              value={holidayName}
              onChange={(e) => setHolidayName(e.target.value)}
              className={inputCls}
            />
            <button
              type="button"
              onClick={() => {
                if (!holidayDate || !holidayName.trim()) return;
                const entry: HolidayEntry = {
                  id: `${holidayDate}-${Date.now()}`,
                  date: holidayDate,
                  name: holidayName.trim(),
                  closed: holidayClosed,
                };
                updateDraft((p) => ({ ...p, holidays: [...p.holidays, entry] }));
                setHolidayDate("");
                setHolidayName("");
              }}
              className={primaryBtnCls}
            >
              <Plus className="h-4 w-4" />
              Add Holiday
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#94A3B8]">
            <input
              type="checkbox"
              checked={holidayClosed}
              onChange={(e) => setHolidayClosed(e.target.checked)}
              className="accent-[#00D6A0]"
            />
            Mark workspace closed on this date
          </label>
          <div className="divide-y divide-white/[0.06]">
            {draft.holidays.length === 0 ? (
              <p className="text-xs text-[#64748B] py-2">No holidays configured.</p>
            ) : (
              draft.holidays.map((h) => (
                <div key={h.id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <span className="font-medium text-[#F1F5F9]">{h.name}</span>
                    <span className="ml-2 text-[#8996A8] tabular-nums">{h.date}</span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${h.name}`}
                    onClick={() =>
                      updateDraft((p) => ({
                        ...p,
                        holidays: p.holidays.filter((item) => item.id !== h.id),
                      }))
                    }
                    className="p-1 text-red-400 hover:bg-red-500/15 rounded"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[#00D6A0]" />
            <h3 className="text-sm font-semibold text-[#F1F5F9]">
              WhatsApp CRM After-Hours Integration
            </h3>
          </div>
          <ToggleSwitch
            label="Automatic Out-of-Office Reply"
            description="Send an automated WhatsApp reply outside business hours & on holidays."
            checked={draft.afterHoursConfig.autoOutOfOfficeEnabled}
            onChange={(autoOutOfOfficeEnabled) =>
              updateDraft((p) => ({
                ...p,
                afterHoursConfig: { ...p.afterHoursConfig, autoOutOfOfficeEnabled },
              }))
            }
          />
          <textarea
            aria-label="Out-of-office reply message"
            rows={2}
            className={inputCls}
            value={draft.afterHoursConfig.outOfOfficeMessage}
            onChange={(e) =>
              updateDraft((p) => ({
                ...p,
                afterHoursConfig: {
                  ...p.afterHoursConfig,
                  outOfOfficeMessage: e.target.value,
                },
              }))
            }
          />
          <ToggleSwitch
            label="Automatic Welcome Message"
            description="Greet new inbound WhatsApp conversations during open hours."
            checked={draft.afterHoursConfig.welcomeMessageEnabled}
            onChange={(welcomeMessageEnabled) =>
              updateDraft((p) => ({
                ...p,
                afterHoursConfig: { ...p.afterHoursConfig, welcomeMessageEnabled },
              }))
            }
          />
          <ToggleSwitch
            label="Pause SLA Timers Outside Business Hours"
            description="Only count response SLA minutes while the workspace is open."
            checked={draft.afterHoursConfig.pauseSlaOutsideHours}
            onChange={(pauseSlaOutsideHours) =>
              updateDraft((p) => ({
                ...p,
                afterHoursConfig: { ...p.afterHoursConfig, pauseSlaOutsideHours },
              }))
            }
          />
          <ToggleSwitch
            label="Mark Agents Unavailable After Hours"
            description="Automatically pause round-robin routing when closed."
            checked={draft.afterHoursConfig.markAgentsUnavailableAfterHours}
            onChange={(markAgentsUnavailableAfterHours) =>
              updateDraft((p) => ({
                ...p,
                afterHoursConfig: {
                  ...p.afterHoursConfig,
                  markAgentsUnavailableAfterHours,
                },
              }))
            }
          />
        </div>
      </div>
    </form>
  );
}
