import { describe, it, expect } from 'vitest';
import { formatRange, isLoaderNote, parseLabelUses, perAcre } from './labelUses';

// Real texts from the shared database (master_products.dosage_instructions), as stored.
const AATANK = [
  'CIB&RC registered uses (Major Uses list upto 31.03.2026):',
  'Rice (Paddy) - Green leaf hopper, White Back Plant Hopper, Brown plant hopper, Gall midge, Stem borer, leaf folder: 800 - 1000 ml of product per ha; dilution water (L per ha, as printed): 500 - 1000; active ingredient (g per ha, as printed): 200 - 250; waiting period (days): 14',
  'Chilli - White aphid: 800 - 1000 ml of product per ha; dilution water (L per ha, as printed): 500 - 1000; active ingredient (g per ha, as printed): 200 - 250; waiting period (days): 08',
  'Cumin - Aphid, Thrips: 1250 ml of product per ha; dilution water (L per ha, as printed): 500; active ingredient (g per ha, as printed): 312.5; waiting period (days): 17',
  'Brinjal - Fruit and Shoot borer: 1250 ml of product per ha; dilution water (L per ha, as printed): 500; active ingredient (g per ha, as printed): 312.5; waiting period (days): 5',
  'Cotton - Aphid, Thrips: 1250 ml of product per ha; dilution water (L per ha, as printed): 500; active ingredient (g per ha, as printed): 312.5; waiting period (days): 70',
].join('\r\n');

const line = (text: string) => parseLabelUses(text);

describe('parseLabelUses', () => {
  it('reads every crop of a real product, with the figures exactly as printed', () => {
    const r = parseLabelUses(AATANK)!;
    expect(r.asOf).toBe('31.03.2026');
    expect(r.other).toEqual([]);
    expect(r.uses.map((u) => u.crop)).toEqual(['Rice (Paddy)', 'Chilli', 'Cumin', 'Brinjal', 'Cotton']);
    expect(r.uses[0]).toEqual({
      crop: 'Rice (Paddy)',
      pests: ['Green leaf hopper', 'White Back Plant Hopper', 'Brown plant hopper', 'Gall midge', 'Stem borer', 'leaf folder'],
      amount: { lo: 800, hi: 1000 }, unit: 'ml', water: { lo: 500, hi: 1000 }, waitDays: 14, note: null,
    });
    // "08" is 8 days; the long waits stay as printed
    expect(r.uses.map((u) => u.waitDays)).toEqual([14, 8, 17, 5, 70]);
    expect(r.uses[2].amount).toEqual({ lo: 1250, hi: null });
  });

  it('reads the other ways the catalogue prints a use line', () => {
    expect(line('Cotton - Alternaria leaf spot: 500gm; dilution water (L per ha, as printed): 500; active ingredient (g per ha, as printed): 125gm; waiting period (days): 23')!.uses[0])
      .toMatchObject({ amount: { lo: 500, hi: null }, unit: 'g', water: { lo: 500, hi: null }, waitDays: 23 });
    expect(line('Cumin - Blight: 1.5-2kg; dilution water (L per ha, as printed): 500Ltr.; active ingredient (g per ha, as printed): 1.125-1.5 kg; waiting period (days): -')!.uses[0])
      .toMatchObject({ amount: { lo: 1.5, hi: 2 }, unit: 'kg', water: { lo: 500, hi: null }, waitDays: null });
    expect(line('Bhindi (Okra) - Shoot & fruit borer, Jassids: 150 –200 ml of product per ha; dilution water (L per ha, as printed): 500; active ingredient (g per ha, as printed): 37 –50; waiting period (days): 03')!.uses[0])
      .toMatchObject({ crop: 'Bhindi (Okra)', pests: ['Shoot & fruit borer', 'Jassids'], amount: { lo: 150, hi: 200 }, waitDays: 3 });
    expect(line('Banana - Sigatoka leaf spot: 350 g of product per ha; dilution water (L per ha, as printed): 700; active ingredient (g per ha, as printed): 175+87.5; waiting period (days): 20')!.uses[0])
      .toMatchObject({ amount: { lo: 350, hi: null }, unit: 'g', water: { lo: 700, hi: null }, waitDays: 20 });
  });

  it('keeps a name with a bracket together and splits only on commas outside brackets', () => {
    const u = line('Brinjal - Aphids (Aphis gossipy), Jassids (Amrasca bigutulla bigutulla), White fly (Bemisia tabaci): 200 g of product per ha; dilution water (L per ha, as printed): 500; active ingredient (g per ha, as printed): 100; waiting period (days): 15')!.uses[0];
    expect(u.pests).toEqual(['Aphids (Aphis gossipy)', 'Jassids (Amrasca bigutulla bigutulla)', 'White fly (Bemisia tabaci)']);
  });

  it("carries the catalogue's own caution on the line", () => {
    const u = line('Bengal gram - Pod borers: 125 ml of product per ha; dilution water (L per ha, as printed): 500; active ingredient (g per ha, as printed): 25; waiting period (days): 11 [CIB&RC prints this dose without a unit; the label leaflet prints it in ml]')!.uses[0];
    expect(u.note).toBe('CIB&RC prints this dose without a unit; the label leaflet prints it in ml');
    expect(u.waitDays).toBe(11);
  });

  it('reads the date from either header wording', () => {
    const header = "Registered uses (CIB&RC Major Uses upto 31.03.2026, for the crops named on the Syngenta label leaflet):";
    const r = parseLabelUses(`${header}\nCotton - Aphid, Thrips: 1250 ml of product per ha; dilution water (L per ha, as printed): 500; active ingredient (g per ha, as printed): 312.5; waiting period (days): 70`)!;
    expect(r.asOf).toBe('31.03.2026');
    expect(r.other).toEqual([]);
  });

  it('leaves every line it cannot read cleanly as stored, and loses none', () => {
    const odd = [
      'Bajra - Downy mildew: formulation (as printed): 600g/100 Kg seed; active ingredient (as printed): Slurry seed treatment with 200g/100 Kg seed; water for slurry (as printed): 0.75-1.0/100kg seed; waiting period (as printed): 3-3½months Depending on the variety',
      'Chilli - Leaf Spot, Fruit rot, and Powdery mildew: 750 g of product per ha; dilution water (L per ha, as printed): 500 (20 ltr/ha via drone application); active ingredient (g per ha, as printed): 563; waiting period (days): 3',
      'Apple - Scab: 0.015% or 15ml/100 ltr. water (spray concentration, as printed); water (as printed): As required depending upon the size of the plant and plant protection equipment used; active ingredient (as printed): 0.004% or 4 g/100ltr. water; waiting period (as printed): 14',
      'Apple - Scab: 0.30%or300 gram/100Ltr. water; dilution water (L per ha, as printed): As required depending upon size of the tree and plant protection equipment used; active ingredient (g per ha, as printed): 0.21%or 210 g/100Ltr. water; waiting period (days): 30 [The catalogue gives 600 g per acre; CIB&RC registers a spray concentration (300 g per 100 L water), so the per-acre figure is not used]',
    ];
    for (const o of odd) expect(parseLabelUses(o)).toBeNull();
    const mixed = parseLabelUses([AATANK, ...odd].join('\n'))!;
    expect(mixed.uses).toHaveLength(5);
    expect(mixed.other).toEqual(odd);
  });

  it('gives null for text that is not in the catalogue shape, so the screen shows it as before', () => {
    expect(parseLabelUses(null)).toBeNull();
    expect(parseLabelUses('')).toBeNull();
    expect(parseLabelUses('1 ml/L or 200 ml/acre in 200 L water')).toBeNull();
    expect(parseLabelUses('Apply 2.5 liters/acre as soil drench at planting. Mix with sand for furrow application.')).toBeNull();
  });
});

describe('perAcre', () => {
  it('works the per-hectare label dose out per acre, rounded, for a real product', () => {
    const uses = parseLabelUses(AATANK)!.uses;
    expect(perAcre(uses[0])).toEqual({ amount: { lo: 325, hi: 405 }, unit: 'ml', water: { lo: 200, hi: 400 } });
    expect(perAcre(uses[2])).toEqual({ amount: { lo: 505, hi: null }, unit: 'ml', water: { lo: 200, hi: null } });
  });

  it('shows a small kg dose in grams, and keeps kg when it is a kilo or more', () => {
    const cumin = line('Cumin - Blight: 1.5-2kg; dilution water (L per ha, as printed): 500Ltr.; active ingredient (g per ha, as printed): 1.125-1.5 kg; waiting period (days): -')!.uses[0];
    expect(perAcre(cumin)).toEqual({ amount: { lo: 605, hi: 810 }, unit: 'g', water: { lo: 200, hi: null } });
    const apple = line('Apple - Powdery mildew: 2.5-5.0 kg of product per ha; dilution water (L per ha, as printed): 750-1000; active ingredient (g per ha, as printed): 2-4kg; waiting period (days): -')!.uses[0];
    expect(perAcre(apple)).toEqual({ amount: { lo: 1, hi: 2 }, unit: 'kg', water: { lo: 300, hi: 400 } });
  });

  it('does not work out a figure on a line the catalogue put a caution on', () => {
    const noted = line('Bengal gram - Pod borers: 125 ml of product per ha; dilution water (L per ha, as printed): 500; active ingredient (g per ha, as printed): 25; waiting period (days): 11 [CIB&RC prints this dose without a unit; the label leaflet prints it in ml]')!.uses[0];
    expect(perAcre(noted)).toBeNull();
  });

  it('is within 3% of the exact value for product amounts of 100 or more', () => {
    for (const ha of [100, 125, 150, 200, 250, 300, 375, 450, 625, 750, 1000, 1250]) {
      const got = perAcre({ crop: 'x', pests: ['y'], amount: { lo: ha, hi: null }, unit: 'ml', water: null, waitDays: null, note: null })!.amount.lo;
      const exact = ha * 0.40468564224;
      expect(Math.abs(got - exact) / exact).toBeLessThan(0.03);
    }
  });
});

describe('formatRange and isLoaderNote', () => {
  it('writes ranges with 0-9 digits in every app language, like the prices', () => {
    expect(formatRange({ lo: 800, hi: 1000 }, 'mr')).toBe('800–1000');
    expect(formatRange({ lo: 1250, hi: null }, 'en')).toBe('1250');
    expect(formatRange({ lo: 2.5, hi: null }, 'hi')).toBe('2.5');
    expect(formatRange({ lo: 1, hi: 2 }, 'xx-not-a-language')).toBe('1–2');
  });

  it('knows the loader sentence that names a database column, and only that', () => {
    expect(isLoaderNote('Aaatank is a Dhanuka Agritech insecticide containing Carbosulfan 25% EC. Registered crop-pest uses, doses and waiting periods follow the CIB&RC Major Uses list (see dosage_instructions).')).toBe(true);
    expect(isLoaderNote('A systemic insecticide that controls sucking pests in cotton.')).toBe(false);
    expect(isLoaderNote(null)).toBe(false);
  });
});
