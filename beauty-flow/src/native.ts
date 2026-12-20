import { Capacitor } from '@capacitor/core';

/** Running inside the App Store / Play Store app (Capacitor), not a browser. */
export const isNativeApp = Capacitor.isNativePlatform();
/** Store apps: plans can't be sold in them outside the stores' own billing (App Store 3.1.1, Google Play payments policy), so no upgrade buttons there. */
export const hidePlanSales = isNativeApp;
