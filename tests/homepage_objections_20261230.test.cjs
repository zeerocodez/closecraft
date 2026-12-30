const test=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs');
const landing=fs.readFileSync('src/app/(marketing)/LandingClientWrapper.tsx','utf8');
const faqs=fs.readFileSync('src/lib/data/homepage-faqs.ts','utf8');
test('homepage answers contract setup qualification objections',()=>{
 for(const text of ['Contract before payment','If we miss','Setup timeline','Qualified, defined','Unknown is not qualified','only person who sends','pro-rata for the shortfall']) assert.ok((landing+faqs).includes(text),text);
});
