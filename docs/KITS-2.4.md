# Club kits — version 2.4

Open **Statistics → Teams** to compare all 15 clubs' home, away and third shirts. Open a club to see the full collection with matching shorts and socks. **Front / Back** changes all three previews; **Download kit** saves the selected view as a standalone, scalable SVG.

The 45 designs use club-specific pinstripes, broad stripes, sashes, hoops, chevrons, chest bands and shoulder panels, with collars, cuffs, seams, woven texture and club monograms. Back views show a sample number 6; this does not change squad numbers. Each club keeps its home colours. A C Π Rell has a light away kit and Puzi Rann a dark away kit to improve contrast. Every current club has at least one alternative whose main shirt colour contrasts with the home shirt.

`lib/kits.js` is the shared design source. The existing clubs resolve by permanent ID so renaming them keeps their design. Legacy records without IDs resolve by name. New clubs receive stable designs based on their ID, with valid colour fallbacks. Changes to a club's primary and secondary colours flow into its kit. Existing textual `jersey` fields are retained as legacy metadata; the new renderer does not interpret free-text descriptions. No saved league migration is needed.

New press photos receive an image of the complete home kit instead of a two-colour block. The photographic reference and website use the same renderer. New portrait prompts also describe the home kit. Existing photos remain cached, and generation remains subject to the existing photo settings. AI images may interpret details loosely. This release does not change match kit selection, replay markers, older illustration artwork or previously generated media.

Validation: 113 automated tests pass, including colour contrast, stable club identity, legacy/new clubs, SVG escaping, isolated SVG references and conversion to a photo-reference PNG with the installed canvas library. Browser checks covered every club and all 45 kits, front/back controls, downloadable valid SVG, a 375px mobile viewport and the light theme. Desktop and mobile artwork was visually inspected. No extra Python package, plugin or image-generation model is required.

The match engine remains version 2.3.1: the app version changes to 2.4.0 without changing seeded match outcomes.
