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
import { doc, setDoc, collection, getDocs } from 'firebase/firestore';
import type { Epreuve } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ScraperDashboard() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [startPage, setStartPage] = useState<number>(1);
  const [numPages, setNumPages] = useState<number>(1);
  const [progress, setProgress] = useState<{ currentPage: number, totalPages: number, savedThisSession: number, skippedCount: number } | null>(null);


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
    setProgress({ currentPage: 0, totalPages: numPages, savedThisSession: 0, skippedCount: 0 });
    
    let totalSavedCount = 0;
    let skippedCount = 0;

    try {
      // 1. Fetch the list of already scraped pages
      const scrapedPagesRef = collection(firestore, 'scrapedPages');
      const querySnapshot = await getDocs(scrapedPagesRef);
      const alreadyScrapedPages = querySnapshot.docs.map(doc => parseInt(doc.id, 10));

      for (let i = 0; i < numPages; i++) {
        const currentPageToScrape = startPage + i;
        setProgress({ currentPage: i + 1, totalPages: numPages, savedThisSession: totalSavedCount, skippedCount });

        // 2. Check if the page should be skipped
        if (alreadyScrapedPages.includes(currentPageToScrape)) {
          skippedCount++;
          setProgress({ currentPage: i + 1, totalPages: numPages, savedThisSession: totalSavedCount, skippedCount });
          // Optional: Add a small delay so the user can see the "skipped" message in the UI
          await new Promise(r => setTimeout(r, 200));
          continue; // Skip to the next page
        }

        // Step 3: Call the API to get the scraped data.
        const response = await fetch('/api/scrape-full', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ page: currentPageToScrape }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || `Une erreur est survenue lors du scraping de la page ${currentPageToScrape}.`);
        }

        if (!result || result.length === 0) {
          console.log(`Aucune épreuve trouvée sur la page ${currentPageToScrape}.`);
          // Even if no items found, we mark it as scraped to avoid re-checking an empty page
        } else {
            // Step 4: Write the data to Firestore from the client.
            let savedOnThisPage = 0;
            for (const item of result) {
              const docRef = doc(firestore, 'epreuves', item.id);
              const epreuveData: Epreuve = {
                  ...item,
                  scrapedAt: new Date().toISOString(),
              };

              await setDoc(docRef, epreuveData, { merge: true });
              savedOnThisPage++;
            }
            totalSavedCount += savedOnThisPage;
        }

        // 5. Mark the page as scraped in Firestore
        const pageDocRef = doc(firestore, 'scrapedPages', String(currentPageToScrape));
        await setDoc(pageDocRef, { scrapedAt: new Date().toISOString() });
      }

      setSuccessMessage(`Opération terminée. ${totalSavedCount} épreuve(s) enregistrée(s). ${skippedCount} page(s) ont été sautées.`);

    } catch (err: any) {
       setError(err.message || 'Une erreur inattendue est survenue.');
      if (err.name === 'FirebaseError') {
          setError('Erreur de permission. Vérifiez les règles de sécurité Firestore.');
      }
    } finally {
      setIsLoading(false);
      setProgress(null);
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="start-page">Page de départ</Label>
              <Input
                id="start-page"
                type="number"
                min="1"
                value={startPage}
                onChange={(e) => setStartPage(Math.max(1, Number(e.target.value)))}
                disabled={isLoading}
              />
              <p className="text-xs text-muted-foreground">
                  Le numéro de la page par laquelle commencer.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="num-pages">Nombre de pages à scraper</Label>
              <Input
                id="num-pages"
                type="number"
                min="1"
                value={numPages}
                onChange={(e) => setNumPages(Math.max(1, Number(e.target.value)))}
                disabled={isLoading}
              />
              <p className="text-xs text-muted-foreground">
                  Le nombre total de pages à traiter.
              </p>
            </div>
        </div>


        {isLoading && progress && (
            <div className="flex items-center space-x-4">
                <div className="flex-shrink-0">
                    <Rocket className="h-6 w-6 animate-pulse text-primary" />
                </div>
                <div className="flex-1 space-y-2">
                    <p className="text-sm font-medium">Opération en cours... (Page {progress.currentPage} sur {progress.totalPages})</p>
                    <Progress value={(progress.currentPage / progress.totalPages) * 100} className="h-2" />
                    <p className="text-xs text-muted-foreground">{progress.savedThisSession} épreuves enregistrées, {progress.skippedCount} pages sautées.</p>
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
          {isLoading ? 'Opération en cours...' : `Lancer le Scraping`}
        </Button>
      </CardFooter>
    </Card>
  );
}
