import { Dialog } from '../ui/Dialog'
import './HowToPlay.css'

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" onClose={onClose} size="md">
      <ol className="rules">
        <li>You get a 5×5 board of Wikipedia articles and start on a random article that isn’t on it.</li>
        <li>Move by clicking links in the article. There’s no search.</li>
        <li>When you open an article that’s on your board, its square is marked. Redirects count.</li>
        <li>Complete a row, column, or diagonal to win.</li>
      </ol>
      <h3 className="rules__heading">Scoring</h3>
      <p>Score = time in seconds × clicks. Lower is better.</p>
      <ul className="rules__notes">
        <li>Every article you open counts as a click, including going back to one from your history.</li>
        <li>The timer pauses while an article is loading.</li>
        <li>Links to articles you’ve already visited have a dotted underline.</li>
      </ul>
    </Dialog>
  )
}
