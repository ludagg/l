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
import { Tags, AlertCircle, CheckCircle, Loader2 } from 'lucide-react';
import { useFirestore } from '@/firebase';
import { collection, getDocs, query, writeBatch, doc, orderBy, startAfter, limit, DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import type { Epreuve } from '@/lib/types';

const BATCH_READ_SIZE = 500; // Process 500 documents at a time for reading
const BATCH_WRITE_SIZE = 500; // Firestore's limit for batch writes

export default function TagProcessor() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ processed: number, uniqueTags: number } | null>(null);
  const firestore = useFirestore();

  const handleProcessTags = async () => {
    if (!firestore) {
      setError('Erreur: Service de base de données indisponible.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);
    setProgress({ processed: 0, uniqueTags: 0 });

    const allTags = new Map<string, number>();
    
    try {
      const epreuvesCollection = collection(firestore, 'epreuves');
      
      let lastVisible: QueryDocumentSnapshot<DocumentData> | null = null;
      let isDone = false;
      let totalProcessed = 0;

      // Read all epreuves in batches to avoid overwhelming memory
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
                // Use a Set to get unique tags for this specific document.
                // This ensures we only count each tag once per epreuve.
                const uniqueTagsInEpreuve = new Set(
                    epreuve.tags.map(tag => typeof tag === 'string' ? tag.trim() : '').filter(Boolean)
                );
                
                uniqueTagsInEpreuve.forEach(uniqueTag => {
                    // Increment the count for each unique tag.
                    allTags.set(uniqueTag, (allTags.get(uniqueTag) || 0) + 1);
                });
            }
        });
        
        lastVisible = querySnapshot.docs[querySnapshot.docs.length - 1];
        totalProcessed += querySnapshot.size;
        
        setProgress({ processed: totalProcessed, uniqueTags: allTags.size });
      }

      // Write all tags in batches to avoid hitting Firestore 500-operation limit
      if (allTags.size > 0) {
          const tagsCollection = collection(firestore, 'tags');
          const tagEntries = Array.from(allTags.entries());
          
          for (let i = 0; i < tagEntries.length; i += BATCH_WRITE_SIZE) {
              const batch = writeBatch(firestore);
              const chunk = tagEntries.slice(i, i + BATCH_WRITE_SIZE);
              
              chunk.forEach(([name, count]) => {
                  const docId = name.toLowerCase().replace(/\//g, '_');
                  const tagDoc = doc(tagsCollection, docId);
                  batch.set(tagDoc, { name: name, epreuveCount: count }, { merge: true });
              });
              
              await batch.commit();
          }
      }

      setSuccessMessage(`Opération terminée. ${allTags.size} tags uniques ont été extraits de ${totalProcessed} épreuves et sauvegardés.`);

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


  return (
    <Card>
      <CardHeader>
        <CardTitle>Gestion des Tags</CardTitle>
        <CardDescription>
          Lancez ce script pour analyser toutes les épreuves, extraire les tags uniques, et les sauvegarder dans une collection dédiée pour la recherche.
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
      </CardContent>
      <CardFooter>
        <Button onClick={handleProcessTags} disabled={isLoading}>
          <Tags className="mr-2 h-4 w-4" />
          {isLoading ? 'Analyse en cours...' : 'Extraire et Mettre à Jour les Tags'}
        </Button>
      </CardFooter>
    </Card>
  );
}
