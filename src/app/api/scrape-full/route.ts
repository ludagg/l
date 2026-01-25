import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  // The scraping logic has been temporarily disabled to reset the application state.
  // We will rebuild this feature step-by-step.
  return NextResponse.json(
    {
      type: 'info',
      message: 'Scraping feature is currently under reconstruction.',
    },
    { status: 200 }
  );
}
