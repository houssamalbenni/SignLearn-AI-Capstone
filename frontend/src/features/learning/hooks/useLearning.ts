import { useQuery } from '@tanstack/react-query'
import { useRepositories } from '../../../data/repositories'
import type { AlphabetRepository } from '../../../data/repositories'
const repositoryKeys=new WeakMap<AlphabetRepository,number>()
let nextKey=0
function repositoryKey(repository:AlphabetRepository){
  if(!repositoryKeys.has(repository))repositoryKeys.set(repository,++nextKey)
  return repositoryKeys.get(repository)!
}
export function useLearning(){
  const {alphabets}=useRepositories()
  return useQuery({queryKey:['education',repositoryKey(alphabets)],queryFn:async()=>{
    const list=await alphabets.list()
    const letters=(await Promise.all(list.map(a=>alphabets.letters(a.id)))).flat()
    return {alphabets:list,letters}
  },staleTime:Infinity,retry:false})
}
