const {test}=require('node:test'); const assert=require('node:assert'); const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('dropdown is instant: optimistic selection, no menu animation/backdrop',()=>{
 const s=read('src/components/ui/ProductSwitcher.tsx');
 assert.match(s,/pendingKey/); assert.doesNotMatch(s,/animate-in|backdrop-blur|zoom-in/);
 assert.match(s,/Done-for-you service/); assert.match(s,/Your software/); assert.match(s,/You get both in one workspace/);
});
test('onboarding and pricing say who does what',()=>{
 assert.match(read('src/components/onboarding/ActivationFirstSteps.tsx'),/Revenue Engine — your software/);
 assert.match(read('src/components/onboarding/ActivationFirstSteps.tsx'),/Your job/);
 const p=read('src/app/(marketing)/pricing/page.tsx');
 assert.match(p,/Software plans below — Revenue Engine only/); assert.match(p,/run your own ads/);
 assert.match(read('src/components/landing/BundlePricingSection.tsx'),/CloseCraft \(our done-for-you team\) and Revenue Engine/);
});
