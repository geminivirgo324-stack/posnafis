import { BaseUnit, PurchaseUnit } from '../types';

export function formatIDR(amount: number): string {
  const integerAmount = Math.round(Number.isFinite(amount) ? amount : 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(integerAmount);
}

export function formatJakartaDateTime(value: unknown): string {
  const date = toDate(value);
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatJakartaTime(value: unknown): string {
  const date = toDate(value);
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatJakartaDayKey(value: unknown): string {
  const date = toDate(value) || new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  return parts;
}

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === 'object' && 'seconds' in value) {
    return new Date(Number((value as { seconds: number }).seconds) * 1000);
  }
  return null;
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getDefaultConversion(purchaseUnit: PurchaseUnit, baseUnit: BaseUnit): number {
  if (purchaseUnit === 'kg' && baseUnit === 'g') return 1000;
  if (purchaseUnit === 'L' && baseUnit === 'ml') return 1000;
  if (purchaseUnit === baseUnit) return 1;
  if (purchaseUnit === 'box' && baseUnit === 'pcs') return 24;
  return 1;
}

export function computeRecipeCostPerServing(
  items: { quantity: number; costPerBaseUnit: number }[]
): number {
  const sum = items.reduce((acc, item) => acc + item.quantity * item.costPerBaseUnit, 0);
  return Math.max(0, Math.round(sum));
}
