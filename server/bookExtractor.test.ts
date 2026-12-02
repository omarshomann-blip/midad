import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { extractBookFromBuffer } from './bookExtractor';

function createMinimalPdfBuffer(textLine: string): Buffer {
  // Build a valid minimal PDF 1.4 containing a Helvetica text stream
  const streamContent = `BT\n/F1 12 Tf\n72 720 Td\n(${textLine}) Tj\nET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

test('extracts embedded text from a real PDF buffer', async () => {
  const pdfBuffer = createMinimalPdfBuffer('Before dawn broke over Aethelhaven');
  const res = await extractBookFromBuffer(pdfBuffer, 'sample.pdf', 'application/pdf');
  assert.equal(res.format, 'pdf');
  assert.equal(res.pageOrChapterCount, 1);
  assert.ok(res.text.includes('Before dawn broke over Aethelhaven'));
});

test('extracts ordered chapters and metadata from a real EPUB zip buffer', async () => {
  const zip = new JSZip();
  zip.file(
    'META-INF/container.xml',
    '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
  );
  zip.file(
    'OEBPS/content.opf',
    '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Harbor Tales</dc:title><dc:creator>E. Vance</dc:creator></metadata><manifest><item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="ch1"/></spine></package>'
  );
  zip.file(
    'OEBPS/ch1.xhtml',
    '<html><body><h1>Chapter One</h1><p>Julian stepped onto the wet flagstones.</p><p>"We leave at dawn," said Clara.</p></body></html>'
  );

  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const res = await extractBookFromBuffer(buf, 'harbor.epub', 'application/epub+zip');
  assert.equal(res.format, 'epub');
  assert.equal(res.title, 'Harbor Tales');
  assert.equal(res.author, 'E. Vance');
  assert.ok(res.text.includes('Julian stepped onto the wet flagstones.'));
  assert.ok(res.text.includes('"We leave at dawn," said Clara.'));
});

test('extracts HTML scene breaks and RTF Unicode cleanly without tags', async () => {
  const htmlRes = await extractBookFromBuffer(
    Buffer.from('<html><head><title>Poem</title></head><body><p>Line one</p><hr/><p>Line two</p></body></html>'),
    'poem.html'
  );
  assert.equal(htmlRes.format, 'html');
  assert.equal(htmlRes.title, 'Poem');
  assert.ok(htmlRes.text.includes('Line one'));
  assert.ok(htmlRes.text.includes('***'));
  assert.ok(htmlRes.text.includes('Line two'));
  assert.equal(htmlRes.integrityReport.integrityStatus, 'verified_complete');

  const rtfRes = await extractBookFromBuffer(
    Buffer.from('{\\rtf1\\ansi First paragraph\\par \\u1605?\\u1583?\\u1575?\\u1583? \\ldblquote Second\\rdblquote}'),
    'notes.rtf'
  );
  assert.equal(rtfRes.format, 'rtf');
  assert.ok(rtfRes.text.includes('First paragraph'));
  assert.ok(rtfRes.text.includes('مداد'));
  assert.ok(rtfRes.text.includes('“Second”'));
});

test('EPUB normalizes #fragment paths and flags missing spine files as incomplete', async () => {
  const zip = new JSZip();
  zip.file(
    'META-INF/container.xml',
    '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
  );
  zip.file(
    'OEBPS/content.opf',
    '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><manifest><item id="ch1" href="./ch1.xhtml#top" media-type="application/xhtml+xml"/><item id="ch2" href="missing.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="ch1"/><itemref idref="ch2"/></spine></package>'
  );
  zip.file('OEBPS/ch1.xhtml', '<html><body><p>Only chapter one exists here.</p></body></html>');

  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const res = await extractBookFromBuffer(buf, 'partial.epub', 'application/epub+zip');
  assert.ok(res.text.includes('Only chapter one exists here.'));
  assert.equal(res.integrityReport.integrityStatus, 'warning_incomplete');
  assert.ok(res.integrityReport.failedPagesOrFiles.includes('OEBPS/missing.xhtml'));
});
