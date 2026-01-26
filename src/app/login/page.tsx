'use client';

import LoginForm from '@/components/auth/login-form';
import { BookOpen } from 'lucide-react';
import Link from 'next/link';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import PageLoader from '@/components/page-loader';

export default function LoginPage() {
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
      <div className="relative hidden flex-col bg-muted p-10 text-white dark:border-r lg:flex">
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
      <div className="flex items-center justify-center p-4 py-12">
        <div className="mx-auto grid w-[350px] gap-6">
          <div className="grid gap-2 text-center">
            <h1 className="text-3xl font-bold">Connexion</h1>
            <p className="text-balance text-muted-foreground">
              Entrez vos identifiants pour accéder à votre compte
            </p>
          </div>
          <LoginForm />
          <div className="mt-4 text-center text-sm">
            Pas encore de compte?{' '}
            <Link href="/signup" className="font-medium text-primary hover:underline">
              Inscrivez-vous
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
