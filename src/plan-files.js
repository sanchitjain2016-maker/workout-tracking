export const fileTypes = '.txt,.md,.markdown,.json,.docx,.pdf';

async function fromWord(file) {
  const {default: mammoth} = await import('mammoth/mammoth.browser.js');
  const {value} = await mammoth.convertToHtml({arrayBuffer: await file.arrayBuffer()});
  const document = new DOMParser().parseFromString(value, 'text/html');
  return [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,tr')].flatMap((node) => {
    if (node.tagName === 'TR') return [`| ${[...node.cells].map((cell) => cell.textContent.trim()).join(' | ')} |`];
    if (node.closest('table') || node.closest('li') !== (node.tagName === 'LI' ? node : null)) return [];
    if (/^H[1-6]$/.test(node.tagName)) return [`${'#'.repeat(Number(node.tagName[1]))} ${node.textContent}`];
    return [node.textContent];
  }).join('\n');
}

async function fromPdf(file) {
  const [{getDocument, GlobalWorkerOptions}, {default: workerUrl}] = await Promise.all([
    import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({data: await file.arrayBuffer(), isEvalSupported: false});
  try {
    const document = await task.promise;
    if (document.numPages > 50) throw new Error('Choose a PDF with 50 pages or fewer.');
    const pages = [];
    for (let index = 1; index <= document.numPages; index += 1) {
      const page = await document.getPage(index);
      const {items} = await page.getTextContent();
      const rows = [];
      for (const item of items) {
        if (!item.str?.trim()) continue;
        const x = item.transform[4];
        const y = item.transform[5];
        let row = rows.find((row) => Math.abs(row.y - y) < 2.5);
        if (!row) {row = {y, items: []}; rows.push(row);}
        row.items.push({x, end: x + item.width, text: item.str.trim()});
      }
      pages.push(rows.sort((a, b) => b.y - a.y).map((row) => {
        const cells = [];
        let end = -1000;
        for (const item of row.items.sort((a, b) => a.x - b.x)) {
          if (item.x - end > 18) cells.push(item.text);
          else cells[cells.length - 1] += ` ${item.text}`;
          end = item.end;
        }
        return cells.length >= 3 && /^\d/.test(cells[1]) ? `| ${cells.join(' | ')} |` : cells.join(' ');
      }).join('\n'));
    }
    return pages.join('\n');
  } finally { await task.destroy(); }
}

export async function readPlanFile(file) {
  const extension = file.name.split('.').at(-1).toLowerCase();
  if (!fileTypes.split(',').includes(`.${extension}`)) throw new Error('Choose a TXT, Markdown, JSON, Word, or PDF workout plan.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a plan file smaller than 5 MB.');
  const text = extension === 'docx' ? await fromWord(file) : extension === 'pdf' ? await fromPdf(file) : await file.text();
  if (!text.trim()) throw new Error('No text was found in this file. Paste your plan or use a text-based copy.');
  if (text.length > 150000) throw new Error('This plan is too long. Split it into smaller files.');
  return text;
}
