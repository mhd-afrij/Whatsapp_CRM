"use client";

import * as React from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import {
  COUNTRIES,
  DEFAULT_COUNTRY_ISO,
  formatNationalDigits,
  getCountryByIso,
  parsePhoneValue,
  stripLeadingZeros,
  toE164,
  validatePhoneNumber,
  type CountryOption,
} from "@/lib/phone";
import { cn } from "@/lib/utils";

export interface PhoneNumberInputProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  defaultCountry?: string;
  outputFormat?: "e164" | "digits";
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  error?: string;
  showValidationError?: boolean;
  onValidationChange?: (isValid: boolean, error: string | null) => void;
  size?: "default" | "compact";
  className?: string;
  "aria-label"?: string;
}

export function PhoneNumberInput({
  id,
  name,
  value,
  onChange,
  defaultCountry = DEFAULT_COUNTRY_ISO,
  outputFormat = "e164",
  required = false,
  disabled = false,
  placeholder,
  error: externalError,
  showValidationError = true,
  onValidationChange,
  size = "default",
  className,
  "aria-label": ariaLabel,
}: PhoneNumberInputProps) {
  const [selectedCountryIso, setSelectedCountryIso] = React.useState<string>(
    () => {
      const normalized =
        outputFormat === "digits" && value && !value.startsWith("+")
          ? `+${value}`
          : value;
      return parsePhoneValue(normalized, defaultCountry).country.iso;
    },
  );
  const [touched, setTouched] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const telInputRef = React.useRef<HTMLInputElement>(null);

  const normalizedIncoming = React.useMemo(() => {
    if (outputFormat === "digits" && value && !value.startsWith("+")) {
      return `+${value}`;
    }
    return value;
  }, [value, outputFormat]);

  const parsed = React.useMemo(
    () => parsePhoneValue(normalizedIncoming, selectedCountryIso),
    [normalizedIncoming, selectedCountryIso],
  );

  const country = normalizedIncoming.trim().startsWith("+")
    ? parsed.country
    : getCountryByIso(selectedCountryIso);
  const nationalDigits = parsed.nationalDigits;

  const validation = React.useMemo(
    () => validatePhoneNumber(country, nationalDigits, { required }),
    [country, nationalDigits, required],
  );

  React.useEffect(() => {
    onValidationChange?.(validation.valid, validation.error);
  }, [validation.valid, validation.error, onValidationChange]);

  const emitChange = React.useCallback(
    (nextCountry: CountryOption, nextDigits: string) => {
      const e164 = toE164(nextCountry, nextDigits);
      const emitted =
        outputFormat === "digits" ? e164.replace(/^\+/, "") : e164;
      onChange(emitted);
    },
    [onChange, outputFormat],
  );

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const trimmed = raw.trim();

    // Support pasting a full international number like "+94771234567" or "+44 7911 123456"
    if (trimmed.startsWith("+")) {
      const pasted = parsePhoneValue(trimmed, country.iso);
      setSelectedCountryIso(pasted.country.iso);
      emitChange(pasted.country, pasted.nationalDigits);
      return;
    }

    const clean = stripLeadingZeros(raw).slice(
      0,
      Math.max(1, 15 - country.dialCode.length),
    );
    emitChange(country, clean);
  };

  const handleSelectCountry = (next: CountryOption) => {
    const maxLen = Math.max(1, 15 - next.dialCode.length);
    const clampedDigits = nationalDigits.slice(0, maxLen);
    setSelectedCountryIso(next.iso);
    emitChange(next, clampedDigits);
    setOpen(false);
    setSearch("");
    setActiveIndex(0);
    requestAnimationFrame(() => telInputRef.current?.focus());
  };

  const filteredCountries = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COUNTRIES;
    const qDigits = q.replace(/^\+/, "");
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        c.dialCode.includes(qDigits),
    );
  }, [search]);

  React.useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => searchInputRef.current?.focus());

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setSearch("");
        setActiveIndex(0);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const handleDropdownKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      setSearch("");
      setActiveIndex(0);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredCountries.length === 0
          ? 0
          : (prev + 1) % filteredCountries.length,
      );
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredCountries.length === 0
          ? 0
          : (prev - 1 + filteredCountries.length) % filteredCountries.length,
      );
      return;
    }
    if (e.key === "Enter" && filteredCountries[activeIndex]) {
      e.preventDefault();
      handleSelectCountry(filteredCountries[activeIndex]);
    }
  };

  const formattedDisplay = formatNationalDigits(nationalDigits, country);
  const inlineError =
    externalError ||
    (showValidationError && touched && !validation.valid
      ? validation.error
      : null);
  const isCompact = size === "compact";

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <div
        className={cn(
          "flex w-full items-stretch rounded-xl border bg-[#0A0F14] transition-colors",
          isCompact ? "h-8 rounded-[10px]" : "min-h-[42px]",
          disabled && "cursor-not-allowed opacity-60",
          inlineError
            ? "border-red-500/70 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-500/20"
            : "border-white/[0.1] focus-within:border-[#1FD19A]/70 focus-within:ring-2 focus-within:ring-[#1FD19A]/25",
        )}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`Country code: ${country.name} +${country.dialCode}`}
          className={cn(
            "flex shrink-0 items-center gap-1.5 border-r border-white/[0.08] bg-white/[0.02] text-[#EAF0F6] transition-colors hover:bg-white/[0.05] focus:outline-none focus-visible:bg-white/[0.06]",
            isCompact
              ? "rounded-l-[10px] px-2 text-xs"
              : "rounded-l-xl px-3 text-[13px]",
          )}
        >
          <span aria-hidden="true" className="text-sm leading-none">
            {country.flag}
          </span>
          <span className="font-medium tabular-nums text-[#CBD5E1]">
            +{country.dialCode}
          </span>
          <ChevronDown
            className={cn(
              "text-[#93A1B0] transition-transform",
              isCompact ? "h-3 w-3" : "h-3.5 w-3.5",
              open && "rotate-180",
            )}
          />
        </button>

        <input
          ref={telInputRef}
          id={id}
          name={name}
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          disabled={disabled}
          required={required}
          value={formattedDisplay}
          onChange={handleNumberChange}
          onBlur={() => setTouched(true)}
          placeholder={placeholder ?? country.example}
          aria-label={ariaLabel ?? "Phone number"}
          aria-invalid={Boolean(inlineError)}
          className={cn(
            "min-w-0 flex-1 bg-transparent text-[#EAF0F6] placeholder:text-[#64748B] focus:outline-none tabular-nums",
            isCompact ? "px-2.5 text-xs" : "px-3 py-2 text-[13px]",
          )}
        />
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Select country dial code"
          onKeyDown={handleDropdownKeyDown}
          className="absolute left-0 z-50 mt-1.5 w-[min(320px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#222D38] bg-[#111820] shadow-2xl"
        >
          <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#93A1B0]" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setActiveIndex(0);
              }}
              placeholder="Search country or +code..."
              aria-label="Search country or dial code"
              className="w-full bg-transparent text-xs text-[#EAF0F6] placeholder:text-[#64748B] focus:outline-none"
            />
          </div>

          <ul
            role="listbox"
            aria-label="Countries"
            className="max-h-56 overflow-y-auto py-1"
          >
            {filteredCountries.length === 0 ? (
              <li className="px-3 py-3 text-center text-xs text-[#93A1B0]">
                No matching country found.
              </li>
            ) : (
              filteredCountries.map((option, idx) => {
                const isSelected = option.iso === country.iso;
                const isHighlighted = idx === activeIndex;
                return (
                  <li key={option.iso} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectCountry(option)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors",
                        isHighlighted
                          ? "bg-[#1FD19A]/12 text-[#EAF0F6]"
                          : "text-[#CBD5E1] hover:bg-white/[0.04]",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span aria-hidden="true" className="text-sm leading-none">
                          {option.flag}
                        </span>
                        <span className="truncate font-medium">{option.name}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 tabular-nums text-[#93A1B0]">
                        <span>+{option.dialCode}</span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 text-[#1FD19A]" />
                        )}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}

      {inlineError && (
        <p role="alert" className="mt-1 text-[11px] font-medium text-red-400">
          {inlineError}
        </p>
      )}
    </div>
  );
}
