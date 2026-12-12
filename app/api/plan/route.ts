import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { validatePlan, adjustPcts, isPctOverflowOnly } from '@/lib/validatePlan';
import type { ApiPlan, SelectedIngredient } from '@/lib/validatePlan';

const BASIC_INGREDIENTS = [
  '밥', '소금', '후추', '간장', '고추장', '고춧가루', '설탕', '식용유', '참기름',
];

// JSON Schema for OpenAI Structured Outputs (strict mode)
const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    meals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          day:   { type: 'integer' },
          title: { type: 'string' },
          steps: { type: 'array', items: { type: 'string' } },
          uses: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                ingredientId: { type: 'string' },
                pct:          { type: 'integer' },
              },
              required: ['ingredientId', 'pct'],
              additionalProperties: false,
            },
          },
        },
        required: ['day', 'title', 'steps', 'uses'],
        additionalProperties: false,
      },
    },
  },
  required: ['meals'],
  additionalProperties: false,
} as const;

function buildPrompt(
  ingredients: SelectedIngredient[],
  mealCount: number,
  retryNote?: string,
): string {
  const ingList = ingredients
    .map(i => `  - "${i.name}" (ingredientId: "${i.id}", 보유 ${i.remainingPct}%, D-${i.daysLeft})`)
    .join('\n');

  // Per-ingredient pct budget shown explicitly to prevent overflow
  const budgetLines = ingredients
    .map(i => `  - "${i.name}": 전체 끼니 pct 합 ≤ ${i.remainingPct}`)
    .join('\n');

  // Concrete correct example using first two ingredients (or first one if only one)
  const ex = ingredients.slice(0, 2);
  const exLines = Array.from({ length: mealCount }, (_, k) => {
    const share = Math.floor(100 / mealCount);
    const last = 100 - share * (mealCount - 1);
    return `  끼니${k + 1}: ` +
      ex.map(i => `${i.id} pct=${k === mealCount - 1 ? last : share}`).join(', ');
  }).join('\n');
  const exTotals = ex.map(i => `${i.id} 합계=100%`).join(', ');

  return `당신은 1인 가정식 레시피 플래너입니다.

[선택 재료]
${ingList}

[기본 재료] (항상 있음 — uses에 절대 포함하지 않음)
${BASIC_INGREDIENTS.join(', ')}

[재료별 pct 예산] ★ 이 한도를 반드시 지키세요
${budgetLines}

[pct 규칙]
- pct는 "그 재료의 현재 보유량 중 이번 끼니에 사용하는 비율(%)"입니다.
- 같은 재료의 모든 끼니 pct 합계가 보유량(예산)을 초과하면 안 됩니다.
- pct는 양의 정수(1 이상)이어야 합니다.

[올바른 배분 예시] (보유량이 각각 100%인 경우, ${mealCount}끼)
${exLines}
→ ${exTotals} ✓ (합계 = 보유량)

[요청 조건]
1. 끼니 수: ${mealCount}끼
2. 1인분, 한국 가정식 레시피
3. 선택 재료 + 기본 재료만 사용
4. D-숫자가 작은 재료를 앞 끼니에 배치
5. 모든 끼니 후 남는 재료 양의 합이 최소화되도록
6. uses에는 선택 재료만, ingredientId는 위 목록의 값 그대로 사용
7. 각 재료: 모든 끼니 pct 합 ≤ 위 예산, pct는 양의 정수
8. steps는 끼니당 2~4단계, 간결하게
9. 요리명과 조리 단계에 고른 재료와 기본 재료 외의 식재료 이름을 쓰지 마${retryNote ? `\n\n[이전 계획에서 발견된 오류 — 반드시 수정]\n${retryNote}` : ''}`;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'API 키 미설정' }, { status: 500 });
  }

  let body: { ingredients: SelectedIngredient[]; mealCount: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '잘못된 요청 형식' }, { status: 400 });
  }

  const { ingredients, mealCount } = body;
  if (!Array.isArray(ingredients) || ingredients.length === 0 || ![2, 3].includes(mealCount)) {
    return NextResponse.json({ error: '재료 또는 끼니 수 오류' }, { status: 400 });
  }

  const model = process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
  const openai = new OpenAI({ apiKey });

  async function callAI(promptText: string): Promise<ApiPlan> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await openai.chat.completions.create(
        {
          model,
          messages: [{ role: 'user', content: promptText }],
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'meal_plan', strict: true, schema: PLAN_SCHEMA },
          },
        },
        { signal: controller.signal },
      );
      clearTimeout(timer);
      const content = res.choices[0]?.message?.content ?? '{}';
      return JSON.parse(content) as ApiPlan;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  try {
    // Attempt 1
    const plan1 = await callAI(buildPrompt(ingredients, mealCount));
    const v1 = validatePlan(plan1, ingredients, mealCount);
    if (v1.valid) {
      return NextResponse.json({ plan: plan1, attempt: 1 });
    }

    // Validation failed — always log and capture for response
    console.warn('[/api/plan] attempt 1 validation failed:', v1.errors);
    const retryErrors = v1.errors;

    // Attempt 2 — retry with error details injected into prompt
    const plan2 = await callAI(buildPrompt(ingredients, mealCount, retryErrors.join('\n')));
    const v2 = validatePlan(plan2, ingredients, mealCount);
    if (v2.valid) {
      return NextResponse.json({ plan: plan2, attempt: 2, retryErrors });
    }

    // Attempt 2 also failed — if only pct overflow, auto-adjust proportionally
    if (isPctOverflowOnly(v2.errors)) {
      console.warn('[/api/plan] attempt 2 pct overflow — adjusting proportionally');
      const adjusted = adjustPcts(plan2, ingredients);
      const v3 = validatePlan(adjusted, ingredients, mealCount);
      if (v3.valid) {
        return NextResponse.json({ plan: adjusted, attempt: 2, retryErrors, adjusted: true });
      }
      // Adjustment didn't satisfy other rules — fall through to 422
      return NextResponse.json(
        { error: '계획 검증 실패', details: v3.errors, retryErrors },
        { status: 422 },
      );
    }

    return NextResponse.json(
      { error: '계획 검증 실패', details: v2.errors, retryErrors },
      { status: 422 },
    );
  } catch (err) {
    const isAbort = err instanceof Error &&
      (err.name === 'AbortError' || err.message.includes('abort'));
    if (isAbort) {
      return NextResponse.json({ error: 'timeout' }, { status: 408 });
    }
    console.error('[/api/plan]', err);
    return NextResponse.json({ error: '서버 오류' }, { status: 500 });
  }
}
