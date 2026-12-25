// csv.js: build a CSV file safely.
// Cells starting with = + - @ (or tab/CR) are prefixed with ' so spreadsheet apps do not run them as
// formulas ("CSV injection"), and every cell is quoted.

const DANGEROUS_START = /^[=+\-@\t\r]/;

export function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (DANGEROUS_START.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCSV(header, rows) {
  return [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
