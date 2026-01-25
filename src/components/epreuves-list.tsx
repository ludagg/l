'use client';

import { useFirestore } from '@/firebase';
import { collection, query, where, orderBy, getDocs, QueryDocumentSnapshot, startAfter, limit } from 'firebase/firestore';
import type { Epreuve } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AlertCircle, SearchX, Loader2 } from 'lucide-react';
import { useState, useEffect, useCallback } from 'react';
import type { WithId } from '@/firebase/firestore/use-collection';
import EpreuveCard from './epreuve-card';


const PAGE_SIZE = 20;
const SEARCH_RESULT_LIMIT = 150; // Fetch a larger batch for client-side filtering

export default function EpreuvesList({ searchQuery, selectedTags }: { searchQuery?: string, selectedTags?: string[] }) {
  const firestore = useFirestore();

  const [epreuves, setEpreuves] = useState<WithId<Epreuve>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const stringifiedTags = JSON.stringify(selectedTags);

  const fetchAndSetEpreuves = useCallback(async (currentLastDoc: QueryDocumentSnapshot | null) => {
    if (!firestore) return;

    const isLoadMore = !!currentLastDoc;
    const search = searchQuery?.trim().toLowerCase() || '';

    // If it's a text search, we don't support "load more"
    if (search && isLoadMore) return;

    isLoadMore ? setIsLoadingMore(true) : setIsLoading(true);
    if (!isLoadMore) {
        setEpreuves([]);
    }
    setError(null);

    try {
        const epreuvesCollection = collection(firestore, 'epreuves');
        
        if (search) {
            // --- New Client-Side Search Logic ---
            setHasMore(false); // No pagination for text search
            const q = query(epreuvesCollection, orderBy('titre'), limit(SEARCH_RESULT_LIMIT));
            const querySnapshot = await getDocs(q);
            const allFetchedEpreuves = querySnapshot.docs.map(doc => ({ ...doc.data() as Epreuve, id: doc.id }));

            const searchWords = search.split(' ').filter(w => w);
            const filteredEpreuves = allFetchedEpreuves.filter(epreuve => {
                const title = epreuve.titre.toLowerCase();
                // Check if all search words are included in the title
                return searchWords.every(word => title.includes(word));
            });
            setEpreuves(filteredEpreuves);
            
        } else {
            // --- Existing Pagination Logic for Tags and Default View ---
            const tags = selectedTags || [];
            const constraints: any[] = [];
            
            if (tags.length > 0) {
                constraints.push(where('tags', 'array-contains-any', tags));
            }
            constraints.push(orderBy('titre'));

            if (isLoadMore && currentLastDoc) {
                constraints.push(startAfter(currentLastDoc));
            }
            constraints.push(limit(PAGE_SIZE));

            const q = query(epreuvesCollection, ...constraints);
            
            const querySnapshot = await getDocs(q);
            const newEpreuves = querySnapshot.docs.map(doc => ({ ...doc.data() as Epreuve, id: doc.id }));
            
            const newLastDoc = querySnapshot.docs[querySnapshot.docs.length - 1];
            setLastDoc(newLastDoc || null);
            setHasMore(querySnapshot.docs.length === PAGE_SIZE);

            setEpreuves(prev => isLoadMore ? [...prev, ...newEpreuves] : newEpreuves);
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
    // Only load more if not in text search mode and there are more docs
    if (!searchQuery && hasMore && lastDoc) {
        fetchAndSetEpreuves(lastDoc);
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
                <p className="text-muted-foreground mt-2">Aucune épreuve ne correspond à votre recherche "{searchQuery}" dans les {SEARCH_RESULT_LIMIT} premiers documents.</p>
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
        {searchQuery && (
          <Alert variant="default" className="mb-8 border-primary/50 text-primary">
            <AlertCircle className="h-4 w-4 !text-primary" />
            <AlertTitle>Recherche améliorée activée</AlertTitle>
            <AlertDescription>
              Les résultats de la recherche par mots-clés proviennent des {SEARCH_RESULT_LIMIT} premières épreuves. Pour une recherche exhaustive, utilisez les tags.
            </AlertDescription>
          </Alert>
        )}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {epreuves.map((epreuve) => (
            <EpreuveCard key={epreuve.id} epreuve={epreuve} />
        ))}
        </div>
        {hasMore && !isLoading && !searchQuery && (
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
