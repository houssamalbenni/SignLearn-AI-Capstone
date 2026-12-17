import {useEffect} from 'react'
import type {Letter} from '../../data/educational'
import {reference} from './references'
import {useSignProgress} from './repository'
export function SignVisit({letter}:{letter:Letter}){const progress=useSignProgress();useEffect(()=>{if(progress.ready&&reference(letter)&&!progress.data.explored.includes(letter.id))void progress.update(d=>{d.explored=[...new Set([...d.explored,letter.id])]})},[letter,progress]);return null}
