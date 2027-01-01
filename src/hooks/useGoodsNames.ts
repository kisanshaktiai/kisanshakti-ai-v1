import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useCropNames } from '@/hooks/useCropNames';
import type { Goods } from '@/services/produceService';

/**
 * The name of what is sold, in the app language: of the goods when the farmer
 * said which, else of the crop. Goods carry their names from the database; in
 * a language they do not have yet the crop's own name is put in front.
 */
export function useGoodsNames(): (sold: { goods?: Goods | null; crop_id?: string | null }) => string {
  const { i18n } = useTranslation();
  const cropName = useCropNames();
  const language = (i18n.language ?? 'en').split('-')[0];
  return useCallback(({ goods, crop_id }) => {
    const crop = crop_id ? cropName(null, crop_id) : '';
    if (!goods) return crop;
    return goods.names[language] || [crop, goods.names.en].filter(Boolean).join(' · ');
  }, [cropName, language]);
}
