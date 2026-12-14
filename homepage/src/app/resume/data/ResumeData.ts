import {LocalizedText} from '../../shared/translation/LocalizedText';

export type ResumeData = {
    aboutMe: string,
    experience: Career,
    skills: Skill[]
}

export type Career = {
  id?: number,
  title: string,
  description: string[],
  from: number,
  // Omitted for the current position
  to?: number
}[]

/**
 * Career step as it is stored in backend, with texts in all languages.
 */
export type CareerStepRaw = {
  id: number,
  title: LocalizedText,
  // Bullet points per language code
  description: { [language: string]: string[] },
  from: number,
  // Omitted (or null) for the current position
  to?: number | null
}

/**
 * Data to send to backend to create a new career step.
 */
export type NewCareerStep = Omit<CareerStepRaw, 'id'>

export type Skill = {
  id?: number,
  name: string,
  level: number,
  category: string
  description?: string
}
