import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { FileText } from 'lucide-react';
import ScraperDashboard from '@/components/scraper-dashboard';
import EpreuvesTable from '@/components/epreuves-table';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur-sm">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-3">
            <FileText className="h-7 w-7 text-primary" />
            <h1 className="font-headline text-2xl font-bold tracking-tight">
              Sujetexa Scraper
            </h1>
          </div>
        </div>
      </header>

      <main className="container mx-auto grid gap-8 p-4 py-8 md:p-8">
        <ScraperDashboard />
        
        <Card>
          <CardHeader>
            <CardTitle>Total des Épreuves</CardTitle>
            <CardDescription>
              Le nombre total d'épreuves collectées et enregistrées dans la base de données.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-16 w-full" />}>
              <EpreuvesTable />
            </Suspense>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
