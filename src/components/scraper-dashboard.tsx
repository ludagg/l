'use client';

import { useState } from 'react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Rocket, AlertCircle, CheckCircle, Code } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

export default function ScraperDashboard() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [scrapedData, setScrapedData] = useState<any[] | null>(null);

  const handleScrape = async () => {
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);
    setScrapedData(null);

    try {
      const response = await fetch('/api/scrape-full', {
        method: 'POST',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Une erreur inconnue est survenue.');
      }
      
      setSuccessMessage(`Scraping réussi. ${result.length} éléments trouvés.`);
      setScrapedData(result);

    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tableau de bord du Scraper</CardTitle>
        <CardDescription>
          Lancez le processus pour collecter les épreuves. Pour ce premier test,
          les données seront affichées ici sans être sauvegardées.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && (
            <div className="flex items-center space-x-4">
                <div className="flex-shrink-0">
                    <Rocket className="h-6 w-6 animate-pulse text-primary" />
                </div>
                <div className="flex-1 space-y-2">
                    <p className="text-sm font-medium">Scraping en cours...</p>
                    <Progress value={undefined} className="h-2 animate-pulse" />
                    <p className="text-xs text-muted-foreground">Cela peut prendre quelques secondes.</p>
                </div>
            </div>
        )}
        {!isLoading && error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Erreur</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {!isLoading && successMessage && (
          <Alert variant="default" className="border-green-500 text-green-700">
            <CheckCircle className="h-4 w-4 text-green-500" />
            <AlertTitle>Succès !</AlertTitle>
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
        )}
        
        {scrapedData && (
          <div className="space-y-2 pt-4">
            <h3 className="flex items-center gap-2 font-semibold">
              <Code className="h-5 w-5" />
              Données brutes scrapées (JSON)
            </h3>
            <ScrollArea className="h-72 w-full rounded-md border bg-muted p-4">
              <pre>
                <code>{JSON.stringify(scrapedData, null, 2)}</code>
              </pre>
            </ScrollArea>
          </div>
        )}

      </CardContent>
      <CardFooter>
        <Button onClick={handleScrape} disabled={isLoading}>
          <Rocket className="mr-2 h-4 w-4" />
          {isLoading ? 'Scraping en cours...' : 'Lancer le scraping'}
        </Button>
      </CardFooter>
    </Card>
  );
}
