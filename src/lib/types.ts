export type Epreuve = {
  id: string;
  titre: string;
  date: string;
  categories: string[];
  tags: string[];
  pdfLink: string;
  scrapedAt: Date;
};

// ScrapingProgress type removed as the component using it is disabled.
