import { useLocale } from "../lib/i18n";
import * as Dialog from "@radix-ui/react-dialog";
import { Slot } from "@radix-ui/react-slot";
import {
  AlertCircle,
  Hash,
  CalendarDays,
  ToggleLeft,
  CaseSensitive,
  CircleDashed,
  X,
} from "lucide-react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import type { Cell, ColumnKind } from "../services/api";
import { asText, kinds } from "../lib/format";
import appIcon from "../../../src-tauri/icons/128x128.png";

export function Button({
  variant = "secondary",
  asChild,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "secondary" | "primary" | "ghost";
  asChild?: boolean;
}) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      className={"button button-" + variant + " " + className}
      {...props}
    />
  );
}
export function IconButton({
  label,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      className={"icon-button " + className}
      title={label}
      aria-label={label}
      {...props}
    />
  );
}
export function Brand() {
  return (
    <img className="brand-mark" src={appIcon} alt="" width={32} height={32} />
  );
}
export function TypeLabel({ kind }: { kind: ColumnKind }) {
  const { t } = useLocale();
  const Icon = {
    integer: Hash,
    number: Hash,
    category: CaseSensitive,
    boolean: ToggleLeft,
    datetime: CalendarDays,
    empty: CircleDashed,
  }[kind];
  return (
    <span className={"type-label type-" + kind}>
      <Icon size={13} />
      {t(kinds[kind])}
    </span>
  );
}
export function CellText({ value }: { value: Cell }) {
  return value === null ? (
    <span className="null-value">null</span>
  ) : (
    <span title={asText(value)}>{asText(value)}</span>
  );
}
export function PageHeading({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <h1>{title}</h1>
      {action}
    </header>
  );
}
export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      <header className="panel-heading">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Loading({ label }: { label?: string }) {
  const { t } = useLocale();
  return (
    <div role="status" className="loading">
      <span className="spinner" />
      {label ?? t("Loading analysis")}
      <div className="skeleton" aria-hidden="true" />
    </div>
  );
}
export function ErrorState({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  const { t } = useLocale();
  return (
    <div className="notice error" role="alert">
      <AlertCircle size={17} />
      <span>{message}</span>
      {retry && (
        <Button onClick={retry} variant="ghost">
          {t("Retry")}
        </Button>
      )}
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export function Modal({
  open,
  setOpen,
  title,
  description,
  children,
  className = "",
}: {
  open: boolean;
  setOpen: (value: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useLocale();
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content className={"modal " + className}>
          <div className="modal-heading">
            <div>
              <Dialog.Title>{title}</Dialog.Title>
              <Dialog.Description>{description}</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <IconButton label={t("Close dialog")}>
                <X size={17} />
              </IconButton>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Resizer({
  width,
  onResize,
  min,
  max,
  direction = 1,
}: {
  width: number;
  onResize: (width: number) => void;
  min: number;
  max: number;
  direction?: number;
}) {
  const { t } = useLocale();
  const clamp = (value: number) => Math.min(max, Math.max(min, value));
  return (
    <div
      className={
        "resizer " + (direction === 1 ? "resizer-right" : "resizer-left")
      }
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      aria-label={direction === 1 ? t("Resize sidebar") : t("Resize inspector")}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          onResize(
            clamp(width + (event.key === "ArrowRight" ? 12 : -12) * direction),
          );
        }
      }}
      onPointerDown={(event) => {
        event.preventDefault();
        const start = event.clientX;
        const target = event.currentTarget;
        target.setPointerCapture(event.pointerId);
        const move = (update: PointerEvent) =>
          onResize(clamp(width + (update.clientX - start) * direction));
        target.addEventListener("pointermove", move);
        target.addEventListener(
          "lostpointercapture",
          () => target.removeEventListener("pointermove", move),
          { once: true },
        );
      }}
    />
  );
}
export const custom = (values: Record<string, string | number>) =>
  values as CSSProperties;
