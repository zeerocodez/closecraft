/** Global pricing (30 Dec 2026): Nigeria naira + international USD.
 * Same pathway/guarantee; purchasing-power pricing by market.
 * USD collected by invoice to Grey Business USD account (manual
 * verification until automated USD checkout is test-proven).
 * Client always pays Meta directly in their own currency. */
export const GLOBAL_PRICING = {
  teardown: { NGN: 0, USD: 0 },
  audit: { NGN: 50000, USD: 149 },
  sprint: { NGN: 120000, USD: 499 },
  continuationMonthly: { NGN: 150000, USD: 599 },
  adsOnlySetup: { NGN: 50000, USD: 149 },
  adsOnlyMonthly: { NGN: 100000, USD: 399 },
  adsTest: { NGN: 60000, USD: 249 },
  adsTestSpendFloor: { NGN: 75000, USD: 250 },
  adSpendFloor30d: { NGN: 150000, USD: 500 },
  ticketFloor: { NGN: 100000, USD: 500 },
  cpqbCap: { NGN: 7500, USD: 25 },
  saasStarterMonthly: { NGN: 15000, USD: 29 },
  saasGrowthMonthly: { NGN: 35000, USD: 59 },
  saasScaleMonthly: { NGN: 75000, USD: 119 },
} as const;
export type PricingCurrency = 'NGN' | 'USD';
export const USD_PAYMENT_NOTE =
  'International clients pay in USD by invoice to our Grey Business USD account; Nigerian clients pay in naira. Ad spend is always paid by you directly to Meta in your own currency — we never hold ad money.';
export const GLOBAL_TAGLINE = 'Built in Nigeria. Serving businesses worldwide.';
