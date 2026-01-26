'use client';

import type { Epreuve } from '@/lib/types';
import { useFavorites } from '@/hooks/use-favorites';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WithId } from '@/firebase/firestore/use-collection';

export default function EpreuveCard({ epreuve }: { epreuve: WithId<Epreuve> }) {
  const { favoriteIds, addFavorite, removeFavorite } = useFavorites();
  
  const isFavorite = favoriteIds.includes(epreuve.id);

  const handleFavoriteToggle = () => {
    if (isFavorite) {
      removeFavorite(epreuve.id);
    } else {
      addFavorite(epreuve.id);
    }
  };

  const downloadUrl = `/api/download?url=${encodeURIComponent(epreuve.pdfLink)}`;
  // Extract filename for the download attribute
  const filename = epreuve.pdfLink.substring(epreuve.pdfLink.lastIndexOf('/') + 1);

  return (
    <Card className="group flex transform flex-col transition-all hover:-translate-y-1 hover:shadow-xl">
      <CardHeader>
        <CardTitle className="font-headline text-lg leading-snug transition-colors group-hover:text-primary">{epreuve.titre}</CardTitle>
      </CardHeader>
      <CardContent className="flex-grow space-y-4">
        {(epreuve.categories?.length > 0 || epreuve.tags?.length > 0) && (
          <div className="flex flex-wrap gap-2">
            {epreuve.categories?.map(cat => <Badge key={cat} variant="secondary">{cat}</Badge>)}
            {epreuve.tags?.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}
          </div>
        )}
      </CardContent>
      <CardFooter className="border-t pt-4">
        <div className="flex w-full items-center gap-2">
          <Button asChild className="flex-grow">
            <a href={downloadUrl} download={filename}>
              <Download className="mr-2 h-4 w-4" />
              Télécharger
            </a>
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="flex-shrink-0"
            onClick={handleFavoriteToggle}
          >
            <Star className={cn("h-5 w-5 transition-colors", isFavorite ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
            <span className="sr-only">Favoris</span>
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
