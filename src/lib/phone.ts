/** Supabase stores phones without the leading "+". */
export const formatPhone = (phone: string | null | undefined) =>
  phone ? (phone.startsWith("+") ? phone : `+${phone}`) : "";

/**
 * Cleans up a typed international number ("00212 6 12-34-56-78") to E.164.
 * Returns null when it is not one, e.g. when the country code is missing.
 */
export const parseInternationalPhone = (input: string): string | null => {
  const phone = input.replace(/[\s().-]/g, "").replace(/^00/, "+");
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
};
