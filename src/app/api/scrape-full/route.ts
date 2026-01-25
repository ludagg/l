import { NextResponse } from 'next/server';
import axios from 'axios';
import { JSDOM } from 'jsdom';
import crypto from 'crypto';
import { db } from '@/lib/firebase-admin';
import type { Epreuve } from '@/lib/types';

const URL_TO_SCRAPE = 'https://sujetexa.com/';

export const dynamic = 'force-dynamic';

async function scrapePage(url: string) {
  try {
    console.log(`[Scraper] Fetching page: ${url}`);
    const response = await axios.get(url);
    const dom = new JSDOM(response.data);
    const document = dom.window.document;
    const epreuves: Omit<Epreuve, 'id' | 'scrapedAt'>[] = [];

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
        const scrapedItem = { titre, date, categories, tags, pdfLink };
        console.log(`[Scraper] Found item: ${titre}`);
        epreuves.push(scrapedItem);
      }
    });
    return epreuves;
  } catch (error) {
    console.error(`[Scraper] Error scraping ${url}:`, error);
    return [];
  }
}

export async function POST() {
  try {
    console.log('[API] Starting scrape and save process...');
    
    const allEpreuves = await scrapePage(URL_TO_SCRAPE);
    
    console.log(`[API] Scraping finished. Found ${allEpreuves.length} items. Now saving to Firestore...`);

    if (allEpreuves.length === 0) {
      return NextResponse.json({
        message: 'Aucune nouvelle épreuve trouvée sur la page.',
        count: 0,
      });
    }

    const batch = db.batch();
    let savedCount = 0;

    for (const item of allEpreuves) {
      // Crée un ID unique pour éviter les doublons
      const id = crypto.createHash('md5').update(item.titre + item.date).digest('hex');
      const docRef = db.collection('epreuves').doc(id);

      const epreuveData: Epreuve = {
        id,
        ...item,
        scrapedAt: new Date().toISOString(),
      };
      
      batch.set(docRef, epreuveData, { merge: true });
      savedCount++;
      console.log(`[API] Queued for saving: ${item.titre}`);
    }

    await batch.commit();
    console.log(`[API] Successfully saved ${savedCount} items to Firestore.`);

    return NextResponse.json({
      message: `Opération terminée. ${savedCount} épreuves ont été enregistrées dans la base de données.`,
      count: savedCount,
    });

  } catch (error: any) {
    console.error('[API] An error occurred during the scrape and save process:', error);
    // Log l'erreur complète pour le débogage
    console.error(error);
    return NextResponse.json(
      { message: 'Une erreur est survenue sur le serveur lors de la sauvegarde.', error: error.message },
      { status: 500 }
    );
  }
}
