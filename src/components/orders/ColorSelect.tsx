import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { type ProductColor, getColorName, getColorSwatchStyle } from "@/lib/colors";
import { useTranslation } from "react-i18next";
import { useLanguage } from "@/i18n";

export function ColorLabel({ color }: { color: ProductColor }) {
  const { lang } = useLanguage();
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span className="h-4 w-4 shrink-0 rounded-full border" style={getColorSwatchStyle(color.value)} />
      {getColorName(color, lang)}
    </span>
  );
}

interface ColorSelectProps {
  colors: ProductColor[];
  /** A color value, or "" when none is chosen yet. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function ColorSelect({ colors, value, onChange, disabled }: ColorSelectProps) {
  const { t } = useTranslation();
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger className="h-8 w-40" aria-label={t("orders.color")}>
        <SelectValue placeholder={t("orders.chooseColor")} />
      </SelectTrigger>
      <SelectContent>
        {colors.map((color) => (
          <SelectItem key={color.value} value={color.value}>
            <ColorLabel color={color} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
