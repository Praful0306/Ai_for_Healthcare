import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";

export interface QrCodeProps {
  value: string;
  size?: number;
  className?: string;
}

export function QrCode({ value, size = 140, className }: QrCodeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center justify-center rounded-[12px] bg-white p-2.5 shadow-xs",
        className,
      )}
    >
      <QRCodeSVG value={value} size={size} level="M" bgColor="#FFFFFF" fgColor="#0F172A" />
    </div>
  );
}
