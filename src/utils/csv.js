/** One cell of a CSV file. A text that starts like a formula must not run when the file is opened in Excel. */
export const formatCsvCell = (value) => {
  const text = String(value ?? '');
  const isFormula = typeof value !== 'number' && /^[=+\-@\t\r]/.test(text);
  return `"${(isFormula ? `'${text}` : text).replace(/"/g, '""')}"`;
};
