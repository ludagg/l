'use client';

import SignupForm from '@/components/auth/signup-form';
import { BookOpen, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function SignupPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!isUserLoading && user) {
      router.push('/');
    }
  }, [isUserLoading, user, router]);

  if (isUserLoading || user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-zinc-900">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }
  
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-50 p-4 dark:bg-zinc-900">
      <div className="w-full max-w-md rounded-xl border bg-background p-8 shadow-lg">
        <div className="mb-8 flex flex-col items-center text-center">
           <Link href="/" className="mb-4 flex items-center gap-3">
            <BookOpen className="h-10 w-10 text-primary" />
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Créez votre compte OnBuch</h1>
          <p className="text-muted-foreground">
            Rejoignez notre communauté de préparation.
          </p>
        </div>
        <SignupForm />
        <p className="mt-8 text-center text-sm text-muted-foreground">
            Vous avez déjà un compte ?{' '}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Connectez-vous
            </Link>
          </p>
      </div>
    </div>
  );
}
