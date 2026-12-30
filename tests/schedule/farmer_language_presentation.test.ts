import { describe, expect, it } from 'vitest';
import { buildScheduleTaskPresentation } from '@/lib/scheduleTaskPresentation';

const mr = (key: string, fallback?: string) => ({
  'schedule.stages.irrigation': 'पाणी देणे',
  'schedule.stages.pest_control': 'कीड नियंत्रण',
  'schedule.stages.weeding': 'तण काढणे',
  'schedule.stages.sowing': 'पेरणी',
  'schedule.stages.harvest': 'कापणी',
  'schedule.task_card.description': 'काम',
  'schedule.task_card.quantity': 'किती लागेल',
  'schedule.amount.water': 'किती लागेल',
}[key] ?? fallback ?? key);

describe('farmer schedule presentation safety', () => {
  it('does not show raw English irrigation title/description when Marathi translation is unavailable', () => {
    const p = buildScheduleTaskPresentation({
      task_type: 'irrigation',
      task_name: 'Irrigation — booting',
      task_description: 'Irrigate about every 3 days from day 75 to day 89 after sowing.',
      language: null,
      instructions: [],
      resources: { quantity: '60 mm' },
    }, mr, 'mr');
    expect(p.what).toBe('पाणी देणे');
    expect(p.how).toEqual([]);
    expect(p.howMuch).toEqual([]);
  });

  it('never exposes stage water depth as a litres delivery quantity', () => {
    const p = buildScheduleTaskPresentation({
      task_type: 'irrigation',
      task_name: 'पाणी द्या',
      task_description: 'दर 3 दिवसांनी पाणी द्या.',
      language: 'mr',
      resources: { quantity: '60 mm' },
    }, mr, 'mr');
    expect(p.howMuch).toEqual([]);
  });

  it('accepts only an explicit litres field for irrigation quantity', () => {
    const p = buildScheduleTaskPresentation({
      task_type: 'irrigation',
      task_name: 'पाणी द्या',
      task_description: 'पाणी द्या.',
      language: 'mr',
      resources: { water_required_liters: 1200 },
    }, mr, 'mr');
    expect(p.howMuch).toEqual(['किती लागेल: 1200']);
  });

  it('shows the main sentence of a card before its steps', () => {
    const p = buildScheduleTaskPresentation({
      task_type: 'nutrition', task_name: 'जैविक खत', task_description: 'ओळीलगत द्रावण द्या.', language: 'mr',
      instructions: ['तुमच्या शेतासाठी 0.2 लिटर.'], detailed_steps: ['ओळीलगत द्रावण द्या.', 'तुमच्या शेतासाठी 0.2 लिटर.'], resources: {},
    }, mr, 'mr');
    expect(p.how).toEqual(['ओळीलगत द्रावण द्या.', 'तुमच्या शेतासाठी 0.2 लिटर.']);
  });

  it('shows product and amount while the text waits for translation, and no English sentence', () => {
    const p = buildScheduleTaskPresentation({
      task_type: 'nutrition', task_name: 'Apply fertilizer: N + P + K', task_description: 'Apply 40.47 kg of Nitrogen (N) to this field.', language: null,
      instructions: ['Equivalent product quantity: 87.98 kg Urea 46% N'],
      resources: { needs_translation: true, source_language: 'en', product_equivalents: [{ product_name: 'Urea 46% N', product_kg: 87.98 }] },
    }, mr, 'mr');
    expect(p.needsTranslation).toBe(true);
    expect(p.how).toEqual([]);
    expect(p.howMuch).toHaveLength(1);
    expect(p.howMuch[0]).toContain('Urea 46% N: 87.98');
  });
});
