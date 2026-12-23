import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: "Cat's-Eye",
  description: 'Staffing tool for Forward Deployed Engineers (demo with synthetic data)',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
