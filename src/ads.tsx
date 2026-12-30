import React from 'react';

/** Default (non-ads platform) build: nothing is free-with-ads, no ad slots. The ads build has its own platform file. */
export const FREE_WITH_ADS = false;
export const hasAllFeatures = (isPro: boolean): boolean => isPro;
export const shouldHideAds = (isPro: boolean): boolean => isPro;
export function setAdsHidden(_hidden: boolean): void {}
export async function initAds(): Promise<void> {}
export function maybeShowInterstitial(): void {}
export const useAdPrivacyChoices = (): boolean => false;
export async function showAdPrivacyChoices(): Promise<void> {}
export function BannerSlot() { return null; }
