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
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Tags, AlertCircle, CheckCircle, Loader2, Copy } from 'lucide-react';
import { useFirestore } from '@/firebase';
import { collection, getDocs, query, orderBy, startAfter, limit, DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import type { Epreuve } from '@/lib/types';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

const BATCH_READ_SIZE = 500;

export default function TagProcessor() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ processed: number, uniqueTags: number } | null>(null);
  const [extractedTags, setExtractedTags] = useState<string[] | null>(null);
  
  const firestore = useFirestore();
  const { toast } = useToast();

  const handleProcessTags = async () => {
    if (!firestore) {
      setError('Erreur: Service de base de données indisponible.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);
    setExtractedTags(null);
    setProgress({ processed: 0, uniqueTags: 0 });

    const allTags = new Set<string>();
    
    try {
      const epreuvesCollection = collection(firestore, 'epreuves');
      
      let lastVisible: QueryDocumentSnapshot<DocumentData> | null = null;
      let isDone = false;
      let totalProcessed = 0;

      while (!isDone) {
        const q = lastVisible 
          ? query(epreuvesCollection, orderBy('titre'), startAfter(lastVisible), limit(BATCH_READ_SIZE))
          : query(epreuvesCollection, orderBy('titre'), limit(BATCH_READ_SIZE));
        
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
          isDone = true;
          break;
        }

        querySnapshot.forEach((doc) => {
            const epreuve = doc.data() as Epreuve;
            if (epreuve.tags && Array.isArray(epreuve.tags)) {
                epreuve.tags.forEach(tag => {
                    if (typeof tag === 'string' && tag.trim()) {
                        allTags.add(tag.trim());
                    }
                });
            }
        });
        
        lastVisible = querySnapshot.docs[querySnapshot.docs.length - 1];
        totalProcessed += querySnapshot.size;
        
        setProgress({ processed: totalProcessed, uniqueTags: allTags.size });
      }

      const sortedTags = Array.from(allTags).sort();
      setExtractedTags(sortedTags);

      if (sortedTags.length > 0) {
        setSuccessMessage(`Extraction terminée. ${sortedTags.length} tags uniques trouvés.`);
      } else {
        setSuccessMessage(`Opération terminée. Aucun tag trouvé dans ${totalProcessed} épreuves.`);
      }

    } catch (err: any) {
        console.error("Erreur lors de l'extraction des tags:", err);
        let errorMessage = err.message || "Une erreur inattendue est survenue.";
        if (err.code === 'failed-precondition' && err.message.includes('index')) {
          errorMessage = "Un index Firestore est manquant. Veuillez créer un index composite pour la collection 'epreuves' sur le champ 'titre' (ascendant) via la console Firebase.";
        }
        setError(errorMessage);
    } finally {
        setIsLoading(false);
    }
  };

  const handleCopy = () => {
    if (extractedTags && extractedTags.length > 0) {
      navigator.clipboard.writeText(extractedTags.join('\n'));
      toast({
        title: 'Copié dans le presse-papiers',
        description: `${extractedTags.length} tags ont été copiés.`,
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Extracteur de Tags</CardTitle>
        <CardDescription>
          Lancez ce script pour analyser toutes les épreuves et générer une liste de tags uniques. Vous pourrez ensuite copier cette liste pour la traiter.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && (
          <div className="flex items-center space-x-4">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <div className="flex-1 space-y-2">
                  <p className="text-sm font-medium">Analyse en cours...</p>
                  {progress && (
                      <p className="text-xs text-muted-foreground">
                          {progress.processed} épreuves analysées... {progress.uniqueTags} tags uniques trouvés.
                      </p>
                  )}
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

        {!isLoading && extractedTags && extractedTags.length > 0 && (
          <div className="space-y-2 pt-4">
            <h4 className="font-medium">Tags extraits :</h4>
            <div className="relative">
              <Textarea
                readOnly
                value={extractedTags.join('\n')}
                className="h-64 font-mono text-xs"
              />
              <Button
                size="icon"
                variant="ghost"
                className="absolute right-2 top-2 h-7 w-7"
                onClick={handleCopy}
              >
                <Copy className="h-4 w-4" />
                <span className="sr-only">Copier la liste</span>
              </Button>
            </div>
          </div>
        )}
      </CardContent>
      <CardFooter>
        <Button onClick={handleProcessTags} disabled={isLoading}>
          <Tags className="mr-2 h-4 w-4" />
          {isLoading ? 'Analyse en cours...' : "Lancer l'Extraction des Tags"}
        </Button>
      </CardFooter>
    </Card>
  );
}
