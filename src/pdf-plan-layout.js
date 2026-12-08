const weekday = /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Day\s+\d+)\b/i;

function joinWrapped(lines) {
  return lines.reduce((text, line) => text.endsWith('-') && /^[a-z]/.test(line) ? text + line : [text, line].filter(Boolean).join(' '), '');
}

function makeRows(items) {
  const rows = [];
  for (const item of items) {
    if (!item.str?.trim()) continue;
    const [,,,, x, y] = item.transform;
    let row = rows.find((row) => Math.abs(row.y - y) < 2.5);
    if (!row) { row = {y, items: []}; rows.push(row); }
    row.items.push({x, end: x + item.width, height: item.height, text: item.str.trim()});
  }
  return rows.sort((a, b) => b.y - a.y).map((row) => {
    const cells = [];
    for (const item of row.items.sort((a, b) => a.x - b.x)) {
      const previous = cells.at(-1);
      if (previous && item.x - previous.end <= 12) {
        previous.text += ` ${item.text}`;
        previous.end = item.end;
        previous.height = Math.max(previous.height, item.height);
      } else cells.push(item);
    }
    return {y: row.y, cells, text: cells.map((cell) => cell.text).join(' | ')};
  });
}

function readTable(rows) {
  const headerIndex = rows.findIndex(({cells}) => cells.some((cell) => /^exercise(?: name)?$/i.test(cell.text))
    && cells.some((cell) => /^sets?$/i.test(cell.text)) && cells.some((cell) => /^(?:target )?reps?$/i.test(cell.text)));
  if (headerIndex < 0) return null;
  const headings = rows[headerIndex].cells;
  const exercise = headings.findIndex((cell) => /^exercise(?: name)?$/i.test(cell.text));
  const sets = headings.findIndex((cell) => /^sets?$/i.test(cell.text));
  const reps = headings.findIndex((cell) => /^(?:target )?reps?$/i.test(cell.text));
  const notes = headings.findIndex((cell) => /^(?:execution focus|notes?|cues?|instructions?)$/i.test(cell.text));
  const centers = headings.map((cell) => (cell.x + cell.end) / 2);
  const boundaries = centers.slice(1).map((center, index) => (center + centers[index]) / 2);
  const columns = (row) => {
    const values = headings.map(() => []);
    for (const cell of row.cells) {
      const column = boundaries.findIndex((edge) => cell.x < edge);
      values[column < 0 ? values.length - 1 : column].push(cell.text);
    }
    return values.map((parts) => parts.join(' '));
  };
  const body = rows.slice(headerIndex + 1);
  const anchors = [];
  for (const row of body) {
    const values = columns(row);
    if (!/^\d{1,2}(?:\s*[-–—]\s*\d{1,2})?$/.test(values[sets]) || !/^\d/.test(values[reps])) continue;
    if ((anchors.at(-1)?.y ?? rows[headerIndex].y) - row.y > 90) break;
    anchors.push({y: row.y, values, height: Math.max(...row.cells.map((cell) => cell.height))});
  }
  if (!anchors.length) return null;

  const last = anchors.at(-1);
  const bottom = last.y - Math.max(last.height * 2.2, 14);
  const tableRows = body.filter((row) => row.y >= bottom);
  const exerciseRows = anchors.map((anchor, index) => {
    const above = index ? (anchors[index - 1].y + anchor.y) / 2 : rows[headerIndex].y;
    const below = index + 1 < anchors.length ? (anchors[index + 1].y + anchor.y) / 2 : bottom;
    const band = tableRows.filter((row) => row.y < above && row.y >= below).map(columns);
    return [joinWrapped(band.map((values) => values[exercise]).filter(Boolean)), anchor.values[sets], anchor.values[reps],
      notes < 0 ? '' : joinWrapped(band.map((values) => values[notes]).filter(Boolean))];
  });
  const before = rows.slice(0, headerIndex);
  let titleIndex = before.findLastIndex((row) => weekday.test(row.text));
  if (titleIndex < 0) titleIndex = before.findLastIndex((row) => row.cells.length === 1 && row.cells[0].height > 14);
  const firstTitle = before[titleIndex];
  const titleHeight = firstTitle?.cells[0].height;
  let titleEnd = titleIndex + 1;
  while (firstTitle && before[titleEnd]?.cells.length === 1 && Math.abs(before[titleEnd].cells[0].height - titleHeight) < 1) titleEnd += 1;
  return {
    title: firstTitle ? joinWrapped(before.slice(titleIndex, titleEnd).map((row) => row.text)) : '',
    rows: exerciseRows,
    notes: [...before.slice(0, Math.max(titleIndex, 0)), ...before.slice(titleEnd), ...body.filter((row) => row.y < bottom)].map((row) => row.text),
  };
}

export function pdfPlanText(pages) {
  const rowsByPage = pages.map(({items}) => makeRows(items));
  const runningTitle = rowsByPage[0]?.[0]?.text;
  const hasRunningTitle = runningTitle && rowsByPage.length > 1 && rowsByPage.slice(1).every((rows) => rows[0]?.text === runningTitle);
  const cleaned = rowsByPage.map((rows, index) => hasRunningTitle ? rows.slice(1).filter((row) => row.y > pages[index].height * 0.07) : rows);
  const tables = cleaned.map(readTable);
  if (!tables.some(Boolean)) return cleaned.flatMap((rows) => rows.map((row) => {
    const cells = row.cells.map((cell) => cell.text);
    return cells.length >= 3 && /^\d/.test(cells[1]) ? `| ${cells.join(' | ')} |` : cells.join(' ');
  })).join('\n');

  const planName = hasRunningTitle ? runningTitle : '';
  const quote = (line) => `> ${line}`;
  const generalNotes = cleaned.flatMap((rows, index) => tables[index] ? [] : rows.map((row) => quote(row.text)));
  const workouts = tables.flatMap((table, index) => {
    if (!table) return [];
    return [
      ...(table.title || !tables.slice(0, index).some(Boolean) ? [`## ${table.title || 'Workout 1'}`] : []),
      '| Exercise | Sets | Reps | Notes |',
      ...table.rows.map((values) => `| ${values.map((value) => value.replaceAll('|', '/')).join(' | ')} |`),
      ...table.notes.map(quote),
    ];
  });
  return [...(planName ? [`# ${planName}`] : []), ...generalNotes, ...workouts].join('\n');
}
