<p align="center">
  <a href="https://franke112.github.io/flowfootball-game/"><img src="site/img/share.png" alt="FlowFootball. Three player cards drawn as caricatures: Granthorpe, Alderton and Prestwich." width="820"></a>
</p>

<h3 align="center"><a href="https://franke112.github.io/flowfootball-game/play/">Play it in your browser</a></h3>

<p align="center">Free. No account, no ads, nothing to buy.</p>

FlowFootball is a football card game for a phone held upright. You run Elderwick Athletic, a broke club in the fifth division with eleven local lads and a rich neighbour across the river. You choose the cards, and all twenty-two men play out what happens on the pitch.

<p align="center">
  <img src="site/img/goal.webp" alt="An attack: Elderwick pass their way up the pitch, win the duel and score." width="300">
</p>

## How an attack goes

| Build | Break | Box | Watch |
| :---: | :---: | :---: | :---: |
| <img src="site/img/screen-build.webp" alt="Choosing cards for the build" width="190"> | <img src="site/img/screen-break.webp" alt="Pushing for the box or banking the cross" width="190"> | <img src="site/img/screen-box.webp" alt="Sending three men into the box" width="190"> | <img src="site/img/screen-verdict.webp" alt="The verdict after a goal" width="190"> |
| Play up to three cards. Whatever you keep can cross the ball later. | Push for the box, or bank a safe cross. Lose the ball in the push and they break on you. | The scout says which side they'll guard. He's right about seven times in ten. | They play it out, and you're shown the odds and what decided it. |

Then the other side attacks and you do the guessing. Fouls, free kicks, corners and penalties all count. There's no offside, on purpose.

## What else is in it

<p align="center">
  <img src="site/img/screen-club.webp" alt="The club between matches" width="190">
  <img src="site/img/screen-pack.webp" alt="An opened pack of players" width="190">
  <img src="site/img/screen-sheet.webp" alt="The team sheet" width="190">
  <img src="site/img/screen-story.webp" alt="The chairman welcomes you to Holm Park" width="190">
</p>

- A career through five divisions: The Foundation, The Mud, The Long Road, The Bright Lights and The Apex.
- Training, a transfer market, packs, a backroom staff and an academy.
- A story about a town, a river and a chairman, with an ending you have to earn.
- Players drawn as caricatures, in the spirit of old football comics.
- Forty clubs, each with its own badge and its own ground.

## On your phone

Open the [game](https://franke112.github.io/flowfootball-game/play/) in Safari or Chrome and choose **Add to Home Screen**. After that it plays without a connection too. A player's face and the picture of a ground are fetched the first time you see them, so new ones wait until you're back online.

Your career is kept in your own browser and isn't sent anywhere. To move it to another phone, save it to a file under Settings and read it in on the new one.

## Run it yourself

You need Node 20.

```sh
npm ci
npm run dev        # play it locally while you change things
npm run typecheck
npm run site       # build the website and the game into _site/
```

It's TypeScript and Vite, with no server and no game framework.

| Folder | What's there |
| --- | --- |
| `packages/core` | The rules of a match: cards, odds, duels and shots |
| `packages/career` | Seasons, divisions, the market, training and the story |
| `packages/broadcast` | Where the twenty-two run while a move is played out |
| `apps/web` | The screens, the pitch and the sound |
| `assets` | Every picture and sound, listed in `assets/MANIFEST.json`. The players' heads are in `assets/face/head` |
| `site` | The page in front of the game |

To change a picture, replace the file with one of the same size. No code needs touching.

## The art

Everything was redrawn on 27 December 2026 to look like an old comic book, first the clubs and the grounds, then the players, the menus and the buttons. The drawings were made with an AI model, FLUX 3 Klein, on my own graphics card and then turned into SVG.

There are 648 different heads for the players. The game puts a head on a shirt for the card and on a running man for the pitch, so it's the same face in both places.

## Found something wrong?

[Open an issue](https://github.com/franke112/flowfootball-game/issues) and say what you did and which phone you were on.

## Rights

There's no open licence on the game or its art yet, so you're welcome to play it and read the code, but not to republish it. The three typefaces, Archivo, Caprasimo and Source Serif 4, are under the SIL Open Font License, and their licence texts are in `apps/web/public/fonts`.

Elderwick, its clubs and its players are made up.
