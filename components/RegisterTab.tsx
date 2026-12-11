'use client';

import { useState } from 'react';
import type { Ingredient, FoodTableItem, StorageType } from '@/types';

interface Props {
  foodTable: FoodTableItem[];
  today: string;
  onSaved: (ing: Ingredient) => void;
}

type InputMode = 'table' | 'direct';

export default function RegisterTab({ foodTable, today, onSaved }: Props) {
  const [mode, setMode] = useState<InputMode>('table');
  const [selectedId, setSelectedId] = useState('');
  const [directName, setDirectName] = useState('');
  const [storage, setStorage] = useState<StorageType>('fridge');
  const [startDateUnknown, setStartDateUnknown] = useState(false);
  const [startDate, setStartDate] = useState(today);
  const [labelDate, setLabelDate] = useState('');
  const [opened, setOpened] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const selectedItem = foodTable.find(f => f.id === selectedId) ?? null;
  const name = mode === 'table' ? (selectedItem?.nameKo ?? '') : directName;

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = '이름을 입력하거나 품목을 선택해 주세요.';
    if (!storage) e.storage = '보관 방법을 선택해 주세요.';
    if (!startDateUnknown && startDate) {
      if (startDate > today) e.startDate = '구매일은 오늘 이전이어야 합니다.';
    }
    if (labelDate && !startDateUnknown && startDate && labelDate < startDate) {
      e.labelDate = '포장 표시기한은 구매일 이후여야 합니다.';
    }
    return e;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    const ing: Ingredient = {
      id: crypto.randomUUID(),
      itemId: mode === 'table' ? (selectedId || null) : null,
      name: name.trim(),
      storage,
      startDate: startDateUnknown ? null : (startDate || null),
      labelDate: labelDate || null,
      labelStorage: labelDate ? storage : null,
      opened,
      frozenAt: null,
      remainingPct: 100,
    };
    onSaved(ing);
    resetForm();
  }

  function resetForm() {
    setMode('table'); setSelectedId(''); setDirectName('');
    setStorage('fridge'); setStartDateUnknown(false); setStartDate(today);
    setLabelDate(''); setOpened(false); setErrors({});
  }

  return (
    <form className="form-section" onSubmit={handleSubmit} noValidate>

      {/* 품목 선택 방법 */}
      <div className="form-group">
        <span className="form-label">품목</span>
        <div className="radio-group">
          <label className="radio-label">
            <input type="radio" value="table" checked={mode === 'table'}
              onChange={() => { setMode('table'); setDirectName(''); setErrors({}); }} />
            기준표에서 선택
          </label>
          <label className="radio-label">
            <input type="radio" value="direct" checked={mode === 'direct'}
              onChange={() => { setMode('direct'); setSelectedId(''); setErrors({}); }} />
            직접 입력
          </label>
        </div>

        {mode === 'table' ? (
          <select
            className={`form-select${errors.name ? ' error' : ''}`}
            value={selectedId}
            onChange={e => { setSelectedId(e.target.value); setErrors({}); }}
          >
            <option value="">— 품목 선택 —</option>
            {foodTable.map(f => (
              <option key={f.id} value={f.id}>{f.nameKo}</option>
            ))}
          </select>
        ) : (
          <input
            type="text"
            className={`form-input${errors.name ? ' error' : ''}`}
            placeholder="예) 어제 만든 반찬"
            value={directName}
            onChange={e => { setDirectName(e.target.value); setErrors({}); }}
          />
        )}
        {errors.name && <p className="form-error">{errors.name}</p>}
      </div>

      {/* 보관 방법 */}
      <div className="form-group">
        <span className="form-label">보관 방법</span>
        <div className="radio-group">
          {(['fridge', 'freezer'] as const).map(s => (
            <label key={s} className="radio-label">
              <input type="radio" value={s} checked={storage === s}
                onChange={() => setStorage(s)} />
              {s === 'fridge' ? '냉장' : '냉동'}
            </label>
          ))}
        </div>
        {errors.storage && <p className="form-error">{errors.storage}</p>}
      </div>

      {/* 구매일 */}
      <div className="form-group">
        <label className="form-label">구매일</label>
        <input
          type="date"
          className={`form-input${errors.startDate ? ' error' : ''}`}
          value={startDateUnknown ? '' : startDate}
          max={today}
          disabled={startDateUnknown}
          onChange={e => { setStartDate(e.target.value); setErrors({}); }}
        />
        <label className="checkbox-row" style={{ marginTop: 4 }}>
          <input type="checkbox" checked={startDateUnknown}
            onChange={e => { setStartDateUnknown(e.target.checked); setErrors({}); }} />
          구매일 모름
        </label>
        {errors.startDate && <p className="form-error">{errors.startDate}</p>}
      </div>

      {/* 포장 표시기한 */}
      <div className="form-group">
        <label className="form-label">
          포장 표시기한 <span className="optional">(선택)</span>
        </label>
        <input
          type="date"
          className={`form-input${errors.labelDate ? ' error' : ''}`}
          value={labelDate}
          onChange={e => { setLabelDate(e.target.value); setErrors({}); }}
        />
        {errors.labelDate && <p className="form-error">{errors.labelDate}</p>}
        {labelDate && (
          <p className="form-info">
            현재 보관 방법({storage === 'fridge' ? '냉장' : '냉동'})을 라벨 조건으로 저장합니다.
          </p>
        )}
      </div>

      {/* 개봉/소분 */}
      <div className="form-group">
        <label className="checkbox-row">
          <input type="checkbox" checked={opened}
            onChange={e => setOpened(e.target.checked)} />
          개봉 / 소분 완료 (포장 표시기한 미적용)
        </label>
      </div>

      <button type="submit" className="btn-primary">저장</button>
    </form>
  );
}
