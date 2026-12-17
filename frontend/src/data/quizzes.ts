import type {Alphabet,Letter} from './educational'
import type {Lesson} from './lessons'
import type {QuizDefinition} from '../features/quizzes/engine'
import {compatibleTypes} from '../features/quizzes/engine'
/** Configurations reference validated existing content; no duplicate instructional catalog. */
export function quizDefinitions(alphabets:Alphabet[],letters:Letter[],lessons:Lesson[]):QuizDefinition[]{
 return alphabets.flatMap(a=>[null,...lessons.filter(l=>l.alphabetId===a.id)].map(lesson=>{
  const ids=lesson?.letterIds??letters.filter(l=>l.alphabetId===a.id).map(l=>l.id)
  return {id:lesson?`quiz.${lesson.id}`:`quiz.${a.slug}.full`,alphabetId:a.id,lessonId:lesson?.id??null,title:lesson?.title??a.title,letterIds:[...ids],types:compatibleTypes(ids.map(id=>letters.find(l=>l.id===id)!)),version:1 as const}
 }))
}
