'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { collection, query, where, documentId, getDocs } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { useFavorites } from '@/hooks/use-favorites';
import type { Epreuve } from '@/lib/types';
import type { WithId } from '@/firebase/firestore/use-collection';

import EpreuveCard from '@/components/epreuve-card';
import UserNav from '@/components/auth/user-nav';
import { Skeleton } from '@/components/ui/skeleton';
import { BookOpen, Star, SearchX, Loader2 } from 'lucide-react';

function FavoritesContent() {
  const firestore = useFirestore();
  const { favoriteIds } = useFavorites();
  const [epreuves, setEpreuves] = useState<WithId<Epreuve>[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchFavorites = async () => {
      if (!firestore || favoriteIds.length === 0) {
        setEpreuves([]);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);

      try {
        // Firestore 'in' query limit is 30. We chunk it to handle more.
        const chunks: string[][] = [];
        for (let i = 0; i < favoriteIds.length; i += 30) {
          chunks.push(favoriteIds.slice(i, i + 30));
        }

        const promises = chunks.map(chunk =>
          getDocs(query(collection(firestore, 'epreuves'), where(documentId(), 'in', chunk)))
        );

        const snapshots = await Promise.all(promises);
        const fetchedEpreuves = snapshots.flatMap(snapshot =>
          snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WithId<Epreuve>))
        );

        // Reorder to match localStorage order because Firestore doesn't guarantee it
        const orderedEpreuves = favoriteIds
            .map(id => fetchedEpreuves.find(e => e.id === id))
            .filter((e): e is WithId<Epreuve> => e !== undefined);

        setEpreuves(orderedEpreuves);
      } catch (error) {
        console.error("Error fetching favorites:", error);
        setEpreuves([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchFavorites();
  }, [firestore, favoriteIds]);

  if (favoriteIds.length === 0 && !isLoading) {
    return (
      <div className="text-center py-16 rounded-lg border-2 border-dashed border-muted-foreground/30">
        <Star className="mx-auto h-12 w-12 text-muted-foreground/50" />
        <h3 className="mt-4 text-2xl font-semibold">Aucun favori</h3>
        <p className="text-muted-foreground mt-2">Commencez à ajouter des épreuves à vos favoris pour les retrouver ici.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: favoriteIds.length }).map((_, i) => (
          <Skeleton key={i} className="h-56 w-full" />
        ))}
      </div>
    );
  }

  if (epreuves.length === 0) {
    return (
      <div className="text-center py-16 rounded-lg border-2 border-dashed border-muted-foreground/30">
        <SearchX className="mx-auto h-12 w-12 text-muted-foreground/50" />
        <h3 className="mt-4 text-2xl font-semibold">Favoris non trouvés</h3>
        <p className="text-muted-foreground mt-2">Impossible de charger vos favoris. Ils ont peut-être été supprimés.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {epreuves.map((epreuve) => (
        <EpreuveCard key={epreuve.id} epreuve={epreuve} />
      ))}
    </div>
  );
}

export default function FavoritesPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  if (isUserLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-zinc-950">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 pb-20 md:pb-0">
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
        <div className="mb-8 space-y-2">
          <h2 className="font-headline text-4xl font-bold tracking-tighter">
            Vos Favoris
          </h2>
          <p className="text-muted-foreground md:text-xl">
            Retrouvez ici toutes les épreuves que vous avez sauvegardées.
          </p>
        </div>
        
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <FavoritesContent />
        </Suspense>
      </main>
    </div>
  );
}
