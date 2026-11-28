'use client';

import { useCallback } from 'react';
import { useI18n } from '@/providers/i18n-provider';
import type { TKey } from '@/i18n';
import { dictionaries } from '@/i18n';

/** Maps a server `reason` to a localized message, falling back to a generic one. */
export function useErrorText() {
  const { t } = useI18n();
  return useCallback(
    (reason: string) => {
      const key = `errors.${reason}` as TKey;
      return key in dictionaries.en ? t(key) : t('errors.unknown_error');
    },
    [t],
  );
}
