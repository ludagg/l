import { NextResponse } from 'next/server';
import axios from 'axios';
import { JSDOM } from 'jsdom';
import crypto from 'crypto';
import type { Epreuve } from '@/lib/types';

const BASE_URL = 'https://sujetexa.com/index.php/';

export const dynamic = 'force-dynamic';

const frenchStopWords = new Set(['de', 'la', 'le', 'et', 'à', 'des', 'les', 'en', 'du', 'un', 'une', 'pour', 'avec', 'au', 'aux', 'ce', 'cet', 'cette', 'ces', 'd', 'l', 's', 'n', 'm', 't', 'qu']);

function generateKeywords(title: string): string[] {
    const normalized = title
        .toLowerCase()
        // Remove accents
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        // Remove punctuation
        .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g,"");

    const words = normalized.split(/\s+/);
    const keywords = words
        .filter(word => word.length > 2 && !frenchStopWords.has(word))
        .filter((value, index, self) => self.indexOf(value) === index); // Unique keywords
    return keywords;
}

// This API route now ONLY scrapes data and returns it. It does NOT interact with Firestore.
async function scrapePage(url: string) {
  try {
    console.log(`[Scraper API] Fetching page: ${url}`);
    const response = await axios.get(url);
    const dom = new JSDOM(response.data);
    const document = dom.window.document;
    
    // The return type includes the ID and keywords, which will be generated here.
    const epreuves: Omit<Epreuve, 'scrapedAt'>[] = [];

    document.querySelectorAll('div.post').forEach((article) => {
      const titleElement = article.querySelector('h2.post-title a');
      const titre = titleElement?.textContent?.trim() || 'Titre non trouvé';

      const month = article.querySelector('.post-date .month')?.textContent?.trim() || '';
      const day = article.querySelector('.post-date .day')?.textContent?.trim() || '';
      const date = `${month} ${day}`.trim() || 'Date non trouvée';
      
      const pdfElement = article.querySelector('.entry-content figure.wp-block-image a');
      const pdfLink = pdfElement?.getAttribute('href') || '#';

      const categories: string[] = [];
      article.querySelectorAll('.entry-meta .terms a.term-category').forEach(cat => {
        categories.push(cat.textContent?.trim() || '');
      });

      const tags: string[] = [];
       article.querySelectorAll('.entry-footer .terms a.term-tagpost_tag').forEach(tag => {
        tags.push(tag.textContent?.trim() || '');
      });
      
      if (titre !== 'Titre non trouvé' && pdfLink !== '#') {
        // Create a unique ID for the document on the server.
        const id = crypto.createHash('md5').update(titre + date).digest('hex');
        const titreKeywords = generateKeywords(titre);
        
        const scrapedItem = { id, titre, date, categories, tags, pdfLink, titreKeywords };
        console.log(`[Scraper API] Found item: ${titre}`);
        epreuves.push(scrapedItem);
      }
    });
    return epreuves;
  } catch (error) {
    console.error(`[Scraper API] Error scraping ${url}:`, error);
    // If axios returns a 404, we can assume the page doesn't exist.
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      console.log(`[Scraper API] Page not found at ${url}`);
      return []; // Return empty array, not an error
    }
    // For other errors, re-throw to be caught by the handler in POST.
    throw error;
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const page = body.page || 1;

    // sujetexa.com seems to redirect /index.php/ to the root /
    // So for page 1, we use the root. For other pages, we use the path.
    const urlToScrape = page === 1 ? 'https://sujetexa.com/' : `${BASE_URL}page/${page}/`;
    
    console.log(`[API] Starting scrape process for page: ${page} at ${urlToScrape}`);
    
    const allEpreuves = await scrapePage(urlToScrape);
    
    console.log(`[API] Scraping finished. Found ${allEpreuves.length} items. Returning to client.`);

    // Return the scraped data directly to the client.
    return NextResponse.json(allEpreuves);

  } catch (error: any) {
    console.error('[API] An error occurred during the scrape process:', error);
    if (error instanceof SyntaxError) {
        return NextResponse.json(
            { message: 'Requête invalide. Le corps doit être au format JSON.'},
            { status: 400 }
        );
    }
    return NextResponse.json(
      { message: 'Une erreur est survenue sur le serveur lors du scraping.', error: error.message },
      { status: 500 }
    );
  }
}
