# 🎨 Forgery Night — the art auction of lies

A party game for 2–8 players in the style of Jackbox games. One screen (a TV or laptop) shows the auction house. Everyone plays on their own phone. No app to install.

## Running it

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
git clone https://github.com/tim2cole/forgery-night.git
cd forgery-night
npm install
npm start
```

1. On the computer hooked to the TV, open **http://localhost:3000/host**.
2. Players connect their phones to the **same Wi-Fi** and either **scan the QR code** on the TV (the room code fills in automatically) or type the address shown, which on a Mac is its name, e.g. `tims-macbook-air.local:3000`.
   To pick a shorter name, go to System Settings → General → Sharing → Local hostname → Edit, and set it to something like `forgerynight`. The address becomes `forgerynight.local:3000`.
3. They enter the 4-letter room code and their name. The first player to join is the **VIP** and can start the game from their phone (or click Start on the TV).

Click once anywhere on the TV page to turn on sound effects.

### Showing it on a TV

- **AirPlay** (Mac to most Samsung/LG TVs from 2018 on): Control Center → Screen Mirroring → pick the TV, then open `localhost:3000/host` full screen.
- **The TV's own web browser** (Samsung "Internet" app): open the numbered address Terminal prints, plus `/host`, e.g. `192.168.1.23:3000/host`. TV browsers can't use `.local` names.
- **HDMI cable** from the computer.

The TV screen is laid out at 1600×900 and scales to fit any screen, so nothing gets cut off.

## Putting it on the web with Cloudflare (free)

This gives the game its own address, like `https://forgery-night.<your-name>.workers.dev`. Phones and TVs can open it from anywhere, and nothing has to run on your computer. It's a separate Worker from any other site on your Cloudflare account.

```bash
cd forgery-night
npm install
npx wrangler login     # opens a browser: sign in to Cloudflare and click Allow
npm run deploy         # prints the game's web address when it's done
```

Open that address with `/host` on the end on the TV. Phones scan the QR code or go to the address. To update the game later, run `npm run deploy` again. `npm run cloud:dev` runs the Cloudflare version on your computer for testing.

How it works: `build-pages.js` packs the pages in `public/` into the worker before each deploy, `worker.js` serves them, and each room runs in its own Durable Object named by its room code. A room only lives in memory, so if everyone leaves for a few minutes the room is cleared. The free Workers plan covers far more play than a game night needs.

## How to play

- Everyone starts with **$1.5M** and **two paintings**.
- Every painting has a **secret value** ($100K–$1M). About **1 in 5 is a forgery** worth $0. Forgeries look exactly like the real thing.
- You only know the value of paintings you **own** (or have **secretly inspected**). Your phone's *My Art* tab shows them.
- **Collections are secret.** The TV shows only recent sales, never who owns what or how many paintings anyone has. Gallery auctions sometimes have a hidden reserve too, so a stalled auction doesn't give a seller away.

On your turn, pick one:

| Action | What happens |
|---|---|
| 🏛 **Auction from the gallery** | A brand-new painting goes up for live bidding. The money goes to the bank. |
| 💰 **Auction one of mine** | Secretly sell your painting to the other players. **It looks exactly like a gallery auction**: nobody but you knows it's yours. You can set a secret reserve; if bidding doesn't reach it, there's no sale. Great for unloading fakes! |
| 🧾 **Sell to the bank** | The bank pays **75%** of the true value, and the painting is revealed to everyone. A forgery gets you nothing and some public shame. |
| 🔍 **Inspect a rival** | Pay $50K and pick a player. An appraiser secretly shows you one of their paintings you haven't seen, and what it's worth. Everyone sees you hired one, but not what you learned. |
| 😴 **Pass** | |

**Auctions** are live: tap a bid button on your phone. Every late bid pushes the clock back to 6 seconds. Going once… going twice… SOLD.

**Bidding is anonymous.** The TV shows only the current price. Your phone tells you privately when you're the top bidder, and only the winner learns they won. Nobody can tell who's bidding, who's sitting out, or who bought what, until the Grand Reveal.

**Gallery News** sometimes hits at the start of a turn:
- *Critic's Darling* — every authentic painting by one artist gains $200K
- *Scathing Review* — every authentic painting by one artist loses $100K
- *Expert Exposé* — one owned painting is publicly stamped AUTHENTIC or FORGERY
- *Patron Grant* / *Luxury Tax* — cash in or cash out

After the chosen number of rounds (3–5), **The Grand Reveal** shows every collection. **Cash + true art value** wins.

## Files

| File | Purpose |
|---|---|
| `server.js` | Runs the game on your own computer (`npm start`) |
| `worker.js`, `wrangler.jsonc`, `build-pages.js` | Runs the game on Cloudflare (`npm run deploy`) |
| `hub.js` | Connections and messages, shared by both |
| `game.js` | All game rules. Secrets never leave the server except to the player allowed to see them. |
| `public/host.*` | The TV screen |
| `public/index.html`, `player.js` | The phone controller |
| `public/art.js` | Draws each painting from a random seed (12 fictional artists, each with their own style) |
| `test/sim.js` | `npm test` plays 840 random games and checks the rules |

Tweak the numbers (starting cash, bank rate, timers, forgery ratio) at the top of `game.js`. Setting `FN_SPEED=5` makes all timers 5× faster, which is handy for testing.
