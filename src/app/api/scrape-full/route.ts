import { NextResponse } from 'next/server';
import axios from 'axios';
import { JSDOM } from 'jsdom';
import crypto from 'crypto';
import { db } from '@/lib/firebase-admin';
import type { Epreuve, ScrapingProgress } from '@/lib/types';

export const dynamic = 'force-dynamic'; // force dynamic to prevent caching

const TARGET_URL = 'https://sujetexa.com/';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';

function streamResponse(
  callback: (stream: ReadableStreamDefaultController<any>) => Promise<void>
) {
  const stream = new ReadableStream({
    async start(controller) {
      try {
        await callback(controller);
      } catch (error: any) {
        console.error('Streaming Error:', error);
        sendProgress(controller, {
          type: 'error',
          message: `A critical error occurred: ${error.message}`,
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

function sendProgress(
  controller: ReadableStreamDefaultController<any>,
  progress: ScrapingProgress
) {
  try {
    const data = `data: ${JSON.stringify(progress)}\n\n`;
    controller.enqueue(new TextEncoder().encode(data));
  } catch (e) {
    console.error('Failed to send progress', e);
  }
}

async function getTotalPages(controller: ReadableStreamDefaultController<any>) {
  try {
    sendProgress(controller, { type: 'info', message: 'Determining total pages...' });
    const { data } = await axios.get(TARGET_URL, { headers: { 'User-Agent': USER_AGENT } });
    const dom = new JSDOM(data);
    const document = dom.window.document;
    const lastPageLink = document.querySelector('.pagination a.last')?.getAttribute('href');
    if (lastPageLink) {
      const match = lastPageLink.match(/page\/(\d+)\//);
      if (match && match[1]) {
        const total = parseInt(match[1], 10);
        sendProgress(controller, { type: 'info', message: `Found ${total} pages.` });
        return total;
      }
    }
    sendProgress(controller, { type: 'info', message: 'Pagination not found, scraping first page only.' });
    return 1;
  } catch (error) {
    console.error('Error getting total pages:', error);
    sendProgress(controller, { type: 'error', message: 'Could not determine total pages. Scraping first page only.' });
    return 1;
  }
}

async function fetchAndParsePage(
  page: number,
  controller: ReadableStreamDefaultController<any>
): Promise<Epreuve[]> {
  const url = page > 1 ? `${TARGET_URL}index.php/page/${page}/` : TARGET_URL;
  try {
    const { data } = await axios.get(url, { headers: { 'User-Agent': USER_AGENT } });
    const dom = new JSDOM(data);
    const document = dom.window.document;
    const epreuves: Epreuve[] = [];

    document.querySelectorAll('.post').forEach((element) => {
      const title = element.querySelector('.post-title a')?.textContent?.trim();
      if (!title) return;

      const dateMonth = element.querySelector('.post-date .month')?.textContent?.trim() || '';
      const dateDay = element.querySelector('.post-date .day')?.textContent?.trim() || '';
      const date = `${dateMonth} ${dateDay}`;
      
      const categories = Array.from(element.querySelectorAll('.entry-meta .terms a')).map(el => el.textContent?.trim() || '').filter(Boolean);
      const tags = Array.from(element.querySelectorAll('.entry-footer .terms a')).map(el => el.textContent?.trim() || '').filter(Boolean);
      const pdfLink = element.querySelector('.entry-content figure a')?.getAttribute('href') || '';

      const id = crypto.createHash('md5').update(title + date).digest('hex');
      epreuves.push({ id, titre: title, date, categories, tags, pdfLink, scrapedAt: new Date() });
    });
    return epreuves;
  } catch (error: any) {
    sendProgress(controller, {
      type: 'error',
      message: `Failed to fetch or parse page ${page}: ${error.message}`,
    });
    return [];
  }
}

async function storeInFirestore(
  epreuves: Epreuve[],
  controller: ReadableStreamDefaultController<any>
): Promise<number> {
  if (epreuves.length === 0) return 0;
  
  const collectionRef = db.collection('epreuves');
  const batch = db.batch();
  let newDocsCount = 0;

  for (const epreuve of epreuves) {
    const docRef = collectionRef.doc(epreuve.id);
    const doc = await docRef.get();
    if (!doc.exists) {
      batch.set(docRef, epreuve);
      newDocsCount++;
    }
  }

  if (newDocsCount > 0) {
    await batch.commit();
  }
  return newDocsCount;
}

export async function POST() {
  return streamResponse(async (controller) => {
    try {
      sendProgress(controller, { type: 'info', message: 'Starting scraping process...' });
      const totalPages = await getTotalPages(controller);
      let totalScraped = 0;
      
      // For demonstration, let's cap it to 10 pages to avoid timeouts on some platforms.
      // Remove or increase `maxPages` for a full scrape.
      const maxPages = Math.min(totalPages, 10);
      if (totalPages > 10) {
        sendProgress(controller, { type: 'info', message: `Note: Capping scrape to ${maxPages} pages for this run.` });
      }


      for (let page = 1; page <= maxPages; page++) {
        sendProgress(controller, {
          type: 'progress',
          message: `Scraping page ${page} of ${maxPages}...`,
          currentPage: page,
          totalPages: maxPages,
        });

        const epreuves = await fetchAndParsePage(page, controller);
        
        if (epreuves.length > 0) {
          const newCount = await storeInFirestore(epreuves, controller);
          totalScraped += newCount;
          sendProgress(controller, {
            type: 'info',
            message: `Page ${page}: Found ${epreuves.length} items, stored ${newCount} new items.`,
            totalScraped,
          });
        } else {
          sendProgress(controller, { type: 'info', message: `Page ${page}: No items found.` });
        }

        if (page < maxPages) {
          await new Promise(resolve => setTimeout(resolve, 2000)); // 2-second delay
        }
      }

      sendProgress(controller, {
        type: 'complete',
        message: `Scraping complete. Added ${totalScraped} new items to the database.`,
        totalScraped,
      });

    } catch (e: any) {
        sendProgress(controller, {
          type: 'error',
          message: `An error occurred in the main process: ${e.message}`,
        });
        console.error("Scraping process failed:", e);
    }
  });
}
