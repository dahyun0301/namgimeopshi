export interface SelectedIngredient {
  id: string;
  name: string;
  remainingPct: number;
  daysLeft: number; // unknown ingredients are excluded before calling API
}

export interface PlanMealUse {
  ingredientId: string;
  pct: number;
}

export interface PlanMeal {
  day: number;
  title: string;
  steps: string[];
  uses: PlanMealUse[];
}

export interface ApiPlan {
  meals: PlanMeal[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * When attempt 2 fails only due to pct overflow, scale each ingredient's
 * per-meal pct proportionally so the cumulative total equals the budget.
 * Other rule violations are not touched — caller must re-validate.
 */
export function adjustPcts(plan: ApiPlan, selected: SelectedIngredient[]): ApiPlan {
  const budgetMap = new Map(selected.map(s => [s.id, s.remainingPct]));

  // Total usage per ingredient across all meals
  const totals = new Map<string, number>();
  for (const meal of plan.meals) {
    for (const use of meal.uses) {
      totals.set(use.ingredientId, (totals.get(use.ingredientId) ?? 0) + use.pct);
    }
  }

  // Scale factors only for ingredients that exceed their budget
  const scale = new Map<string, number>();
  for (const [id, total] of totals) {
    const budget = budgetMap.get(id);
    if (budget !== undefined && total > budget) {
      scale.set(id, budget / total);
    }
  }

  if (scale.size === 0) return plan;

  // Apply floor-scaled pcts (always ≥ 1 to stay a positive integer)
  const newMeals: PlanMeal[] = plan.meals.map(meal => ({
    ...meal,
    uses: meal.uses.map(use => {
      const f = scale.get(use.ingredientId);
      if (f === undefined) return use;
      return { ...use, pct: Math.max(1, Math.floor(use.pct * f)) };
    }),
  }));

  // Final clamp: cap cumulative total so it never exceeds budget
  for (const [id] of scale) {
    const budget = budgetMap.get(id)!;
    let cum = 0;
    for (const meal of newMeals) {
      for (const use of meal.uses) {
        if (use.ingredientId !== id) continue;
        if (cum + use.pct > budget) {
          use.pct = Math.max(1, budget - cum);
        }
        cum += use.pct;
      }
    }
  }

  return { meals: newMeals };
}

/** Returns true when every error message is a pct-overflow message. */
export function isPctOverflowOnly(errors: string[]): boolean {
  return errors.length > 0 && errors.every(e => e.includes('사용량 합계'));
}

export function validatePlan(
  plan: ApiPlan,
  selected: SelectedIngredient[],
  mealCount: number,
): ValidationResult {
  const errors: string[] = [];
  const selectedMap = new Map(selected.map(s => [s.id, s]));

  // Rule 1: meal count must match request
  if (plan.meals.length !== mealCount) {
    errors.push(`끼니 수 불일치: 요청 ${mealCount}개, 응답 ${plan.meals.length}개`);
  }

  // Cumulative usage per ingredient across all meals
  const cumUsage = new Map<string, number>();

  for (const meal of plan.meals) {
    for (const use of meal.uses) {
      // Rule 2: ingredientId must be in the selected list
      const ing = selectedMap.get(use.ingredientId);
      if (!ing) {
        errors.push(`선택하지 않은 재료 ID: ${use.ingredientId}`);
        continue;
      }

      // Rule 4: ingredient must be available on day k (daysLeft >= k-1)
      if (ing.daysLeft < meal.day - 1) {
        errors.push(
          `${ing.name}: ${meal.day}번째 끼니에 사용 불가 (남은 일수 ${ing.daysLeft}, 필요 ${meal.day - 1})`,
        );
      }

      // Rule 3: cumulative pct per ingredient must not exceed remainingPct
      const cum = (cumUsage.get(use.ingredientId) ?? 0) + use.pct;
      cumUsage.set(use.ingredientId, cum);
      if (cum > ing.remainingPct) {
        errors.push(
          `${ing.name}: 사용량 합계 ${cum}% > 보유량 ${ing.remainingPct}%`,
        );
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
