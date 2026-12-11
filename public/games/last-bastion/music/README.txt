LAST BASTION MUSIC
Drop .mp3 files in this folder and list them in tracks.json. Any slot can hold several tracks (one is picked at random).

  title    - title screen (also used on the world map if "map" is empty)
  map      - world map
  battle   - Greenwood + Frostpeak levels (also the fallback for battle_dark and boss)
  battle_dark - Gloomfen + Ashlands levels
  boss     - the four boss levels (3, 6, 9, 12)
  victory  - plays once on a win
  defeat   - plays once on a loss

Example tracks.json:
  { "title": ["title_theme.mp3"], "map": [], "battle": ["greenwood.mp3", "frostpeak.mp3"], "boss": ["dragon.mp3"], "victory": ["win.mp3"], "defeat": [] }

The in-game music button mutes/unmutes; sound effects are generated in code and need no files.
