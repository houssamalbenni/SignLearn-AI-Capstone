import type {Letter} from '../../data/educational'
import {SignVisual} from '../learning/components/SignVisual'
/** The shared reference policy also applies to experimental practice. */
export function EnglishPracticeReference({letter}:{letter:Letter}){return <SignVisual letter={letter}/>}
