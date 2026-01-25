export type Epreuve = {
  id: string;
  titre: string;
  date: string;
  categories: string[];
  tags: string[];
  pdfLink: string;
  scrapedAt: Date;
};

export type ScrapingProgress = {
  type: 'progress' | 'complete' | 'error' | 'info';
  message: string;
  totalPages?: number;
  currentPage?: number;
  totalScraped?: number;
};
