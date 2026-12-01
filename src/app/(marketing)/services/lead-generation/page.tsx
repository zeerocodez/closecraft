import type { Metadata } from 'next';
import LeadGenClient from './LeadGenClient';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.closecrafthq.com/services/lead-generation',
  },
  title: 'Managed Meta Lead Generation',
  description: 'Facebook and Instagram campaigns managed for you, with every enquiry connected to a follow-up workflow in CloseCraft HQ. Ad spend is paid directly to Meta.',
  openGraph: {
    title: 'Managed Meta Lead Generation',
    description: 'Targeted paid advertising campaign setup and ongoing management on Facebook and Instagram, connected directly to your Closecraft follow-up workflow.',
    url: 'https://www.closecrafthq.com/services/lead-generation',
    siteName: 'Closecraft',
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Managed Meta Lead Generation',
    description: 'Targeted paid advertising campaign management connected directly to follow-up.',
    creator: '@closecrafthq',
  },
};

export default function LeadGenerationPage() {
  return <LeadGenClient />;
}

