import { Toaster as Sonner, type ToasterProps } from "sonner";

export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="top-right"
      richColors
      toastOptions={{
        classNames: {
          toast:
            "rounded-[12px] border border-[var(--border)] bg-[var(--card-solid)] text-[var(--fg)] shadow-xl",
          description: "text-[var(--muted)]",
        },
      }}
      {...props}
    />
  );
}
