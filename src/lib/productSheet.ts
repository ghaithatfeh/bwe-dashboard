import {
  SENTINEL_COLOR_NAMES,
  normalizeColors,
  type ProductColor,
} from "@/lib/colors";

/**
 * Spreadsheet format shared by the product export and import.
 *
 * Headers are the stable keys below (not translated) so a file exported in
 * one dashboard language can be imported in another. Rows are matched to
 * existing products by `code`, which is unique in the database.
 */
export const SHEET_COLUMNS = [
  "code",
  "category",
  "title_en",
  "title_ar",
  "title_fr",
  "material_en",
  "material_ar",
  "material_fr",
  "length",
  "weight",
  "diameter",
  "quantity_bag",
  "quantity_box",
  "price",
  "colors",
  "additional_colors",
  "is_featured",
  "top_products",
] as const;

export type SheetColumn = (typeof SHEET_COLUMNS)[number];

const REQUIRED_TEXT = [
  "title_en",
  "title_ar",
  "title_fr",
  "material_en",
  "material_ar",
  "material_fr",
] as const;
const OPTIONAL_DECIMAL = ["length", "weight", "diameter", "price"] as const;
const REQUIRED_INT = ["quantity_bag", "quantity_box"] as const;
const BOOLEAN = ["is_featured", "top_products"] as const;

/** Every column a new product must have a value for. */
const REQUIRED_ON_CREATE: SheetColumn[] = [
  "category",
  ...REQUIRED_TEXT,
  ...REQUIRED_INT,
];

export const TRUE_LABEL = "yes";
export const FALSE_LABEL = "no";

/** The product fields the spreadsheet can set (everything except images). */
export interface SheetProduct {
  code: string;
  category_id: number;
  title_en: string;
  title_ar: string;
  title_fr: string;
  material_en: string;
  material_ar: string;
  material_fr: string;
  length: number | null;
  weight: number | null;
  diameter: number | null;
  price: number | null;
  quantity_bag: number;
  quantity_box: number;
  colors: ProductColor[];
  additional_colors: number;
  is_featured: boolean;
  top_products: boolean;
}

/** What the sheet needs to know about an existing product. */
export type ExistingProduct = Omit<
  SheetProduct,
  "colors" | "additional_colors" | "is_featured" | "top_products"
> & {
  colors: unknown;
  additional_colors: number | null;
  is_featured: boolean | null;
  top_products: boolean | null;
};

export interface SheetCategory {
  id: number;
  title_en: string;
  title_ar: string;
  title_fr: string;
  parent_id: number | null;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

const normalizeKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/\s*>\s*/g, " > ")
    .replace(/\s+/g, " ");

export interface CategoryCodec {
  /** Text written to the `category` cell for a category id. */
  label: (id: number) => string;
  /** Resolves a `category` cell back to an id. */
  resolve: (cell: string) => number | "unknown" | "ambiguous";
  /** Subcategories with their labels, for the reference sheet. */
  options: { category: SheetCategory; parent: SheetCategory | null; label: string }[];
}

/**
 * Products belong to subcategories. A subcategory is written as its English
 * title when that is unique, as "Parent > Child" when it is not, and as its
 * id as a last resort. Reading accepts an id, a title in any language, or a
 * "Parent > Child" path.
 */
export const createCategoryCodec = (categories: SheetCategory[]): CategoryCodec => {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const subcategories = categories.filter((c) => c.parent_id !== null);

  const lookup = new Map<string, Set<number>>();
  const addKey = (key: string, id: number) => {
    const k = normalizeKey(key);
    if (!k) return;
    if (!lookup.has(k)) lookup.set(k, new Set());
    lookup.get(k)!.add(id);
  };

  for (const c of subcategories) {
    const parent = byId.get(c.parent_id as number);
    for (const lang of ["en", "ar", "fr"] as const) {
      const title = c[`title_${lang}`];
      if (!title) continue;
      addKey(title, c.id);
      const parentTitle = parent?.[`title_${lang}`];
      if (parentTitle) addKey(`${parentTitle} > ${title}`, c.id);
    }
  }

  const isUnique = (key: string) => lookup.get(normalizeKey(key))?.size === 1;

  const labels = new Map<number, string>();
  for (const c of subcategories) {
    const parent = byId.get(c.parent_id as number);
    const path = parent ? `${parent.title_en} > ${c.title_en}` : "";
    // A purely numeric title would be read back as an id.
    const usable = (label: string) => isUnique(label) && !/^\d+$/.test(label.trim());
    if (usable(c.title_en)) labels.set(c.id, c.title_en.trim());
    else if (path && usable(path)) labels.set(c.id, path);
    else labels.set(c.id, String(c.id));
  }

  return {
    label: (id) => labels.get(id) ?? String(id),
    resolve: (cell) => {
      const text = cell.trim();
      if (/^\d+$/.test(text)) {
        const id = Number(text);
        return byId.has(id) ? id : "unknown";
      }
      const ids = lookup.get(normalizeKey(text));
      if (!ids) return "unknown";
      if (ids.size > 1) return "ambiguous";
      return [...ids][0];
    },
    options: subcategories.map((category) => ({
      category,
      parent: byId.get(category.parent_id as number) ?? null,
      label: labels.get(category.id) as string,
    })),
  };
};

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

/**
 * One color per line: `value | English name | Arabic name | French name`.
 * The names are optional.
 */
export const formatColors = (colors: ProductColor[]): string =>
  colors
    .map((c) => {
      const names = [c.name_en, c.name_ar, c.name_fr].map((n) => n.trim());
      while (names.length && !names[names.length - 1]) names.pop();
      return [c.value, ...names].join(" | ");
    })
    .join("\n");

/**
 * Returns null when the cell is malformed. A color written without names
 * keeps the names it already has on the product.
 */
export const parseColors = (
  cell: string,
  existing: ProductColor[] = [],
): ProductColor[] | null => {
  const result: ProductColor[] = [];
  const seen = new Set<string>();
  for (const entry of cell.split(/[\n;]/)) {
    if (!entry.trim()) continue;
    const parts = entry.split("|").map((p) => p.trim());
    const value = parts[0].toLowerCase();
    if (!value || /\s/.test(value) || parts.length > 4 || seen.has(value)) return null;
    seen.add(value);
    if (parts.length === 1) {
      const known =
        existing.find((c) => c.value === value) ?? SENTINEL_COLOR_NAMES[value];
      result.push({
        value,
        name_en: known?.name_en ?? "",
        name_ar: known?.name_ar ?? "",
        name_fr: known?.name_fr ?? "",
      });
    } else {
      result.push({
        value,
        name_en: parts[1] ?? "",
        name_ar: parts[2] ?? "",
        name_fr: parts[3] ?? "",
      });
    }
  }
  return result;
};

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export type SheetCell = string | number | null;

export const productToRow = (
  product: ExistingProduct,
  codec: CategoryCodec,
): Record<SheetColumn, SheetCell> => ({
  code: product.code,
  category: codec.label(product.category_id),
  title_en: product.title_en,
  title_ar: product.title_ar,
  title_fr: product.title_fr,
  material_en: product.material_en,
  material_ar: product.material_ar,
  material_fr: product.material_fr,
  length: product.length,
  weight: product.weight,
  diameter: product.diameter,
  quantity_bag: product.quantity_bag,
  quantity_box: product.quantity_box,
  price: product.price,
  colors: formatColors(normalizeColors(product.colors)),
  additional_colors: product.additional_colors ?? 0,
  is_featured: product.is_featured ? TRUE_LABEL : FALSE_LABEL,
  top_products: product.top_products ? TRUE_LABEL : FALSE_LABEL,
});

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export interface ParsedSheet {
  /** Header cells as written in the file, in order. */
  headers: string[];
  rows: {
    /** 1-based row number in the spreadsheet, for error messages. */
    rowNumber: number;
    /** Cell text, aligned with `headers`. */
    cells: string[];
  }[];
}

export type ImportIssueCode =
  | "required"
  | "invalidNumber"
  | "invalidInteger"
  | "negative"
  | "invalidBoolean"
  | "invalidColors"
  | "unknownCategory"
  | "ambiguousCategory"
  | "duplicateCode";

export interface ImportIssue {
  rowNumber: number;
  column: SheetColumn;
  code: ImportIssueCode;
  /** The offending cell text, when there is one. */
  value?: string;
}

export interface ImportChange {
  rowNumber: number;
  product: SheetProduct;
  /** Columns whose value differs from the stored product (updates only). */
  changed: SheetColumn[];
}

export interface ImportPlan {
  /** Set when the file cannot be read as a product sheet at all. */
  fatal: "missingCodeColumn" | "duplicateColumn" | "noRows" | null;
  /** Recognized columns present in the file. Only these are written. */
  columns: SheetColumn[];
  /** Headers that are not product columns and were ignored. */
  ignoredHeaders: string[];
  creates: ImportChange[];
  updates: ImportChange[];
  unchanged: number;
  issues: ImportIssue[];
}

const parseDecimal = (text: string): number | null => {
  let t = text.replace(/\s/g, "");
  // "12,5" as written in French and Arabic locales.
  if (/^-?\d+,\d+$/.test(t)) t = t.replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

const TRUE_VALUES = new Set(["yes", "y", "true", "1", "oui", "x", "نعم"]);
const FALSE_VALUES = new Set(["no", "n", "false", "0", "non", "لا"]);

const fromExisting = (p: ExistingProduct): SheetProduct => ({
  code: p.code,
  category_id: p.category_id,
  title_en: p.title_en,
  title_ar: p.title_ar,
  title_fr: p.title_fr,
  material_en: p.material_en,
  material_ar: p.material_ar,
  material_fr: p.material_fr,
  length: p.length,
  weight: p.weight,
  diameter: p.diameter,
  price: p.price,
  quantity_bag: p.quantity_bag,
  quantity_box: p.quantity_box,
  colors: normalizeColors(p.colors),
  additional_colors: p.additional_colors ?? 0,
  is_featured: p.is_featured ?? false,
  top_products: p.top_products ?? false,
});

const blankProduct = (code: string): SheetProduct => ({
  code,
  category_id: 0,
  title_en: "",
  title_ar: "",
  title_fr: "",
  material_en: "",
  material_ar: "",
  material_fr: "",
  length: null,
  weight: null,
  diameter: null,
  price: null,
  quantity_bag: 0,
  quantity_box: 0,
  colors: [],
  additional_colors: 0,
  is_featured: false,
  top_products: false,
});

const fieldOf = (column: SheetColumn): keyof SheetProduct =>
  column === "category" ? "category_id" : column;

/**
 * Cells are trimmed when read, so text (color names included) is compared
 * trimmed on both sides: a stored value with a stray leading or trailing
 * space is not a change.
 */
const trimStrings = (_key: string, value: unknown) =>
  typeof value === "string" ? value.trim() : value;

const sameValue = (a: unknown, b: unknown) => {
  if (typeof a === "string" && typeof b === "string") return a.trim() === b.trim();
  return typeof a === "object" || typeof b === "object"
    ? JSON.stringify(a, trimStrings) === JSON.stringify(b, trimStrings)
    : a === b;
};

/**
 * Validates a parsed spreadsheet against the current catalog and works out
 * what importing it would do. Nothing is written here.
 *
 * Only the columns present in the file are touched: a file with just `code`
 * and `price` updates prices and leaves everything else alone. Within a
 * present column, an empty cell clears the value (or fails if the field is
 * required). Products that are not in the file are left untouched.
 */
export const planImport = (
  sheet: ParsedSheet,
  existingProducts: ExistingProduct[],
  categories: SheetCategory[],
): ImportPlan => {
  const plan: ImportPlan = {
    fatal: null,
    columns: [],
    ignoredHeaders: [],
    creates: [],
    updates: [],
    unchanged: 0,
    issues: [],
  };

  const columnIndex = new Map<SheetColumn, number>();
  sheet.headers.forEach((header, index) => {
    const key = header.trim().toLowerCase().replace(/\s+/g, "_");
    if (!key) return;
    if ((SHEET_COLUMNS as readonly string[]).includes(key)) {
      if (columnIndex.has(key as SheetColumn)) plan.fatal = "duplicateColumn";
      columnIndex.set(key as SheetColumn, index);
    } else {
      plan.ignoredHeaders.push(header.trim());
    }
  });
  plan.columns = SHEET_COLUMNS.filter((c) => columnIndex.has(c));

  if (plan.fatal) return plan;
  if (!columnIndex.has("code")) {
    plan.fatal = "missingCodeColumn";
    return plan;
  }

  const rows = sheet.rows.filter((r) => r.cells.some((c) => c.trim()));
  if (rows.length === 0) {
    plan.fatal = "noRows";
    return plan;
  }

  const codec = createCategoryCodec(categories);
  const existingByCode = new Map(existingProducts.map((p) => [p.code, p]));
  const seenCodes = new Set<string>();

  for (const row of rows) {
    const issues: ImportIssue[] = [];
    const fail = (column: SheetColumn, code: ImportIssueCode, value?: string) =>
      issues.push({ rowNumber: row.rowNumber, column, code, value });
    const cell = (column: SheetColumn) =>
      (row.cells[columnIndex.get(column) as number] ?? "").trim();

    const code = cell("code");
    if (!code) {
      fail("code", "required");
    } else if (seenCodes.has(code)) {
      fail("code", "duplicateCode", code);
    }
    seenCodes.add(code);

    const stored = existingByCode.get(code);
    const base = stored ? fromExisting(stored) : blankProduct(code);
    const product: SheetProduct = { ...base };

    for (const column of plan.columns) {
      if (column === "code") continue;
      const text = cell(column);

      if (column === "category") {
        if (!text) {
          fail(column, "required");
          continue;
        }
        const resolved = codec.resolve(text);
        if (resolved === "unknown") fail(column, "unknownCategory", text);
        else if (resolved === "ambiguous") fail(column, "ambiguousCategory", text);
        else product.category_id = resolved;
      } else if ((REQUIRED_TEXT as readonly string[]).includes(column)) {
        if (!text) fail(column, "required");
        else product[column as (typeof REQUIRED_TEXT)[number]] = text;
      } else if ((OPTIONAL_DECIMAL as readonly string[]).includes(column)) {
        const field = column as (typeof OPTIONAL_DECIMAL)[number];
        if (!text) {
          product[field] = null;
          continue;
        }
        const n = parseDecimal(text);
        if (n === null) fail(column, "invalidNumber", text);
        else if (n < 0) fail(column, "negative", text);
        else product[field] = n;
      } else if (column === "additional_colors" || (REQUIRED_INT as readonly string[]).includes(column)) {
        const field = column as (typeof REQUIRED_INT)[number] | "additional_colors";
        if (!text) {
          if (column === "additional_colors") product[field] = 0;
          else fail(column, "required");
          continue;
        }
        const n = parseDecimal(text);
        if (n === null || !Number.isInteger(n)) fail(column, "invalidInteger", text);
        else if (n < 0) fail(column, "negative", text);
        else product[field] = n;
      } else if ((BOOLEAN as readonly string[]).includes(column)) {
        const field = column as (typeof BOOLEAN)[number];
        const key = text.toLowerCase();
        if (!text || FALSE_VALUES.has(key)) product[field] = false;
        else if (TRUE_VALUES.has(key)) product[field] = true;
        else fail(column, "invalidBoolean", text);
      } else if (column === "colors") {
        const colors = parseColors(text, base.colors);
        if (colors === null) fail(column, "invalidColors", text);
        else product.colors = colors;
      }
    }

    if (!stored && code) {
      for (const column of REQUIRED_ON_CREATE) {
        if (!columnIndex.has(column)) fail(column, "required");
      }
    }

    if (issues.length > 0) {
      plan.issues.push(...issues);
      continue;
    }

    if (!stored) {
      plan.creates.push({ rowNumber: row.rowNumber, product, changed: [] });
      continue;
    }

    const changed = plan.columns.filter(
      (column) =>
        column !== "code" &&
        !sameValue(product[fieldOf(column)], base[fieldOf(column)]),
    );
    if (changed.length === 0) plan.unchanged += 1;
    else plan.updates.push({ rowNumber: row.rowNumber, product, changed });
  }

  return plan;
};
