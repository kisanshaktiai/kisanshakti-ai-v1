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
  // Land details page: year circle and diary (2026-12-26).
  'lands.page.day', 'lands.page.no_crop', 'lands.page.add_crop', 'lands.page.crop_before', 'lands.page.harvested_on',
  'lands.page.harvest_on', 'lands.page.harvest_was', 'lands.page.job_today', 'lands.page.job_yesterday', 'lands.page.job_late',
  'lands.page.job_next', 'lands.page.all_jobs', 'lands.page.edit', 'lands.page.remove', 'lands.page.water.title',
  'lands.page.water.dry', 'lands.page.water.dry_both', 'lands.page.water.leaves_drier', 'lands.page.water.ok', 'lands.page.water.standing',
  'lands.page.water.not_worked_out', 'lands.page.soil.title', 'lands.page.soil.title_estimate', 'lands.page.soil.test', 'lands.page.soil.report',
  'lands.page.soil.low', 'lands.page.sky.title', 'lands.page.sky.ok', 'lands.page.sky.above', 'lands.page.sky.below',
  'lands.page.sky.behind', 'lands.page.sky.slower', 'lands.page.sky.corner', 'lands.page.sky.paused', 'lands.page.sky.too_small',
  'lands.page.sky.before_sowing', 'lands.page.sky.clouds', 'lands.page.sky.no_picture', 'lands.page.sky.seen_only', 'lands.page.diary.title',
  'lands.page.diary.older', 'lands.page.diary.harvest_due', 'sky.stage.sowing', 'sky.stage.planting', 'sky.stage.transplanting', 'sky.stage.ratoon_initiation', 'lands.page.diary.transplanted', 'lands.page.diary.harvested',
  'lands.page.diary.harvested_unknown', 'lands.page.diary.photo', 'lands.page.diary.satellite', 'lands.page.diary.added', 'lands.page.info.survey',
  'lands.page.info.owner', 'lands.page.info.soil', 'lands.page.info.water_from', 'lands.page.info.water_how', 'lands.page.info.place',
  'lands.page.info.fill', 'living.day.mark_done', 'living.brief.all_clear', 'common.showLess', 'schedule.toast.sync_failed',
  'living.land.satellite',
  // Planting step of the crop form, and a land that already has a crop (2026-12-26).
  'schedule.planting.way_question', 'schedule.planting.group_nursery', 'schedule.planting.group_direct', 'schedule.planting.group_nursery_note', 'schedule.planting.group_direct_note', 'schedule.planting.farming_question',
  'schedule.planting.intercrop', 'schedule.planting.place_question', 'schedule.planting.seed_was', 'schedule.planting.transplant_about', 'schedule.planting.ready_hint', 'schedule.planting.place_field', 'schedule.planting.place_nursery', 'schedule.planting.age_then',
  'schedule.planting.age_planned', 'schedule.planting.age_keep', 'schedule.planting.age_usual', 'schedule.planting.days',
  'schedule.planting.less', 'schedule.planting.more', 'schedule.planting.days_done', 'schedule.planting.days_ahead',
  'schedule.planting.from_land_record', 'schedule.planting.answer_first', 'schedule.planting.soon', 'schedule.planting.no_calendar',
  'schedule.planting.when.sowing', 'schedule.planting.when.planting', 'schedule.planting.when.transplanting', 'schedule.planting.when.nursery_sowing',
  'schedule.planting.when.ratoon_initiation', 'schedule.planting.way.transplanted', 'schedule.planting.way.bud_chip_nursery', 'schedule.planting.way_in_group.transplanted',
  'schedule.planting.way_in_group.transplanted_machine', 'schedule.planting.way_in_group.direct_seeded', 'schedule.planting.way_in_group.direct_seeded_dry', 'schedule.planting.way_in_group.direct_seeded_wet',
  'schedule.planting.farming.organic_only', 'schedule.planting.farming.organic_only_note', 'schedule.planting.farming.organic_fertilizer', 'schedule.planting.farming.organic_fertilizer_note',
  'schedule.planting.farming.fertilizer_pesticide', 'schedule.planting.farming.fertilizer_pesticide_note', 'schedule.planting.busy.title', 'schedule.planting.busy.since',
  'schedule.planting.busy.how', 'schedule.planting.busy.view', 'schedule.planting.busy.other',
  // Help for the field, both logins (2026-12-30).
  'farmServices.need.today', 'farmServices.need.tomorrow', 'farmServices.need.inDays_one', 'farmServices.need.inDays_other', 'farmServices.need.due',
  'farmServices.need.call', 'farmServices.need.noneTitle', 'farmServices.need.noneSub', 'farmServices.need.changeLand',
  'farmServices.need.freeTitle', 'farmServices.need.freeSub', 'farmServices.need.answer', 'farmServices.need.nextStep', 'farmServices.need.allSteps',
  'farmServices.need.stepsDone', 'farmServices.need.afterHarvest', 'farmServices.need.other', 'farmServices.need.more', 'farmServices.need.nobody',
  'farmServices.need.answersCame_one', 'farmServices.need.answersCame_other', 'farmServices.need.answersSub', 'farmServices.plan.title',
  'farmServices.plan.harvestedOn', 'farmServices.plan.choice.new_crop', 'farmServices.plan.choiceSub.new_crop', 'farmServices.plan.choice.regrow',
  'farmServices.plan.choiceSub.regrow', 'farmServices.plan.choice.rest', 'farmServices.plan.choiceSub.rest', 'farmServices.plan.choice.undecided',
  'farmServices.plan.standing', 'farmServices.plan.change', 'farmServices.plan.works.new_crop', 'farmServices.plan.works.regrow',
  'farmServices.plan.works.rest', 'farmServices.plan.works.undecided', 'farmServices.plan.pickNeeded', 'farmServices.plan.callOne',
  'farmServices.plan.markDone', 'farmServices.plan.near_one', 'farmServices.plan.near_other', 'farmServices.plan.step.residue',
  'farmServices.plan.stepSub.residue', 'farmServices.plan.step.soil_test', 'farmServices.plan.stepSub.soil_test', 'farmServices.plan.step.manure',
  'farmServices.plan.stepSub.manure', 'farmServices.plan.step.tillage', 'farmServices.plan.stepSub.tillage', 'farmServices.plan.step.plants',
  'farmServices.plan.stepSub.plants', 'farmServices.plan.step.planting', 'farmServices.plan.stepSub.planting', 'farmServices.plan.step.stubble',
  'farmServices.plan.stepSub.stubble', 'farmServices.plan.step.trash', 'farmServices.plan.stepSub.trash', 'farmServices.plan.step.gaps',
  'farmServices.plan.stepSub.gaps', 'farmServices.plan.plantOnQuestion', 'farmServices.plan.plantOnPick', 'farmServices.plan.planted',
  'farmServices.plan.plantedSub', 'farmServices.plan.regrowStart', 'farmServices.plan.regrowStartSub', 'farmServices.plan.regrowSaves',
  'farmServices.plan.onPhone', 'farmServices.invite.title', 'farmServices.invite.body', 'farmServices.invite.send', 'farmServices.invite.text',
  'farmServices.invite.note', 'farmServices.invite.noteSub', 'farmServices.jobsDone_one', 'farmServices.jobsDone_other', 'farmServices.minCharge',
  'farmServices.ask.whole', 'farmServices.ask.half', 'farmServices.ask.minApplied', 'farmServices.ask.total', 'farmServices.ask.extra',
  'farmServices.booked.title', 'farmServices.booked.wet', 'farmServices.booked.wetDo', 'farmServices.booked.nobody', 'farmServices.booked.nobodyDo',
  'farmServices.booked.nobodyQuestion', 'farmServices.booked.tell', 'farmServices.booked.tellSub', 'farmServices.booked.tellText',
  'farmServices.booked.doneText', 'farmServices.booked.again', 'farmServices.tile.LAND_PREP', 'farmServices.tile.SOWING_PLANTING',
  'farmServices.tile.NURSERY', 'farmServices.tile.IRRIGATION', 'farmServices.tile.CROP_PROTECTION', 'farmServices.tile.INTERCULTURE',
  'farmServices.tile.HARVESTING', 'farmServices.tile.RESIDUE', 'farmServices.tile.POST_HARVEST', 'farmServices.tile.TRANSPORT',
  'farmServices.tile.LABOUR', 'farmServices.tile.MACHINERY_HIRE', 'farmServices.tile.INFRASTRUCTURE', 'farmServices.tile.SURVEY_ADVISORY',
  'farmServices.tile.ANIMAL_ALLIED', 'farmServices.tile.REPAIR', 'provider.nav.card', 'provider.today.week', 'provider.today.about',
  'provider.today.jobs_one', 'provider.today.jobs_other', 'provider.today.waiting_one', 'provider.today.waiting_other',
  'provider.today.waitingMoney', 'provider.today.waitingSub', 'provider.today.nextJob', 'provider.today.noWork', 'provider.card.title',
  'provider.card.area', 'provider.card.scan', 'provider.card.send', 'provider.card.picture', 'provider.card.pictureFailed', 'provider.card.text',
  'provider.card.textNoLink', 'provider.card.notReady', 'provider.card.finish', 'provider.card.moreTitle', 'provider.card.printHint',
  'provider.card.step.rate', 'provider.card.stepSub.rate', 'provider.card.step.equipment', 'provider.card.stepSub.equipment',
  'provider.card.step.about', 'provider.card.stepSub.about', 'provider.card.step.accept', 'provider.card.stepSub.accept', 'provider.card.step.stars',
  'provider.card.stepSub.stars',
  'farmServices.both.you', 'farmServices.both.farmer', 'farmServices.both.provider', 'farmServices.both.yes', 'farmServices.both.wait',
  'farmServices.both.no', 'farmServices.both.booked', 'farmServices.both.askTitle', 'farmServices.both.askSub',
  'farmServices.both.providerSaysDone', 'farmServices.both.yesDone', 'farmServices.both.notYet', 'farmServices.both.waitProvider',
  'farmServices.both.providerSilent', 'farmServices.both.close', 'farmServices.both.youSaidNotYet', 'farmServices.both.markDone',
  'farmServices.errors.JOB_NOT_STARTED', 'farmServices.errors.DONE_WAITS_OTHER_SIDE', 'provider.errors.DONE_WAITS_OTHER_SIDE',
  'provider.requests.youOffered', 'provider.requests.today', 'provider.requests.farmerSaysDone', 'provider.requests.yesDone',
  'provider.requests.waitFarmerYes', 'provider.requests.farmerSilent', 'provider.requests.close', 'provider.requests.farmerSaysNot',
  'provider.requests.notChosen', 'provider.business.fillNow', 'provider.hours.short', 'provider.hours.perDay', 'provider.daysOff.tapHint',
  'provider.daysOff.addDays_one', 'provider.daysOff.addDays_other', 'provider.daysOff.moreDays', 'provider.daysOff.jobInside',
  'provider.daysOff.legend.job', 'provider.daysOff.legend.busy', 'provider.daysOff.legend.off', 'provider.profile.preview',
  'provider.profile.yearsShort_one', 'provider.profile.yearsShort_other', 'identity.home.CUSTOMER.heroTitle',
  'identity.home.CUSTOMER.heroText', 'identity.home.CUSTOMER.howTitle', 'identity.home.CUSTOMER.steps.see.title',
  'identity.home.CUSTOMER.steps.see.text', 'identity.home.CUSTOMER.steps.talk.title', 'identity.home.CUSTOMER.steps.talk.text',
  'identity.home.CUSTOMER.steps.take.title', 'identity.home.CUSTOMER.steps.take.text',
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
