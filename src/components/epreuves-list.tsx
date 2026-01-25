'use client';

import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, documentId, limit } from 'firebase/firestore';
import type { Epreuve } from '@/lib/types';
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
import { AlertCircle, Download, Calendar } from 'lucide-react';
import { useState, useEffect } from 'react';

// Generates a random 20-character string suitable for Firestore ID comparisons.
const generateRandomFirestoreId = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let autoId = '';
    for (let i = 0; i < 20; i++) {
        autoId += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return autoId;
}

export default function EpreuvesList() {
  const firestore = useFirestore();
  const [randomId, setRandomId] = useState<string | null>(null);

  useEffect(() => {
    // Generate a random ID on component mount to start the query from a random point.
    // This avoids re-running the query with a new random ID on every render.
    setRandomId(generateRandomFirestoreId());
  }, []);
  
  const epreuvesQuery = useMemoFirebase(
    () => {
        if (!firestore || !randomId) return null;
        // Fetch 20 documents starting from a random document ID.
        // This is Firestore's recommended way to get a random subset of documents.
        // We can't use orderBy() here because Firestore queries are limited
        // to one inequality filter, which in this case is on the document ID.
        return query(
            collection(firestore, 'epreuves'), 
            where(documentId(), '>=', randomId), 
            limit(20)
        );
    },
    [firestore, randomId]
  );
  
  const { data: epreuves, isLoading, error } = useCollection<Epreuve>(epreuvesQuery);

  if (isLoading || !randomId) {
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
          Impossible de charger la liste des épreuves. Veuillez réessayer plus tard.
        </AlertDescription>
      </Alert>
    );
  }

  if (!epreuves || epreuves.length === 0) {
    return (
        <div className="text-center py-16 rounded-lg border-2 border-dashed">
            <h3 className="text-2xl font-semibold">Aucune épreuve trouvée</h3>
            <p className="text-muted-foreground mt-2">La base de données est peut-être vide ou aucun document aléatoire n'a pu être chargé. Actualisez la page pour réessayer.</p>
        </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {epreuves.map((epreuve) => (
        <Card key={epreuve.id} className="flex transform flex-col transition-all hover:-translate-y-1 hover:shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg leading-snug">{epreuve.titre}</CardTitle>
          </CardHeader>
          <CardContent className="flex-grow space-y-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Calendar className="h-4 w-4" />
                <span>{epreuve.date}</span>
            </div>
             {(epreuve.categories?.length > 0 || epreuve.tags?.length > 0) && (
                <div className="flex flex-wrap gap-2">
                    {epreuve.categories.map(cat => <Badge key={cat} variant="secondary">{cat}</Badge>)}
                    {epreuve.tags.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}
                </div>
             )}
          </CardContent>
          <CardFooter>
            <Button asChild className="w-full">
              <a href={epreuve.pdfLink} target="_blank" rel="noopener noreferrer">
                <Download className="mr-2 h-4 w-4" />
                Télécharger le sujet
              </a>
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
