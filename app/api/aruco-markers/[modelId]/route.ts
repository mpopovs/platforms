import { NextRequest, NextResponse } from 'next/server';

import { generateArucoMarkerSVG } from '@/lib/aruco-markers';
import { rejectUnlessStaff } from '@/lib/auth';
import { escapeHtml } from '@/lib/qr-codes';
import { getMarkerIdBase, getViewerModel } from '@/lib/viewers';

const SIZE = 200;
const GAP = 20;
const ROW = SIZE + 50;

/** GET: a model's four corner markers as one SVG file, for making a worksheet in another program. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ modelId: string }> }) {
  const rejected = await rejectUnlessStaff();
  if (rejected) return rejected;

  const model = await getViewerModel((await params).modelId);
  if (!model) return NextResponse.json({ error: 'Model not found' }, { status: 404 });

  const base = getMarkerIdBase(model);
  // Marker numbers run clockwise from the top left corner.
  const corners = [
    { label: 'Top Left', id: base, column: 0, row: 0 },
    { label: 'Top Right', id: base + 1, column: 1, row: 0 },
    { label: 'Bottom Right', id: base + 2, column: 1, row: 1 },
    { label: 'Bottom Left', id: base + 3, column: 0, row: 1 },
  ];
  const width = SIZE * 2 + GAP * 3;
  const height = 50 + ROW * 2;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial, sans-serif" text-anchor="middle">
  <rect width="100%" height="100%" fill="white"/>
  <text x="${width / 2}" y="30" font-size="18" font-weight="bold">${escapeHtml(model.name)} - ArUco Markers</text>
${corners
  .map(
    ({ label, id, column, row }) => `  <g transform="translate(${GAP + column * (SIZE + GAP)}, ${50 + row * ROW})">
    ${generateArucoMarkerSVG(id, SIZE)}
    <text x="${SIZE / 2}" y="${SIZE + 18}" font-size="14">${label}</text>
    <text x="${SIZE / 2}" y="${SIZE + 34}" font-size="12" fill="#666">ID: ${id}</text>
  </g>`
  )
  .join('\n')}
</svg>`;

  return new NextResponse(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Content-Disposition': `attachment; filename="aruco-markers-${model.name.replace(/[^a-zA-Z0-9-_]/g, '_')}.svg"`,
    },
  });
}
