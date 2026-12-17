import {useQuery} from '@tanstack/react-query'
import {useRepositories} from '../../data/repositories'
import type {LessonRepository} from '../../data/repositories'
const keys=new WeakMap<LessonRepository,number>();let count=0
export function useLessons(){
 const {lessons}=useRepositories()
 if(!keys.has(lessons))keys.set(lessons,++count)
 return useQuery({queryKey:['lessons',keys.get(lessons)],queryFn:()=>lessons.list(),staleTime:Infinity,retry:false})
}
