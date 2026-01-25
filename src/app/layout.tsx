
import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { UserCog } from 'lucide-react';

export const metadata: Metadata = {
  title: 'OnBuch Library',
  description: "Découvrez et téléchargez des centaines de sujets d'examen.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-body antialiased">
        <FirebaseClientProvider>{children}</FirebaseClientProvider>
        <Toaster />
        <div className="absolute bottom-4 right-4 z-50">
            <Button asChild variant="outline" size="icon" className="h-12 w-12 rounded-full border-2 bg-background/80 shadow-lg backdrop-blur-sm">
                <Link href="/admin" title="Administration">
                    <UserCog className="h-6 w-6" />
                </Link>
            </Button>
        </div>
      </body>
    </html>
  );
}
