'use client';

import { useCollection, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, where, documentId, limit, doc, setDoc, deleteDoc, orderBy } from 'firebase/firestore';
import type { Epreuve, Favorite } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, Download, Star, SearchX } from 'lucide-react';
import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';


// Generates a random 20-character string suitable for Firestore ID comparisons.
const generateRandomFirestoreId = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let autoId = '';
    for (let i = 0; i < 20; i++) {
        autoId += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return autoId;
}

export default function EpreuvesList({ searchQuery }: { searchQuery?: string }) {
  const firestore = useFirestore();
  const { user } = useUser();
  const router = useRouter();
  const [randomId, setRandomId] = useState<string | null>(null);

  useEffect(() => {
    // This logic now runs only on the client, preventing hydration mismatches.
    setRandomId(generateRandomFirestoreId());
  }, []); // Run once on mount
  
  const epreuvesQuery = useMemoFirebase(
    () => {
        if (!firestore) return null;
        const epreuvesCollection = collection(firestore, 'epreuves');

        const search = searchQuery?.trim();

        if (search) {
            // Perform a case-sensitive prefix search.
            // Firestore requires an orderBy clause that matches the first inequality field.
            return query(
                epreuvesCollection, 
                orderBy('titre'),
                where('titre', '>=', search),
                where('titre', '<=', search + '\uf8ff'),
                limit(20)
            );
        }

        // Fallback to random if no search query
        if (!randomId) return null; // Wait for the random ID to be generated
        return query(
            epreuvesCollection, 
            where(documentId(), '>=', randomId), 
            limit(20)
        );
    },
    [firestore, searchQuery, randomId]
  );
  
  const { data: epreuves, isLoading, error } = useCollection<Epreuve>(epreuvesQuery);

  const favoritesQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return collection(firestore, 'users', user.uid, 'favorites');
  }, [firestore, user]);

  const { data: favorites } = useCollection<Favorite>(favoritesQuery);

  const favoriteIds = useMemo(() => {
    return new Set(favorites?.map(fav => fav.id) || []);
  }, [favorites]);

  const handleFavoriteToggle = async (epreuveId: string) => {
    if (!user) {
        router.push('/login');
        return;
    }
    if (!firestore) return;

    const isFavorite = favoriteIds.has(epreuveId);
    const favRef = doc(firestore, 'users', user.uid, 'favorites', epreuveId);

    try {
        if (isFavorite) {
            await deleteDoc(favRef);
        } else {
            await setDoc(favRef, { savedAt: new Date().toISOString() });
        }
    } catch (error) {
        console.error("Erreur lors de la mise à jour des favoris:", error);
    }
  };


  if (isLoading || (!randomId && !searchQuery)) {
    return (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 9 }).map((_, i) => (
                <Skeleton key={i} className="h-56 w-full" />
            ))}
        </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Erreur de chargement</AlertTitle>
        <AlertDescription>
          Impossible de charger la liste des épreuves. Cela peut être dû à un index manquant dans Firestore. Veuillez réessayer plus tard.
        </AlertDescription>
      </Alert>
    );
  }

  if (!epreuves || epreuves.length === 0) {
     if (searchQuery) {
        return (
            <div className="text-center py-16 rounded-lg border-2 border-dashed border-muted-foreground/30">
                <SearchX className="mx-auto h-12 w-12 text-muted-foreground/50" />
                <h3 className="mt-4 text-2xl font-semibold">Aucun Résultat</h3>
                <p className="text-muted-foreground mt-2">Aucune épreuve ne correspond à votre recherche "{searchQuery}".</p>
            </div>
        )
    }
    return (
        <div className="text-center py-16 rounded-lg border-2 border-dashed border-muted-foreground/30">
            <h3 className="text-2xl font-semibold">Aucune épreuve trouvée</h3>
            <p className="text-muted-foreground mt-2">La base de données est peut-être vide. Essayez d'utiliser le panneau d'administration pour scraper des sujets.</p>
        </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {epreuves.map((epreuve) => (
        <Card key={epreuve.id} className="group flex transform flex-col transition-all hover:-translate-y-1 hover:shadow-xl">
          <CardHeader>
            <CardTitle className="font-headline text-lg leading-snug transition-colors group-hover:text-primary">{epreuve.titre}</CardTitle>
          </CardHeader>
          <CardContent className="flex-grow space-y-4">
             {(epreuve.categories?.length > 0 || epreuve.tags?.length > 0) && (
                <div className="flex flex-wrap gap-2">
                    {epreuve.categories.map(cat => <Badge key={cat} variant="secondary">{cat}</Badge>)}
                    {epreuve.tags.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}
                </div>
             )}
          </CardContent>
          <CardFooter className="border-t pt-4">
             <div className="flex w-full items-center gap-2">
                <Button asChild className="flex-grow">
                  <a href={epreuve.pdfLink} target="_blank" rel="noopener noreferrer">
                    <Download className="mr-2 h-4 w-4" />
                    Télécharger
                  </a>
                </Button>
                {user && (
                    <Button
                        variant="outline"
                        size="icon"
                        className="flex-shrink-0"
                        onClick={() => handleFavoriteToggle(epreuve.id)}
                    >
                        <Star className={cn("h-5 w-5 transition-colors", favoriteIds.has(epreuve.id) ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
                        <span className="sr-only">Favoris</span>
                    </Button>
                )}
              </div>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
