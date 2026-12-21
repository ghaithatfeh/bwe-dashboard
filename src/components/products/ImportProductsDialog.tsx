import { useEffect, useRef, useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Category } from "@/pages/Categories";
import { readProductsWorkbook } from "@/lib/productExcel";
import {
  planImport,
  type ImportIssue,
  type ImportPlan,
} from "@/lib/productSheet";

interface ImportProductsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  onDownloadTemplate: () => void;
  onSuccess: () => void;
}

/** Longest list rendered in the preview; the rest is summarized. */
const MAX_LISTED = 200;

export function ImportProductsDialog({
  open,
  onOpenChange,
  categories,
  onDownloadTemplate,
  onSuccess,
}: ImportProductsDialogProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    if (!open) {
      setFileName(null);
      setPlan(null);
      setFileError(null);
      setDragActive(false);
    }
  }, [open]);

  const handleFile = async (file: File | undefined) => {
    if (!file || reading || importing) return;
    setFileName(file.name);
    setPlan(null);
    setFileError(null);

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setFileError(t("products.import.notXlsx"));
      return;
    }

    setReading(true);
    try {
      let sheet;
      try {
        sheet = await readProductsWorkbook(await file.arrayBuffer());
      } catch {
        setFileError(t("products.import.unreadable"));
        return;
      }

      // Compare against the catalog as it is now, not as it was when the
      // page loaded.
      const { data, error } = await supabase.from("products").select("*");
      if (error) {
        setFileError(t("products.fetchFailed"));
        return;
      }
      setPlan(planImport(sheet, data ?? [], categories));
    } finally {
      setReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleImport = async () => {
    if (!plan) return;
    setImporting(true);
    // One statement, so either every row is saved or none is. Only the sheet
    // fields are sent: images of existing products are left as they are.
    const rows = [...plan.creates, ...plan.updates].map(({ product }) => ({
      ...product,
      colors: product.colors as unknown as Json,
    }));
    const { error } = await supabase
      .from("products")
      .upsert(rows, { onConflict: "code" });
    setImporting(false);

    if (error) {
      toast({
        variant: "destructive",
        title: t("products.import.failed"),
        description: error.message,
      });
      return;
    }

    toast({
      title: t("common.success"),
      description: t("products.import.done", {
        created: plan.creates.length,
        updated: plan.updates.length,
      }),
    });
    onSuccess();
    onOpenChange(false);
  };

  const issueMessage = (issue: ImportIssue): string => {
    const value = issue.value ?? "";
    switch (issue.code) {
      case "required":
        return t("products.import.issues.required");
      case "invalidNumber":
        return t("products.import.issues.invalidNumber", { value });
      case "invalidInteger":
        return t("products.import.issues.invalidInteger", { value });
      case "negative":
        return t("products.import.issues.negative", { value });
      case "invalidBoolean":
        return t("products.import.issues.invalidBoolean", { value });
      case "invalidColors":
        return t("products.import.issues.invalidColors");
      case "unknownCategory":
        return t("products.import.issues.unknownCategory", { value });
      case "ambiguousCategory":
        return t("products.import.issues.ambiguousCategory", { value });
      case "duplicateCode":
        return t("products.import.issues.duplicateCode", { value });
    }
  };

  const fatalMessage = (fatal: NonNullable<ImportPlan["fatal"]>): string => {
    switch (fatal) {
      case "missingCodeColumn":
        return t("products.import.fatal.missingCodeColumn");
      case "duplicateColumn":
        return t("products.import.fatal.duplicateColumn");
      case "noRows":
        return t("products.import.fatal.noRows");
    }
  };

  const changeCount = plan ? plan.creates.length + plan.updates.length : 0;
  const blocked = !plan || !!plan.fatal || plan.issues.length > 0;
  const busy = reading || importing;

  return (
    <Dialog open={open} onOpenChange={(next) => !importing && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{t("products.import.title")}</DialogTitle>
          <DialogDescription>{t("products.import.description")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 overflow-y-auto pe-1">
          <ul className="list-disc ps-5 space-y-1 text-sm text-muted-foreground">
            <li>{t("products.import.ruleCode")}</li>
            <li>{t("products.import.ruleColumns")}</li>
            <li>{t("products.import.ruleImages")}</li>
          </ul>

          <div
            className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
              dragActive ? "border-primary bg-primary/5" : "border-border"
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
          >
            <input
              ref={inputRef}
              type="file"
              id="products-import-file"
              className="hidden"
              accept=".xlsx"
              disabled={busy}
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <label
              htmlFor="products-import-file"
              className="cursor-pointer flex flex-col items-center gap-2"
            >
              {fileName ? (
                <FileSpreadsheet className="h-8 w-8 text-muted-foreground" />
              ) : (
                <Upload className="h-8 w-8 text-muted-foreground" />
              )}
              <p className="text-sm font-medium" dir="auto">
                {reading
                  ? t("products.import.reading")
                  : fileName ?? t("products.import.dropHint")}
              </p>
              <p className="text-xs text-muted-foreground">
                {fileName ? t("products.import.chooseAnother") : t("products.import.format")}
              </p>
            </label>
          </div>

          <Button
            type="button"
            variant="link"
            className="h-auto p-0"
            onClick={onDownloadTemplate}
          >
            {t("products.import.downloadTemplate")}
          </Button>

          {fileError && (
            <p role="alert" className="text-sm text-destructive">
              {fileError}
            </p>
          )}

          {plan?.fatal && (
            <p role="alert" className="text-sm text-destructive">
              {fatalMessage(plan.fatal)}
            </p>
          )}

          {plan && !plan.fatal && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-green-600 hover:bg-green-600">
                  {t("products.import.toCreate", { n: plan.creates.length })}
                </Badge>
                <Badge>{t("products.import.toUpdate", { n: plan.updates.length })}</Badge>
                <Badge variant="secondary">
                  {t("products.import.unchanged", { n: plan.unchanged })}
                </Badge>
                {plan.issues.length > 0 && (
                  <Badge variant="destructive">
                    {t("products.import.problems", { n: plan.issues.length })}
                  </Badge>
                )}
              </div>

              {plan.ignoredHeaders.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  {t("products.import.ignoredColumns")}{" "}
                  <span dir="auto">{plan.ignoredHeaders.join(", ")}</span>
                </p>
              )}

              {plan.issues.length > 0 ? (
                <div role="alert" className="space-y-2">
                  <p className="text-sm text-destructive">
                    {t("products.import.fixFirst")}
                  </p>
                  <ul className="border border-destructive/40 rounded-md divide-y max-h-64 overflow-y-auto text-sm">
                    {plan.issues.slice(0, MAX_LISTED).map((issue, index) => (
                      <li key={index} className="px-3 py-2 flex flex-wrap gap-x-2">
                        <span className="font-medium">
                          {t("products.import.rowLabel", { row: issue.rowNumber })}
                        </span>
                        <span className="font-mono" dir="ltr">
                          {issue.column}
                        </span>
                        <span className="text-muted-foreground">{issueMessage(issue)}</span>
                      </li>
                    ))}
                    {plan.issues.length > MAX_LISTED && (
                      <li className="px-3 py-2 text-muted-foreground">
                        {t("products.import.andMore", { n: plan.issues.length - MAX_LISTED })}
                      </li>
                    )}
                  </ul>
                </div>
              ) : changeCount === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("products.import.nothingToDo")}
                </p>
              ) : (
                <ul className="border rounded-md divide-y max-h-64 overflow-y-auto text-sm">
                  {[...plan.creates, ...plan.updates]
                    .slice(0, MAX_LISTED)
                    .map((change) => (
                      <li
                        key={change.product.code}
                        className="px-3 py-2 flex flex-wrap items-baseline gap-x-2"
                      >
                        <span className="font-medium" dir="ltr">
                          {change.product.code}
                        </span>
                        {change.changed.length === 0 ? (
                          <span className="text-green-700 dark:text-green-500">
                            {t("products.import.newProduct")}
                          </span>
                        ) : (
                          <span className="text-muted-foreground font-mono text-xs" dir="ltr">
                            {change.changed.join(", ")}
                          </span>
                        )}
                      </li>
                    ))}
                  {changeCount > MAX_LISTED && (
                    <li className="px-3 py-2 text-muted-foreground">
                      {t("products.import.andMore", { n: changeCount - MAX_LISTED })}
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={importing}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            onClick={handleImport}
            disabled={blocked || changeCount === 0 || busy}
          >
            {importing
              ? t("products.import.importing")
              : t("products.import.confirm", { n: changeCount })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
