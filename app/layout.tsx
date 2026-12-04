import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Charity Donation Tracker',
  description: 'Decentralized charity donation tracker dApp',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}

