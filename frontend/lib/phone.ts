export interface CountryOption {
  iso: string;
  name: string;
  dialCode: string; // digits only, e.g. "94"
  flag: string;
  example: string;
  /** Expected national digit length(s) without leading 0; omitted = E.164 general range */
  minNationalLength?: number;
  maxNationalLength?: number;
  /** Grouping pattern for national digits, e.g. [2, 3, 4] -> "77 123 4567" */
  groups?: number[];
}

export const DEFAULT_COUNTRY_ISO = "LK";

export const COUNTRIES: CountryOption[] = [
  {
    iso: "LK",
    name: "Sri Lanka",
    dialCode: "94",
    flag: "🇱🇰",
    example: "77 123 4567",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [2, 3, 4],
  },
  {
    iso: "IN",
    name: "India",
    dialCode: "91",
    flag: "🇮🇳",
    example: "98765 43210",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [5, 5],
  },
  {
    iso: "US",
    name: "United States",
    dialCode: "1",
    flag: "🇺🇸",
    example: "415 555 0132",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [3, 3, 4],
  },
  {
    iso: "CA",
    name: "Canada",
    dialCode: "1",
    flag: "🇨🇦",
    example: "416 555 0198",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [3, 3, 4],
  },
  {
    iso: "GB",
    name: "United Kingdom",
    dialCode: "44",
    flag: "🇬🇧",
    example: "7911 123456",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [4, 6],
  },
  {
    iso: "AE",
    name: "United Arab Emirates",
    dialCode: "971",
    flag: "🇦🇪",
    example: "50 123 4567",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [2, 3, 4],
  },
  {
    iso: "SA",
    name: "Saudi Arabia",
    dialCode: "966",
    flag: "🇸🇦",
    example: "50 123 4567",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [2, 3, 4],
  },
  {
    iso: "QA",
    name: "Qatar",
    dialCode: "974",
    flag: "🇶🇦",
    example: "3312 3456",
    minNationalLength: 8,
    maxNationalLength: 8,
    groups: [4, 4],
  },
  {
    iso: "SG",
    name: "Singapore",
    dialCode: "65",
    flag: "🇸🇬",
    example: "8123 4567",
    minNationalLength: 8,
    maxNationalLength: 8,
    groups: [4, 4],
  },
  {
    iso: "MY",
    name: "Malaysia",
    dialCode: "60",
    flag: "🇲🇾",
    example: "12 345 6789",
    minNationalLength: 9,
    maxNationalLength: 10,
    groups: [2, 3, 5],
  },
  {
    iso: "AU",
    name: "Australia",
    dialCode: "61",
    flag: "🇦🇺",
    example: "412 345 678",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [3, 3, 3],
  },
  {
    iso: "NZ",
    name: "New Zealand",
    dialCode: "64",
    flag: "🇳🇿",
    example: "21 123 4567",
    minNationalLength: 8,
    maxNationalLength: 10,
    groups: [2, 3, 4],
  },
  {
    iso: "MV",
    name: "Maldives",
    dialCode: "960",
    flag: "🇲🇻",
    example: "777 1234",
    minNationalLength: 7,
    maxNationalLength: 7,
    groups: [3, 4],
  },
  {
    iso: "PK",
    name: "Pakistan",
    dialCode: "92",
    flag: "🇵🇰",
    example: "300 1234567",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [3, 7],
  },
  {
    iso: "BD",
    name: "Bangladesh",
    dialCode: "880",
    flag: "🇧🇩",
    example: "1712 345678",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [4, 6],
  },
  {
    iso: "NP",
    name: "Nepal",
    dialCode: "977",
    flag: "🇳🇵",
    example: "984 1234567",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [3, 7],
  },
  {
    iso: "DE",
    name: "Germany",
    dialCode: "49",
    flag: "🇩🇪",
    example: "151 23456789",
    minNationalLength: 10,
    maxNationalLength: 11,
    groups: [3, 4, 4],
  },
  {
    iso: "FR",
    name: "France",
    dialCode: "33",
    flag: "🇫🇷",
    example: "6 12 34 56 78",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [1, 2, 2, 2, 2],
  },
  {
    iso: "NL",
    name: "Netherlands",
    dialCode: "31",
    flag: "🇳🇱",
    example: "6 12345678",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [1, 4, 4],
  },
  {
    iso: "ES",
    name: "Spain",
    dialCode: "34",
    flag: "🇪🇸",
    example: "612 34 56 78",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [3, 2, 2, 2],
  },
  {
    iso: "IT",
    name: "Italy",
    dialCode: "39",
    flag: "🇮🇹",
    example: "312 345 6789",
    minNationalLength: 9,
    maxNationalLength: 10,
    groups: [3, 3, 4],
  },
  {
    iso: "CH",
    name: "Switzerland",
    dialCode: "41",
    flag: "🇨🇭",
    example: "79 123 45 67",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [2, 3, 2, 2],
  },
  {
    iso: "IE",
    name: "Ireland",
    dialCode: "353",
    flag: "🇮🇪",
    example: "87 123 4567",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [2, 3, 4],
  },
  {
    iso: "SE",
    name: "Sweden",
    dialCode: "46",
    flag: "🇸🇪",
    example: "70 123 45 67",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [2, 3, 2, 2],
  },
  {
    iso: "NO",
    name: "Norway",
    dialCode: "47",
    flag: "🇳🇴",
    example: "412 34 567",
    minNationalLength: 8,
    maxNationalLength: 8,
    groups: [3, 2, 3],
  },
  {
    iso: "DK",
    name: "Denmark",
    dialCode: "45",
    flag: "🇩🇰",
    example: "20 12 34 56",
    minNationalLength: 8,
    maxNationalLength: 8,
    groups: [2, 2, 2, 2],
  },
  {
    iso: "JP",
    name: "Japan",
    dialCode: "81",
    flag: "🇯🇵",
    example: "90 1234 5678",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [2, 4, 4],
  },
  {
    iso: "KR",
    name: "South Korea",
    dialCode: "82",
    flag: "🇰🇷",
    example: "10 1234 5678",
    minNationalLength: 9,
    maxNationalLength: 10,
    groups: [2, 4, 4],
  },
  {
    iso: "CN",
    name: "China",
    dialCode: "86",
    flag: "🇨🇳",
    example: "138 0013 8000",
    minNationalLength: 11,
    maxNationalLength: 11,
    groups: [3, 4, 4],
  },
  {
    iso: "HK",
    name: "Hong Kong",
    dialCode: "852",
    flag: "🇭🇰",
    example: "5123 4567",
    minNationalLength: 8,
    maxNationalLength: 8,
    groups: [4, 4],
  },
  {
    iso: "ID",
    name: "Indonesia",
    dialCode: "62",
    flag: "🇮🇩",
    example: "812 3456 7890",
    minNationalLength: 9,
    maxNationalLength: 12,
    groups: [3, 4, 5],
  },
  {
    iso: "TH",
    name: "Thailand",
    dialCode: "66",
    flag: "🇹🇭",
    example: "81 234 5678",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [2, 3, 4],
  },
  {
    iso: "PH",
    name: "Philippines",
    dialCode: "63",
    flag: "🇵🇭",
    example: "917 123 4567",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [3, 3, 4],
  },
  {
    iso: "VN",
    name: "Vietnam",
    dialCode: "84",
    flag: "🇻🇳",
    example: "91 234 56 78",
    minNationalLength: 9,
    maxNationalLength: 10,
    groups: [2, 3, 2, 3],
  },
  {
    iso: "KW",
    name: "Kuwait",
    dialCode: "965",
    flag: "🇰🇼",
    example: "5001 2345",
    minNationalLength: 8,
    maxNationalLength: 8,
    groups: [4, 4],
  },
  {
    iso: "BH",
    name: "Bahrain",
    dialCode: "973",
    flag: "🇧🇭",
    example: "3600 1234",
    minNationalLength: 8,
    maxNationalLength: 8,
    groups: [4, 4],
  },
  {
    iso: "OM",
    name: "Oman",
    dialCode: "968",
    flag: "🇴🇲",
    example: "9212 3456",
    minNationalLength: 8,
    maxNationalLength: 8,
    groups: [4, 4],
  },
  {
    iso: "ZA",
    name: "South Africa",
    dialCode: "27",
    flag: "🇿🇦",
    example: "82 123 4567",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [2, 3, 4],
  },
  {
    iso: "NG",
    name: "Nigeria",
    dialCode: "234",
    flag: "🇳🇬",
    example: "802 123 4567",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [3, 3, 4],
  },
  {
    iso: "KE",
    name: "Kenya",
    dialCode: "254",
    flag: "🇰🇪",
    example: "712 345678",
    minNationalLength: 9,
    maxNationalLength: 9,
    groups: [3, 6],
  },
  {
    iso: "BR",
    name: "Brazil",
    dialCode: "55",
    flag: "🇧🇷",
    example: "11 91234 5678",
    minNationalLength: 10,
    maxNationalLength: 11,
    groups: [2, 5, 4],
  },
  {
    iso: "MX",
    name: "Mexico",
    dialCode: "52",
    flag: "🇲🇽",
    example: "55 1234 5678",
    minNationalLength: 10,
    maxNationalLength: 10,
    groups: [2, 4, 4],
  },
];

// Longest dial code first for unambiguous prefix matching
const COUNTRIES_BY_DIAL_LENGTH = [...COUNTRIES].sort(
  (a, b) => b.dialCode.length - a.dialCode.length,
);

export function getCountryByIso(iso: string): CountryOption {
  return (
    COUNTRIES.find((c) => c.iso.toUpperCase() === iso.toUpperCase()) ??
    COUNTRIES[0]!
  );
}

/**
 * Strips non-digits and any leading zeros when combining with a country dial code.
 */
export function stripLeadingZeros(digits: string): string {
  return digits.replace(/\D/g, "").replace(/^0+/, "");
}

/**
 * Parses an incoming E.164 or raw phone string into { country, nationalDigits }.
 * Supports "+94771234567", "94771234567" (when prefixed with "+"), or "0771234567".
 */
export function parsePhoneValue(
  rawValue: string,
  fallbackCountryIso: string = DEFAULT_COUNTRY_ISO,
): { country: CountryOption; nationalDigits: string } {
  const trimmed = rawValue.trim();
  const fallback = getCountryByIso(fallbackCountryIso);
  if (!trimmed) {
    return { country: fallback, nationalDigits: "" };
  }

  const digits = trimmed.replace(/\D/g, "");
  if (!digits) {
    return { country: fallback, nationalDigits: "" };
  }

  if (trimmed.startsWith("+")) {
    const matched = COUNTRIES_BY_DIAL_LENGTH.find((c) =>
      digits.startsWith(c.dialCode),
    );
    if (matched) {
      return {
        country: matched,
        nationalDigits: stripLeadingZeros(digits.slice(matched.dialCode.length)),
      };
    }
  }

  return {
    country: fallback,
    nationalDigits: stripLeadingZeros(digits),
  };
}

/**
 * Formats national digits as you type using the country's grouping pattern.
 */
export function formatNationalDigits(
  nationalDigits: string,
  country: CountryOption,
): string {
  const clean = stripLeadingZeros(nationalDigits);
  if (!clean) return "";

  const groups = country.groups ?? [3, 3, 4];
  const parts: string[] = [];
  let cursor = 0;

  for (const size of groups) {
    if (cursor >= clean.length) break;
    parts.push(clean.slice(cursor, cursor + size));
    cursor += size;
  }

  if (cursor < clean.length) {
    parts.push(clean.slice(cursor));
  }

  return parts.join(" ");
}

/**
 * Builds the E.164 string (e.g. "+94771234567") from a country and national digits.
 * Returns "" if there are no national digits.
 */
export function toE164(country: CountryOption, nationalDigits: string): string {
  const clean = stripLeadingZeros(nationalDigits);
  if (!clean) return "";
  return `+${country.dialCode}${clean}`;
}

export interface PhoneValidationResult {
  valid: boolean;
  e164: string;
  error: string | null;
}

/**
 * Validates a phone number against E.164 (7–15 total digits) and country-specific national length rules.
 */
export function validatePhoneNumber(
  country: CountryOption,
  nationalDigits: string,
  options?: { required?: boolean },
): PhoneValidationResult {
  const clean = stripLeadingZeros(nationalDigits);

  if (!clean) {
    if (options?.required) {
      return {
        valid: false,
        e164: "",
        error: "Phone number is required.",
      };
    }
    return { valid: true, e164: "", error: null };
  }

  const totalDigits = country.dialCode.length + clean.length;
  if (totalDigits > 15) {
    return {
      valid: false,
      e164: `+${country.dialCode}${clean}`,
      error: "Phone number cannot exceed 15 digits in E.164 format.",
    };
  }

  if (
    country.minNationalLength !== undefined &&
    clean.length < country.minNationalLength
  ) {
    return {
      valid: false,
      e164: `+${country.dialCode}${clean}`,
      error: `Enter at least ${country.minNationalLength} digits for ${country.name} (+${country.dialCode}).`,
    };
  }

  if (
    country.maxNationalLength !== undefined &&
    clean.length > country.maxNationalLength
  ) {
    return {
      valid: false,
      e164: `+${country.dialCode}${clean}`,
      error: `Enter at most ${country.maxNationalLength} digits for ${country.name} (+${country.dialCode}).`,
    };
  }

  if (totalDigits < 7) {
    return {
      valid: false,
      e164: `+${country.dialCode}${clean}`,
      error: "Enter a valid phone number (minimum 7 digits with country code).",
    };
  }

  return {
    valid: true,
    e164: `+${country.dialCode}${clean}`,
    error: null,
  };
}
