
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import Link from 'next/link';
import ScraperDashboard from '@/components/scraper-dashboard';
import EpreuvesTable from '@/components/epreuves-table';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import UserNav from '@/components/auth/user-nav';
import { BookOpen } from 'lucide-react';
import { Separator } from '@/components/ui/separator';

export default function AdminPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-900/50">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur-sm">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-3">
              <BookOpen className="h-8 w-8 text-primary" />
              <div className="hidden flex-col md:flex">
                <span className="font-headline text-xl font-bold leading-tight text-muted-foreground">
                  OnBuch
                </span>
                <span className="text-xs font-medium leading-tight">
                  Library
                </span>
              </div>
            </Link>
            <Separator orientation="vertical" className="h-8" />
            <h2 className="font-headline text-xl font-bold tracking-tight">
              Administration
            </h2>
          </div>
          <Suspense fallback={<Skeleton className="h-8 w-24" />}>
            <UserNav />
          </Suspense>
        </div>
      </header>

      <main className="container mx-auto grid gap-8 p-4 py-8 md:p-8">
        <ScraperDashboard />

        <Card>
          <CardHeader>
            <CardTitle>Total des Épreuves</CardTitle>
            <CardDescription>
              Le nombre total d'épreuves collectées et enregistrées dans la base
              de données.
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
