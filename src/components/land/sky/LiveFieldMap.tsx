import { useEffect, useRef } from 'react';
import { useGoogleMapsScript } from '@/components/maps/GoogleMapsScriptProvider';
import { MAX_ZOOM, MIN_ZOOM, type FieldView } from '@/components/land/sky/fieldView';

/**
 * The Google satellite photo under the field drawing.
 *
 * COST: Google bills one load each time a map is CREATED. One map is kept for the whole app session and moved into
 * whichever page needs it, so changing land, layer or page, moving the map and full screen cost nothing more. On the web
 * this is billed as a dynamic map with or without a Map ID; only the native Android/iOS SDK is free of the limit.
 *
 * The map carries the photo only. The field, its satellite colours and the flag are drawn over it by FieldHero, which
 * follows the map's own centre and zoom through `onView`. `onReady(false)` = the map cannot be shown; the page then
 * keeps its own drawing.
 */
let sharedContainer: HTMLDivElement | null = null;
let sharedMap: google.maps.Map | null = null;
let photoSeen = false;
let refused = false;
const refusedListeners = new Set<() => void>();

/** The session already has its map: showing it again is free, so there is nothing to wait for. */
export const hasLiveMap = () => sharedMap != null && !refused;

function getSharedMap(view: FieldView): { container: HTMLDivElement; map: google.maps.Map } {
  if (!sharedContainer) { sharedContainer = document.createElement('div'); sharedContainer.style.cssText = 'width:100%;height:100%'; }
  if (!sharedMap) {
    // Google calls this when the key, its site list or billing refuses the map
    (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => { refused = true; refusedListeners.forEach((f) => f()); };
    sharedMap = new google.maps.Map(sharedContainer, {
      center: { lat: view.lat, lng: view.lng }, zoom: view.zoom,
      mapTypeId: 'satellite', disableDefaultUI: true, keyboardShortcuts: false, isFractionalZoomEnabled: true,
      tilt: 0, heading: 0, // north-up: the direction words depend on it
      clickableIcons: false, scaleControl: true, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM,
    });
  }
  return { container: sharedContainer, map: sharedMap };
}

export function LiveFieldMap({ view, free, onView, onReady }: {
  /** where the page wants the map; set again only when the land, the frame or the mode changes */
  view: FieldView;
  /** full screen: the farmer moves and zooms. On the page the map stands still, so a finger on it scrolls the page. */
  free: boolean;
  onView: (v: FieldView) => void; onReady: (ok: boolean) => void;
}) {
  const { isLoaded, loadError } = useGoogleMapsScript();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cb = useRef({ onView, onReady }); cb.current = { onView, onReady };
  const viewRef = useRef(view); viewRef.current = view;

  useEffect(() => { if (loadError) cb.current.onReady(false); }, [loadError]);

  useEffect(() => {
    const host = hostRef.current;
    if (!isLoaded || !host) return;
    const refuse = () => cb.current.onReady(false);
    if (refused) { refuse(); return; }
    refusedListeners.add(refuse);
    const { container, map } = getSharedMap(viewRef.current);
    host.appendChild(container);
    const follow = () => {
      const c = map.getCenter(), zoom = map.getZoom();
      if (c && zoom != null && host.clientWidth) cb.current.onView({ lat: c.lat(), lng: c.lng(), zoom, w: host.clientWidth, h: host.clientHeight });
    };
    const ready = () => { photoSeen = true; follow(); if (!refused) cb.current.onReady(true); };
    const listeners = [map.addListener('bounds_changed', follow), map.addListener('idle', follow), map.addListener('tilesloaded', ready)];
    if (photoSeen) ready();
    return () => {
      refusedListeners.delete(refuse);
      listeners.forEach((l) => l.remove());
      if (container.parentNode === host) host.removeChild(container); // moved out, never destroyed
    };
  }, [isLoaded]);

  useEffect(() => {
    if (!isLoaded || !sharedMap) return;
    sharedMap.setOptions({ gestureHandling: free ? 'greedy' : 'none', zoomControl: free, zoomControlOptions: { position: google.maps.ControlPosition.RIGHT_CENTER } });
  }, [isLoaded, free]);
  useEffect(() => {
    if (!isLoaded || !sharedMap) return;
    google.maps.event.trigger(sharedMap, 'resize');
    sharedMap.setZoom(view.zoom); sharedMap.setCenter({ lat: view.lat, lng: view.lng });
  }, [isLoaded, view]);

  return <div ref={hostRef} className="absolute inset-0" />;
}
