import type { PackTier, SubPosition } from "@flowfootball/core";

export type LineFacts = {
  margin: number;

  cleanSheet: boolean;

  heroGoals: number;

  division: number;

  total: number;

  home: boolean | null;
};

const atHome = (f: LineFacts) => f.home === true;
const onTheRoad = (f: LineFacts) => f.home === false;

export type Line = string | { text: string; when: (f: LineFacts) => boolean };

export const WORLD_CARD: Record<number, { title: string; tag: string }> = {
  5: { title: "The Foundation", tag: "Two towns, one river, everything to prove." },
  4: { title: "The Mud", tag: "Bring studs. Bring longer studs than that." },
  3: { title: "The Long Road", tag: "Saturday after Saturday. No shortcuts." },
  2: { title: "The Bright Lights", tag: "Floodlights on. Everyone's watching now." },
  1: { title: "The Apex", tag: "The establishment. And you, up from a meadow by a river." },
};

export const WORLD_INTRO: Record<number, string> = {
  5: "This is home. The Sallow valley: Holm Park on your bank, the money on theirs, and a fifth division full of pit villages, marsh towns and lads who work Saturdays around the football. Nobody here is famous. Everybody here is known.",
  4: "A division of weather. Sloped pitches, dock winds, dressing rooms heated by argument, and the ball spending more time in the air than a pigeon. Nobody plays through the mud; they play over it, and whoever wants the second ball more goes up. Wipe your boots on the way in. You'll not stay clean long.",
  3: "The grind. The romance thins out here and the professionals move in: coaches with clipboards, full-backs who've done their coaching badges, sides that have been \"going up this year\" for a decade. Nothing is given and nothing is fluked. The Long Road doesn't care how you started. It cares how you finish.",
  2: "Evening kick-offs, television gantries, and money leaning on the boardroom door. Chairmen buy scarves and strikers in the same week; the press learns your name and starts spelling it wrong on purpose. It's still the same game, but under lights it looks like something else, and half the division has started believing the look.",
  1: "The top. Grounds like cathedrals, sides like institutions, and a hundred years of the right names winning the right things. They will be courteous about the Wick, the way you're courteous about weather. This is where the whole climb was pointed: the place where the question gets answered, one way or the other, in front of everyone.",
};

export const DIV_SPOKEN: Record<number, string> = {
  5: "the Foundation",
  4: "the Mud",
  3: "the Long Road",
  2: "the Bright Lights",
  1: "the Apex",
};

export const DERBY_PRE: Record<number, string> = {
  5: "Pelham City, across the Sallow. They were Pelham Rovers until the money came and changed the name. All that gold and no glue. Weather the early flash and the strangers will start looking at each other for someone to blame. Beat your neighbour. Remind them what they sold.",
  4: "The Sallow derby, one rung up. The money's learned to tackle: Pelham bought grit and it half worked. Still your neighbour. Still your river. Still theirs to answer for.",
  3: "Pelham again, and it's less funny than it used to be. The strangers know each other's names now; the gaps you strolled through in the Foundation are closing. Same question, same river. You're just further from home when you ask it.",
  2: "The Sallow derby under floodlights, press up from the city, a frozen-food knight in the directors' box. They're a proper side now and everyone keeps telling them so. Nobody on our bank has ever once needed telling what this fixture is.",
  1: "Pelham City, Division One. The project complete: a machine, cold and expensive and good. This is what all the money was ever for. And here, up from the other bank with {home}, is the answer it never budgeted for.",
};

export const DERBY_WIN_NARROW: readonly Line[] = [
  "One goal in it and the whole valley heard it. The Sallow runs green tonight.",
  {
    text: "{decider} settled it in the {minute}, and the old Rovers end went quiet in a way that wasn't just losing.",
    when: onTheRoad,
  },
  {
    text: "{decider} settled it in the {minute}, and Holm Park made a noise they'll have heard in Pelham.",
    when: atHome,
  },
  "Narrow, nervy, and worth more than any table can hold. Money buys a squad. It doesn't buy tonight.",
];
export const DERBY_WIN_COMFORTABLE: readonly Line[] = [
  "Beaten fair and beaten proper, {score}. Their programme cost more than our gate, and it didn't save them.",
  '{score} across the Sallow. Their manager called it "part of a process." The process lost.',
];
export const DERBY_WIN_THRASHING: readonly Line[] = [
  "{score}. Somewhere in a marble foyer, a frozen-foods knight is asking what exactly he paid for.",
  "A hiding, {score}, the kind the town will retell slowly, with all the scorers' names, for years.",
];
export const DERBY_LOSS_NARROW: readonly Line[] = [
  { text: "One goal in it, and one long walk home along the river.", when: onTheRoad },
  {
    text: "They nicked it, and their tannoy played something modern about it. Next time.",
    when: onTheRoad,
  },
  {
    text: "One goal in it, on our own grass. They sang all the way back over the bridge.",
    when: atHome,
  },
  "Beaten by a goal by the neighbours. It sits in the town's stomach for a month.",
];
export const DERBY_LOSS_COMFORTABLE: readonly Line[] = [
  "The chequebook beat the boot room today, {score}. Write down how this feels and keep it.",
  "They were better. Bought better, but better. That's the bit that stings.",
];
export const DERBY_LOSS_THRASHING: readonly Line[] = [
  {
    text: "{score}. The money didn't just win, it strutted. Shut the gate at Holm Park on your way out.",
    when: atHome,
  },
  {
    text: "{score}. The money didn't just win, it strutted. Nobody on the bus back said a word.",
    when: onTheRoad,
  },
  "A thrashing, in front of people who used to be Rovers fans. The worst of it was their pity.",
];
export const DERBY_DRAW: readonly Line[] = [
  "All square across the Sallow. Nobody bought, nobody sold, nothing settled.",
  "A derby draw: two towns going home unhappy in perfect equality, like the old days.",
  "{score}, honours even, and the argument rolls on to the next one. It always does.",
];

export const SEASON_HEADLINES: Record<
  "champions" | "up" | "down",
  Record<"win" | "draw" | "loss", readonly string[]>
> = {
  champions: {
    win: ["CHAMPIONS OF {place}", "WON THE DAY, WON {place}"],
    draw: ["A POINT, AND CHAMPIONS OF {place}", "DRAWN, AND CHAMPIONS OF {place}"],
    loss: ["BEATEN ON THE DAY, CHAMPIONS OF THE YEAR", "LOST ONE, WON {place}"],
  },
  up: {
    win: ["A WIN, AND GOING UP", "UP, AND WON THE LAST ONE"],
    draw: ["A POINT, AND GOING UP", "DRAWN, AND UP ALL THE SAME"],
    loss: ["BEATEN, AND UP ALL THE SAME", "LOST THE DAY, GOING UP"],
  },
  down: {
    win: ["A WIN, AND DOWN ALL THE SAME", "WON THE LAST ONE, GOING DOWN"],
    draw: ["A POINT, AND DOWN ALL THE SAME", "DRAWN, AND GOING DOWN"],
    loss: ["BEATEN, AND GOING DOWN", "DOWN, WITH NOTHING FROM THE LAST DAY"],
  },
};

export const HEADLINES = {
  winBig: [
    "{you} RUN RIOT: {opp} SUNK {score}",
    "{score}! {opp} TAKEN APART AT THE SEAMS",
    "NO MERCY: {you} HIT {opp} FOR {goals}",
    { text: "{opp} CHASED HOME: {score} AND IT FLATTERED THEM", when: atHome },
    { text: "{opp} OVERRUN ON THEIR OWN GROUND: {score}", when: onTheRoad },
  ],
  winTwo: [
    "JOB DONE: {you} SEE OFF {opp} {score}",
    "TWO CLEAR AND NO ARGUMENT: {score}",
    "{you} TOO GOOD FOR {opp}",
  ],
  winNarrow: [
    "{decider} SETTLES IT: {opp} EDGED {score}",
    "ONE-GOAL GOLD: {you} SHADE {opp}",
    "{minute}-MINUTE {decider} BREAKS {opp} HEARTS",
    "TIGHT AS A DRUM: {you} TAKE IT {score}",
  ],
  winHero: [
    "{scorer} DOUBLE SINKS {opp}",
    "THE {scorer} SHOW ROLLS OVER {opp}",
    { text: "TWO FOR {scorer}, NOWT FOR {opp}", when: (f: LineFacts) => f.cleanSheet },
    "{scorer} STRIKES, AND STRIKES AGAIN",
  ],
  winHatTrick: [
    "THE {scorer} SHOW: {haul} PAST {opp}",
    "{scorer} TAKES THE BALL HOME",
    "{haul} FOR {scorer}: {opp} HAD NO ANSWER",
  ],
  winCleanSheet: [
    "{you} SLAM THE DOOR ON {opp}",
    { text: "NO WAY THROUGH: {opp} SENT HOME EMPTY", when: atHome },
    { text: "NO WAY THROUGH: {opp} SHUT OUT AT HOME", when: onTheRoad },
    "{score}, AND THE NIL'S THE HEADLINE",
    { text: "SHUTOUT: {opp} LEAVE WITH NOTHING", when: atHome },
    { text: "SHUTOUT: {you} BRING ALL THREE BACK", when: onTheRoad },
  ],
  winCounter: [
    "SUCKER PUNCH: {you} CATCH {opp} ON THE BREAK",
    "HIT AND RUN: {you} CATCH {opp} COMING FORWARD",
    "CAUGHT COLD: {breaker} STRIKES ON THE COUNTER",
    "THEY CAME AT US. WE WENT PAST THEM",
  ],
  winComeback: [
    "BACK FROM THE DEAD: {you} TURN IT ROUND",
    "{last} CAPS THE GREAT ESCAPE: {score}",
    "DOWN, NOT OUT: {opp} STUNNED {score}",
    "THE FIGHTBACK: {you} REFUSE TO LOSE",
  ],
  lossNarrow: [
    "SO CLOSE: {opp} NICK IT {score}",
    { text: "{you} PAY FOR ONE SLIP", when: (f: LineFacts) => f.total === 1 },
    "{opp} STEAL IT, {you} LEFT FUMING",
    "BEATEN, NOT BOWED: {opp} TAKE IT {score}",
  ],
  lossTwo: [
    "SECOND BEST: {opp} TAKE IT {score}",
    "{opp} TOO GOOD ON THE DAY",
    "NO COMPLAINTS: {opp} WORTH THEIR {score}",
  ],
  lossHeavy: [
    "{you} TORN APART: {score} TO {opp}",
    "A DAY TO FORGET: {opp} RUN AMOK",
    "{score}. NO EXCUSES, NO HIDING",
    "TAKEN TO SCHOOL BY {opp}",
  ],
  draw: [
    "HONOURS EVEN: {you} AND {opp} SHARE IT",
    {
      text: "STALEMATE: {score} AND NOT AN INCH GIVEN",
      when: (f: LineFacts) => f.total <= 2,
    },
    "POINT APIECE, PLENTY TO CHEW ON",
    "{opp} HELD: {score} AND ALL SQUARE",
  ],
} satisfies Record<string, readonly Line[]>;

export const WELCOME_FIRST =
  "Welcome to Holm Park, gaffer. The chair behind the desk is yours; the club around it belongs to the town, and has for a hundred years. Green and white, broke and proud, a meadow by the Sallow and eleven local lads who'd run through the river for the shirt. Across the water there's a club that used to be our equal, until the money walked in their door and not ours. Your job is simple to say: take the local way all the way up, and prove it still works. Kick-off's Saturday.";

export const WELCOME_AGAIN =
  "The book has been written once, and it's on the shelf where you left it. Open a clean page. Same meadow, same river, the foot of the ladder again, only this time the men in the dressing room know what the view is like from the top. They'll tell you it was luck, across the water. Kick-off's Saturday.";

export const TITLE_BEAT: Record<number, string> = {
  5: "Champions of the Foundation. The first pot in the cabinet since anyone can remember, and it's the valley's, the proper bank's. Two hundred people, a brass band's worth of noise, and a trophy passed along the touchline hand to hand, like it belongs to all of them. It does.",
  4: "Champions of the Mud: a title won in weather that would shut a school. Every point of it was second balls and clean throw-ins and lads refusing to be the first to shiver. Nobody frames a title like this one. We will.",
  3: "Champions of the Long Road. All those Saturdays, and the clipboards of an entire division say the same thing at the bottom of the page: Elderwick, first. The grind respects nobody, which is exactly why this one counts.",
  2: "Champions under the Bright Lights, and the press must now learn to spell Elderwick properly. The money watched from every directors' box in the division, and in the end watching was all it could do. Next stop is the Apex, where they've been expecting us never.",
};

export const TITLE_DIV5_AGAIN =
  "Champions of the Foundation, and the cabinet has had to be moved to fit it. Two hundred people, a brass band's worth of noise, and a trophy passed along the touchline hand to hand, like it belongs to all of them. It does. It did the last time, too.";

export const PROMOTION_FIRST =
  "Promoted. Say it out loud in an empty room and see if it sounds real. A hundred years of doing it right, and the doing finally went somewhere. The lads carried each other round Holm Park that night and the river just kept going by, the way it does. Up we go.";
export const PROMOTION_AGAIN =
  "Promoted again, out of {division} and still climbing. Somewhere above, a bigger league is checking the map for Elderwick and finding a meadow by a river. Good. Let them wonder.";

export const PROMOTION_BACK =
  "Back up. Out of {division} for a second time of asking, and nobody at Holm Park is pretending the drop never happened. They hung that table on the dressing-room wall and looked at it every morning. It can come down now.";

export const RELEGATION: readonly string[] = [
  "Down. No way to dress it: down to {below}. The town will take it the way the town takes everything: quietly, on the walk home, and then back through the turnstile in August. Roots hold in bad weather. That's what they're for.",
  "Down, to {below}. Somebody has to read the table out loud, so the captain read it, all of it, and then he switched the light off. The tree's still in leaf and the river's still going the right way. We know the road up. We've walked it.",
  "Down, to {below}. The groundsman mowed the pitch on the Sunday as though somebody was coming to play on it. When they asked him why, he said somebody would be, in August. That's about the size of it.",
  "Down. {below} next, and there isn't a soul in the town who'll make you say it twice. The scarves were washed and hung on the same lines as last year. Roots, gaffer. It's only the leaves that come off.",
];
export const SURVIVAL: readonly string[] = [
  "Safe. By a fingernail, with grown men crying at a league table. {place}, and no number has ever looked so beautiful. Nobody's washing that kit till August.",
  "Still here. {place}, and nobody at Holm Park breathed out until the last of the other scores came through. They'll paint the goalposts this summer and call it rebuilding. Let them. Still here.",
  "{place}, and safe. The wireless was on in the dressing room and nobody would stand next to it. When it was over the kit man sat down on the hamper and laughed until he had to be helped up.",
  "Safe, in {place}. It won't make a photograph and it won't make a song. It'll make an August in the same division, and there were weeks this year when the whole town would've signed for that.",
];
export const NEAR_PROMOTION: readonly string[] = [
  "{place} in {division}. One place. One place between this and going up, and every man in the building can name the afternoon it went. Nobody said much in the dressing room. The noticeboard already says NEXT YEAR in the chairman's handwriting, underlined.",
  "{place} in {division}. Close enough to read the signposts on the next rung, and we're mowing the same grass. It was there to be had. That's what will keep the lads up at night, and it's what will get them out of bed in July.",
  "{place} in {division}. The town does its sums on a Saturday night, and every way it added this one up it came out one place short. The kettle went on regardless. It isn't far from here. It only feels it.",
  "{place} in {division}. The two above us have booked their buses. We've booked the hall for the usual do, and there'll be dancing, because there always is. One place. It'd fit in your hand.",
  "{place} in {division}, one short. The chairman keeps the final table folded in his wallet, behind the photograph of his wife. Asked whether that was healthy, he said it was only until May.",
];
export const NEAR_TITLE =
  "{place} in the whole country. A meadow by a river, one place from the top of everything, and they clapped us off at grounds that used to ask how to spell it. It's still silver that somebody else is holding. Next year.";
export const MIDTABLE: readonly string[] = [
  "Finished {place} in {division}. Not up, not down, a season of Tuesdays. The pies were good, young legs got minutes, and the noticeboard already says NEXT YEAR in the chairman's handwriting. Fair enough. Next year.",
  "{place} in {division}. The man who does the pitch says the grass has had its best year since the flood, so somebody at Holm Park improved. The rest of us start again in August.",
  "{place} in {division}, and the paper gave it four lines and a photograph of the tea hut. The lads are a year older and a year better acquainted. There have been worse years. There'll be better ones.",
  "{place} in {division}. The bus driver knows every ground in it by the smell of the onions now, and says ours is the best. There's a table somewhere for that. In the other one we finished {place}.",
  "{place} in {division}, and the vicar left it out of the sermon, which is a kind of verdict. The nets have come down and the grass has been let grow. It'll be cut again in August, and so will we.",
  "Finished {place} in {division}. A season you could put in a drawer. There was one good evening in it, and everybody in the town will tell you it was a different one.",
];

export const FOOT_OF_LADDER: readonly string[] = [
  "{place} in the Foundation, and there's no floor below this one to fall through. The gate held up, somehow. It always does. A hundred years is a lot of bad seasons as well as good ones, and the town turned up for all of them. Next year.",
  "{place} in the Foundation. The league can't send us any lower, so it sent us next year's fixtures instead. The season tickets went on sale on Monday and there was a queue. There are easier clubs to love. There aren't many that love you back.",
  "{place} in the Foundation. Somebody chalked BEST OF THE REST on the dressing-room door and nobody's wiped it off. The roof only leaks over the away end now, which is something. Nobody resigned and nobody was asked to. August, then.",
  "{place} in the Foundation. The kit man has sewn the same elbow four times and says he'll sew it a fifth. The bench by the river gate has a new plank. It doesn't look like much written down. August.",
  "{place} in the Foundation, and still two hundred of them walked down the lane for the last one. Somebody's grandmother has seen worse, she says, and she named the year. We've asked her to come and say it to the lads.",
  "{place} in the Foundation. They drew the raffle at the last home match and the prize was a season ticket, and the man who won it cheered. Remember that, when you read the table.",
];

export const EPILOGUE =
  "Champions. Elderwick Athletic, the Wick, green and white, a meadow by a river: champions of the whole thing. They said the era belonged to the chequebook, and for a while it was hard to argue. The money bought grounds and badges and other people's captains, and it never once bought what Holm Park grew for free. {grown} Across the Sallow a knight is drafting a statement about the next phase of the project. Let him. The river was called the Sallow before the money came and it'll be called the Sallow long after, and this year, the year that answers all the others, the title lives on the bank that was never for sale.";
export const EPILOGUE_GROWN = {
  all: "Eleven local lads, and now the whole country knows their names in order.",

  most: "{n} of the eleven were grown right here, the rest learned where the river is, and now the whole country knows their names in order.",

  some: "{n} of the eleven were grown right here. The rest came from elsewhere and stayed, and the town stopped asking where from a long time ago. Now the whole country knows their names in order.",

  none: "Not one of the eleven was born to it. We bought them, one by one, out of what the gate brought in, and the town took them in anyway. Now the whole country knows their names in order.",

  unknown: "Eleven names, and now the whole country knows them in order.",
} as const;
export const TITLE_DIV1_AGAIN: readonly string[] = [
  "Champions again. The first one, they called a fairy tale, which is what people call a thing they don't expect to have to deal with twice. They'll have to find another word. The pot goes back in the same cabinet, in the same room, in the same meadow by the same river.",
  "Champions again. The engraver rang to ask whether he should keep a plate on the bench with our name already cut. The town has stopped asking how. It turns up, it sings, and it walks home along the river with the pot in a pushchair. They never had a word for this across the water. They'd have had to buy one.",
  "Champions again, and there's a boy at the school who thinks it's just what happens in May. Somebody will have to tell him about the meadow, and the roof that leaked, and the two hundred who came anyway. Not today. Today he can carry the pot.",
];

export const HOLDERS = {
  1: {
    title: "The holders",
    text: "It says CHAMPIONS on the letterhead now, and the printer wants to know how many to run off. Nobody in the history of this league has won it three years running. Not the cathedrals, not Pelham with all that money behind them. Two, a few have managed. The cup is back in its case on the understanding that somebody will come and ask for it in May. Kick-off's Saturday.",
  },
  2: {
    title: "Two, and counting",
    text: "Two years running. That's where the list stops: every great side in the land is on it, and every one of them came back for the third and went home without it. The photographer has already asked where he should stand in May. The chairman told him to stand where he likes, it's only football. His hand was shaking. One more.",
  },
} as const;

export const TITLE_THREE =
  "Three. Nobody has ever done it: not the cathedrals, not the institutions, not the money across the river. Three years running the whole of the football country sent its best to find out how, and three years running the answer was a meadow, a river and a town that turns up. {grown} The page after this one is blank, gaffer. Write what you like on it.";
export const CROWN_LOST =
  "{place} in the Apex, and the cup went off in a van on the Monday with somebody else's ribbons on it. They left the shelf dusted. A few people came in anyway and stood where it used to be, and one of them had brought a cloth. It was ours. It said so on the side. August.";

export const DERBY_AFTER = {
  win: [
    "Elderwick {score} Pelham. The bridge was full by six and nobody was crossing it, they were only standing on it, looking at the other side. The lads were in early on the Monday. Nobody had asked them to be.",
    "Elderwick {score} Pelham. The baker iced it on a cake and put it in the window that faces the river. The dressing room has it cut out of the paper and pinned up where everybody has to walk past.",
    "Elderwick {score} Pelham. They've got more seats than we've got houses, and they were quiet in every one of them. You can hear the singing in the dressing room from the road.",
  ],
  draw: [
    "Elderwick {score} Pelham. Both towns have decided they were robbed, so it's a fair result. The bridge was open by seven.",
    "Elderwick {score} Pelham, and nobody on either bank slept any better for it. There's another one next year.",
  ],
  loss: [
    "Pelham {score} Elderwick. They rang their bells for it, and with the wind where it was we got every note. The dressing room was quiet on the Monday. It's a long week, the one after that.",
    "Pelham {score} Elderwick. You can't walk to the shop without seeing the river. The lads trained with their heads down and nobody made a joke until Thursday.",
    "Pelham {score} Elderwick. Somebody had tied a claret scarf to our gate by the morning. The captain took it down himself and hasn't said what he did with it.",
  ],
  hiding: [
    "Pelham {score} Elderwick. The town closed its curtains on that side. Two of the lads haven't spoken to each other since, and the rest haven't spoken to anybody.",
    "Pelham {score} Elderwick. There'll be children told about that one. The dressing room was swept, locked and left alone until Tuesday, and it needed longer.",
  ],
} satisfies Record<string, readonly string[]>;

export const TOWN_BEATS = {
  meeting: {
    kicker: "The town hall",
    title: "A hat goes round",
    text: "Standing room only, on a Tuesday. {years} years without going up, and nobody shouted. The baker spoke, and the lad from the turnstile, and then somebody passed a hat along the rows. It came back to the front with a button in it and {coins} coins. They don't want an answer. They'd like to know what you need.",
    after: "The club has {coins} coins more.",
  },
  oldboy: {
    kicker: "Holm Park",
    title: "A man comes home",
    text: "{name} was born four doors from the gate and left at nineteen, with the town's blessing and a better offer. He's thirty-two now. He walked in on the first morning with his boots in a carrier bag, found his old peg, and asked where you wanted him. He won't talk about money. He says he read the table.",
    after: "{name} joins the squad: midfield, level {level}, and he cost nothing.",
  },
  ground1: {
    kicker: "Holm Park",
    title: "The home end",
    text: "Six more steps of concrete and a rail to lean on, where there was a grass bank and a puddle. They opened it on a weekday with nobody playing. The town came anyway and stood on it, each of them exactly where they'd always stood, and looked at the empty goal until it got dark.",
    after: "{effect}",
  },
  ground2: {
    kicker: "Holm Park",
    title: "The new lights",
    text: "The old ones took a whole half to warm up, and one of them never did. The switch for the new ones is in the tea hut, next to the urn, and they let the groundsman's granddaughter throw it. A hum, and then the whole pitch came up green out of the dark. In Pelham they'll have seen the glow and wondered what was on fire.",
    after: "{effect}",
  },
  ground3: {
    kicker: "Holm Park",
    title: "The river stand",
    text: "It has a roof, and the roof does not leak. Eleven rows with their backs to the water, built by firms from the valley with money the club earned, and there's no name over the door but the town's. The man from the council asked who the owner was. Somebody laughed, and then everybody did.",
    after: "{effect} Nothing is left to build.",
  },
} as const;

export const DERBY_MOVES = {
  upBoth: [
    "Pelham finished {rival} and come up with you. Both banks of the Sallow, one rung higher, and still not speaking.",
    "Pelham finished {rival}. They earned it this time, which is harder to forgive. Same river, same division, one rung up.",
    "Look along the table and there they are: Pelham, {rival}, and up with you. Nobody in Elderwick is surprised. Nobody in Elderwick is pleased.",
    "Pelham finished {rival} and go up as well. Two clubs off one river in the same photograph, and neither has hung it on the wall.",
  ],

  upBought: [
    "Pelham finished {rival}, and they're coming up all the same. A vacant place, a league meeting, a cheque with the right number of noughts. You climbed. They bought the stairs.",
    "Read the table twice: Pelham, {rival}. Then read the letter from the league. A place came free and the money was standing next to it. They'll be there in August, one division up, same as you.",
    "Pelham finished {rival}. By the Friday another club had gone under, and by the Monday its place had been sold. You needed a season to go up. They needed a signature.",
    "Pelham, {rival} in the table, are going up with you. The league calls it a review of licences. The queue at the bus stop calls it what it is.",
  ],

  downBoth: [
    "Pelham finished {rival} and go down with you. It's the only thing the two towns agreed on all year.",
    "Pelham finished {rival} and drop with you. One long summer on both banks, and for once nobody shouting across the water.",
  ],

  downDocked: [
    "And Pelham, {rival} in the table, are coming down too. The accounts didn't add up, and the league took the points off them in June. Same river. Same division.",
    "Pelham finished {rival} and thought they were safe. Then somebody read the accounts. Points off, and the derby goes down with the pair of you.",
  ],

  heldBack: [
    "Pelham finished {rival} and ought to be gone. The league asked to see the books first, and the books asked for more time. Same river, same division, another year of it.",
    "Pelham finished {rival}. They'd printed the posters. Then the licence never came, nobody across the water will say why, and the derby stays where it is.",
    "Pelham, {rival} in the table, had a parade planned. The bus was cancelled on the Thursday, something about a signature. They'll be there in August, same as us.",
  ],

  boughtBack: [
    "Pelham finished {rival} and should be going down. A cheque crossed a desk and a place came back. The derby survives. So, somehow, do they.",
    "Pelham, {rival} in the table, were down on the Saturday and safe by the Tuesday. The league calls it an appeal.",
    "Pelham finished {rival}. That's the drop for most clubs. Most clubs haven't got Pelham's lawyers.",
  ],

  nextInLine: [
    "The place wasn't offered to the next club in the table. We asked.",
    "You'd think third would be next in the queue. The league says there isn't a queue.",
  ],
} satisfies Record<string, readonly string[]>;

export const NOBODY_MOVES: readonly string[] = [
  "The league looked at the grounds, the books and the bus timetable, and moved nobody. Same eight clubs in August.",
  "Nobody else is going anywhere either. The league read the table, thanked everybody for it and left all eight clubs where they were.",
  "Same eight clubs in August. The league met on a Thursday, moved nobody, and was home for its tea.",
  "The league sent the list for August and it's the same list. Somebody at Holm Park has stopped taking last year's down.",
  "No comings, no goings: the same eight again. The bus driver was asked if he wanted the addresses and said no.",
];

export const VOICES: Record<string, { manager: string; lines: readonly Line[] }> = {
  brindlow: {
    manager: "Arthur Lound",
    lines: [
      "You can't sign what we've got, son. You'd have to be born here.",
      "We don't chase the game. The game comes back round, if you stand in the right place long enough.",
      "Thirty years, one pitch. Some'd call that a rut. I call it a home.",
    ],
  },
  pelham: {
    manager: "Gil Tarrant",
    lines: [
      {
        text: "We're not here to enjoy the fifth division. We're here to leave it.",
        when: (f) => f.division === 5,
      },
      "The group is aligned with the trajectory of the project going forward.",
      "I don't do romance. Romance is what you tell the fans when you've lost.",
    ],
  },
  coldbarrow: {
    manager: "Norman Threlfall",
    lines: [
      "Nobody remembers a four-three. Everybody remembers who didn't concede. Write that down.",
      "We had a shot at goal in April. Nearly cost us.",
      "A nil-nil away from home is a work of art. You wouldn't understand. You've got wingers.",
    ],
  },
  redwyn: {
    manager: "Les Garrick",
    lines: [
      "We don't beat teams. We wait while they finish beating themselves.",
      "Young sides make young mistakes. We've already had all of ours.",
      "Pretty? No. But we're always there at the end, like weather.",
    ],
  },
  kilnhurst: {
    manager: "Terry Ackroyd",
    lines: [
      "Best squad in this division, and second-best doesn't get a mention.",
      "We should've gone up three years back. This season we're not asking permission.",
      "Print what you like. The table will agree with me by May.",
    ],
  },
  dunsmoor: {
    manager: "Vic Hallam",
    lines: [
      "Every match you've ever played is on file in my office. Yours was a thin folder.",
      "We're not a secret. We're just early.",
      "Systems win leagues. Faces sell programmes.",
    ],
  },
  grandhaven: {
    manager: "Harold Vane",
    lines: [
      "Everyone arrives at Grandhaven with a lovely story. We keep the trophies in a room the stories don't reach.",
      {
        text: "The First Division isn't a level, young man. It's a club, and membership is by invitation.",
        when: (f) => f.division === 1,
      },
      "We've forgotten more finals than you've attended. That isn't arrogance. It's arithmetic.",
    ],
  },
};

export const VOSS_BEATS = {
  arrives: {
    title: "One from the river sides",
    text: "Danny Voss. Sixteen, off the Holm Park sides, boots a size too big and a peg at the far end of the dressing room with his name on it in biro. The big lads flatten him twice a night in training and he gets up still looking at the ball. Nobody across the water has heard of him. That's the last year anyone will be able to say so.",
  },
  boot: {
    title: "Voss, top of the list",
    text: "Danny Voss, {goals} goals, and nobody at the club scored more. He asked if he could keep the ball from the last one. Then he asked if the gate would be open in July. It was, and the man who does the pitch had to put him off it most nights.",
  },
  debut: {
    title: "Voss, on his debut",
    text: "Danny Voss, off the Holm Park sides, starts his first match for the Wick with his socks rolled wrong and no fear in him whatsoever. The river lads always said he'd play for the first team. Today he did.",
  },
  goal: {
    title: "The first of them",
    text: "Danny Voss's first goal for the Wick. He didn't celebrate so much as look for his mum in the stand. She saw it. Everyone saw it.",
  },
  man: {
    title: "Not the kid any more",
    text: "There's a moment a lad stops borrowing the shirt and starts owning it. Danny Voss had his today, against {opp}: chest out, arms wide, demanding the ball with the game on fire. Not the kid any more. The man.",
  },
  standard: {
    title: "The standard",
    text: "They'll come for Danny Voss one day with cheques, thick ones. Let them come. Some lads you grow, and some lads you ARE, and Voss is Elderwick the way the river is.",
  },
  sold: {
    title: "The peg at the far end",
    text: "Danny Voss, sold for {coins} coins. Business is business; the game invented that sentence and clubs like ours have to live in it. Someone has taken the biro name off the peg. Nobody will say who, and nobody has hung a coat there since.",
  },
  released: {
    title: "The peg at the far end",
    text: "Danny Voss, let go, and for nothing. He shook every hand in the building, the tea lady's twice, and he took the ball nobody had asked him to give back. The biro name is still on the peg. The kit man says he keeps meaning to see to it.",
  },
} as const;

export const YOUTH_JOINS: readonly string[] = [
  "A lad from the Holm Park sides: {name}, boots too big, heart the right size. He's yours now.",
  "{name} signs on. His dad stood on the terrace; his grandad helped lay it.",
  "The academy sends one up: {name}. The coaches went quiet when he hit one from thirty yards.",
  "{name} comes up from the lads. He washed the first-team van all spring and never once asked for anything.",
  "Up from the Holm Park sides comes {name}. His mum has already asked who does the washing.",
  "{name} gets a peg of his own. He's walked past it four times to see if it's still there.",
  "The lads have lost their loudest voice: {name} changes with the big men now.",
  "{name} signed on the bonnet of his uncle's car, with a pen the car had to be searched for.",
  "They read {name}'s name out last, to see his face. He's one of yours now.",
];
export const RETIREMENT: readonly string[] = [
  "{name}, {age}, hangs them up. His peg keeps his name a while. Nobody's rushing to paint over it.",
  "At {age}, {name} calls it a career. He goes with the crowd on its feet, his name sung wrong in three verses, just how he'd want it.",
  "{name} retires at {age}. The legs went before the heart did. They always do, at ours.",
  "{name} is {age}, and the doctor and the wife have finally agreed on something. He'll be behind the goal in August with everybody else.",
  "{name} stops at {age}. He took the tape off his wrists and left his boots on the peg, and nobody's moved them.",
  "That's {name} done, at {age}. He walked one last lap on his own when he thought the place was empty. It wasn't.",
  "{name}, {age}, has handed his kit in washed and folded. The kit man says that's a first.",
  "At {age}, {name} has had enough of ice baths. He's asked about the job with the under-twelves.",
  "{name} is {age} and says his knees can tell you the weather in Pelham. He's done.",
  "{name}, {age}, won't play again. He told the kit man first, then the tea lady, and by then the whole town knew.",
  "At {age}, {name} gives the shirt back. He asked who gets it next, and said to tell them it runs small.",
  "{name} finishes at {age}. He's taken an allotment by the river and a whistle he won't explain.",
  "{name} packs it in at {age}. There was a cake in the dressing room, and he had two slices because now he can.",
  "No speech from {name}, {age}. He said see you Saturday, the same as always, and he meant the terrace.",
  "{name} is done at {age}. He left a list of who sits where on the bus, because somebody has to know.",
  "{name}, {age}, stops. His boots went to a lad on the Holm Park sides, who has stuffed the toes with newspaper.",
  "They asked {name}, {age}, what he'd miss. He said the noise of the studs in the tunnel, and then he had to go and look at something.",
];

export const STAYS: readonly string[] = [
  "{name} has taken his boots down off the peg again. One more year.",
  "{name} said no twice and then asked what time training was. One more year.",
  "The kit man never did wash {name}'s name off the shirt. One more year.",
  "{name} told his mother before he told the club. One more year, and he has promised her it's the last.",
  "{name} had the fishing rods out. They've gone back in the shed. One more year.",
  "{name} asked for his old peg and got it, name and all. One more year.",
];
export const DECLINE: readonly string[] = [
  "{name}'s first yard has gone missing. He's started arriving where the ball was.",
  "The mind's as quick as ever. The rest of {name} takes a moment longer to agree these days.",
  "You saw it too: {name}, jogging back from a run he used to finish. Nobody's said it out loud. Yet.",
  "{name} has started asking for a sub before the board goes up. He never asked before.",
  "The young ones let {name} win a sprint in training. He noticed. That was the worst part.",
  "{name} still wins the first ten yards. It's the next ten that have got longer.",
  "{name} used to take the stairs at Holm Park two at a time. He holds the rail now.",
  "It takes {name} until Wednesday to get over Saturday. It used to take him until the bus.",
  "The stopwatch has {name} a stride behind last summer. He asked them to check the stopwatch.",
  "{name} reads the game better than ever. He has to: it no longer waits for him.",
  "There's more tape than sock on {name} these days, and he's first to the treatment table.",
  "{name} says he's pacing himself. He never used to know what that meant.",
];

export const BLOOM: readonly string[] = [
  "{name} kept getting better after they'd closed the file on him.",
  "Scouts in the Holm Park stand again, all writing the same name: {name}.",
  "Whatever ceiling they pencilled in for {name}, he's just put his head through it.",
  "The report on {name} said that was his lot. Somebody will be wanting that report back.",
  "{name} has gone past the mark they drew for him and hasn't looked round.",
  "Two scouts argued about {name} in the car park. The one who liked him wasn't keen enough.",
  "They'd written {name} down as the finished article. He hadn't read it.",
];

export const HE_PLAYS: Record<SubPosition, string> = {
  GK: "A keeper.",
  CB: "A centre-half.",
  FB: "A full-back.",
  DM: "A holding midfielder.",
  CM: "A midfielder.",
  AM: "An attacking midfielder.",
  W: "A winger.",
  ST: "A striker.",
};

export const PACK_FLAVOUR: Record<PackTier, readonly string[]> = {
  SCOUTING: [
    "A name off the non-league grapevine. A mate of a mate saw him play in the rain and hasn't shut up since.",
    "Scouting on a shoestring: two bus rides, one flask, a name circled in biro.",
    "Word from the works leagues says he's better than where he's been. Cheap word. Sometimes true.",
  ],
  NETWORK: [
    "A proper report this time: typed, two pages, a coach's signature at the bottom.",
    "The scout took the train and stayed for both halves. That's confidence, at our expenses.",
    "Watched three times, recommended twice, argued over once. That's how the good ones read.",
  ],
  BLUECHIP: [
    "The chairman cleared his throat and signed the cheque, and his hand only shook a bit.",
    "A name every board in the country has underlined, and for one week, the Wick got there first.",
    "This is the expensive drawer of the filing cabinet. Names in here arrive with their own newspaper cuttings.",
  ],
};
export const SIGNING: readonly string[] = [
  "{name} signs for the Wick. Photograph by the river: scarf held wrong, grin held right.",
  "{name} arrives at Holm Park. The kit man's already cut his name to one syllable. That means he's staying.",
  "Welcome, {name}. The town will know your walk inside a fortnight. That's how it works here.",
];
export const SOLD_WARM: readonly string[] = [
  "{name} goes with our blessing and {coins} coins in the bank. Some careers need a bigger stage; ours needed the money. Both true, neither bitter.",
  "Sold: {name}, for {coins} coins. He shook every hand in the building on the way out. The door's never locked for lads like that.",
];
export const SOLD_COLD: readonly string[] = [
  "{name} sold for {coins} coins. Business is business. The game invented that sentence and clubs like ours have to live in it.",
];
export const RELEASED_WARM: readonly string[] = [
  "{name} released, and thanked properly. Not every parting is a falling-out; some are just time, doing what time does.",
];
export const RELEASED_COLD: readonly string[] = [
  "{name} released. No fee, no fuss, a handshake in a cold office. Football does this part quickly because doing it slowly is worse.",
  "The squad list gets one line shorter: {name}, released. The game moves on before the ink dries. It always has.",
];
