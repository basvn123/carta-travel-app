/**
 * A tap on a row of the day's Share sheet. A row whose file has to be made
 * keeps the sheet open until the file is there; a row that makes none (no
 * pass, a second tap) answers null and closes at once, as every other row.
 * A sheet closed by hand in the meantime, and maybe opened again, is left
 * alone: `isOpen` is that of the sheet that was tapped.
 */
export async function tapShareRow(row, isOpen, close) {
  if (row.busy) return;
  const file = row.onClick();
  if (row.file && file) await file;
  if (!row.keep && isOpen()) close();
}
