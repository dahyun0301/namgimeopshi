import type { Ingredient, RecipePlan } from '@/types';

const KEYS = {
  ingredients: 'namgim_ingredients',
  plans: 'namgim_plans',
} as const;

function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSet(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function getIngredients(): Ingredient[] {
  return safeGet<Ingredient[]>(KEYS.ingredients, []);
}

export function saveIngredients(items: Ingredient[]): boolean {
  return safeSet(KEYS.ingredients, items);
}

export function getPlans(): RecipePlan[] {
  return safeGet<RecipePlan[]>(KEYS.plans, []);
}

export function savePlans(plans: RecipePlan[]): boolean {
  return safeSet(KEYS.plans, plans);
}
