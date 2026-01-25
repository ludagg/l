"use client";

import { useState, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import type { ScrapingProgress } from '@/lib/types';
import { Play, Square, Hourglass, AlertCircle, Info, CheckCircle, Terminal } from 'lucide-react';

export default function ScraperDashboard() {
  const [isScraping, setIsScraping] = useState(false);
  const [progress, setProgress] = useState<ScrapingProgress | null>(null);
  const [logs, setLogs] = useState<ScrapingProgress[]>([]);
  const router = useRouter();
  const { toast } = useToast();
  const abortControllerRef = useRef<AbortController | null>(null);

  const addLog = (log: ScrapingProgress) => {
    setLogs((prev) => [log, ...prev]);
  };

  const startScraping = useCallback(async () => {
    if (isScraping) return;

    setIsScraping(true);
    setLogs([]);
    setProgress(null);
    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch('/api/scrape-full', {
        method: 'POST',
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Server responded with ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.substring(6);
            if(data.trim()) {
                try {
                    const parsed: ScrapingProgress = JSON.parse(data);
                    addLog(parsed);
                    if (parsed.type === 'progress') {
                        setProgress(parsed);
                    }
                    if (parsed.type === 'error') {
                        toast({
                            variant: 'destructive',
                            title: 'Scraping Error',
                            description: parsed.message,
                        });
                    }
                } catch (e) {
                    console.error("Failed to parse stream data:", e);
                }
            }
          }
        }
      }

      addLog({ type: 'complete', message: 'Stream finished.' });

    } catch (error: any) {
      if (error.name === 'AbortError') {
        addLog({ type: 'error', message: 'Scraping process was aborted.' });
      } else {
        addLog({ type: 'error', message: `An unexpected error occurred: ${error.message}` });
        toast({
          variant: 'destructive',
          title: 'Critical Error',
          description: error.message,
        });
      }
    } finally {
      setIsScraping(false);
      setProgress(null);
      router.refresh(); // Refresh server components to show new data
    }
  }, [isScraping, router, toast]);

  const stopScraping = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };
  
  const getProgressValue = () => {
    if(!progress || !progress.currentPage || !progress.totalPages) return 0;
    return (progress.currentPage / progress.totalPages) * 100;
  }

  const LogIcon = ({ type }: { type: ScrapingProgress['type'] }) => {
    switch (type) {
      case 'info': return <Info className="h-4 w-4 text-blue-500" />;
      case 'error': return <AlertCircle className="h-4 w-4 text-red-500" />;
      case 'complete': return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'progress': return <Hourglass className="h-4 w-4 animate-spin-slow" />;
      default: return <Terminal className="h-4 w-4" />;
    }
  };

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="font-headline text-2xl">Scraper Control Panel</CardTitle>
        <CardDescription>
          Initiate and monitor the process of scraping exam data from sujetexa.com.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isScraping && progress && (
            <div className='space-y-2'>
                <Progress value={getProgressValue()} className="w-full" />
                <p className='text-sm text-muted-foreground'>{progress.message}</p>
            </div>
        )}
        
        <div className="rounded-md border bg-muted/50 p-4">
          <p className="font-mono text-xs font-semibold text-muted-foreground mb-2">LIVE LOGS</p>
          <ScrollArea className="h-48 w-full">
            <div className="flex flex-col-reverse gap-3 p-1">
                {logs.length === 0 && <p className="text-sm text-muted-foreground text-center p-4">Logs will appear here...</p>}
                {logs.map((log, i) => (
                    <div key={i} className="flex items-start gap-3 text-sm">
                        <LogIcon type={log.type} />
                        <span className="flex-1 text-foreground">{log.message}</span>
                    </div>
                ))}
            </div>
          </ScrollArea>
        </div>

      </CardContent>
      <CardFooter className="flex justify-between items-center">
        <p className="text-xs text-muted-foreground max-w-sm">
          Note: Scraping may take several minutes. The process may be limited by server execution time. This demo run is capped to 10 pages.
        </p>
        {!isScraping ? (
          <Button onClick={startScraping}>
            <Play className="mr-2 h-4 w-4" /> Start Scraping
          </Button>
        ) : (
          <Button variant="destructive" onClick={stopScraping}>
            <Square className="mr-2 h-4 w-4" /> Stop Scraping
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
