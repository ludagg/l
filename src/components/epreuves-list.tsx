'use client';

import { useCollection, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, where, doc, setDoc, deleteDoc, orderBy, getDocs, QueryDocumentSnapshot, startAfter, limit } from 'firebase/firestore';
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
import { AlertCircle, Download, Star, SearchX, Loader2 } from 'lucide-react';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import type { WithId } from '@/firebase/firestore/use-collection';


const PAGE_SIZE = 20;

export default function EpreuvesList({ searchQuery, selectedTags }: { searchQuery?: string, selectedTags?: string[] }) {
  const firestore = useFirestore();
  const { user } = useUser();
  const router = useRouter();

  const [epreuves, setEpreuves] = useState<WithId<Epreuve>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const favoritesQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return collection(firestore, 'users', user.uid, 'favorites');
  }, [firestore, user]);

  const { data: favorites } = useCollection<Favorite>(favoritesQuery);

  const favoriteIds = useMemo(() => {
    return new Set(favorites?.map(fav => fav.id) || []);
  }, [favorites]);

  const stringifiedTags = JSON.stringify(selectedTags);

  const fetchAndSetEpreuves = useCallback(async (currentLastDoc: QueryDocumentSnapshot | null) => {
    if (!firestore) return;

    const isLoadMore = !!currentLastDoc;
    isLoadMore ? setIsLoadingMore(true) : setIsLoading(true);
    if (!isLoadMore) {
        setEpreuves([]);
    }
    setError(null);

    try {
        const epreuvesCollection = collection(firestore, 'epreuves');
        const search = searchQuery?.trim() || '';
        const tags = selectedTags || [];
        
        let q;
        const commonConstraints: any[] = [];
        
        if (search) {
            commonConstraints.push(orderBy('titre'));
            commonConstraints.push(where('titre', '>=', search));
            commonConstraints.push(where('titre', '<=', search + '\uf8ff'));
        } else if (tags.length > 0) {
            // Firestore requires a composite index for this query. 
            // The error message will guide the user to create it if it's missing.
            commonConstraints.push(where('tags', 'array-contains-any', tags));
            commonConstraints.push(orderBy('titre'));
        } else {
            commonConstraints.push(orderBy('titre'));
        }

        if (isLoadMore) {
            q = query(epreuvesCollection, ...commonConstraints, startAfter(currentLastDoc!), limit(PAGE_SIZE));
        } else {
            q = query(epreuvesCollection, ...commonConstraints, limit(PAGE_SIZE));
        }
        
        const querySnapshot = await getDocs(q);
        const newEpreuves = querySnapshot.docs.map(doc => ({ ...doc.data() as Epreuve, id: doc.id }));
        
        const newLastDoc = querySnapshot.docs[querySnapshot.docs.length - 1];
        setLastDoc(newLastDoc || null);
        setHasMore(querySnapshot.docs.length === PAGE_SIZE);

        if (isLoadMore) {
            setEpreuves(prev => [...prev, ...newEpreuves]);
        } else {
            setEpreuves(newEpreuves);
        }
    } catch (err: any) {
        console.error("Erreur de chargement des épreuves:", err);
        setError(err);
    } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firestore, searchQuery, stringifiedTags]);

  // Effect for initial fetch and search changes
  useEffect(() => {
    setLastDoc(null);
    fetchAndSetEpreuves(null);
  }, [fetchAndSetEpreuves]);

  const handleLoadMore = () => {
    if (hasMore && lastDoc) {
        fetchAndSetEpreuves(lastDoc);
    }
  };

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


  if (isLoading) {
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

  if (!isLoading && epreuves.length === 0) {
     if (searchQuery) {
        return (
            <div className="text-center py-16 rounded-lg border-2 border-dashed border-muted-foreground/30">
                <SearchX className="mx-auto h-12 w-12 text-muted-foreground/50" />
                <h3 className="mt-4 text-2xl font-semibold">Aucun Résultat</h3>
                <p className="text-muted-foreground mt-2">Aucune épreuve ne correspond à votre recherche "{searchQuery}".</p>
            </div>
        )
    }
    if (selectedTags && selectedTags.length > 0) {
      return (
          <div className="text-center py-16 rounded-lg border-2 border-dashed border-muted-foreground/30">
              <SearchX className="mx-auto h-12 w-12 text-muted-foreground/50" />
              <h3 className="mt-4 text-2xl font-semibold">Aucun Résultat</h3>
              <p className="text-muted-foreground mt-2">Aucune épreuve ne correspond aux tags sélectionnés.</p>
          </div>
      )
    }
    return (
        <div className="text-center py-16 rounded-lg border-2 border-dashed border-muted-foreground/30">
            <SearchX className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-2xl font-semibold">Aucune épreuve trouvée</h3>
            <p className="text-muted-foreground mt-2">La base de données est peut-être vide. Essayez d'utiliser le panneau d'administration pour scraper des sujets.</p>
        </div>
    )
  }

  return (
    <>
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
        {hasMore && !isLoading && (
            <div className="mt-12 flex justify-center">
              <Button onClick={handleLoadMore} disabled={isLoadingMore}>
                {isLoadingMore ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Chargement...
                  </>
                ) : (
                  'Charger plus'
                )}
              </Button>
            </div>
        )}
    </>
  );
}
