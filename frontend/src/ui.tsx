import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X, RotateCcw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
export function Header({
  name,
  desc,
  action,
}: {
  name: string;
  desc: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        <h1>{name}</h1>
        <p>{desc}</p>
      </div>
      {action}
    </header>
  );
}
export function Panel({
  name,
  desc,
  action,
  children,
  className = "",
}: {
  name: string;
  desc?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      <header>
        <div>
          <h2>{name}</h2>
          {desc && <p>{desc}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
export function State({
  error,
  retry,
}: {
  error?: Error | null;
  retry?: () => void;
}) {
  return error ? (
    <div className="empty" role="alert">
      <strong>Couldn’t load this workspace</strong>
      <p>{error.message}</p>
      <button onClick={retry}>
        <RotateCcw size={14} />
        Retry
      </button>
    </div>
  ) : (
    <div role="status" aria-label="Loading workspace" className="skeleton">
      <i />
      <i />
      <i />
    </div>
  );
}
export function Select({
  label,
  value,
  options,
  onChange,
  all,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (s: string) => void;
  all?: string;
}) {
  return (
    <label className="select-label">
      <span>{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {all && <option value="">{all}</option>}
        {options.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </label>
  );
}
export function Dialog({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      className={drawer ? "drawer" : "dialog"}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const b = ref.current.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            close();
        }
      }}
    >
      <motion.div
        initial={reduced ? false : drawer ? { x: 32 } : { opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: "spring", damping: 30, stiffness: 310 }}
      >
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label="Close dialog" onClick={close}>
            <X size={17} />
          </button>
        </header>
        {children}
      </motion.div>
    </dialog>,
    document.body,
  );
}
