// Module state resets on a full document load, not on Astro route changes.
let documentIntroPending = true

document.addEventListener('astro:before-preparation', () => {
  documentIntroPending = false
})

export function claimDocumentIntro() {
  const pending = documentIntroPending
  documentIntroPending = false
  return pending
}
