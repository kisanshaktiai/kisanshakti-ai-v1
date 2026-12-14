import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Lightbulb, Map as MapIcon, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';
import { useLanguageStore } from '@/stores/languageStore';
import '@/living/living.css';
import './landGuide.css';

interface LandInstructionDialogProps {
  open: boolean;
  onClose: () => void;
  onStart: () => void;
}

/* The field used in every scene: four corners in the scene's 320 x 220 drawing space. */
const A = [95, 60], B = [225, 48], C = [245, 160], D = [85, 170];
const CORNERS = [A, B, C, D];
const SEGMENTS = CORNERS.map((p, i) => {
  const q = CORNERS[(i + 1) % 4];
  return { p, q, len: Math.round(Math.hypot(q[0] - p[0], q[1] - p[1])) };
});
const POLY = CORNERS.map((p) => p.join(',')).join(' ');

/** Fields and road drawn the same way in each scene, so the farmer sees one map from step to step. */
function Ground() {
  return (
    <>
      <rect className="lg-bg" width="320" height="220" />
      <path className="lg-patch-b" d="M0 0 H88 L80 120 L0 128 Z" />
      <path className="lg-patch-d" d="M232 0 H320 V118 L252 150 Z" />
      <path className="lg-patch-c" d="M95 60 L225 48 L245 160 L85 170 Z" />
      <path className="lg-patch-a" d="M0 140 L82 176 L70 220 H0 Z" />
      <path className="lg-patch-b" d="M252 168 L320 150 V220 H236 Z" />
      <path className="lg-road" d="M-10 196 C 90 186, 180 204, 330 186" />
      <polygon className="lg-bund" points={POLY} />
    </>
  );
}

function Finger({ style }: { style: React.CSSProperties }) {
  return (
    <g className="lg-anim lg-transient" style={style}>
      <circle className="lg-finger" r="13" />
      <circle r="4" fill="hsl(var(--foreground) / 0.55)" />
    </g>
  );
}

/** Step 1: the map opens at the farmer's place, a pinch zooms in, the location pin lands on the field. */
function SceneLocate() {
  return (
    <>
      <g className="lg-anim" style={{ animation: 'lg-zoom 1.8s .2s both', transformOrigin: '160px 110px' }}><Ground /></g>
      <circle className="lg-ring lg-anim lg-transient lg-origin" cx="165" cy="108" r="16" style={{ animation: 'lg-ring 1.2s 2.1s both' }} />
      <g className="lg-anim" style={{ animation: 'lg-drop .8s 1.5s both' }}>
        <path className="lg-pin" d="M165 112 c-10-12-16-19-16-27 a16 16 0 0 1 32 0 c0 8-6 15-16 27z" />
        <circle className="lg-pin-hole" cx="165" cy="85" r="6" />
      </g>
      <g transform="translate(165 140)">
        <g className="lg-anim lg-transient" style={{ animation: 'lg-pinch-l 1.4s .2s both' }}><circle className="lg-finger" r="11" /></g>
        <g className="lg-anim lg-transient" style={{ animation: 'lg-pinch-r 1.4s .2s both' }}><circle className="lg-finger" r="11" /></g>
      </g>
    </>
  );
}

/** Step 2: a finger taps the four corners; numbered dots appear and the edges join them. */
function SceneTap() {
  const tapAt = [0.6, 1.32, 2.04, 2.76];
  return (
    <>
      <Ground />
      <polygon className="lg-fill lg-anim" points={POLY} style={{ animation: 'lg-fade .6s 3.3s both' }} />
      {SEGMENTS.map((s, i) => (
        <line key={i} className="lg-edge lg-anim" x1={s.p[0]} y1={s.p[1]} x2={s.q[0]} y2={s.q[1]}
          style={{ ['--len' as string]: s.len, strokeDasharray: s.len, animation: `lg-draw .6s ${tapAt[i] + 0.1}s both` } as React.CSSProperties} />
      ))}
      {CORNERS.map((p, i) => (
        <g key={i} transform={`translate(${p[0]} ${p[1]})`}>
          <circle className="lg-tap lg-anim lg-transient lg-origin" r="14" style={{ animation: `lg-tapring .6s ${tapAt[i]}s both` }} />
          <g className="lg-anim lg-origin" style={{ animation: `lg-pop .35s ${tapAt[i]}s both` }}>
            <circle className="lg-dot" r="11" />
            <text className="lg-dot-t">{i + 1}</text>
          </g>
        </g>
      ))}
      <Finger style={{ animation: 'lg-finger-corners 3.6s 0s both' }} />
    </>
  );
}

/** Step 3: a walker goes once round the bund; the GPS trail follows behind. */
function SceneWalk() {
  return (
    <>
      <Ground />
      {SEGMENTS.map((s, i) => (
        <line key={i} className="lg-trail lg-anim" x1={s.p[0]} y1={s.p[1]} x2={s.q[0]} y2={s.q[1]}
          style={{ ['--len' as string]: s.len, strokeDasharray: s.len, animation: `lg-draw .9s ${0.3 + i * 0.9}s both`, animationTimingFunction: 'linear' } as React.CSSProperties} />
      ))}
      <polygon className="lg-fill lg-anim" points={POLY} style={{ animation: 'lg-fade .5s 4s both' }} />
      <g className="lg-anim lg-transient" style={{ animation: 'lg-walk 3.6s .3s both', animationTimingFunction: 'linear' }}>
        <circle className="lg-halo" r="16" />
        <circle className="lg-walker" r="8" />
      </g>
    </>
  );
}

/** Step 4: the area shows, one corner sits off the bund and is dragged onto it, then save is pressed. */
const C_OFF = [268, 136];
const POLY_OFF = [A, B, C_OFF, D].map((p) => p.join(',')).join(' ');
function SceneSave({ areaLabel, saveLabel }: { areaLabel: string; saveLabel: string }) {
  return (
    <>
      <Ground />
      <g className="lg-anim" style={{ animation: 'lg-fadeout .3s 1.75s both' }}>
        <polygon className="lg-fill" points={POLY_OFF} />
        <polygon className="lg-edge" points={POLY_OFF} />
      </g>
      <g className="lg-anim" style={{ animation: 'lg-fade .3s 1.75s both' }}>
        <polygon className="lg-fill" points={POLY} />
        <polygon className="lg-edge" points={POLY} />
      </g>
      {[A, B, D].map((p, i) => (
        <g key={i} transform={`translate(${p[0]} ${p[1]})`}><circle className="lg-dot" r="9" /></g>
      ))}
      <g transform={`translate(${C[0]} ${C[1]})`}>
        <g className="lg-anim" style={{ animation: 'lg-dragc .9s .85s both', animationTimingFunction: 'ease-in-out' }}>
          <circle className="lg-dot" r="11" />
        </g>
      </g>
      <g className="lg-anim lg-origin" style={{ animation: 'lg-pop .45s .2s both' }}>
        <rect className="lg-badge" x="112" y="92" width="96" height="34" rx="17" />
        <rect x="126" y="102" width="14" height="14" rx="3" fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" />
        <text className="lg-badge-t" x="148" y="114">{areaLabel}</text>
      </g>
      <Finger style={{ animation: 'lg-finger-drag 1.7s .3s both' }} />
      <g className="lg-anim" style={{ animation: 'lg-fade .4s 2.1s both' }}>
        <rect className="lg-btn" x="46" y="182" width="180" height="30" rx="15" />
        <text className="lg-btn-t" x="136" y="197">{saveLabel}</text>
      </g>
      <circle className="lg-tap lg-anim lg-transient lg-origin" cx="136" cy="197" r="16" style={{ animation: 'lg-tapring .6s 3.5s both' }} />
      <Finger style={{ animation: 'lg-finger-save 1.4s 2.3s both' }} />
    </>
  );
}

/** Step 5: the details page fills village, taluka, district and state by itself, each with a tick. */
function SceneDetails({ labels }: { labels: string[] }) {
  return (
    <>
      <rect className="lg-bg" width="320" height="220" />
      <rect className="lg-card" x="40" y="14" width="240" height="168" rx="18" />
      <path className="lg-spark lg-anim lg-origin" d="M258 24 l3 7 l7 3 l-7 3 l-3 7 l-3-7 l-7-3 l7-3z" style={{ animation: 'lg-pop .4s .2s both' }} />
      {labels.map((label, i) => {
        const y = 38 + i * 36;
        const delay = 0.5 + i * 0.6;
        return (
          <g key={i}>
            <text className="lg-row-l" x="58" y={y}>{label}</text>
            <rect className="lg-row-v lg-anim lg-origin-left" x="58" y={y + 7} width="150" height="14" rx="7" style={{ animation: `lg-grow .5s ${delay}s both` }} />
            <path className="lg-tick lg-anim" d={`M226 ${y + 14} l6 6 l12 -12`} style={{ ['--len' as string]: 26, strokeDasharray: 26, animation: `lg-draw .3s ${delay + 0.45}s both` } as React.CSSProperties} />
          </g>
        );
      })}
    </>
  );
}

/**
 * Add-land guide, shown before the map opens. Full screen, one step at a time, each with a
 * short drawing that shows the action (plays once; "Watch again" replays it) and the text read
 * aloud in the farmer's language. Button names inside the text are the map's own labels, so the
 * guide and the map always say the same words.
 */
export function LandInstructionDialog({ open, onClose, onStart }: LandInstructionDialogProps) {
  const { t } = useTranslation();
  const { currentLanguage } = useLanguageStore();
  const [step, setStep] = useState(0);
  const [play, setPlay] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const { speak, stop, isSpeaking } = useTextToSpeech({ language: currentLanguage });

  const labels = {
    tap: t('lands.map.mode.tap_to_mark'),
    walk: t('lands.map.mode.walk_boundary'),
    start: t('lands.map.gps.start_tracking'),
    stop: t('lands.map.gps.stop_tracking'),
    save: t('lands.map.actions.save_boundary'),
  };
  const steps = [1, 2, 3, 4, 5].map((n) => ({
    title: t(`lands.add_land.guide.s${n}.title`),
    text: t(`lands.add_land.guide.s${n}.text`, labels),
    tip: t(`lands.add_land.guide.s${n}.tip`, labels),
  }));
  const total = steps.length;
  const cur = steps[step];
  // Read as whole sentences: title, text, then the tip. Quote marks are for the eye only; read aloud
  // they make the voice pause inside a sentence, so they are left out of the spoken text.
  const say = (i: number) => speak([steps[i].title, steps[i].text, steps[i].tip]
    .map((part) => part.replace(/[“”"]/g, '').trim())
    .map((part) => (/[.!?\u0964]$/.test(part) ? part : `${part}.`))
    .join(' '));

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => say(0), 500);
    return () => { window.clearTimeout(id); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const go = (i: number) => { setStep(i); setPlay((p) => p + 1); bodyRef.current?.scrollTo({ top: 0 }); say(i); };
  const begin = () => { stop(); onStart(); };
  if (!open) return null;

  const scene = [
    <SceneLocate key="s1" />,
    <SceneTap key="s2" />,
    <SceneWalk key="s3" />,
    <SceneSave key="s4" areaLabel={t('lands.map.area.label')} saveLabel={labels.save} />,
    <SceneDetails key="s5" labels={[t('lands.location.village'), t('lands.location.taluka'), t('lands.location.district'), t('lands.location.state')]} />,
  ][step];

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="lg-title"
      className="fixed inset-0 z-[60] flex flex-col bg-background"
      style={{ paddingTop: 'calc(var(--safe-top) + 8px)', paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
      <div className="flex items-center gap-3" style={{ paddingInline: 'var(--lf-gut)' }}>
        <button type="button" onClick={() => { stop(); onClose(); }} aria-label={t('common.close')}
          className="lf-round shrink-0 border border-border bg-card text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <X size={20} aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <h1 id="lg-title" className="lf-head truncate text-foreground" style={{ lineHeight: 1.25 }}>{t('lands.add_land.guide.title')}</h1>
          <p className="lf-cap text-muted-foreground" style={{ lineHeight: 1.3 }}>{t('lands.add_land.guide.stepOf', { n: step + 1, total })}</p>
        </div>
        <button type="button" onClick={() => (isSpeaking ? stop() : say(step))} aria-label={isSpeaking ? t('living.stop') : t('living.listen')}
          className="lf-round shrink-0 border border-primary/30 bg-primary/10 text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {isSpeaking ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}
        </button>
      </div>

      <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto" style={{ padding: '14px var(--lf-gut) 0' }}>
        <div className="lg-stage">
          <svg key={`${step}-${play}`} className="lg-scene" viewBox="0 0 320 220" role="img" aria-label={cur.title}>
            {scene}
          </svg>
        </div>
        <div className="mt-2 flex justify-end">
          <button type="button" className="lg-replay" onClick={() => setPlay((p) => p + 1)}>
            <RotateCcw size={16} aria-hidden />{t('lands.add_land.guide.replay')}
          </button>
        </div>

        <h2 className="lf-head mt-1 text-foreground">{cur.title}</h2>
        <p className="lf-read mt-1 text-foreground/85">{cur.text}</p>
        <p className="lf-cap mt-3 flex gap-2 rounded-2xl bg-info/10 p-3 text-foreground" style={{ lineHeight: 1.55 }}>
          <Lightbulb size={18} className="mt-0.5 shrink-0 text-info" aria-hidden />
          <span>{cur.tip}</span>
        </p>
      </div>

      <div style={{ padding: '12px var(--lf-gut) 0' }}>
        <div className="mb-3 flex gap-1.5" aria-hidden>
          {steps.map((_, i) => <span key={i} className="lg-seg" data-on={i <= step} />)}
        </div>
        <div className="flex gap-2">
          {step > 0 && (
            <button type="button" onClick={() => go(step - 1)}
              className="inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-5 lf-lab text-foreground">
              <ArrowLeft size={18} className="rtl:rotate-180" aria-hidden />{t('lands.add_land.guide.back')}
            </button>
          )}
          {step < total - 1 ? (
            <button type="button" onClick={() => go(step + 1)}
              className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-5 lf-lab text-primary-foreground">
              {t('lands.add_land.guide.next')}<ArrowRight size={18} className="rtl:rotate-180" aria-hidden />
            </button>
          ) : (
            <button type="button" onClick={begin}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 lf-lab text-primary-foreground">
              <MapIcon size={18} aria-hidden />{t('lands.add_land.guide.start')}
            </button>
          )}
        </div>
        {step < total - 1 && (
          <button type="button" onClick={begin} className="mx-auto mt-1 flex min-h-11 items-center px-3 lf-cap font-semibold text-primary">
            {t('lands.add_land.guide.skip')}
          </button>
        )}
      </div>
    </div>
  );
}
