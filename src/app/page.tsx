
import { BookOpen } from 'lucide-react';
import EpreuvesList from '@/components/epreuves-list';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import UserNav from '@/components/auth/user-nav';

export default function OnBuchLibrary() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur-sm">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-3">
            <BookOpen className="h-8 w-8 text-primary" />
            <div className="flex flex-col">
              <span className="font-headline text-xl font-bold leading-tight text-muted-foreground">
                OnBuch
              </span>
              <span className="text-xs font-medium leading-tight">
                Library
              </span>
            </div>
          </div>
          <Suspense fallback={<Skeleton className="h-8 w-24" />}>
            <UserNav />
          </Suspense>
        </div>
      </header>

      <main className="container mx-auto p-4 py-8 md:p-8">
        <div className="mb-16 space-y-2 text-center">
          <h2 className="font-headline text-4xl font-bold tracking-tighter sm:text-5xl md:text-6xl">
            Votre Bibliothèque de Sujets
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
