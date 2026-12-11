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
