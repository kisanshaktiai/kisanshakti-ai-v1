import { describe, it, expect } from 'vitest';
import i18n, { loadPageTranslations } from '../config';

// Texts that screens asked for but no language file gave (forensic audit, 2026-12-24).
// They are checked through the real loader, because the videos texts were in the file all along
// and were only lost on the way in.
const KEYS = [
  'reels.category.all', 'reels.comments.title', 'reels.comments.empty', 'reels.comments.placeholder',
  'reels.comment.failed', 'reels.empty.title', 'reels.empty.hint', 'reels.featured', 'reels.from_org',
  'reels.shared', 'reels.report.title', 'reels.report.thanks', 'reels.report.failed',
  'reels.home.title', 'reels.home.subtitle',
  'chat.tts.installVoice', 'chat.tts.speakingIn', 'chat.tts.voiceUnavailable', 'chat.tts.preview', 'chat.tts.stopPreview',
  'common.read_more', 'common.read_less',
  'schedule.main.agronomy_input_required', 'ndvi.refresh.button',
  // Photo tips, moved out of the component into the language files.
  'cropGrowth.photoTips.title', 'cropGrowth.photoTips.tip1', 'cropGrowth.photoTips.tip5',
  'cropGrowth.photoTips.avoidLabel', 'cropGrowth.photoTips.avoid4', 'cropGrowth.photoTips.proTip',
  // Chat cards, moved out of the components into the language files.
  'chatCards.cropRec.suitability', 'chatCards.cropRec.noCrops', 'chatCards.cropRec.otherOptions',
  'chatCards.escalation.possibleCauses', 'chatCards.escalation.confidenceNote', 'chatCards.escalation.interimAdvice',
  // Profile and Crop Growth redesign (2026-12-25).
  'profile.completion.to_fill', 'living.land.today', 'weather.stats.wind', 'weather.stats.humidity', 'weather.units.kmh', 'weather.farming.deficit_mm', 'soil.low', 'soil.medium', 'soil.high', 'soil.nutrientName.n', 'nav.profile', 'cropGrowth.stageLine.title', 'cropGrowth.stageLine.count', 'cropGrowth.journey',
  'cropGrowth.ask.shot_plant', 'cropGrowth.ask.shot_leaf', 'cropGrowth.ask.shot_rows',
];

describe('texts the screens ask for exist in every translated language', () => {
  for (const lang of ['en', 'hi', 'mr']) {
    it(lang, async () => {
      await loadPageTranslations(lang);
      const missing = KEYS.filter((k) => !i18n.exists(k, { lng: lang, fallbackLng: [] as string[] }));
      expect(missing).toEqual([]);
    });
  }
  it('keeps the videos page texts that were already loaded', async () => {
    await loadPageTranslations('mr');
    const video = i18n.getResourceBundle('mr', 'translation').video;
    expect(video && typeof video === 'object').toBe(true);
  });
});
