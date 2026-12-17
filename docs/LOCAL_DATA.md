# Local data and gamification

One local guest profile; no account, server-side progress or device synchronization. Asynchronous AlphabetRepository, LessonRepository, QuizRepository, ProgressRepository and PreferencesRepository interfaces remain dependency-injected. React pages do not directly read/write LocalStorage.

## Contracts and migration

`signlearn.guest.v1` retains its version-3 envelope, preferences, old progress/results, legacy quiz draft and learning activity history. Legacy model preference identifiers are normalized on read and written canonically on the next real update. Historical aliases are accepted by the server as well.

`signlearn.sign-learning.v1` now stores **schema version 2**: existing explored/difficult/remembered sign identifiers, completed lessons, quiz attempts/drafts, plus `game`. The key remains stable. On the first genuine write, the original version-1 bytes are saved under `signlearn.sign-learning.v1.backup.v1`. Existing progress remains; past dates or XP are not invented. An in-memory read does not rewrite existing bytes. Future/invalid schemas are protected from automatic overwrite.

`game` version 1 contains `since` (ISO timestamp), append-only unique reward events `{id,kind,xp,date}`, qualifying practice records `{sessionId:{date,durationMs}}`, and settings `{theme,sound,dailyGoal}`. Date values are local calendar `YYYY-MM-DD`; UTC is used only for date arithmetic to avoid DST-hour assumptions. Theme is light/dark/system; sound defaults off; daily goal defaults to 30 XP.

## Rewards

| Transition | XP | Idempotency identity |
|---|---:|---|
| Explore new sign | 5 | Stable sign ID |
| Complete visual lesson | 20 | Stable lesson ID |
| Correct checked/submitted visual answer | 5 | Attempt ID + question ID |
| Finish fully answered visual quiz | 10 | Attempt ID |
| Recall a marked difficult sign | 10 | Sign ID + local date |
| Explicitly finish qualifying camera practice | 10 | Practice session ID, at least 30 seconds active visible practice |

Values and five level thresholds (0/100/300/600/1000) are centralized in `features/gamification/model.ts`. Activity levels do not certify signing proficiency. Opening the site earns nothing. Correct reference matching earns visual-quiz XP; model predictions alone earn nothing. Eleven badges are derived from genuine records. Seven-day activity and streaks use reward dates; an inactive day breaks the current streak.

All mutations run inside a named Web Lock and reread persistent state before merging. Tabs cannot earn the same unique reward twice. If Web Locks are unavailable, learning continues but new XP is disabled rather than risking duplicate rewards. Storage errors yield explicit persistence warnings and safe volatile behavior. No history is silently pruned to avoid quota errors.

## Backups and privacy

The unified `SignLearn` version-2 export includes sign learning, game records, preferences, old quiz results/progress and activity history. Existing standalone version-1/2 sign backups remain importable. Runtime validation precedes writes; imports merge/deduplicate and never award new XP. Conflicting records/drafts are rejected for manual resolution. A multi-key import is retryable, not an atomic database transaction; keep the exported backup until successful verification. Clearing browser data can erase local history. Back up regularly.

Never store passwords, authentication tokens, uploaded images, webcam frames or biometric templates. Local data is editable by its owner and is not a tamper-proof credential.

Future migration: PostgreSQL behind authenticated FastAPI educational endpoints; preserve content IDs and client event IDs; explicitly consent to guest-to-account import; validate server-side; deduplicate immutable IDs; surface conflicting quiz drafts; merge monotonic exploration/completion sets; use server revisions for mutable preferences. Authentication/database remain deferred.
