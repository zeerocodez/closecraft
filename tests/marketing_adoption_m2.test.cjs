// Phase M-2 (marketing adoption): the shared header/footer roll out
// across the services pages. Pins: every services client renders the
// shared components, none keeps its own <header>/<footer>, the pages
// that had no footer gain one, the wrong company name is gone from
// the bespoke footers, and each page's enquiry modal stays wired.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const adopted = {
  'src/components/growth/GrowthServiceDetailClient.tsx': 'setModalOpen(true)',
  'src/app/(marketing)/services/appointment-setting/AppointmentSettingClient.tsx': 'setShowAssessment(true)',
  'src/app/(marketing)/services/lead-management/LeadManagementClient.tsx': 'setShowAssessment(true)',
  'src/app/(marketing)/services/sales-closing/SalesClosingClient.tsx': 'setShowAssessment(true)',
  'src/app/(marketing)/services/sales-training/SalesTrainingClient.tsx': 'setShowAssessment(true)',
  'src/app/(marketing)/services/lead-generation/LeadGenClient.tsx': 'setShowAssessment(true)',
  'src/app/(marketing)/services/sales-outsourcing/SalesOutsourcingClient.tsx': 'setShowAssessment(true)',
};

test('every services client renders the shared header and footer', () => {
  for (const file of Object.keys(adopted)) {
    const text = read(file);
    assert.ok(text.includes('<MarketingHeader'), `${file} does not render MarketingHeader`);
    assert.ok(text.includes('<MarketingFooter />'), `${file} does not render MarketingFooter`);
    assert.ok(!text.includes('<header'), `${file} still has its own header`);
    assert.ok(!text.includes('<footer'), `${file} still has its own footer`);
  }
});

test("each page's enquiry modal stays wired through the header callbacks", () => {
  for (const [file, setter] of Object.entries(adopted)) {
    const text = read(file);
    assert.ok(
      text.includes(`onOpenAudit={() => ${setter}}`) || text.includes(`onServiceEnquiry={() => ${setter}}`),
      `${file} does not wire its modal into the header`
    );
  }
});

test('the wrong company name is gone from the services pages', () => {
  for (const file of Object.keys(adopted)) {
    assert.ok(!read(file).includes('CloseCraft Technologies Limited'), `${file} still names the wrong company`);
  }
});

test('pages whose header was sticky offset for the fixed shared header', () => {
  for (const file of Object.keys(adopted)) {
    if (file.includes('GrowthServiceDetailClient')) continue; // its main already had pt-32
    assert.ok(read(file).includes('pt-20'), `${file} does not offset for the fixed header`);
  }
});
