import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EVORA | 전기차 에너지 운행 코파일럿',
  description: '주행 조건별 에너지 소비를 예측하고 효율적인 운행 전략을 제안하는 EV 에너지 코파일럿',
  openGraph: {
    title: 'EVORA',
    description: '전기차 에너지 운행 코파일럿',
    images: [{ url: '/og.png', width: 1536, height: 1024, alt: 'EVORA 전기차 에너지 운행 코파일럿' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EVORA',
    description: '전기차 에너지 운행 코파일럿',
    images: ['/og.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
