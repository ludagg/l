'use client';

import { useFirestore } from '@/firebase';
import { collection, query, where, orderBy, getDocs, QueryDocumentSnapshot, startAfter, limit, documentId } from 'firebase/firestore';
import type { Epreuve } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SearchX, Loader2, AlertCircle, Rocket } from 'lucide-react';
import { useState, useEffect, useCallback } from 'react';
import type { WithId } from '@/firebase/firestore/use-collection';
import EpreuveCard from './epreuve-card';


const PAGE_SIZE = 20;

function getSearchKeywords(searchQuery: string): string[] {
    return searchQuery
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .split(/\s+/)
        .filter(word => word.length > 2);
}

export default function EpreuvesList({ searchQuery, selectedTags, selectedYear }: { searchQuery?: string, selectedTags?: string[], selectedYear?: number | null }) {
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
    isLoadMore ? setIsLoadingMore(true) : setIsLoading(true);
    if (!isLoadMore) {
        setEpreuves([]); // Reset on new search/filter
    }
    setError(null);

    try {
        const epreuvesCollection = collection(firestore, 'epreuves');
        const constraints: any[] = [];
        
        const search = searchQuery?.trim() || '';
        const tags = selectedTags || [];
        let needsDefaultOrderBy = false;

        if (search) {
            const searchKeywords = getSearchKeywords(search);
            if (searchKeywords.length > 0) {
                // Correct way: Chain multiple 'array-contains' for an AND effect
                searchKeywords.forEach(keyword => {
                    constraints.push(where('titreKeywords', 'array-contains', keyword));
                });
            }
            needsDefaultOrderBy = true;
        } else if (tags.length > 0) {
            constraints.push(where('tags', 'array-contains-any', tags));
            needsDefaultOrderBy = true;
        } else if (selectedYear) {
            const startDate = new Date(selectedYear, 0, 1).toISOString();
            const endDate = new Date(selectedYear + 1, 0, 1).toISOString();
            constraints.push(where('scrapedAt', '>=', startDate));
            constraints.push(where('scrapedAt', '<', endDate));
            constraints.push(orderBy('scrapedAt', 'desc'));
        } else {
             constraints.push(orderBy('scrapedAt', 'desc'));
        }
        
        if (needsDefaultOrderBy) {
             // Order by document ID to allow pagination when filtering by tags or search
            constraints.push(orderBy(documentId()));
        }
        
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

    } catch (err: any) {
        console.error("Erreur de chargement des épreuves:", err);
        if (err.code === 'failed-precondition' && err.message.includes('index')) {
          setError(new Error(`Un index Firestore est requis pour cette requête mais n'a pas été trouvé. Veuillez consulter la console pour l'URL de création d'index et le créer dans la console Firebase. Message: ${err.message}`));
        } else {
          setError(err);
        }
    } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
    }
  }, [firestore, searchQuery, stringifiedTags, selectedYear]);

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

  const AdBox = () => (
    <a
      href="https://onbuch.rweb.site"
      target="_blank"
      rel="noopener noreferrer"
      className="group flex transform flex-col transition-all hover:-translate-y-1 hover:shadow-xl rounded-lg border-2 border-dashed border-primary/50 shadow-lg p-8 items-center justify-center text-center bg-background"
    >
        <Rocket className="h-10 w-10 text-primary mb-4" />
        <h3 className="font-headline text-lg font-bold leading-tight text-foreground">Découvrez l'application OnBuch complète :</h3>
        <p className="mt-2 font-semibold text-primary hover:underline">
        onbuch.rweb.site
        </p>
    </a>
  );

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
          {error.message || "Impossible de charger la liste des épreuves. Veuillez réessayer plus tard ou contacter le support."}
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
    if (selectedYear) {
      return (
          <div className="text-center py-16 rounded-lg border-2 border-dashed border-muted-foreground/30">
              <SearchX className="mx-auto h-12 w-12 text-muted-foreground/50" />
              <h3 className="mt-4 text-2xl font-semibold">Aucun Résultat</h3>
              <p className="text-muted-foreground mt-2">Aucune épreuve trouvée pour l'année {selectedYear}.</p>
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
        {epreuves.flatMap((epreuve, index) => {
            const card = <EpreuveCard key={epreuve.id} epreuve={epreuve} />;
            
            if (index === 1) { // After the second item
              return [card, <AdBox key="ad-box" />];
            }
            
            return [card];
        })}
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
