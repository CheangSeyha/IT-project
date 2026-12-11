'use client';

import React, { useState, useRef, useEffect, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check, X } from 'lucide-react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}

export interface CustomSelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  variant?: 'default' | 'blue' | 'indigo' | 'ghost';
  size?: 'sm' | 'md';
  clearable?: boolean;
  clearLabel?: string;
  leadingIcon?: React.ReactNode;
  className?: string;
  dropdownClassName?: string;
  disabled?: boolean;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  placement: 'bottom' | 'top';
}

const VIEWPORT_PADDING = 8;
const MENU_ESTIMATED_HEIGHT = 240;

export function CustomSelect<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  ariaLabel,
  id,
  variant = 'default',
  size = 'md',
  clearable = false,
  clearLabel = 'Clear selection',
  leadingIcon,
  className = '',
  dropdownClassName = '',
  disabled = false,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [menuPosition, setMenuPosition] = useState<MenuPosition>({
    top: 0,
    left: 0,
    width: 200,
    placement: 'bottom',
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;

  useEffect(() => {
    setMounted(true);
  }, []);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const hasEmptyOption = options.some((opt) => opt.value === '');
  const showClear = clearable && !disabled && value !== '' && hasEmptyOption;
  const isActiveValue = value !== '';

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl || typeof window === 'undefined') return;

    const rect = triggerEl.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const shouldFlipTop = spaceBelow < MENU_ESTIMATED_HEIGHT && spaceAbove > spaceBelow;

    const maxLeft = Math.max(VIEWPORT_PADDING, window.innerWidth - rect.width - VIEWPORT_PADDING);
    const clampedLeft = Math.min(Math.max(VIEWPORT_PADDING, rect.left), maxLeft);

    setMenuPosition({
      top: shouldFlipTop ? rect.top - 6 : rect.bottom + 6,
      left: clampedLeft,
      width: rect.width,
      placement: shouldFlipTop ? 'top' : 'bottom',
    });
  }, []);

  const openMenu = useCallback(() => {
    if (disabled || options.length === 0) return;
    updatePosition();
    const initialIdx = selectedIndex >= 0 ? selectedIndex : 0;
    setHighlightedIndex(initialIdx);
    setIsOpen(true);
  }, [disabled, options.length, selectedIndex, updatePosition]);

  const closeMenu = useCallback((returnFocus = false) => {
    setIsOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const handleSelectOption = useCallback(
    (opt: SelectOption<T>) => {
      onChange(opt.value);
      closeMenu(true);
    },
    [onChange, closeMenu]
  );

  // Keep menu anchored on scroll / resize while open
  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  // Close when clicking outside both trigger container and portal menu
  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inMenu = menuRef.current?.contains(target);
      if (!inTrigger && !inMenu) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [isOpen]);

  // Keep highlighted item visible inside scrollable listbox
  useEffect(() => {
    if (!isOpen) return;
    const optionEl = optionRefs.current[highlightedIndex];
    optionEl?.scrollIntoView?.({ block: 'nearest' });
  }, [highlightedIndex, isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || options.length === 0) return;

    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        if (!isOpen) {
          openMenu();
        } else {
          setHighlightedIndex((prev) => (prev + 1) % options.length);
        }
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        if (!isOpen) {
          openMenu();
        } else {
          setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
        }
        break;
      }
      case 'Home': {
        if (isOpen) {
          e.preventDefault();
          setHighlightedIndex(0);
        }
        break;
      }
      case 'End': {
        if (isOpen) {
          e.preventDefault();
          setHighlightedIndex(options.length - 1);
        }
        break;
      }
      case 'Enter':
      case ' ': {
        e.preventDefault();
        if (!isOpen) {
          openMenu();
        } else if (options[highlightedIndex]) {
          handleSelectOption(options[highlightedIndex]);
        }
        break;
      }
      case 'Escape': {
        if (isOpen) {
          e.preventDefault();
          closeMenu(true);
        }
        break;
      }
      case 'Tab': {
        if (isOpen) {
          setIsOpen(false);
        }
        break;
      }
      default:
        break;
    }
  };

  const sizeClasses =
    size === 'sm'
      ? variant === 'ghost'
        ? 'py-1.5 pl-2.5 text-xs'
        : 'py-2 pl-3 text-xs'
      : 'py-2.5 pl-3.5 text-xs';

  const rightPaddingClass = showClear ? 'pr-14' : variant === 'ghost' ? 'pr-7' : 'pr-9';

  const variantClasses = (() => {
    if (variant === 'ghost') {
      return `bg-transparent hover:bg-slate-100/80 rounded-xl font-bold text-slate-700 hover:text-slate-900 ${
        isOpen ? 'bg-slate-100/90 text-slate-900' : ''
      }`;
    }
    if (variant === 'blue') {
      return isActiveValue
        ? 'bg-white border border-blue-400 ring-2 ring-blue-500/10 rounded-xl text-blue-950 font-semibold shadow-2xs'
        : 'bg-white border border-blue-200/80 hover:border-blue-300 rounded-xl text-slate-800 font-medium';
    }
    if (variant === 'indigo') {
      return isActiveValue
        ? 'bg-white border border-indigo-400 ring-2 ring-indigo-500/10 rounded-xl text-indigo-950 font-semibold shadow-2xs'
        : 'bg-white border border-indigo-200/80 hover:border-indigo-300 rounded-xl text-slate-800 font-medium';
    }
    return isActiveValue
      ? 'bg-blue-50/35 hover:bg-blue-50/50 border border-blue-300 rounded-xl text-blue-950 font-semibold shadow-2xs'
      : 'bg-slate-50/80 hover:bg-white border border-slate-200 rounded-xl text-slate-800 font-medium';
  })();

  const focusClasses =
    variant === 'indigo'
      ? 'focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15'
      : 'focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15';

  const displayIcon = leadingIcon ?? selectedOption?.icon;

  return (
    <div ref={containerRef} className={`relative ${variant === 'ghost' ? 'inline-block' : 'w-full'} ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (isOpen ? closeMenu(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`w-full flex items-center gap-2 text-left transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${sizeClasses} ${rightPaddingClass} ${variantClasses} ${focusClasses}`}
      >
        {displayIcon && <span className="shrink-0 flex items-center">{displayIcon}</span>}
        <span className="truncate leading-relaxed flex-1">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
      </button>

      {showClear && (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={(e) => {
            e.stopPropagation();
            onChange('' as T);
            if (isOpen) closeMenu(false);
          }}
          className="absolute right-8 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
        >
          <X className="w-3 h-3" />
        </button>
      )}

      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 transition-transform duration-200 ${
          variant === 'ghost' ? 'right-1.5' : 'right-3'
        } ${isOpen ? 'rotate-180 text-blue-600' : ''}`}
      >
        <ChevronDown className="w-4 h-4" />
      </span>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                ref={menuRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel || placeholder}
                initial={{ opacity: 0, y: menuPosition.placement === 'top' ? 4 : -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: menuPosition.placement === 'top' ? 4 : -4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: 'easeOut' }}
                style={{
                  position: 'fixed',
                  top: menuPosition.top,
                  left: menuPosition.left,
                  minWidth: menuPosition.width,
                  transform: menuPosition.placement === 'top' ? 'translateY(-100%)' : undefined,
                }}
                className={`bg-white/98 backdrop-blur-xl rounded-2xl border border-slate-200/90 shadow-[0_18px_40px_-10px_rgba(15,23,42,0.16),0_4px_12px_rgba(15,23,42,0.06)] p-1.5 max-h-64 overflow-y-auto z-[9999] ${dropdownClassName}`}
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;
                  const selectedStyle =
                    variant === 'indigo'
                      ? 'bg-indigo-50 text-indigo-700 font-bold'
                      : 'bg-blue-50 text-blue-700 font-bold';

                  return (
                    <button
                      key={opt.value || '__empty__'}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelectOption(opt)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2.5 transition-colors leading-relaxed cursor-pointer ${
                        isSelected
                          ? selectedStyle
                          : isHighlighted
                          ? 'bg-slate-100/90 text-slate-900 font-medium'
                          : 'text-slate-700 hover:bg-slate-100/80 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 flex-1">
                        {opt.icon && (
                          <span
                            className={`shrink-0 flex items-center ${
                              isSelected
                                ? variant === 'indigo'
                                  ? 'text-indigo-600'
                                  : 'text-blue-600'
                                : 'text-slate-400'
                            }`}
                          >
                            {opt.icon}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{opt.label}</span>
                          {opt.description && (
                            <span className="block text-[0.7rem] text-slate-400 font-normal truncate">
                              {opt.description}
                            </span>
                          )}
                        </span>
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
