import visualEn from '../locales/en/visual.json'
import visualAr from '../locales/ar/visual.json'
import dashboardEn from '../locales/en/dashboard.json'
import dashboardAr from '../locales/ar/dashboard.json'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '../locales/en/common.json'
import ar from '../locales/ar/common.json'
import cameraEn from '../locales/en/camera.json'
import cameraAr from '../locales/ar/camera.json'
import learningEn from '../locales/en/learning.json'
import learningAr from '../locales/ar/learning.json'
import practiceEn from '../locales/en/practice.json'
import practiceAr from '../locales/ar/practice.json'
import quizEn from '../locales/en/quiz.json'
import quizAr from '../locales/ar/quiz.json'
import { guestStorage } from '../data/repositories'
const language = guestStorage.language()
void i18n.use(initReactI18next).init({ resources: { en: { translation: {...en,visual:visualEn,dashboard:dashboardEn,nav:{...en.nav,dashboard:dashboardEn.nav,learn:learningEn.learnNav,practice:practiceEn.nav,quizzes:quizEn.nav},quiz:quizEn,practice:practiceEn,learning:learningEn,camera:cameraEn,errors:{...en.errors,...cameraEn.errors}} }, ar: { translation: {...ar,visual:visualAr,dashboard:dashboardAr,nav:{...ar.nav,dashboard:dashboardAr.nav,learn:learningAr.learnNav,practice:practiceAr.nav,quizzes:quizAr.nav},quiz:quizAr,practice:practiceAr,learning:learningAr,camera:cameraAr,errors:{...ar.errors,...cameraAr.errors}} } }, lng: language, fallbackLng: 'en', interpolation: { escapeValue: false } })
function applyLanguage(value: string) {
  const language = value === 'ar' ? 'ar' : 'en'
  document.documentElement.lang = language
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
  guestStorage.setLanguage(language)
}
applyLanguage(language)
i18n.on('languageChanged', applyLanguage)
export default i18n
