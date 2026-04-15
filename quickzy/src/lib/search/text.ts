const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "for",
  "fresh",
  "in",
  "of",
  "or",
  "the",
  "to",
  "with",
]);

export const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const normalizeSearchText = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const tokenizeSearchText = (value: string) => {
  const normalized = normalizeSearchText(value);
  if (!normalized) return [];

  return normalized
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length > 0 && (token.length > 1 || !STOP_WORDS.has(token)));
};

export const uniqueStrings = (values: string[]) => [...new Set(values.filter(Boolean))];

export const createEdgeNgrams = (value: string, min = 2, max = 8) => {
  const normalized = normalizeSearchText(value).replace(/\s+/g, "");
  if (!normalized) return [];

  const grams: string[] = [];
  const upperBound = Math.min(max, normalized.length);
  for (let size = min; size <= upperBound; size += 1) {
    grams.push(normalized.slice(0, size));
  }
  return grams;
};

export const createCharacterNgrams = (value: string, size = 3) => {
  const normalized = normalizeSearchText(value).replace(/\s+/g, "");
  if (!normalized) return [];
  if (normalized.length <= size) return [normalized];

  const grams: string[] = [];
  for (let index = 0; index <= normalized.length - size; index += 1) {
    grams.push(normalized.slice(index, index + size));
  }
  return uniqueStrings(grams);
};

export const parsePriceNumber = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return 0;

  const numeric = Number.parseFloat(value.replace(/[^\d.]+/g, ""));
  return Number.isFinite(numeric) ? numeric : 0;
};

export const overlapRatio = (left: string[], right: string[]) => {
  if (!left.length || !right.length) return 0;
  const rightSet = new Set(right);
  const overlapCount = left.filter((token) => rightSet.has(token)).length;
  return overlapCount / Math.max(left.length, right.length);
};

export const damerauLevenshtein = (left: string, right: string) => {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;

  const rows = left.length + 1;
  const cols = right.length + 1;
  const matrix = Array.from({ length: rows }, () => Array<number>(cols).fill(0));

  for (let row = 0; row < rows; row += 1) matrix[row][0] = row;
  for (let col = 0; col < cols; col += 1) matrix[0][col] = col;

  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = left[row - 1] === right[col - 1] ? 0 : 1;

      matrix[row][col] = Math.min(
        matrix[row - 1][col] + 1,
        matrix[row][col - 1] + 1,
        matrix[row - 1][col - 1] + cost,
      );

      if (
        row > 1 &&
        col > 1 &&
        left[row - 1] === right[col - 2] &&
        left[row - 2] === right[col - 1]
      ) {
        matrix[row][col] = Math.min(matrix[row][col], matrix[row - 2][col - 2] + cost);
      }
    }
  }

  return matrix[rows - 1][cols - 1];
};

export const similarityFromDistance = (left: string, right: string) => {
  if (!left || !right) return 0;
  const distance = damerauLevenshtein(left, right);
  const maxLength = Math.max(left.length, right.length);
  if (maxLength === 0) return 1;
  return Math.max(0, 1 - distance / maxLength);
};

export const buildSearchVocabulary = (values: Iterable<string>) => {
  const vocabulary = new Set<string>();
  for (const value of values) {
    for (const token of tokenizeSearchText(value)) {
      vocabulary.add(token);
    }
  }
  return vocabulary;
};
