const test=require('node:test'); const assert=require('node:assert'); const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('global USD pricing published with Grey invoicing, naira preserved',()=>{
  const lib=read('src/lib/pricing-global.ts');
  assert.match(lib,/sprint: \{ NGN: 150000, USD: 599 \}/);
  assert.ok(!/audit:/.test(lib), 'paid Audit removed 30 Dec 2026');
  assert.match(lib,/Grey Business USD account/);
  const home=read('src/app/(marketing)/LandingClientWrapper.tsx');
  assert.match(home,/₦150,000 \/ \$599/);
  assert.match(home,/Built in Nigeria, working with WhatsApp-first businesses in Nigeria and internationally/);
  const faq=read('src/lib/data/homepage-faqs.ts');
  assert.match(faq,/\$599 international/);
  assert.match(faq,/Grey Business/);
});
test('audit verdict currency-aware USD floors',()=>{
  const a=read('src/lib/audits/leadLeakAudit.ts');
  assert.match(a,/TICKET_FLOOR_USD = 750/);
  assert.match(a,/currency\?: AuditCurrency/);
  assert.match(a,/USD by invoice via Grey Business/);
});
