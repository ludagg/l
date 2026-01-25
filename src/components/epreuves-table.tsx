'use client';

import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import {
  collection,
  query,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import type { Epreuve as EpreuveType } from '@/lib/types';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ExternalLink, Terminal } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

// The data from firestore will have a Timestamp for scrapedAt
type EpreuveFromFirestore = Omit<EpreuveType, 'scrapedAt'> & {
  scrapedAt: Timestamp;
};

function DataTableSkeleton() {
  return (
    <div className="space-y-3 rounded-md border p-4">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

export default function EpreuvesTable() {
  const firestore = useFirestore();

  const epreuvesQuery = useMemoFirebase(() => {
    return query(
      collection(firestore, 'epreuves'),
      orderBy('scrapedAt', 'desc'),
      limit(50)
    );
  }, [firestore]);

  const {
    data: epreuvesFromFirestore,
    isLoading,
    error,
  } = useCollection<EpreuveFromFirestore>(epreuvesQuery);

  const data: EpreuveType[] | null | undefined = epreuvesFromFirestore?.map(
    (epreuve) => ({
      ...epreuve,
      scrapedAt: epreuve.scrapedAt.toDate(),
    })
  );

  if (isLoading) {
    return <DataTableSkeleton />;
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <Terminal className="h-4 w-4" />
        <AlertTitle>Error</AlertTitle>
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-md border border-dashed p-12 text-center">
        <h3 className="text-lg font-medium">No Data Yet</h3>
        <p className="text-sm text-muted-foreground">
          Start the scraping process to populate this table.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[40%]">Title</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Categories</TableHead>
            <TableHead>Tags</TableHead>
            <TableHead className="text-right">PDF</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((epreuve) => (
            <TableRow key={epreuve.id}>
              <TableCell className="font-medium">{epreuve.titre}</TableCell>
              <TableCell className="text-muted-foreground">
                {epreuve.date}
              </TableCell>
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
                <div className="flex flex-wrap gap-1">
                  {epreuve.tags.map((tag) => (
                    <Badge key={tag} variant="outline">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="text-right">
                {epreuve.pdfLink && (
                  <a
                    href={epreuve.pdfLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                  >
                    Link <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
