import {
  formatNationalDigits,
  getCountryByIso,
  parsePhoneValue,
  stripLeadingZeros,
  toE164,
  validatePhoneNumber,
} from "./phone";

describe("phone utilities", () => {
  it("strips leading zeros and non-digits", () => {
    expect(stripLeadingZeros("077 123 4567")).toBe("771234567");
    expect(stripLeadingZeros("00771234567")).toBe("771234567");
  });

  it("parses E.164 values into the matching country and national digits", () => {
    const lk = parsePhoneValue("+94771234567");
    expect(lk.country.iso).toBe("LK");
    expect(lk.nationalDigits).toBe("771234567");

    const uk = parsePhoneValue("+447911123456");
    expect(uk.country.iso).toBe("GB");
    expect(uk.nationalDigits).toBe("7911123456");

    const local = parsePhoneValue("0771234567", "LK");
    expect(local.country.iso).toBe("LK");
    expect(local.nationalDigits).toBe("771234567");
  });

  it("formats national digits as you type", () => {
    const lk = getCountryByIso("LK");
    expect(formatNationalDigits("771234567", lk)).toBe("77 123 4567");
    expect(formatNationalDigits("0771234", lk)).toBe("77 123 4");

    const us = getCountryByIso("US");
    expect(formatNationalDigits("4155550132", us)).toBe("415 555 0132");
  });

  it("builds E.164 output and validates country length & ITU-T limits", () => {
    const lk = getCountryByIso("LK");
    expect(toE164(lk, "0771234567")).toBe("+94771234567");
    expect(toE164(lk, "")).toBe("");

    expect(validatePhoneNumber(lk, "771234567")).toEqual({
      valid: true,
      e164: "+94771234567",
      error: null,
    });

    const short = validatePhoneNumber(lk, "77123");
    expect(short.valid).toBe(false);
    expect(short.error).toMatch(/at least 9 digits/i);

    const tooLong = validatePhoneNumber(lk, "77123456789012");
    expect(tooLong.valid).toBe(false);
    expect(tooLong.error).toMatch(/exceed 15 digits/i);
  });
});
