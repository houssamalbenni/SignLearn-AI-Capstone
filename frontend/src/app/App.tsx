import {GameExperience} from '../features/gamification/components'
import {SignRepositoryProvider,SignStorageWarning} from '../features/sign-learning/repository'
import { Route, Routes, Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { lazy,Suspense } from 'react'
import {ProgressProvider,StorageWarning} from '../features/progress/context'
import { Loading } from '../components/ui/Common'
import { Layout } from '../components/layout/Layout'
import { Home } from '../pages/Home'
const Models=lazy(()=>import('../pages/Models').then(m=>({default:m.Models})))
const Classes=lazy(()=>import('../pages/Classes').then(m=>({default:m.Classes})))
const Status=lazy(()=>import('../pages/Status').then(m=>({default:m.Status})))
const RecognitionLab=lazy(()=>import('../features/recognition/RecognitionLab').then(m=>({default:m.RecognitionLab})))
const Dashboard=lazy(()=>import('../features/sign-learning/Dashboard').then(m=>({default:m.Dashboard})))
const LearnLanding=lazy(()=>import('../features/learning/pages/LearningPages').then(m=>({default:m.LearnLanding})))
const AlphabetLibrary=lazy(()=>import('../features/learning/pages/LearningPages').then(m=>({default:m.AlphabetLibrary})))
const LetterDetails=lazy(()=>import('../features/learning/pages/LearningPages').then(m=>({default:m.LetterDetails})))
const LearningPath=lazy(()=>import('../features/sign-learning/Lessons').then(m=>({default:m.LearningPath})))
const LessonPlayer=lazy(()=>import('../features/sign-learning/Lessons').then(m=>({default:m.LessonPlayer})))
const PracticeLanding=lazy(()=>import('../features/practice/PracticePages').then(m=>({default:m.PracticeLanding})))
const GuidedPractice=lazy(()=>import('../features/practice/PracticePages').then(m=>({default:m.GuidedPractice})))
const QuizCatalog=lazy(()=>import('../features/sign-learning/QuizPages').then(m=>({default:m.QuizCatalog})))
const QuizAttempt=lazy(()=>import('../features/sign-learning/QuizPages').then(m=>({default:m.QuizAttempt})))
export function App() {
  const {pathname}=useLocation()
  const { t } = useTranslation()
  return <SignRepositoryProvider><ProgressProvider><GameExperience/><StorageWarning/><SignStorageWarning/><Routes><Route element={<Layout/>}><Route index element={<Home/>}/><Route path="learn" element={<Suspense fallback={<Loading/>}><LearnLanding/></Suspense>}/><Route path="learn/:alphabet/lessons" element={<Suspense fallback={<Loading/>}><LearningPath/></Suspense>}/><Route path="learn/:alphabet/lessons/:lesson/*" element={<Suspense fallback={<Loading/>}><LessonPlayer/></Suspense>}/><Route path="learn/:alphabet" element={<Suspense fallback={<Loading/>}><AlphabetLibrary key={pathname}/></Suspense>}/><Route path="learn/:alphabet/:letter" element={<Suspense fallback={<Loading/>}><LetterDetails/></Suspense>}/><Route path="practice" element={<Suspense fallback={<Loading/>}><PracticeLanding/></Suspense>}/><Route path="practice/:alphabet/lessons/:lesson" element={<Suspense fallback={<Loading/>}><GuidedPractice/></Suspense>}/><Route path="practice/:alphabet/:letter" element={<Suspense fallback={<Loading/>}><GuidedPractice/></Suspense>}/><Route path="quizzes" element={<Suspense fallback={<Loading/>}><QuizCatalog/></Suspense>}/><Route path="quizzes/session/:id" element={<Suspense fallback={<Loading/>}><QuizAttempt/></Suspense>}/><Route path="quizzes/session/:id/results" element={<Suspense fallback={<Loading/>}><QuizAttempt/></Suspense>}/><Route path="quizzes/:alphabet" element={<Suspense fallback={<Loading/>}><QuizCatalog/></Suspense>}/><Route path="quizzes/:alphabet/lessons/:lesson" element={<Suspense fallback={<Loading/>}><QuizCatalog/></Suspense>}/><Route path="dashboard/quizzes/:id" element={<Suspense fallback={<Loading/>}><QuizAttempt/></Suspense>}/><Route path="dashboard/*" element={<Suspense fallback={<Loading/>}><Dashboard/></Suspense>}/><Route path="recognition" element={<Suspense fallback={<Loading/>}><RecognitionLab/></Suspense>}/><Route path="models" element={<Suspense fallback={<Loading/>}><Models/></Suspense>}/><Route path="classes" element={<Suspense fallback={<Loading/>}><Classes/></Suspense>}/><Route path="status" element={<Suspense fallback={<Loading/>}><Status/></Suspense>}/><Route path="*" element={<div className="shell page"><h1>{t('common.notFound')}</h1><Link to="/" className="button primary">{t('common.backHome')}</Link></div>}/></Route></Routes></ProgressProvider></SignRepositoryProvider>
}

