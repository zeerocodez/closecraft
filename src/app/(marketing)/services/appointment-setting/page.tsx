import type { Metadata } from 'next';
import AppointmentSettingClient from './AppointmentSettingClient';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.closecrafthq.com/services/appointment-setting',
  },
  title: 'Remote Appointment Setting Service',
  description: 'Convert raw enquiries into confirmed calendar bookings. Dedicated, DSS-trained remote SDRs qualify inbound leads and schedule meetings for your closers.',
  openGraph: {
    title: 'Remote Appointment Setting Service',
    description: 'Trained remote appointment setters qualifying your inbound enquiries and booking confirmed meetings directly into your sales diary.',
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
    title: 'Remote Appointment Setting Service',
    description: 'Vetted remote SDRs qualifying leads and filling your sales calendar.',
    images: ['/images/closecraft-og.png'],
    creator: '@closecrafthq',
  },
};

export default function AppointmentSettingPage() {
  return <AppointmentSettingClient />;
}
