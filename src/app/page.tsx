
import { BookOpen } from 'lucide-react';
import EpreuvesList from '@/components/epreuves-list';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import UserNav from '@/components/auth/user-nav';

export default function OnBuchLibrary() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur-sm">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-3">
            <BookOpen className="h-8 w-8 text-primary" />
            <h1 className="font-headline text-2xl font-bold tracking-tight">
              OnBuch Library
            </h1>
          </div>
          <Suspense fallback={<Skeleton className="h-8 w-24" />}>
            <UserNav />
          </Suspense>
        </div>
      </header>

      <main className="container mx-auto p-4 py-8 md:p-8">
        <div className="mb-12 space-y-4 rounded-xl bg-primary/5 p-8 text-center shadow-inner">
          <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl">
            Bienvenue sur OnBuch Library
          </h2>
          <p className="mx-auto max-w-[700px] text-muted-foreground md:text-xl">
            Découvrez et téléchargez des centaines de sujets d'examen pour vous
            préparer.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-56 w-full md:hidden lg:block" />
              <Skeleton className="h-56 w-full hidden lg:block" />
              <Skeleton className="h-56 w-full hidden lg:block" />
            </div>
          }
        >
          <EpreuvesList />
        </Suspense>
      </main>
    </div>
  );
}
