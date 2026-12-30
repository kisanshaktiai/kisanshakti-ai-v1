import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { SOIL_LIMIT, goalKey, goalRequest, parseSoil, type YieldGoalAnswer, type YieldGoalOption } from '@/lib/schedule/yieldGoal';
import { Pills, Question, Result } from './PlantingParts';

const USUAL = 'usual';

/** The yield the farmer works for. The usual dose is chosen until he picks a goal; a goal needs his soil report. */
export function YieldGoalQuestion({ id, goals, answer, onAnswer }: { id: string; goals: YieldGoalOption[]; answer: YieldGoalAnswer; onAnswer: (a: YieldGoalAnswer) => void }) {
  const { t } = useTranslation();
  const G = 'schedule.planting.goal';
  if (!goals.length) return null;
  const chosen = goals.find((g) => goalKey(g) === answer.goal);
  const wrong = (['n', 'p', 'k'] as const).some((f) => answer[f].trim() !== '' && parseSoil(answer[f], SOIL_LIMIT[f]) == null);
  return (
    <Question id={id} title={t(`${G}.question`)}>
      <Pills selected={chosen ? answer.goal : USUAL} onSelect={(k) => onAnswer({ ...answer, goal: k === USUAL ? null : k })}
        options={[{ key: USUAL, label: t(`${G}.usual`) }, ...goals.map((g) => ({ key: goalKey(g), label: t(`${G}.tonnes`, { tonnes: g.tonnes_per_acre }) }))]} />
      {chosen && (<>
        <p className="lf-cap mt-2 px-1 text-foreground">{t(`${G}.soil_needed`)}</p>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {(['n', 'p', 'k'] as const).map((f) => (
            <label key={f} className="lf-cap min-w-0 font-semibold text-muted-foreground">
              {t(`${G}.soil_${f}`)}
              <Input type="text" inputMode="decimal" value={answer[f]} onChange={(e) => onAnswer({ ...answer, [f]: e.target.value })}
                className="mt-1 h-12 rounded-2xl border-border bg-card px-3 text-base text-foreground" />
            </label>
          ))}
        </div>
        {wrong ? <p role="alert" className="lf-cap mt-1 px-1 text-destructive">{t(`${G}.soil_wrong`)}</p>
          : <Result>{t(goalRequest(answer, goals) ? `${G}.ready` : `${G}.without_report`, { tonnes: chosen.tonnes_per_acre })}</Result>}
      </>)}
    </Question>
  );
}
