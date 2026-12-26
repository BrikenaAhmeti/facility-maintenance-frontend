import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import enActivity from "@/locales/en/activity.json";
import enAuth from "@/locales/en/auth.json";
import enBilling from "@/locales/en/billing.json";
import enCatalog from "@/locales/en/catalog.json";
import enCommon from "@/locales/en/common.json";
import enLayout from "@/locales/en/layout.json";
import enManagement from "@/locales/en/management.json";
import enNotifications from "@/locales/en/notifications.json";
import enPlans from "@/locales/en/plans.json";
import enPreventive from "@/locales/en/preventive.json";
import enRegistration from "@/locales/en/registration.json";
import enReporting from "@/locales/en/reporting.json";
import enRota from "@/locales/en/rota.json";
import enWorkOrders from "@/locales/en/work-orders.json";
import sqActivity from "@/locales/sq/activity.json";
import sqAuth from "@/locales/sq/auth.json";
import sqBilling from "@/locales/sq/billing.json";
import sqCatalog from "@/locales/sq/catalog.json";
import sqCommon from "@/locales/sq/common.json";
import sqLayout from "@/locales/sq/layout.json";
import sqManagement from "@/locales/sq/management.json";
import sqNotifications from "@/locales/sq/notifications.json";
import sqPlans from "@/locales/sq/plans.json";
import sqPreventive from "@/locales/sq/preventive.json";
import sqRegistration from "@/locales/sq/registration.json";
import sqReporting from "@/locales/sq/reporting.json";
import sqRota from "@/locales/sq/rota.json";
import sqWorkOrders from "@/locales/sq/work-orders.json";

const fallbackLanguage = "en";
const defaultNamespace = "common";
const languageStorageKey = "facility-maintenance.language";

export const languages = [fallbackLanguage, "sq"] as const;

const resources = {
  en: {
    common: enCommon,
    auth: enAuth,
    activity: enActivity,
    billing: enBilling,
    catalog: enCatalog,
    layout: enLayout,
    registration: enRegistration,
    reporting: enReporting,
    plans: enPlans,
    preventive: enPreventive,
    management: enManagement,
    notifications: enNotifications,
    rota: enRota,
    "work-orders": enWorkOrders,
  },
  sq: {
    common: sqCommon,
    auth: sqAuth,
    activity: sqActivity,
    billing: sqBilling,
    catalog: sqCatalog,
    layout: sqLayout,
    registration: sqRegistration,
    reporting: sqReporting,
    plans: sqPlans,
    preventive: sqPreventive,
    management: sqManagement,
    notifications: sqNotifications,
    rota: sqRota,
    "work-orders": sqWorkOrders,
  },
};

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNamespace;
    resources: typeof resources.en;
    strictKeyChecks: true;
  }
}

const getSupportedLanguage = (language: string | null) => {
  const code = language?.toLowerCase().split("-")[0];
  return languages.find((supportedLanguage) => supportedLanguage === code);
};

const getSavedLanguage = () => {
  try {
    return getSupportedLanguage(localStorage.getItem(languageStorageKey));
  } catch {
    return undefined;
  }
};

const initialLanguage =
  getSavedLanguage() ??
  [...navigator.languages, navigator.language]
    .map(getSupportedLanguage)
    .find(Boolean) ??
  fallbackLanguage;

export const i18n = createInstance();

void i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage,
  fallbackLng: fallbackLanguage,
  supportedLngs: languages,
  ns: [
    "common",
    "auth",
    "activity",
    "billing",
    "registration",
    "reporting",
    "plans",
    "preventive",
    "management",
    "notifications",
    "catalog",
    "layout",
    "rota",
    "work-orders",
  ],
  defaultNS: defaultNamespace,
  initAsync: false,
  interpolation: { escapeValue: false },
});

const updateLanguage = () => {
  const language = i18n.resolvedLanguage ?? fallbackLanguage;
  document.documentElement.lang = language;
  document.title = i18n.t("appName");

  try {
    localStorage.setItem(languageStorageKey, language);
  } catch {
    return;
  }
};

i18n.on("languageChanged", updateLanguage);
updateLanguage();
