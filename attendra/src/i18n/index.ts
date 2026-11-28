import { en } from './en';
import { ar } from './ar';

export type TKey = keyof typeof en;
export const dictionaries: Record<'ar' | 'en', Record<TKey, string>> = { en, ar };
