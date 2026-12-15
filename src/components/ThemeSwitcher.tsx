"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { THEME_OPTIONS, getThemeMeta, type AppTheme } from "@/lib/theme";
import { useTheme } from "@/components/ThemeProvider";

interface ThemeSwitcherProps {
  variant?: "icon" | "sidebar" | "grid";
  align?: "right" | "left";
}

export function ThemeSwitcher({
  variant = "icon",
  align = "right",
}: ThemeSwitcherProps) {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeMeta = getThemeMeta(theme);

  useEffect(() => {
    if (!open) return;

    function handleOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  if (variant === "grid") {
    return (
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-strong)]">
            <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
            Tema de la aplicación
          </span>
          <span className="text-[11px] text-[var(--text-secondary)]">
            {activeMeta.name}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {THEME_OPTIONS.map((option) => {
            const isSelected = option.id === theme;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setTheme(option.id)}
                className="touch-manipulation flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition"
                style={{
                  backgroundColor: option.surfaceHex,
                  borderColor: isSelected ? option.accentHex : option.borderHex,
                  color: option.textHex,
                  boxShadow: isSelected
                    ? `0 0 0 1px ${option.accentHex}`
                    : undefined,
                }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border"
                    style={{
                      backgroundColor: option.accentHex,
                      borderColor: option.bgHex,
                    }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{option.name}</p>
                    <p
                      className="truncate text-[10px] opacity-75"
                      style={{ color: option.textHex }}
                    >
                      {option.subtitle}
                    </p>
                  </div>
                </div>
                {isSelected && (
                  <Check
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: option.accentHex }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const handleSelect = (nextTheme: AppTheme) => {
    setTheme(nextTheme);
    setOpen(false);
  };

  if (variant === "sidebar") {
    return (
      <div ref={containerRef} className="relative w-full">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={`Cambiar tema (${activeMeta.name})`}
          title={`Tema: ${activeMeta.name}`}
          className="touch-manipulation flex w-full items-center justify-center gap-4 rounded-full px-3.5 py-3 text-[17px] text-[var(--text-primary)] transition hover:bg-[var(--bg-surface)] xl:justify-start"
        >
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
            style={{
              backgroundColor: activeMeta.surfaceHex,
              borderColor: activeMeta.accentHex,
            }}
          >
            <Palette
              className="h-3.5 w-3.5"
              style={{ color: activeMeta.accentHex }}
            />
          </span>
          <span className="hidden truncate font-medium xl:inline">
            Tema · {activeMeta.name}
          </span>
        </button>

        {open && (
          <div
            role="menu"
            aria-label="Selector de tema"
            className="absolute bottom-full left-0 z-50 mb-2 w-64 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 shadow-2xl"
          >
            <p className="px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-[var(--text-secondary)] uppercase">
              Apariencia de Tuiter
            </p>
            <div className="space-y-1">
              {THEME_OPTIONS.map((option) => {
                const isSelected = option.id === theme;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => handleSelect(option.id)}
                    className={`touch-manipulation flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                      isSelected
                        ? "bg-[var(--accent-soft)]"
                        : "hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
                        style={{
                          backgroundColor: option.bgHex,
                          borderColor: option.borderHex,
                        }}
                      >
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: option.accentHex }}
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[var(--text-strong)]">
                          {option.name}
                        </p>
                        <p className="truncate text-[10px] text-[var(--text-secondary)]">
                          {option.subtitle}
                        </p>
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={`Cambiar tema visual (${activeMeta.name})`}
        title={`Tema: ${activeMeta.name}`}
        className="touch-manipulation inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-strong)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
      >
        <Palette className="h-4 w-4 text-[var(--accent)]" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Selector de tema"
          className={`absolute top-full z-50 mt-2 w-60 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 shadow-2xl ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          <p className="px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-[var(--text-secondary)] uppercase">
            Tema visual
          </p>
          <div className="space-y-1">
            {THEME_OPTIONS.map((option) => {
              const isSelected = option.id === theme;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => handleSelect(option.id)}
                  className={`touch-manipulation flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                    isSelected
                      ? "bg-[var(--accent-soft)]"
                      : "hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
                      style={{
                        backgroundColor: option.bgHex,
                        borderColor: option.borderHex,
                      }}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: option.accentHex }}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[var(--text-strong)]">
                        {option.name}
                      </p>
                      <p className="truncate text-[10px] text-[var(--text-secondary)]">
                        {option.subtitle}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
