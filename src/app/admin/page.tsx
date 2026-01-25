
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import ScraperDashboard from '@/components/scraper-dashboard';
import EpreuvesTable from '@/components/epreuves-table';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Library } from 'lucide-react';

export default function AdminPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-900/50">
        <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur-sm">
            <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-8">
                <h1 className="font-headline text-2xl font-bold tracking-tight">
                    Administration
                </h1>
                 <Button asChild variant="outline">
                    <Link href="/">
                    <Library className="mr-2 h-4 w-4" />
                    Aller à la librairie
                    </Link>
                </Button>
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
