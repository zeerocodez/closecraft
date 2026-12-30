/** Discovery form: closer/setter/calendar capacity (30 Dec 2026).
 * Booked calls only become deals if a named person closes them, so
 * intake asks who closes, setter status and calendar capacity, and
 * the owner-closes acknowledgement is required in the form. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

describe('discovery closing capacity', () => {
  const wrapper = read('src/app/(marketing)/LandingClientWrapper.tsx');
  const route = read('src/app/api/leads/route.ts');

  it('form asks who closes, setter status and calendar capacity, all required', () => {
    for (const field of ['whoCloses', 'setterStatus', 'calendarCapacityPerWeek']) {
      assert.match(wrapper, new RegExp(`name="${field}" required`), field);
    }
    assert.match(wrapper, /Who closes the sale on booked calls today/);
    assert.match(wrapper, /Nobody yet — we need a closer/);
    assert.match(wrapper, /Booked calls you can take per week/);
  });

  it('owner-closes acknowledgement is required and honest about supply', () => {
    assert.match(wrapper, /name="closingAcknowledgement" value="confirmed" required/);
    assert.match(wrapper, /guarantees qualified <strong>booked calls<\/strong>/);
    assert.match(wrapper, /we do not currently supply\s+setters or closers/);
    assert.match(wrapper, /guarantee clock does not\s+start until closing capacity is agreed/);
  });

  it('API accepts, records and flags a closing gap', () => {
    for (const field of ['whoCloses', 'setterStatus', 'calendarCapacityPerWeek', 'closingAcknowledgement']) {
      assert.ok(route.includes(field), field);
    }
    assert.match(route, /Closing capacity — who closes/);
    assert.match(route, /CLOSING GAP: no closer yet/);
  });
});
