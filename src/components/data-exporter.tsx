'use client';

import { useState } from 'react';
import { useFirestore } from '@/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Download, Loader2, AlertCircle } from 'lucide-react';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';

export default function DataExporter() {
  const firestore = useFirestore();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async () => {
    if (!firestore) {
      setError('Service de base de données non disponible.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const epreuvesCollection = collection(firestore, 'epreuves');
      const querySnapshot = await getDocs(epreuvesCollection);

      const allEpreuves = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      if (allEpreuves.length === 0) {
        setError('Aucune épreuve à exporter.');
        setIsLoading(false);
        return;
      }

      const jsonData = JSON.stringify(allEpreuves, null, 2);
      const blob = new Blob([jsonData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = 'export-epreuves.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error("Erreur lors de l'exportation des données:", err);
      setError(err.message || "Une erreur est survenue lors de l'exportation.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Exportation des Données</CardTitle>
        <CardDescription>
          Téléchargez toutes les données des épreuves stockées dans la base de
          données au format JSON.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Erreur</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </CardContent>
      <CardFooter>
        <Button onClick={handleDownload} disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Téléchargement...
            </>
          ) : (
            <>
              <Download className="mr-2 h-4 w-4" />
              Télécharger les données (JSON)
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
