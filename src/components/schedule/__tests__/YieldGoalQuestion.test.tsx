import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { YieldGoalQuestion } from '../planting/YieldGoalQuestion';
import { NO_GOAL, goalRequest, type YieldGoalAnswer } from '@/lib/schedule/yieldGoal';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.tonnes != null ? `${k}|${o.tonnes}` : k) }) }));
const G = 'schedule.planting.goal';
const goals = [{ equation_id: 'e1', target_t_ha: 200, tonnes_per_acre: 81 }];
let last: YieldGoalAnswer = NO_GOAL;
function Form() {
  const [a, setA] = useState(NO_GOAL);
  last = a;
  return <YieldGoalQuestion id="q" goals={goals} answer={a} onAnswer={setA} />;
}

describe('YieldGoalQuestion', () => {
  it('asks nothing when nothing was printed for this field', () => {
    const { container } = render(<YieldGoalQuestion id="q" goals={[]} answer={NO_GOAL} onAnswer={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });
  it('the usual dose stands until a goal and all three soil figures are given', () => {
    render(<Form />);
    expect(goalRequest(last, goals)).toBeNull();
    fireEvent.click(screen.getByText(`${G}.tonnes|81`));
    expect(screen.getByText(`${G}.without_report|81`)).toBeTruthy();
    expect(goalRequest(last, goals)).toBeNull();
    const type = (f: string, v: string) => fireEvent.change(screen.getByLabelText(`${G}.soil_${f}`), { target: { value: v } });
    type('n', '200'); type('p', '15,5');
    expect(goalRequest(last, goals)).toBeNull();
    type('k', '9999');
    expect(screen.getByRole('alert')).toBeTruthy();
    type('k', '350');
    expect(goalRequest(last, goals)).toEqual({ equationId: 'e1', targetTHa: 200, soilN: 200, soilP: 15.5, soilK: 350 });
    fireEvent.click(screen.getByText(`${G}.usual`));
    expect(goalRequest(last, goals)).toBeNull();
  });
});
