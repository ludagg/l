'use client';

import { useState, useEffect } from 'react';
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
import { Rocket, AlertCircle, CheckCircle, Database, User as UserIcon } from 'lucide-react';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { initiateAnonymousSignIn } from '@/firebase/non-blocking-login';
import { doc, setDoc } from 'firebase/firestore';
import type { Epreuve } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ScraperDashboard() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pageToScrape, setPageToScrape] = useState<number>(1);

  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();

  // Effect to handle silent anonymous authentication.
  useEffect(() => {
    if (!isUserLoading && !user && auth) {
      initiateAnonymousSignIn(auth);
    }
  }, [user, isUserLoading, auth]);


  const handleScrapeAndSave = async () => {
    if (!user) {
      setError("Connexion en cours, veuillez patienter...");
      return;
    }
     if (!firestore) {
      setError('Erreur: Service de base de données indisponible.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      // Step 1: Call the API to get the scraped data.
      const response = await fetch('/api/scrape-full', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ page: pageToScrape }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Une erreur est survenue lors du scraping.');
      }

      if (result.length === 0) {
        setSuccessMessage(`Opération terminée. Aucune épreuve trouvée sur la page ${pageToScrape}.`);
        setIsLoading(false);
        return;
      }
      
      // Step 2: Write the data to Firestore from the client.
      let savedCount = 0;
      for (const item of result) {
        const docRef = doc(firestore, 'epreuves', item.id);
        const epreuveData: Epreuve = {
            ...item,
            scrapedAt: new Date().toISOString(),
        };

        // We await the setDoc here to provide an accurate count at the end.
        await setDoc(docRef, epreuveData, { merge: true });
        savedCount++;
      }

      setSuccessMessage(`Opération terminée. ${savedCount} épreuves ont été enregistrées depuis la page ${pageToScrape}.`);

    } catch (err: any) {
       setError(err.message || 'Une erreur inattendue est survenue.');
      // If the error is a permission error, it will be caught globally by FirebaseErrorListener
      // but we still want to show a message here.
      if (err.name === 'FirebaseError') {
          setError('Erreur de permission. Vérifiez les règles de sécurité Firestore.');
      }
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
                  Lancez le processus pour collecter les épreuves et les enregistrer dans la base de données.
                </CardDescription>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                <Database className="h-6 w-6 text-primary" />
            </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {isUserLoading && <p className="text-sm text-muted-foreground">Initialisation de la session...</p>}
        {user && (
            <div className="flex items-center gap-2 rounded-md border p-3 text-sm">
                <UserIcon className="h-4 w-4 text-green-600" />
                <span className="text-muted-foreground">Connecté en tant qu'utilisateur anonyme:</span>
                <span className="font-mono text-xs text-primary">{user.uid}</span>
            </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="page-number">Page à Scrapper</Label>
          <Input
            id="page-number"
            type="number"
            min="1"
            value={pageToScrape}
            onChange={(e) => setPageToScrape(Math.max(1, Number(e.target.value)))}
            className="max-w-xs"
            disabled={isLoading}
          />
          <p className="text-xs text-muted-foreground">
              Indiquez le numéro de la page que vous souhaitez scraper.
          </p>
        </div>

        {isLoading && (
            <div className="flex items-center space-x-4">
                <div className="flex-shrink-0">
                    <Rocket className="h-6 w-6 animate-pulse text-primary" />
                </div>
                <div className="flex-1 space-y-2">
                    <p className="text-sm font-medium">Opération en cours...</p>
                    <Progress value={undefined} className="h-2 animate-pulse" />
                    <p className="text-xs text-muted-foreground">Scraping et enregistrement de la page {pageToScrape}...</p>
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
        <Button onClick={handleScrapeAndSave} disabled={isLoading || !user}>
          <Rocket className="mr-2 h-4 w-4" />
          {isLoading ? 'Opération en cours...' : `Lancer le Scraping (Page ${pageToScrape})`}
        </Button>
      </CardFooter>
    </Card>
  );
}
