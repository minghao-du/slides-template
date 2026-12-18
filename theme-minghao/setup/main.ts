import { defineAppSetup } from '@slidev/types'
import { setupExternalLinks } from './externalLinks'

export default defineAppSetup(() => {
  setupExternalLinks()
})
