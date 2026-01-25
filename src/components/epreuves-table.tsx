import { db } from '@/lib/firebase-admin';
import type { Epreuve } from '@/lib/types';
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

async function getEpreuves(): Promise<Epreuve[] | { error: string }> {
  try {
    const epreuvesRef = db.collection('epreuves');
    const snapshot = await epreuvesRef
      .orderBy('scrapedAt', 'desc')
      .limit(50)
      .get();

    if (snapshot.empty) {
      return [];
    }

    return snapshot.docs.map(
      (doc) =>
        ({
          id: doc.id,
          ...doc.data(),
          scrapedAt: doc.data().scrapedAt.toDate(),
        } as Epreuve)
    );
  } catch (error: any) {
    console.error('Error fetching from Firestore:', error);
    let message = 'Failed to fetch data from Firestore.';
    if (error.code === 'permission-denied' || error.message.includes('Google Cloud project')) {
        message = 'Firestore is not configured correctly. Please check your environment variables.'
    }
    return { error: message };
  }
}

export default async function EpreuvesTable() {
  const data = await getEpreuves();

  if (typeof data === 'object' && 'error' in data) {
    return (
      <Alert variant="destructive">
        <Terminal className="h-4 w-4" />
        <AlertTitle>Error</AlertTitle>
        <AlertDescription>{data.error}</AlertDescription>
      </Alert>
    );
  }

  if (data.length === 0) {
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
