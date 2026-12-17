import arabic from '../content/alphabets/arabic.json'
import english from '../content/alphabets/english.json'
import arabicLetters from '../content/letters/arabic.json'
import englishLetters from '../content/letters/english.json'
import mappings from '../content/mappings/arabic-model-mapping.json'
export const bundledEducation:unknown={...mappings,schemaVersion:2,alphabets:[arabic,english],letters:[...arabicLetters,...englishLetters]}
