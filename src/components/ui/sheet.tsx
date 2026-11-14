"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "../language";
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
  layout = "form",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
  layout?: "form" | "preview";
}) {
  const { t } = useTranslation();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay" />
        <Dialog.Content
          className={`sheet-content ${wide ? "sheet-wide" : ""} ${layout === "preview" ? "sheet-preview" : ""}`}
        >
          <div className="sheet-handle" />
          <div className="sheet-heading">
            <div>
              <Dialog.Title>{title}</Dialog.Title>
              <Dialog.Description>
                {description || t("Review the details below.")}
              </Dialog.Description>
            </div>
            <Dialog.Close
              className="icon-button"
              aria-label={t("Close dialog")}
            >
              <X size={20} />
            </Dialog.Close>
          </div>
          <div className="sheet-body">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
