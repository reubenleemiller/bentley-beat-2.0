import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Staffroom | School communication, made simple',
  description: 'A calm, focused home for school staff communication.'
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
