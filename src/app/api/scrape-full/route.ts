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

    // Using the structure provided by the user: div.post
    document.querySelectorAll('div.post').forEach((article) => {
      const titleElement = article.querySelector('h2.post-title a');
      const titre = titleElement?.textContent?.trim() || 'Titre non trouvé';

      // Date is split into month and day
      const month = article.querySelector('.post-date .month')?.textContent?.trim() || '';
      const day = article.querySelector('.post-date .day')?.textContent?.trim() || '';
      const date = `${month} ${day}`.trim() || 'Date non trouvée';
      
      // PDF link is inside a figure
      const pdfElement = article.querySelector('.entry-content figure.wp-block-image a');
      const pdfLink = pdfElement?.getAttribute('href') || '#';

      const categories: string[] = [];
      // Category is in post-meta
      article.querySelectorAll('.entry-meta .terms a.term-category').forEach(cat => {
        categories.push(cat.textContent?.trim() || '');
      });

      const tags: string[] = [];
      // Tags are in the entry-footer
       article.querySelectorAll('.entry-footer .terms a.term-tagpost_tag').forEach(tag => {
        tags.push(tag.textContent?.trim() || '');
      });
      
      const scrapedItem = { titre, date, categories, tags, pdfLink };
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
