import { Moon, Sun } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/app/theme";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const t = useT("common");

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? t("lightMode") : t("darkMode")}
      className="rounded-full bg-[var(--card)]"
    >
      {theme === "dark" ? <Sun className="h-5 w-5 text-[#F59E0B]" /> : <Moon className="h-5 w-5" />}
    </Button>
  );
}
