import { NextResponse } from 'next/server';
import axios from 'axios';
import { JSDOM } from 'jsdom';

// For this first test, we will only scrape the first page.
const URL_TO_SCRAPE = 'https://sujetexa.com/';

export const dynamic = 'force-dynamic';

async function scrapePage(url: string) {
  try {
    console.log(`[Scraper] Fetching page: ${url}`);
    const response = await axios.get(url);
    const dom = new JSDOM(response.data);
    const document = dom.window.document;
    const epreuves: any[] = [];

    document.querySelectorAll('article.post').forEach((article) => {
      const titleElement = article.querySelector('h2.entry-title a');
      const titre = titleElement?.textContent?.trim() || 'Titre non trouvé';

      const dateElement = article.querySelector('span.entry-date');
      const date = dateElement?.textContent?.trim() || 'Date non trouvée';
      
      const pdfElement = article.querySelector('div.entry-content a.wp-block-button__link');
      const pdfLink = pdfElement?.getAttribute('href') || '#';

      const categories: string[] = [];
      article.querySelectorAll('a[rel="category tag"]').forEach(cat => {
        categories.push(cat.textContent?.trim() || '');
      });
      
      const scrapedItem = { titre, date, categories, pdfLink };
      console.log(`[Scraper] Found item: ${titre}`);
      epreuves.push(scrapedItem);
    });
    return epreuves;
  } catch (error) {
    console.error(`[Scraper] Error scraping ${url}:`, error);
    // In case of an error, return an empty array to not block the process.
    return [];
  }
}

export async function POST() {
  try {
    console.log('[API] Starting scrape process...');
    
    // For this test, we only scrape the main page.
    const allEpreuves = await scrapePage(URL_TO_SCRAPE);
    
    console.log(`[API] Scraping finished. Found ${allEpreuves.length} items.`);

    // Return the scraped data directly as JSON.
    return NextResponse.json(allEpreuves);

  } catch (error: any) {
    console.error('[API] An error occurred during the scraping process:', error);
    return NextResponse.json(
      { message: 'Une erreur est survenue sur le serveur.', error: error.message },
      { status: 500 }
    );
  }
}
