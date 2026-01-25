import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { FileText } from 'lucide-react';

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur-sm">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-3">
            <FileText className="h-7 w-7 text-primary" />
            <h1 className="font-headline text-2xl font-bold tracking-tight">
              Sujetexa Scraper
            </h1>
          </div>
        </div>
      </header>

      <main className="container mx-auto p-4 py-8 md:p-8">
        <Card>
          <CardHeader>
            <CardTitle>Prêt à commencer</CardTitle>
            <CardDescription>
              L'application a été réinitialisée à un état de base stable. Nous
              allons maintenant reconstruire les fonctionnalités, étape par
              étape.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p>Prochaine étape : afficher les données de Firestore.</p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
