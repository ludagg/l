import LoginForm from '@/components/auth/login-form';
import { BookOpen } from 'lucide-react';
import Link from 'next/link';

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <Link href="/" className="mb-4 flex items-center gap-3">
            <BookOpen className="h-10 w-10 text-primary" />
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Connectez-vous à votre compte</h1>
          <p className="text-muted-foreground">
            Pas de compte ?{' '}
            <Link href="/signup" className="font-medium text-primary hover:underline">
              Inscrivez-vous
            </Link>
          </p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
