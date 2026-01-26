'use client';

import SignupForm from '@/components/auth/signup-form';
import { BookOpen } from 'lucide-react';
import Link from 'next/link';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import PageLoader from '@/components/page-loader';

export default function SignupPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!isUserLoading && user) {
      router.push('/');
    }
  }, [isUserLoading, user, router]);

  if (isUserLoading || user) {
    return <PageLoader />;
  }
  
  return (
     <div className="min-h-screen w-full lg:grid lg:grid-cols-2">
       <div className="flex items-center justify-center p-4 py-12">
        <div className="mx-auto grid w-[350px] gap-6">
          <div className="grid gap-2 text-center">
            <h1 className="text-3xl font-bold">Créer un compte</h1>
            <p className="text-balance text-muted-foreground">
              Rejoignez la plus grande bibliothèque d'épreuves en ligne.
            </p>
          </div>
          <SignupForm />
          <div className="mt-4 text-center text-sm">
            Vous avez déjà un compte?{' '}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Connectez-vous
            </Link>
          </div>
        </div>
      </div>
      <div className="relative hidden flex-col bg-muted p-10 text-white dark:border-l lg:flex">
         <div className="absolute inset-0 bg-gradient-to-tr from-primary to-orange-500/80" />
        <div className="relative z-20 flex items-center text-lg font-medium">
          <Link href="/" className="flex items-center gap-3">
            <BookOpen className="h-8 w-8" />
            <span className="font-headline text-2xl font-bold">OnBuch Library</span>
          </Link>
        </div>
        <div className="relative z-20 mt-auto">
          <blockquote className="space-y-2">
            <p className="text-lg">
              &ldquo;La bibliothèque numérique qui centralise tous vos sujets d'examens. Accédez à des milliers de documents en un clin d'œil.&rdquo;
            </p>
            <footer className="text-sm">La Communauté OnBuch</footer>
          </blockquote>
        </div>
      </div>
    </div>
  );
}
