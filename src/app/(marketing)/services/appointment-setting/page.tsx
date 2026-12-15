import type { Metadata } from 'next';
import AppointmentSettingClient from './AppointmentSettingClient';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.closecrafthq.com/services/appointment-setting',
  },
  title: 'Appointment Setting for Your In-House Setters',
  description: 'Convert raw enquiries into confirmed calendar bookings by training your in-house setters (DSS Team Sprint) and installing Follow-Up Setup from ₦150,000. We do not currently supply setters.',
  openGraph: {
    title: 'Appointment Setting for Your In-House Setters',
    description: 'Train your in-house appointment setters and wire qualification, routing and calendar booking into your sales diary.',
    url: 'https://www.closecrafthq.com/services/appointment-setting',
    siteName: 'Closecraft',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/images/closecraft-og.png',
        width: 1200,
        height: 630,
        alt: 'CloseCraft Appointment Setting',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Appointment Setting for Your In-House Setters',
    description: 'Train your in-house setters and install the follow-up system that fills your sales calendar.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
  },
};

export default function AppointmentSettingPage() {
  return <AppointmentSettingClient />;
}
