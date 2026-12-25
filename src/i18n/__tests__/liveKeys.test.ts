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
  // Satellite page, one-page design (2026-12-25).
  'sky.scale.less', 'sky.scale.more', 'sky.mode.green', 'sky.mode.moist', 'sky.mode.compare',
  'sky.corner.NE', 'sky.corner.NW', 'sky.corner.SE', 'sky.corner.SW', 'sky.verdict.below',
  'sky.verdict.behind', 'sky.verdict.slower', 'sky.verdict.corner', 'sky.verdict.above', 'sky.verdict.ok',
  'sky.verdict.paused', 'sky.verdict.too_small', 'sky.verdict.before_sowing', 'sky.verdict.clouds', 'sky.verdict.no_picture',
  'sky.verdict.seen_only', 'sky.verdict.corner_green', 'sky.verdict.corner_moist', 'sky.verdict.corner_both', 'sky.verdict.start_corner',
  'sky.verdict.walk', 'sky.verdict.paused_sub', 'sky.wet.dry', 'sky.wet.dry_both', 'sky.wet.dry_both_sub',
  'sky.wet.leaves_drier', 'sky.wet.leaves_drier_sub', 'sky.wet.standing', 'sky.wet.ok', 'sky.wet.not_worked_out',
  'sky.wet.not_worked_out_sub', 'sky.wet.as_of', 'sky.beside.title', 'sky.beside.with', 'sky.beside.behind',
  'sky.beside.well_behind', 'sky.beside.ahead', 'sky.beside.unknown', 'sky.sides.title', 'sky.sides.same',
  'sky.sides.one_weak', 'sky.sides.unknown', 'sky.sure.title', 'sky.sure.high', 'sky.sure.medium',
  'sky.sure.low', 'sky.sure.weak', 'sky.sure.once', 'sky.sure.once_sub', 'sky.sure.twice',
  'sky.sure.twice_sub', 'sky.verdict.too_small_sub', 'sky.road.above', 'sky.road.within', 'sky.road.below',
  'sky.road.plain', 'sky.road.own', 'sky.road.cover', 'sky.road.wanted', 'sky.change.more',
  'sky.change.less', 'sky.change.same', 'sky.change.before_sowing', 'sky.change.how', 'sky.ask.corner',
  'sky.details.stage_then', 'ndvi.error.load_failed', 'ndvi.error.retry', 'living.scene.day', 'home.unnamed_land',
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
