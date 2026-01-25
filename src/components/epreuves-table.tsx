'use client';

import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import type { Epreuve } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Database, AlertCircle } from 'lucide-react';

export default function EpreuvesTable() {
  const firestore = useFirestore();
  const epreuvesQuery = useMemoFirebase(
    () => {
        if (!firestore) return null;
        // We don't need to order them, just get the count.
        return query(collection(firestore, 'epreuves'));
    },
    [firestore]
  );
  
  const { data: epreuves, isLoading, error } = useCollection<Epreuve>(epreuvesQuery);

  if (isLoading) {
    return <Skeleton className="h-16 w-52" />;
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Erreur de chargement</AlertTitle>
        <AlertDescription>
          Impossible de compter les épreuves.
        </AlertDescription>
      </Alert>
    );
  }
  
  const count = epreuves?.length ?? 0;

  return (
    <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-primary/10">
            <Database className="h-8 w-8 text-primary" />
        </div>
        <div>
            <div className="text-4xl font-bold tracking-tight">{count}</div>
            <p className="text-muted-foreground">Épreuves dans la base de données</p>
        </div>
    </div>
  );
}
