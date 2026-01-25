'use client';

import { useMemo } from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import type { Epreuve } from '@/lib/types';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FileDown, AlertCircle } from 'lucide-react';

function EpreuveRow({ epreuve }: { epreuve: Epreuve }) {
  return (
    <TableRow>
      <TableCell className="font-medium">{epreuve.titre}</TableCell>
      <TableCell>{epreuve.date}</TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1">
          {epreuve.categories.map((cat) => (
            <Badge key={cat} variant="secondary">
              {cat}
            </Badge>
          ))}
        </div>
      </TableCell>
      <TableCell>
         <Button asChild variant="ghost" size="icon">
            <a href={epreuve.pdfLink} target="_blank" rel="noopener noreferrer" aria-label="Télécharger le PDF">
                <FileDown className="h-4 w-4" />
            </a>
         </Button>
      </TableCell>
    </TableRow>
  );
}

export default function EpreuvesTable() {
  const firestore = useFirestore();
  const epreuvesQuery = useMemoFirebase(
    () => {
        if (!firestore) return null;
        return query(collection(firestore, 'epreuves'), orderBy('scrapedAt', 'desc'));
    },
    [firestore]
  );
  
  const { data: epreuves, isLoading, error } = useCollection<Epreuve>(epreuvesQuery);

  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Erreur de chargement</AlertTitle>
        <AlertDescription>
          Impossible de charger les données des épreuves. Veuillez réessayer.
        </AlertDescription>
      </Alert>
    );
  }

  if (!epreuves || epreuves.length === 0) {
     return (
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Aucune donnée</AlertTitle>
        <AlertDescription>
          Aucune épreuve n'a été trouvée. Lancez le scraping pour en ajouter.
        </AlertDescription>
      </Alert>
    );
  }


  return (
    <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Titre</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Catégories</TableHead>
              <TableHead>PDF</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {epreuves.map((epreuve) => (
              <EpreuveRow key={epreuve.id} epreuve={epreuve} />
            ))}
          </TableBody>
        </Table>
    </div>
  );
}
