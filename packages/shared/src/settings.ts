import { z } from "zod";

export const timeIntervalSchema = z
  .object({
    start: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM format"),
    end: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM format"),
  })
  .refine((v) => v.start < v.end, {
    message: "End time must be after start time",
  });

export type TimeInterval = z.infer<typeof timeIntervalSchema>;

export function hasOverlappingIntervals(intervals: TimeInterval[]): boolean {
  if (intervals.length <= 1) return false;
  const sorted = [...intervals].sort((a, b) => a.start.localeCompare(b.start));
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i]!.start < sorted[i - 1]!.end) {
      return true;
    }
  }
  return false;
}

export const businessDayHoursSchema = z
  .object({
    open: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM format"),
    close: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM format"),
    closed: z.boolean(),
    is24Hours: z.boolean().optional(),
    intervals: z.array(timeIntervalSchema).max(6).optional(),
  })
  .superRefine((day, ctx) => {
    if (day.closed || day.is24Hours) return;
    const intervals =
      day.intervals && day.intervals.length > 0
        ? day.intervals
        : [{ start: day.open, end: day.close }];
    for (const iv of intervals) {
      if (iv.start >= iv.end) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "End time must be after start time",
        });
        return;
      }
    }
    if (hasOverlappingIntervals(intervals)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Business hour intervals cannot overlap",
      });
    }
  });

export type BusinessDayHours = z.infer<typeof businessDayHoursSchema>;

export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

export const businessHoursSchema = z.object({
  monday: businessDayHoursSchema,
  tuesday: businessDayHoursSchema,
  wednesday: businessDayHoursSchema,
  thursday: businessDayHoursSchema,
  friday: businessDayHoursSchema,
  saturday: businessDayHoursSchema,
  sunday: businessDayHoursSchema,
});

export type BusinessHours = z.infer<typeof businessHoursSchema>;

export const holidayEntrySchema = z.object({
  id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  name: z.string().trim().min(1).max(100),
  closed: z.boolean(),
  intervals: z.array(timeIntervalSchema).max(4).optional(),
});

export type HolidayEntry = z.infer<typeof holidayEntrySchema>;

export const afterHoursConfigSchema = z.object({
  autoOutOfOfficeEnabled: z.boolean(),
  outOfOfficeMessage: z.string().trim().max(1000),
  welcomeMessageEnabled: z.boolean(),
  welcomeMessage: z.string().trim().max(1000),
  pauseSlaOutsideHours: z.boolean(),
  markAgentsUnavailableAfterHours: z.boolean(),
});

export type AfterHoursConfig = z.infer<typeof afterHoursConfigSchema>;

export const passwordPolicySchema = z.object({
  minLength: z.coerce.number().int().min(8).max(64),
  requireUppercase: z.boolean(),
  requireNumber: z.boolean(),
  requireSpecial: z.boolean(),
  expiryDays: z.coerce.number().int().min(0).max(365),
});

export type PasswordPolicy = z.infer<typeof passwordPolicySchema>;

export interface ApiErrorShape {
  code: string;
  message: string;
  field?: string;
}

export const customFieldTypeSchema = z.enum([
  "text",
  "number",
  "date",
  "single_select",
  "multi_select",
  "boolean",
]);

export type CustomFieldType = z.infer<typeof customFieldTypeSchema>;

export const notificationEventTypeSchema = z.enum([
  "inbound_message",
  "assignment",
  "mention",
  "overdue_followup",
  "whatsapp_connection",
]);

export type NotificationEventType = z.infer<typeof notificationEventTypeSchema>;
