export const DIGITAL_PRODUCTS = {
  kit: {
    code: 'kit',
    name: 'WhatsApp Revenue Kit',
    amount: 79,
    currency: 'USD',
    description: 'CloseCraft WhatsApp Revenue Kit (DIY, one-time)',
    includes: ['kit', 'toolkit'],
    fileName: 'CloseCraft-WhatsApp-Revenue-Kit.md',
  },
  toolkit: {
    code: 'toolkit',
    name: 'SMB Ops Toolkit',
    amount: 49,
    currency: 'USD',
    description: 'CloseCraft SMB Ops Toolkit (DIY, one-time)',
    includes: ['toolkit'],
    fileName: 'CloseCraft-SMB-Ops-Toolkit.md',
  },
} as const;

export type DigitalProductCode = keyof typeof DIGITAL_PRODUCTS;

export function resolveDigitalProduct(raw: unknown) {
  const code = String(raw || '').trim().toLowerCase();
  return code === 'kit' || code === 'toolkit' ? DIGITAL_PRODUCTS[code] : null;
}
