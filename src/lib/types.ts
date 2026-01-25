export type Epreuve = {
  id: string;
  titre: string;
  date: string;
  categories: string[];
  tags: string[];
  pdfLink: string;
  scrapedAt: string; // Storing as ISO string
};

export type ScrapingProgress = {
  total: number;
  scraped: number;
  currentUrl: string;
};
