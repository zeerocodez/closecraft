const GREY_ENV = [
  'GREY_USD_ACCOUNT_NAME',
  'GREY_USD_ACCOUNT_NUMBER',
  'GREY_USD_ROUTING_NUMBER',
  'GREY_USD_BANK_NAME',
] as const;

/** Grey USD transfer details: server env only, returned only to an
 * authenticated buyer after an invoice exists. Never public. */
export function greyTransferDetails() {
  const missing = GREY_ENV.filter((name) => !process.env[name]?.trim());
  if (missing.length) return { configured: false as const, missing: [...missing] };
  return {
    configured: true as const,
    missing: [] as string[],
    accountName: process.env.GREY_USD_ACCOUNT_NAME!.trim(),
    accountNumber: process.env.GREY_USD_ACCOUNT_NUMBER!.trim(),
    routingNumber: process.env.GREY_USD_ROUTING_NUMBER!.trim(),
    bankName: process.env.GREY_USD_BANK_NAME!.trim(),
  };
}
