import ScraperDashboard from '@/components/scraper-dashboard';
import EpreuvesTable from '@/components/epreuves-table';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { FileText } from 'lucide-react';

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

      <main className="container mx-auto p-4 py-8 md:p-8">
        <div className="grid gap-8">
          <ScraperDashboard />
          <Card className="overflow-hidden shadow-sm">
            <CardHeader>
              <CardTitle>Recently Scraped Exams</CardTitle>
              <CardDescription>
                A list of the most recently scraped exam papers from
                sujetexa.com.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Suspense fallback={<DataTableSkeleton />}>
                <EpreuvesTable />
              </Suspense>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}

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
