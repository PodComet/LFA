# Kickoff restart consistency — 2.3.1

Opening kickoffs, kickoffs after goals, and second-half kickoffs now use one shared setup routine in `engine/lib/restarts.js`.

Every kickoff resets active players to their formation, positions the taker and supporting player at the centre, and updates their movement targets to match. Exactly one player owns the stationary ball. The kicking team attacks and its opponent defends. The initial direction follows the team's current end of the pitch.

The reset clears old offside flags, forced actions, ball trajectories, shot power/type, save-attempt history, previous free-kick markers, deflection/body-part information, touch age and pending ball destinations. Inactive players stay inactive. Positions and movement targets use separate arrays.

Goal handlers still credit and log the scorer, increment the correct team score, give the conceding team the ball and stop that iteration. Own-goal attribution is retained. The shared setup does not reset fitness, skills, identities, captains, statistics, match iteration or half; the existing half-change routine retains its own responsibilities.

The existing centre arrangement, ordinary two-attacker taker selection, goalkeeper tuning and contact-order policy are retained. An inactive attacker cannot be selected for kickoff.

Validation: seven targeted regression tests reproduce failures with the previous routines and pass with the shared routine. The full 107-test suite, lint and site build pass. Twenty isolated website-run physics matches pass legal-score, scorer-total and goal-trace checks; the first match reproduces exactly with the same seed and inputs.

This is the restart-standardization item from the kickoff investigation. The broader kickoff disadvantage has not been remeasured by this update. The measurements in PHYSICS-2.3.md describe version 2.3.0; they must not be presented as measured outcomes for 2.3.1. A larger experiment that independently swaps kickoff ownership, pitch direction and processing order remains the next calibration step.

New physics matches record engine version 2.3.1. Previously saved results and replay traces are preserved; re-simulation across engine versions can produce different results. No new dependency is required.

Note, 2026-12-14: the larger experiment named above is in docs/PHYSICS-2.5.md. It exchanges kickoff ownership and pitch direction independently and measures the slot, which carries processing order, with both balanced; processing order was not switched on its own. "Second-half kickoffs" describes a routine no saved match uses: web matches never call engine.startSecondHalf, so they have no second half.
