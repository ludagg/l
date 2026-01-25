'use client';

import { BookOpen, Loader2, Search, Users, X } from 'lucide-react';
import EpreuvesList from '@/components/epreuves-list';
import { Suspense, useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import UserNav from '@/components/auth/user-nav';
import { Input } from '@/components/ui/input';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import TagFilter from '@/components/tag-filter';
import YearFilter from '@/components/year-filter';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default function OnBuchLibrary() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [isBannerOpen, setIsBannerOpen] = useState(true);
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  
  const [docCount, setDocCount] = useState(0);
  const endValue = 20000;
  const duration = 2000; // 2 seconds

  useEffect(() => {
    let startTime: number | null = null;
    let animationFrameId: number;

    const animateCount = (timestamp: number) => {
      if (!startTime) {
        startTime = timestamp;
      }
      const progress = timestamp - startTime;
      const currentCount = Math.min(Math.floor(endValue * (progress / duration)), endValue);
      setDocCount(currentCount);

      if (progress < duration) {
        animationFrameId = requestAnimationFrame(animateCount);
      }
    };

    animationFrameId = requestAnimationFrame(animateCount);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []); // Run only once on mount

  useEffect(() => {
    // If auth state is loaded and there's no user, redirect to login
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  // While checking auth, show a loader to prevent content flashing
  if (isUserLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-zinc-950">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    if (e.target.value !== '') {
      setSelectedTags([]);
      setSelectedYear(null);
    }
  };

  const handleTagsChange = (tags: string[]) => {
    setSelectedTags(tags);
    if (tags.length > 0) {
      setSearchQuery('');
      setSelectedYear(null);
    }
  };

  const handleYearChange = (year: number | null) => {
    setSelectedYear(year);
    if (year !== null) {
      setSearchQuery('');
      setSelectedTags([]);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 pb-20 md:pb-0">
      {isBannerOpen && (
        <div className="sticky top-0 z-20 bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md">
          <div className="container mx-auto flex h-12 items-center justify-between px-4 md:px-8">
            <div className="flex items-center gap-3">
              <Users className="h-6 w-6 flex-shrink-0" />
              <p className="hidden text-sm font-semibold sm:block">
                Rejoignez la communauté OnBuch sur WhatsApp !
              </p>
               <p className="text-sm font-semibold sm:hidden">
                Rejoignez la communauté !
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button asChild size="sm" variant="outline" className="h-8 border-white/50 bg-transparent text-white hover:bg-white/10 hover:text-white">
                <Link href="#" target="_blank" rel="noopener noreferrer">
                  Rejoindre
                </Link>
              </Button>
              <button
                onClick={() => setIsBannerOpen(false)}
                className="-mr-2 rounded-full p-1 text-white/80 transition-colors hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X className="h-5 w-5" />
                <span className="sr-only">Fermer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <header className={`sticky z-10 border-b bg-background/80 backdrop-blur-sm pointer-events-none ${isBannerOpen ? 'top-12' : 'top-0'}`}>
        <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-8 pointer-events-auto">
          <div className="flex items-center gap-3">
            <BookOpen className="h-8 w-8 text-primary" />
            <div className="flex flex-col">
              <span className="font-headline text-xl font-bold leading-tight text-muted-foreground">
                OnBuch
              </span>
              <span className="text-xs font-medium leading-tight">
                Library
              </span>
            </div>
          </div>
          <Suspense fallback={<Skeleton className="h-8 w-24" />}>
            <UserNav />
          </Suspense>
        </div>
      </header>

      <main className="container mx-auto p-4 py-8 md:p-8">
        <div className="mb-8 space-y-4 text-center">
          <h2 className="font-headline text-4xl font-bold tracking-tighter sm:text-5xl md:text-6xl">
            OnBuch Library
          </h2>
          <p className="mx-auto max-w-[700px] font-medium text-muted-foreground md:text-xl">
            +{docCount.toLocaleString('fr-FR')} Documents
          </p>
        </div>

        <div className="mx-auto mb-12 grid max-w-2xl gap-4">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder="Rechercher une épreuve par son titre..."
              className="w-full rounded-full bg-background py-6 pl-12 pr-4 text-base shadow-sm transition-all focus:shadow-md focus:ring-2 focus:ring-primary/50"
            />
          </div>
          <Suspense fallback={<Skeleton className="h-11 w-full" />}>
            <TagFilter
              selectedTags={selectedTags}
              onChange={handleTagsChange}
            />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-11 w-full" />}>
            <YearFilter selectedYear={selectedYear} onChange={handleYearChange} />
          </Suspense>
        </div>

        <Suspense
          fallback={
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-56 w-full md:hidden lg:block" />
              <Skeleton className="h-56 w-full hidden lg:block" />
              <Skeleton className="h-56 w-full hidden lg:block" />
            </div>
          }
        >
          <EpreuvesList searchQuery={searchQuery} selectedTags={selectedTags} selectedYear={selectedYear} />
        </Suspense>
      </main>
    </div>
  );
}
