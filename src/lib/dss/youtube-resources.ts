/**
 * Curated YouTube resources for DSS Sprint workshops
 * (Platform Upgrade Phase 1, from ~/workspace/dss/YOUTUBE_RESOURCES.md).
 *
 * Every URL, title, channel and duration below is transcribed EXACTLY as
 * verified in the curation file (checked live 3 Dec 2026). Do not add,
 * shorten or substitute links without re-verifying them the same way.
 *
 * Presentation rules from the curation:
 * - A workshop has at most one PRIMARY video ("watch this first").
 * - SUPPLEMENT videos are depth, alternatives or worked examples.
 * - Workshops 6 and 12 have no primary by design: WS6's supplement is a
 *   long-form expert interview; WS12 is a performed assessment, so it
 *   cross-links the WS7 roleplay as a labelled demonstration model.
 * - Videos are an optional first-class entry path for learners who
 *   prefer video; the assessed practice remains the core of DSS.
 */

export type YoutubeResource = {
  title: string;
  channel: string;
  duration: string;
  label: 'PRIMARY' | 'SUPPLEMENT';
  url: string;
  /** Optional framing shown under the entry (e.g. the WS12 model note). */
  note?: string;
};

export const YOUTUBE_RESOURCES_BY_WORKSHOP: Record<number, YoutubeResource[]> = {
  1: [
    {
      title: '$100M Offers by Alex Hormozi — Make the Offer So Good People Feel Stupid Saying No | Shelf Help',
      channel: 'Shelf Help',
      duration: '≈7 min',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=yYY1Ia3NgMc',
    },
  ],
  2: [
    {
      title: 'How To Create a Buyer Persona (FREE Template)',
      channel: 'HubSpot Marketing',
      duration: '5:52',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=v6EWN4EjHM0',
    },
  ],
  3: [
    {
      title: 'I Book 1 In 3 Cold Calls With This Opener',
      channel: "30 Minutes to President's Club",
      duration: '11 min',
      label: 'PRIMARY',
      url: 'https://www.youtube.com/watch?v=-uYEPkZ3ytw',
    },
  ],
  4: [
    {
      title: 'What Is BANT in Sales? How to Ask Without Interrogating',
      channel: 'Sell Sip',
      duration: '≈5 min',
      label: 'PRIMARY',
      url: 'https://www.youtube.com/watch?v=7W-xaZd0cQk',
    },
    {
      title: 'How Many Times Should You Follow Up With a Sales Prospect',
      channel: 'Matt Easton (Easton University)',
      duration: '≈2.5 min',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=AJjL9Ey_sSY',
    },
  ],
  5: [
    {
      title: 'Become a Sales Master with 4 Easy Questions | SPIN SELLING Explained',
      channel: 'The Mindmaster',
      duration: '≈10 min',
      label: 'PRIMARY',
      url: 'https://www.youtube.com/watch?v=KL0c-9ZJKEY',
    },
    {
      title: 'Sales Methodologies | SPIN Selling',
      channel: 'Pipedrive',
      duration: '≈5 min',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=02J2YaVMy3U',
    },
    {
      title: "You're Being Lied To. Here's What to Do",
      channel: 'Chris Voss & The Black Swan Group',
      duration: '≈5 min',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=AIJ3or-vA4o',
    },
  ],
  6: [
    {
      title: 'SPIN Selling by Neil Rackham | Sales Interview | Aaron Evans Sales Training',
      channel: 'Flow State Sales',
      duration: '≈28 min',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=veA8pG3X6A4',
    },
  ],
  7: [
    {
      title: 'Cold Call Objection Roleplay: 20 Objection Responses in 30 Minutes',
      channel: "30 Minutes to President's Club",
      duration: '≈33 min',
      label: 'PRIMARY',
      url: 'https://www.youtube.com/watch?v=IPVl3hxNRBg',
    },
    {
      title: 'The 7 People Who SECRETLY Kill Your Deal | B2B Sales',
      channel: 'Mr.B2Beast',
      duration: '≈9 min',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=jB2pa7Ep_5s',
    },
  ],
  8: [
    {
      title: 'Never Split the Difference | Chris Voss | Talks at Google',
      channel: 'Talks at Google',
      duration: '50:43',
      label: 'PRIMARY',
      url: 'https://www.youtube.com/watch?v=guZa7mQV1l0',
    },
    {
      title: 'Why Prospects Ghost After You Send Pricing | Ask Jeb Blount',
      channel: 'Sales Gravy',
      duration: '≈8 min',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=31_FGEEyUsw',
    },
  ],
  9: [
    {
      title: 'Measure What Matters: The 5 Metrics Driving Your Sales Quota | Money Monday',
      channel: 'Sales Gravy',
      duration: '≈9 min',
      label: 'PRIMARY',
      url: 'https://www.youtube.com/watch?v=_9FvPvcTA5s',
    },
  ],
  10: [
    {
      title: 'Client Onboarding: From Accepted Proposal to a Clear Project Plan',
      channel: 'Plain Work Lab',
      duration: '≈10 min',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=DijGeSASfnQ',
    },
  ],
  11: [
    {
      title: 'Interview Like You Sell: Why Great Reps Fail Their Own Job Interviews',
      channel: 'Donald Kelly (The Sales Evangelist)',
      duration: '≈25 min',
      label: 'PRIMARY',
      url: 'https://www.youtube.com/watch?v=BdcvYdlPnnM',
    },
  ],
  12: [
    {
      title: 'Cold Call Objection Roleplay: 20 Objection Responses in 30 Minutes',
      channel: "30 Minutes to President's Club",
      duration: '≈33 min',
      label: 'SUPPLEMENT',
      url: 'https://www.youtube.com/watch?v=IPVl3hxNRBg',
      note: 'Demonstration model: watch two sellers handle live objections. The capstone itself is a performed assessment — no video substitutes for it.',
    },
  ],
};

/** Videos curated for a workshop number (1–12); empty array when none. */
export function getWorkshopVideos(workshopNumber: number): YoutubeResource[] {
  return YOUTUBE_RESOURCES_BY_WORKSHOP[workshopNumber] ?? [];
}
