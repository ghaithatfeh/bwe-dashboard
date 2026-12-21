import {
  FALSE_LABEL,
  SHEET_COLUMNS,
  TRUE_LABEL,
  createCategoryCodec,
  productToRow,
  type ExistingProduct,
  type ParsedSheet,
  type SheetCategory,
  type SheetColumn,
} from "@/lib/productSheet";

const PRODUCTS_SHEET = "Products";
const CATEGORIES_SHEET = "Categories";

/** Blank rows below the data that still get the dropdowns, for new products. */
const EXTRA_VALIDATED_ROWS = 300;

const COLUMN_WIDTHS: Partial<Record<SheetColumn, number>> = {
  code: 16,
  category: 28,
  title_en: 32,
  title_ar: 32,
  title_fr: 32,
  material_en: 22,
  material_ar: 22,
  material_fr: 22,
  colors: 44,
  additional_colors: 18,
};

// ExcelJS is large, so it is only loaded when an import or export happens.
const loadExcel = async () => (await import("exceljs")).default;

/**
 * Builds the .xlsx file for the given products. With no products the result
 * is an empty template. A second sheet lists the categories that can be
 * typed (or picked from the dropdown) in the `category` column.
 */
export const buildProductsWorkbook = async (
  products: ExistingProduct[],
  categories: SheetCategory[],
): Promise<Blob> => {
  const ExcelJS = await loadExcel();
  const workbook = new ExcelJS.Workbook();
  const codec = createCategoryCodec(categories);

  const sheet = workbook.addWorksheet(PRODUCTS_SHEET, {
    views: [{ state: "frozen", xSplit: 1, ySplit: 1 }],
  });
  sheet.columns = SHEET_COLUMNS.map((key) => ({
    header: key,
    key,
    width: COLUMN_WIDTHS[key] ?? 14,
  }));
  sheet.getRow(1).font = { bold: true };
  // Text format keeps codes such as "0012" or "1E5" from being reinterpreted.
  sheet.getColumn("code").numFmt = "@";
  sheet.getColumn("colors").alignment = { wrapText: true, vertical: "top" };

  for (const product of products) sheet.addRow(productToRow(product, codec));

  const reference = workbook.addWorksheet(CATEGORIES_SHEET, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  reference.columns = [
    { header: "category", key: "label", width: 36 },
    { header: "id", key: "id", width: 8 },
    { header: "parent", key: "parent", width: 28 },
    { header: "title_en", key: "title_en", width: 28 },
    { header: "title_ar", key: "title_ar", width: 28 },
    { header: "title_fr", key: "title_fr", width: 28 },
  ];
  reference.getRow(1).font = { bold: true };
  for (const { category, parent, label } of codec.options) {
    reference.addRow({
      label,
      id: category.id,
      parent: parent?.title_en ?? "",
      title_en: category.title_en,
      title_ar: category.title_ar,
      title_fr: category.title_fr,
    });
  }

  // Dropdowns are suggestions only: other accepted spellings (an id, a title
  // in another language) can still be typed.
  const lastRow = products.length + 1 + EXTRA_VALIDATED_ROWS;
  const categoryList =
    codec.options.length > 0
      ? `${CATEGORIES_SHEET}!$A$2:$A$${codec.options.length + 1}`
      : null;
  for (let row = 2; row <= lastRow; row++) {
    if (categoryList) {
      sheet.getCell(row, sheet.getColumn("category").number).dataValidation = {
        type: "list",
        allowBlank: true,
        showErrorMessage: false,
        formulae: [categoryList],
      };
    }
    for (const key of ["is_featured", "top_products"] as const) {
      sheet.getCell(row, sheet.getColumn(key).number).dataValidation = {
        type: "list",
        allowBlank: true,
        showErrorMessage: false,
        formulae: [`"${TRUE_LABEL},${FALSE_LABEL}"`],
      };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
};

/**
 * Reads the product rows out of an .xlsx file: the sheet named "Products",
 * or the first sheet when there is none. Throws if the file is not a
 * readable workbook.
 */
export const readProductsWorkbook = async (
  data: ArrayBuffer,
): Promise<ParsedSheet> => {
  const ExcelJS = await loadExcel();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data);

  const sheet = workbook.getWorksheet(PRODUCTS_SHEET) ?? workbook.worksheets[0];
  if (!sheet) return { headers: [], rows: [] };

  const width = sheet.columnCount;
  const readRow = (rowNumber: number) => {
    const row = sheet.getRow(rowNumber);
    const cells: string[] = [];
    // `text` flattens rich text, formula results and numbers to a string.
    for (let col = 1; col <= width; col++) cells.push(row.getCell(col).text ?? "");
    return cells;
  };

  const rows: ParsedSheet["rows"] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    rows.push({ rowNumber, cells: readRow(rowNumber) });
  }
  return { headers: sheet.rowCount >= 1 ? readRow(1) : [], rows };
};

export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
