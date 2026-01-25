import { NextResponse } from 'next/server';
import axios from 'axios';
import { JSDOM } from 'jsdom';
import crypto from 'crypto';
import { db } from '@/lib/firebase-admin';
import type { Epreuve } from '@/lib/types';

export const dynamic = 'force-dynamic';

const BASE_URL = 'https://sujetexa.com/';

async function getPageLinks() {
  const response = await axios.get(BASE_URL);
  const dom = new JSDOM(response.data);
  const document = dom.window.document;
  const links: string[] = [];
  document.querySelectorAll('a.page-numbers').forEach((el) => {
    const href = el.getAttribute('href');
    if (href && !links.includes(href)) {
      links.push(href);
    }
  });
  // Ensure we get the last page number correctly
  const lastPageLink = links[links.length - 2]; // Second to last is usually the highest number before 'Next'
  const lastPageNumber = lastPageLink ? parseInt(lastPageLink.split('/')[4] || '1') : 1;
  
  const allPages = [BASE_URL];
  for(let i = 2; i <= lastPageNumber; i++) {
    allPages.push(`${BASE_URL}page/${i}/`);
  }
  
  return allPages;
}

async function scrapePage(url: string): Promise<Omit<Epreuve, 'id' | 'scrapedAt'>[]> {
  try {
    const response = await axios.get(url);
    const dom = new JSDOM(response.data);
    const document = dom.window.document;
    const epreuves: Omit<Epreuve, 'id' | 'scrapedAt'>[] = [];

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

      const tags: string[] = [];
      article.querySelectorAll('a[rel="tag"]').forEach(tag => {
        tags.push(tag.textContent?.trim() || '');
      });
      
      epreuves.push({ titre, date, categories, tags, pdfLink });
    });
    return epreuves;
  } catch (error) {
    console.error(`Erreur lors du scraping de ${url}:`, error);
    return [];
  }
}

export async function POST() {
  try {
    console.log('Début du scraping...');
    const pageUrls = await getPageLinks();
    let allEpreuves: Epreuve[] = [];

    for (const url of pageUrls) {
      console.log(`Scraping de la page: ${url}`);
      const epreuvesFromPage = await scrapePage(url);
      const now = new Date().toISOString();

      epreuvesFromPage.forEach((epreuve) => {
        const id = crypto.createHash('md5').update(epreuve.titre + epreuve.date).digest('hex');
        allEpreuves.push({ ...epreuve, id, scrapedAt: now });
      });
    }
    
    console.log(`Scraping terminé. ${allEpreuves.length} épreuves trouvées. Sauvegarde dans Firestore...`);

    const batch = db.batch();
    const epreuvesCollection = db.collection('epreuves');

    allEpreuves.forEach(epreuve => {
      const docRef = epreuvesCollection.doc(epreuve.id);
      batch.set(docRef, epreuve);
    });

    await batch.commit();
    console.log('Sauvegarde dans Firestore terminée.');

    return NextResponse.json({
      message: `${allEpreuves.length} épreuves ont été scrapées et sauvegardées avec succès.`,
      count: allEpreuves.length,
    });
  } catch (error: any) {
    console.error('Une erreur est survenue lors du processus de scraping:', error);
    return NextResponse.json(
      { message: 'Une erreur est survenue sur le serveur.', error: error.message },
      { status: 500 }
    );
  }
}
