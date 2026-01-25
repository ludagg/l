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

export type UserProfile = {
  id: string;
  email: string;
  displayName?: string;
  createdAt: string; // Storing as ISO string
};

export type Favorite = {
  savedAt: string; // Storing as ISO string
};

export type Tag = {
  name: string;
  epreuveCount: number;
};
