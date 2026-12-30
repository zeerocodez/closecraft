const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const wrapper = fs.readFileSync(path.join(root, 'src/app/(marketing)/LandingClientWrapper.tsx'), 'utf8');

test('homepage uses competitor journey structure without copying proof claims', () => {
  for (const phrase of [
    'The phone is busy',
    'Every reply starts again',
    'Nobody owns the next step',
    'Not a generic bot. Your offer, criteria, catalogue and tone.',
    'Illustrative setups below.',
    'they are not client results or sector guarantees',
    'From enquiry to proved booked call',
    'Clinic or specialist practice',
    'Education or training provider',
    'Property or professional service',
    'without diagnosing or promising an outcome',
    'without guaranteeing admission, a visa or a pass',
    'Built for you if',
    'Not for you if',
    'Free teardown',
    'Audit and sign-off',
    'Build and ads-live',
    'Scoreboard and improve',
  ]) assert.ok(wrapper.includes(phrase), phrase);
});

test('comparison is honest about DIY automation capability', () => {
  assert.ok(wrapper.includes('Automated or AI replies you supervise'));
  assert.ok(wrapper.includes('Often — if you configure and maintain it'));
  assert.ok(wrapper.includes('None — software only'));
  assert.ok(!wrapper.includes("['Books and reminds','No','No'"));
});

test('homepage keeps the governing offer and human-send boundary', () => {
  assert.ok(wrapper.includes('20 qualified booked calls in 30 days from ads-live'));
  assert.ok(wrapper.includes('₦120,000'));
  assert.ok(wrapper.includes('AI drafts, a named human sends'));
  assert.ok(wrapper.includes('You own the assets'));
});
