# Purr-to-Peer

Purr-to-Peer is an action adventure game based on a legend from another universe. You start by controlling Purr, an orange cyborg cat with a fire attitude and an AI partner called Mesh that can control whatever Purr lets it control, drives his van and works alongside him to protect their torn-apart world from cyborgs, genetically engineered rats and those who unleashed hell.

This is the Christmas Edition, made for the [1MB Game Challenge](https://www.1mbgame.com/). It runs in the browser, on computers and phones.

**Play it:** [1mbgame.com](https://www.1mbgame.com/) · **News:** [x.com/purrtopeer](https://x.com/purrtopeer)

## Controls

| | Computer | Phone |
|---|---|---|
| Move | WASD or arrow keys | drag anywhere |
| Pounce | Space | POUNCE |
| Zoomies on and off | E | ZOOMIES |
| Install or fix a node, use a ladder | R or Enter | the button that appears |
| Use an item | 1 to 5 | round buttons on the right |
| Throw or plant | Q | THROW / PLANT |
| Camera height | C or the mouse wheel | camera button |
| Small round map on and off | Shift | in the pause menu |
| Pause and settings | P or Esc | II |

Purr's weapons fire on their own.

## Inside 1 MB

- The whole game is three files that together stay under 1,048,576 bytes.
- There are no picture, model or sound files. Code makes every model, texture, animation and sound while the game loads.
- It works offline and saves nothing.
- The 3D library is [three.js](https://threejs.org/).

## Build it yourself

You need Node.js 22.

```bash
npm install
npm run build:xmas   # builds the game into dist-xmas/
npm run size:xmas    # checks the size and the challenge rules
```

The finished game is in `docs/`: open `docs/index.html` in a browser, a double click is enough. Spoiler warning: the whole story is in the code.

## Made with AI

The idea, the game design and the story are mine. The code was written with AI, and that code also makes the graphics and the sounds.

## License

[MIT](LICENSE). Purr-to-Peer · Copyright © 2026 Purr-to-Peer (x.com/purrtopeer)

three.js is also under the MIT License, Copyright © 2010-2025 three.js authors.
