import { NextResponse, NextRequest } from 'next/server';
import axios from 'axios';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const pdfUrl = searchParams.get('url');

  if (!pdfUrl) {
    return new NextResponse('Missing URL parameter', { status: 400 });
  }

  try {
    const response = await axios.get(pdfUrl, {
      responseType: 'arraybuffer', // Important to get the file as a buffer
    });
    
    const buffer = Buffer.from(response.data, 'binary');

    // Try to extract filename from URL
    const filename = pdfUrl.substring(pdfUrl.lastIndexOf('/') + 1) || 'epreuve.pdf';
    
    // Fallback if filename is weird
    const safeFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;

    const headers = new Headers();
    headers.set('Content-Type', 'application/pdf');
    headers.set('Content-Disposition', `attachment; filename="${safeFilename}"`);

    return new NextResponse(buffer, { headers });

  } catch (error) {
    console.error(`[Download API] Error fetching PDF from ${pdfUrl}:`, error);
    if (axios.isAxiosError(error) && error.response) {
      return new NextResponse(`Failed to fetch PDF. Status: ${error.response.status}`, { status: error.response.status });
    }
    return new NextResponse('An internal error occurred while fetching the PDF.', { status: 500 });
  }
}
