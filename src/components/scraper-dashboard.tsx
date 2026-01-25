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
import { Rocket, AlertCircle, CheckCircle, Database } from 'lucide-react';

export default function ScraperDashboard() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleScrapeAndSave = async () => {
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch('/api/scrape-full', {
        method: 'POST',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Une erreur inconnue est survenue.');
      }
      
      setSuccessMessage(result.message || 'Opération terminée avec succès.');

    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
                <CardTitle>Tableau de bord du Scraper</CardTitle>
                <CardDescription>
                  Lancez le processus pour collecter les épreuves depuis sujetexa.com et les enregistrer dans la base de données.
                </CardDescription>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                <Database className="h-6 w-6 text-primary" />
            </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && (
            <div className="flex items-center space-x-4">
                <div className="flex-shrink-0">
                    <Rocket className="h-6 w-6 animate-pulse text-primary" />
                </div>
                <div className="flex-1 space-y-2">
                    <p className="text-sm font-medium">Opération en cours...</p>
                    <Progress value={undefined} className="h-2 animate-pulse" />
                    <p className="text-xs text-muted-foreground">Scraping et enregistrement. Cela peut prendre un moment.</p>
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
        
      </CardContent>
      <CardFooter>
        <Button onClick={handleScrapeAndSave} disabled={isLoading}>
          <Rocket className="mr-2 h-4 w-4" />
          {isLoading ? 'Opération en cours...' : 'Lancer le Scraping et Enregistrer'}
        </Button>
      </CardFooter>
    </Card>
  );
}
