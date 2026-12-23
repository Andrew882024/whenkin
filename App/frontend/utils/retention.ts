/** Retention policy received from the API, used for expiry wording. */
export type RetentionPolicy = { readonly value: number; readonly unit: 'month' };

/**
 * Return a whole month count from 1 to 1200, or throw for an invalid duration.
 * @returns The validated duration in whole calendar months.
 */
function validateRetentionMonths(value: unknown) {
  if (!Number.isInteger(value) || typeof value !== 'number' || value < 1 || value > 1200) {
    throw new Error('Retention must be a whole number of months from 1 to 1200.');
  }
  return value;
}

/**
 * Validate the API policy and return a read-only month-based value.
 * @returns A frozen month-based policy for expiry wording.
 */
export function parseRetentionPolicy(input: unknown): Readonly<RetentionPolicy> {
  if (
    !input ||
    typeof input !== 'object' ||
    !('value' in input) ||
    !('unit' in input) ||
    input.unit !== 'month'
  ) {
    throw new Error('Invalid retention policy.');
  }
  return Object.freeze({ value: validateRetentionMonths(input.value), unit: 'month' });
}
