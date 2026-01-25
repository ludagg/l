# **App Name**: Sujetexa Scraper

## Core Features:

- Configuration: Configure Firebase Admin SDK for server-side operations, including setting up credentials to interact with Firestore. Replace credential path and database URL placeholders in the initialization script.
- Fetch Total Pages: Retrieve the total number of pages by scraping the first page and parsing the pagination links. Implement a function to dynamically determine the number of pages to scrape from the site. This helps keep the scraper up-to-date.
- Iterative Scraping and Parsing: Create an async function that takes a page number, scrapes all exam entries using Cheerio. The URL parameter must be correctly parameterized.
- Data Storage in Firestore: Store data using batch operations of maximum 500 writes to increase write throughput.
- Scraping Trigger: Build a secure, server-side API endpoint (accessible via POST only) which kicks off the iterative scraping, parsing and storage process.
- Result Logging and display: After completion, display results, including page successes, errors, and aggregate error reporting, which you can query and display from within the administrator UI.

## Style Guidelines:

- Primary color: Dark blue (#1A237E) to evoke a sense of professionalism and trust.
- Background color: Light gray (#F5F5F5) for a clean, readable interface.
- Accent color: Yellow-amber (#FFB300) to highlight important information.
- Headline font: 'Space Grotesk' (sans-serif) for a modern, digital-friendly appearance.
- Body font: 'Inter' (sans-serif) for clean and readable long texts.
- Use consistent and simple icons to represent data points and categories.
- Design a clear, tabular format to display scraped data, enhancing readability and accessibility.