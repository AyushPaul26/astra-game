# ASTRA · First play

**Observer only.** Five places are open. No sessions have been observed. Keep all notes local and anonymous.

1. Use a fresh, isolated browser profile for each new player. Open the same unpacked player build at `index.html` without flags. Check that the title offers **Play**. If it offers **Continue**, use a new profile. Leave personal saves alone. Select **Native** at 1920 × 1080, with default **Story**, in-world Chapter I and contextual guidance. Record the build and actual options, including any changes the player makes.
2. Show only [the invitation](player.html). Confirm consent and that they have never played or watched this section. Allow one person at a time. Keep [the observer sheet](observer.html), this page and other sessions out of view. Use a separate device or print the sheet so taking notes cannot pause the game.
3. Let them start normally, including the prologue. Stay silent, even after a death. Never request specific moves, a miss or a retry. If asked for help, offer to stop. Log any advice given. A participant can stop at any point. Measure the first run as it happens. Five to ten minutes is a design guide, never a countdown.
4. Start a stopwatch when control returns beside Hurry after the seven-year jump. Mark the first deliberate gameplay input there, including camera movement. Exclude held inputs from the prologue. Mark the second knock, then the player's answering scrape. Let Mira finish speaking before the interview. Record a stop time and reason if they stop early. Keep retries in elapsed time and note breaks separately.
5. Ask the sheet’s questions only after play, starting with free recall. Leave unseen beats and unanswered questions blank. Offer the same optional extra fight to everyone who reached combat. Record choosing to play separately from actually starting. Export one local JSON per ID before closing or reloading. The page has no autosave.

## How to score

Use observations for actions and the player's own words for understanding. A description of Nao’s shadow leaving him counts, even without a name or number. For two attacks, record two different threats and what warned them. For deliberate defense, match a stated intention to a visible attempt. A successful block by itself is ambiguous. Record the number of further pin shots separately from encounter retries.

Count one independent completion per new player who reaches the shrine, lands the pin and answers the signal in live play without outside help. Built-in assists and retries are allowed. Count a voluntary early stop as incomplete. Flag a technical interruption separately and keep it in the record. Record any later transition to Chapter II separately. Do not count an illustrated fallback, a replay or a scripted route as independent completion.

For each death compare the visible cause and warning with the player's account. Mark an unclear or absent account as such. Record the restored wave, lamp, children and shadow state when a retry occurs. Record any blocker even if a restart works. A completed session cannot erase it.

| ID | Completed unaided | Time to first action / answer | Retries | Deaths clear / total | Blocker or checkpoint issue | Another fight |
|---|---|---|---|---|---|---|
| P01 | | | | | | |
| P02 | | | | | | |
| P03 | | | | | | |
| P04 | | | | | | |
| P05 | | | | | | |

Tally after five first plays. The completion threshold is four of five. Report unknowns explicitly, including any deaths without an account. Zero deaths leave readability untested. Keep progression, checkpoint checks and the selected-preset hardware trace as independent decisions.

## Form check

From the repository root run `python -B dev/slice/playtest/check.py` with Python Playwright and its local Chromium. If the browser cache differs from Windows' default, set `PLAYWRIGHT_BROWSERS_PATH` to the installed cache first. This checks the two sheets offline, exercises temporary downloads and discards the test strings. It never opens the game or supplies player evidence.
