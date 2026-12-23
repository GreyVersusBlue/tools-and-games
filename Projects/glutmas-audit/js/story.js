// The Glutmas Audit: everything outside the twelve locations. Canon text.
// Lines starting "@name " are spoken; everything else is narration.

export const TITLE = { name: "The Glutmas Audit", tag: "A holiday comedy about money, in which everybody is wrong.", start: "Begin the audit", again: "Audit it again" };

export const ARRIVAL = {
  lines: [
    "Winter, 1926. The night coach to Nether Wobbling has one passenger, and it's you.",
    "You're a junior auditor at the Ministry of Reasonable Expectations. You have a briefcase, a secondhand coat, and five days.",
    "The town ahead spends more on its midwinter holiday than it earns in a year. It has done this for 112 years. Nobody at the Ministry can explain how. Several have retired early from trying.",
    "By Friday, you must sign a ruling on Glutmas.",
    "The coach stops. There's a goose in the road.",
  ],
  objects: [
    ["goose", "The goose", ["The goose looks at you. It's the look of someone who has read your file.", "It doesn't move. After a while, you realize that you're the one who's going to have to go around."]],
    ["coach", "The coach", ["The driver hands down your briefcase.", "Last auditor only stayed the one night, he says. Lovely fellow. Very quiet, by the end."]],
    ["town", "The town", ["Every window is lit. You catch yourself estimating the candle bill. Then you catch yourself just looking."]],
  ],
  leave: "Walk into town",
};

export const ROOM = {
  name: "Your room above the pub",
  first: ["A small room over the Invisible Hand. It's clean, it's warm, and it's costing the Ministry one button a night, which Mags says is the auditor's rate.", "You hang up your coat."],
  objects: [
    ["ledger", "The ledger", ["The town's books, 112 years of them, copied out fair. There's a column for what's owed and a column for what's paid.", "You add them up. They're out by one button. You add them up again. They're out by one button."]],
    ["telegraph", "The telegraph", ["It's how the Ministry reaches you. There's no switch to turn it off. You've looked."]],
    ["shelf", "The display shelf", ["Empty shelves, for keepsakes. You're not a keepsake person. You're giving it some thought."]],
    ["tree", "A small bare tree", ["Mags put it there. She says it only looks sad because it's early."]],
    ["window", "The round window", ["Snow, roofs, and a goose on one of them, looking in."]],
    ["quilt", "The patchwork quilt", ["Every patch is from a different family. Mags says nobody planned it. One winter there was simply a cold bed, and then there was a quilt."]],
  ],
  // the coat text depends on how many clues have been found, across all runs
  coat: {
    0: ["Your coat. Ministry issue, dark green, handed down from junior to junior since anyone can remember. The second button has been missing since you got it.", "You keep meaning to do something about that."],
    1: ["Your coat. The second button is missing. There's a loose thread where it used to be. It's very old thread.", "Something nags at you. You put it down to the soup."],
    3: ["Your coat. Five round brass buttons, each stamped with a star, and a gap.", "You count them. You count them again, the way Dame Prudence would. You have the feeling you had at the edge of the road, with the goose: that you're the one who's going to have to move."],
    4: ["Your coat.", "Five brass buttons, each stamped with a star. One missing.", "You've seen the sixth. You've stood right in front of it. It's under glass at the Button Bank, on a little cushion, and this entire town is counted out from it.", "You sit down on the bed for a while.", "It was never lost. It was never lent. You know what it was. And you know there's no column for it."],
  },
  bed: { label: "Stay in bed", lines: ["You have two visits today, and a town full of irregularities. You look at the snow. You look at the quilt.", "You stay in bed.", "It's magnificent. Nothing is learned. Nobody is audited. At some point Mags brings up toast.", "When you finally get up, there's an ornament by the plate: a turkey dragging a calendar. The label says: For time well spent."], sol: -1, mer: 1, orn: 33 },
};

export const SQUARE = {
  bright: {
    intro: "The square is lit, loud, and smells of nutmeg. You make a note of the nutmeg.",
    objects: [
      ["tree", "The Great Tree", ["Forty feet tall, and every ornament on it is hideous. That's the tradition. You hang up the ugliest thing you own, so that nobody feels bad about theirs."]],
      ["fountain", "Frozen fountain", ["Frozen solid. There are wishes in the ice, one button each. The Bank counts them as reserves."]],
      ["bandstand", "Bandstand", ["The band knows one song, a waltz called The Wobbling. They've been arguing about the ending for a hundred years."]],
      ["board", "Notice board", ["LOST: one glove. FOUND: one glove, not that one. WANTED: confidence. Apply at the Bank."]],
      ["stall", "Market stall", ["Hot chestnuts, three buttons. Yesterday they were two. The chestnut man says it's not him, it's the times."]],
      ["lamp", "Street lamp", ["Sponsored by Wick & Daughters. It gives off just enough light to see how much more you'd like."]],
    ],
  },
  uneasy: {
    intro: "Half the stalls are shut. People stand in threes, so that two can talk about the other one later.",
    objects: [
      ["tree", "The Great Tree", ["A third of the lights are out. Everyone's assuming someone else has a bulb."]],
      ["fountain", "Frozen fountain", ["Somebody has been at the ice with a teaspoon. They got four wishes out. You hope they weren't yours."]],
      ["bandstand", "Bandstand", ["Still the same waltz, but the clarinet has started to have doubts."]],
      ["board", "Notice board", ["WANTED: gloves. FOR SALE: everything else. MISSING: the notice about missing notices."]],
      ["stall", "Market stall", ["Chestnuts, nine buttons. Or one chestnut, if you've brought your own bag. Or a bag, if you've brought your own chestnut."]],
      ["lamp", "Street lamp", ["Now coin-operated."]],
    ],
  },
  crisis: {
    intro: "Snow comes in sideways. One lamp is lit. The tree is leaning, like a man who's about to tell you something at a party.",
    objects: [
      ["tree", "The Great Tree", ["Most of the ornaments have fallen. A few people have come out, in this weather, to hang them back up. You can't make out who. They don't seem to want a receipt."]],
      ["fountain", "Frozen fountain", ["The wishes are all gone. Someone has dropped one new one in."]],
      ["bandstand", "Bandstand", ["The tuba is still here. He says he's waiting for his cue. It was Tuesday."]],
      ["board", "Notice board", ["Every notice now says the same thing, in different handwriting: DON'T PANIC. The pins are in very crooked."]],
      ["stall", "Boarded-up stall", ["There's a sign: BACK IN FIVE MINUTES. It's been painted. It has a border."]],
      ["lamp", "The last lamp", ["It's burning kitchen fat. It's twice as bright as the others were. There's soot on it, in the shape of a thumb."]],
    ],
  },
};

export const TELEGRAMS = {
  1: ["ARRIVED SAFELY I ASSUME STOP DO NOT ENJOY YOURSELF STOP PRESENTS ARE INEFFICIENT STOP SEE MY PAPER STOP DRAY"],
  2: ["HAVE YOU FOUND THE BUTTON STOP NOBODY EVER FINDS THE BUTTON STOP ARE THEY FEEDING YOU STOP DO NOT ANSWER THAT EACH WORD COSTS MONEY STOP DRAY"],
  3: ["PLEASE IGNORE ANY REPORTS OF A GRAY MAN IN THE TOWN STOP HE IS NOT ME STOP HE IS ALSO NOT ENJOYING HIMSELF STOP DRAY"],
  4: ["HYPOTHETICALLY WHAT WOULD ONE GIVE A PERSON ONE HAD WORKED WITH FOR SOME YEARS STOP PURELY FOR RESEARCH STOP BUDGET ZERO STOP FEELINGS ALSO ZERO STOP DRAY"],
  5: ["ARRIVING THIS MORNING FOR THE FIRST TIME STOP DRAY"],
};

export const PITCH = {
  name: "Tuesday night at the Invisible Hand",
  intro: [
    "By seven, all six of them are in the pub. By quarter past, they're all talking.",
    "@mags Right! One at a time. The auditor gets one drink and one friend. Pick carefully, love. Both of them stay with you.",
  ],
  allies: {
    exchange: { who: "vane", slogan: "Let It Ride", button: "Side with Vane-Sloop",
      lines: ["@vane You're all thinking about what Glutmas costs. Think about what it could fetch! We float it. Glutmas PLC. Everyone buys a share, the shares go up, and we pay for the holiday out of how excited we are about the holiday.", "@hasp And if they go down?", "@vane I don't understand the question."],
      join: ["@vane Splendid! I've put you down for two hundred shares. Don't thank me. You legally can't."] },
    guild: { who: "bettina", slogan: "One Out, All Out", button: "Side with Bettina",
      lines: ["@bettina The people who make Glutmas can't afford Glutmas. That's it. That's the whole speech.", "The pub is quiet. It's a very good speech.", "@bettina I've got a further nine points on procedure.", "The pub is less quiet."],
      join: ["@bettina Welcome to the movement. There's a badge, a song, and a form. The form's about the badge."] },
    bank: { who: "hasp", slogan: "Sound Buttons", button: "Side with Dame Prudence",
      lines: ["@hasp This town is drunk. I don't mean Mr. Pell. I mean on easy buttons. Somebody must take away the bowl.", "Every person in the pub moves their drink slightly closer.", "@hasp It'll hurt. That's how you'll know it's good for you."],
      join: ["@hasp Sensible. We'll begin at dawn. Bring your own tea. In fact, bring your own cup."] },
    council: { who: "plumb", slogan: "The Eleven-Year Plan", button: "Side with Alderman Plumb",
      lines: ["@plumb Friends! Six people, six opinions! Is it any wonder? What we need is one opinion, properly typed!", "@plumb Under the Plan, everyone gets a gift, everyone gets a dinner, and nobody is lonely before nine or after four.", "@fennel What about between nine and four?", "@plumb There's a rota."],
      join: ["@plumb You won't regret it! There's no procedure for it!"] },
    wick: { who: "wick", slogan: "A Modest Monopoly", button: "Side with Lady Wick",
      lines: ["@wick I ask for so little. Only that our dear local candle be protected from a ruthless foreign rival, who dumps his product on us every single morning at no charge.", "@mags You mean the sun, Augusta.", "@wick I wasn't going to use his name."],
      join: ["@wick How delicious. Stand here. No, darling, a little further from the lamp. There. Now you're one of ours."] },
    commune: { who: "fennel", slogan: "Enough", button: "Side with Fennel",
      lines: ["@fennel What if we just... didn't? No presents. No debt. We come together, we share what we have, and it's enough.", "People look at their drinks. Someone sniffs. It's landed.", "@bettina Who's cooking?", "@fennel I feel like that question comes from a place of fear."],
      join: ["@fennel I'm so glad. Come up the hill. Bring nothing. Actually, do you have any soap?"] },
  },
  after: ["The other five look at you the way people look at a dog that's chosen somebody else's lap.", "@mags Well, you've done it now."],
};

// each: mid and climax have lines, objects, choice. orn = ornament number on an object. clue = clue key on an object.
export const TRACKS = {
  exchange: {
    name: "Let It Ride",
    mid: { title: "The Flotation", lines: ["At dusk, on the steps of the Exchange, Vane-Sloop rings the bell. Glutmas PLC opens at ten buttons. By the time the echo dies, it's at thirty.", "@vane You there! Gooseherd! You've made four thousand!", "@nib Where is it?", "@vane It's on paper!", "@nib Hm. I've a goose that does that."],
      objects: [
        ["tape", "The ticker tape", ["It's falling so thickly that nobody can read it. This is helping.", "Something drifts down with the paper: an ornament, a ship sailing along inside a soap bubble. The crew looks delighted."], 13],
        ["nib", "Gaffer Nib's new coat", ["Fur. Four hundred buttons, on credit, against the four thousand. The geese don't recognize him. One of them salutes."]],
        ["crowd", "The crowd", ["You ask nine people what Glutmas PLC actually does. You get nine smiles."]],
      ],
      choice: ["@vane The Ministry's word is worth another twenty points. Say something! Anything! Say it confidently!", [
        ["It can only go up", -2, 2, ["It goes up. A man proposes to a stranger. The stranger checks the price, and accepts."]],
        ["Past performance is no guarantee", 1, -1, ["The price stops. Everyone looks at you. Then someone says that means you're hiding something good, and it goes up anyway."]],
      ]] },
    climax: { title: "The Cutting", lines: ["The price has wobbled. Somebody says there's nothing behind it. Vane-Sloop says there's the Great Pudding behind it. Somebody says: show us.", "They bring it to the square. They bring a two-handed saw.", "It takes four minutes. It falls open with a sound like a polite cough.", "It's hollow. It's been hollow since 1911. There's a small, clean, pudding-shaped nothing where the pudding should be.", "@vane Well... that's how they keep so light."],
      objects: [
        ["half", "The left half", ["The crust is half an inch thick. Someone baked this knowing. Someone must have felt terribly clever, and then terribly worried, and then died, rich."]],
        ["inside", "Inside the pudding", ["There's a scrap of paper stuck to the wall. It's older than the pudding. It must've been used to line the tin.", "It's a receipt, the oldest you've ever seen. One coat. One supper. One bed. Where it says Amount Due, nobody has written anything. Not nothing. They just left it."], null, "receipt"],
        ["crowd", "The front row", ["Two professors who designed the Exchange's safety system are explaining that this was extremely unlikely.", "They've left behind an ornament of themselves, on a tightrope, looking up."], 14],
      ],
      choice: ["The whole town is staring at the hole. Vane-Sloop is staring at you. For the first time, he has nothing to say.", [
        ["Help him down off the stage", 0, 1, ["He's lighter than you'd expect. He keeps hold of your sleeve a bit too long.", "@vane I did believe it, you know. That's the embarrassing part."]],
        ["Ask who checked it", 1, -1, ["A very long silence. Ninety people have signed that pudding's paperwork. Every one of them thought the one before had looked."]],
      ]] },
    plea: ["@vane It doesn't matter what's inside! It never did! Sign, and by lunchtime they'll believe again. You can't eat a pudding twice, auditor, but you can sell it forever."],
  },
  guild: {
    name: "One Out, All Out",
    mid: { title: "The Picket", lines: ["The Toyworks walks out at dawn. The pub quartet walks out in sympathy, in the middle of a bar.", "@bettina What do we want?", "The crowd shouts: Better wages!", "@bettina When do we want it?", "There's a pause. The motion on When has been tabled until Thursday."],
      objects: [
        ["brazier", "The brazier", ["They're burning last year's offer. It's keeping forty people warm, which is more than it would have done if they'd signed it."]],
        ["soldiers", "The toy soldiers", ["Someone's put them in the line to make it look longer. The owner has already offered to negotiate with one."]],
        ["machine", "The factory gate", ["It won't open. There's a clog jammed in the works. Nobody knows who did it. Forty people are standing in the snow with one shoe on.", "It's a hand-carved clog. It's an ornament, actually. You ease it out. Forty people thank you with their eyes."], 16],
      ],
      choice: ["Three apprentices come to the gate, stamping their feet. They'd like to join the line. They'd also like to work. They'd take half the wage.", [
        ["Bring them into the line", 1, 1, ["@bettina It's not in the rules.", "You look at her. She looks at the children, who aren't children, quite, but aren't warm either.", "@bettina ...I'll have a word with the rules."]],
        ["Send them home", -1, -1, ["They go. One of them looks back. Bettina doesn't say anything. She writes something down, then she crosses it out."]],
      ]] },
    climax: { title: "Three in the Morning", lines: ["They agreed on wages at nine o'clock. It's now three in the morning. The last six hours have been about biscuits.", "@bettina One per worker. Per tea break. It's a matter of principle.", "The owner, Mr. Grist, says that he has principles too, and that he's holding one end of the last biscuit, and he won't be the first to let go.", "@mags I've got more biscuits.", "They both turn on her in fury."],
      objects: [
        ["biscuit", "The last biscuit", ["Plain. Slightly soft. It's now been handled by both sides, and nobody in the world could possibly want to eat it."]],
        ["minutes", "The strike fund accounts", ["Dues in, dues out. The biggest line isn't strike pay. It's a roof, a jetty, and a rowing boat called Solidarity.", "Tucked into the pages is an ornament: a crescent moon in a nightcap, with a wrench. It looks tired."], 18],
        ["patterns", "The paper place mats", ["Mags is out of place mats, so she's put out some old paper from the attic. They're tailor's patterns, a century old.", "One is for a greatcoat, by order of the Ministry. Six buttons down the front. Someone has marked each with a neat little star."], null, "pattern"],
      ],
      choice: ["It's quarter past three. Nobody can remember who started the biscuit thing. They look at you, both of them, with one hand each on the crumbs.", [
        ["Break it in half", 1, 1, ["Snap.", "They stare at it. It's so obviously fair that they're both furious. They sign at twenty past."]],
        ["Eat it", 0, 2, ["You eat it. In front of them. It's awful.", "Nobody speaks. Then Mr. Grist makes a noise, and it takes everyone a second to realize he's laughing."]],
      ]] },
    plea: ["@bettina You've seen the ledger. You've seen the cottage. Fine. But look at their hands, auditor. Forty years of horses. Sign it, and shout at me after."],
  },
  bank: {
    name: "Sound Buttons",
    mid: { title: "The Run", lines: ["It started because a man called Pell ran past the Bank. He was late for the dentist.", "By six there are a hundred and fifty people on the steps. Dame Prudence has hired a brass band to sound solvent.", "@hasp Everybody will be paid. Tomorrow. There's no hurry. You'll notice that I'm not hurrying.", "She's gripping the door handle behind her back with both hands."],
      objects: [
        ["band", "The brass band", ["They're playing something jaunty. They've been paid in advance. In sausages. They insisted."]],
        ["queue", "The queue", ["Everyone here knows the Bank would be fine if they all went home. Everyone here is waiting for everybody else to go home."]],
        ["barrow", "The bandmaster", ["He was paid in buttons once. He left the wheelbarrow outside for a moment, and somebody stole the wheelbarrow and left the buttons.", "It's why he insists on sausages. He's kept a tiny one as a reminder, an ornament, full to the brim. He says to take it. It's worth less by the minute."], 19],
      ],
      choice: ["@hasp Auditor. A word. If the Ministry were to stand on these steps and look bored, I believe it would help.", [
        ["Look bored", 2, 0, ["You lean on a pillar. You yawn. You check your watch and sigh.", "It spreads. People begin to feel silly. By nine o'clock, the steps are empty. It's the finest work of your career, and it was a yawn."]],
        ["Ask to see the vault", -2, 0, ["You ask quietly. It's just that there's a lull in the band.", "A hundred and fifty heads turn round.", "@hasp Tomorrow. I'll open it tomorrow."]],
      ]] },
    climax: { title: "The Vault", lines: ["Nine locks. Then the tenth, for show. The door swings open like the end of the world.", "Inside there's an armchair. A small stove. A kettle. A rug. And, on the back wall, a very good painting of a large pile of buttons.", "@hasp My predecessor painted it. He'd wanted to be an artist.", "@hasp There hasn't been a button in here since 1880. We lent them out. That's what they were for. Every roof in this town is made of what's not in this vault."],
      objects: [
        ["painting", "The painting", ["You step closer. It's beautifully done. He's given every single button its own small light."]],
        ["kettle", "The stove and kettle", ["@hasp I come in here in the evenings. It's the only place in town where no one asks me if everything's all right.", "On the shelf by the tea is an ornament: a punch bowl with little legs, walking away."], 20],
        ["wax", "The armchair", ["There's a tin tucked down the side of the cushion. Every keeper of the Bank has taken an impression of the First Button, in case it's stolen. There are nine wax discs, each with the same star.", "You hold one up to the light. Your hand goes to your own coat, and then you can't think why."], null, "wax"],
      ],
      choice: ["A hundred and fifty people are looking into an empty room. Dame Prudence has shut her eyes. It's so quiet you can hear the kettle start to think about it.", [
        ["Tell them what she told you", 1, 1, ["You tell them. The roof on the school. The plow. The bakery, twice. You say: it isn't gone. You're standing in it.", "Nobody cheers. But nobody leaves, either. Someone asks if there's any more of that tea."]],
        ["Close the door", 0, -1, ["You swing it shut. It's far too late for that. But she looks at you as if you'd put a blanket around her."]],
      ]] },
    plea: ["@hasp They'll hate it. They'll hate me. But a button must mean something, auditor, or a promise doesn't. Sign it, and let me be the villain. I have the dress for it."],
  },
  council: {
    name: "The Eleven-Year Plan",
    mid: { title: "The Unveiling", lines: ["The year's toy quota was four tons. Today, four tons of toy will be unveiled.", "The curtain drops. It's a soldier. It's one soldier. It's forty feet tall, in a hall with a thirty-foot ceiling, so it's bent over double, looking at everybody through its own knees.", "@plumb Quota fulfilled! In a single toy! The savings in paint alone!", "@bettina How's it getting out?", "Plumb looks at the soldier. He looks at the door. It's a normal door."],
      objects: [
        ["soldier", "The soldier", ["It has a kind face. It's upside down, about the size of a carriage, and it seems to be sorry about all this."]],
        ["nail", "What's holding it together", ["The nail quota was also by weight. It's all held together with one nail.", "There's a scale model of it on the plinth, an ornament with a ribbon on. You take it. Nothing falls down. You wait a moment to be sure."], 22],
        ["child", "A woman in the front row", ["She's looking up at it, clapping slowly. Her little girl had asked for a small one, she says. To hold."]],
      ],
      choice: ["@plumb A few words from the Ministry! About how well this is going!", [
        ["Praise the weight", 0, 1, ["You say it's the heaviest toy you've ever seen. It's true. Plumb has it engraved."]],
        ["Ask what the little girl wanted", 1, 0, ["Plumb goes over to the woman, with difficulty. She tells him. He listens. He takes out his pencil and a form, and then he puts the form away and just writes it on his cuff."]],
      ]] },
    climax: { title: "The Merriment Inspection", lines: ["Nine in the morning. The whole town has been lined up to be happy.", "They sing. It's compulsory. It's in unison. It sounds like a hymn to a filing cabinet.", "Plumb goes down the row with a pair of brass calipers, measuring smiles.", "@plumb Four and a quarter inches! Splendid! Four and a half! Mrs. Pell, that's a grimace. Do try to feel it more on the left.", "Then he gets to a small boy, who yawns. Plumb measures it. It's five inches. It's the best result of the day."],
      objects: [
        ["smile", "The man being measured", ["He's been holding that smile for six minutes. It's stopped being a smile. It's just teeth, now, and hope.", "@plumb Nobody move. I'm rounding up."]],
        ["clerk", "The clerk's clipboard", ["Every citizen has reported themselves to be happy. So has a horse. So have four people who are dead."]],
        ["rat", "The yawning boy", ["He's been up all night, catching rats. The council pays one button for each tail. He doesn't hurt them. He lets them go again after, so there'll be more.", "He shows you his best one. It's an ornament, a rat in a party hat, no tail. He says the real one's a father of nine."], 23],
        ["minutes", "The papers under Plumb's arm", ["Charts, mostly. But one roll is much older. He's brought it for luck: the minutes of the town's first meeting, 112 years ago. Item one: that the books be given a third column. Reason: we have had something come in, and it won't go in either of the others.", "Deferred to the next meeting. You unroll a bit more. Deferred. A bit more. It's been deferred every year since. It's on tonight's agenda."], null, "minutes"],
      ],
      choice: ["Plumb comes to you. He raises the calipers. You see that his own face is gray with tiredness, and that nobody has ever measured it.", [
        ["Smile", 0, 1, ["You give him a big one. Four and three quarters. He writes it down as if it were a kindness, and possibly it was."]],
        ["Ask if he's happy", 1, 1, ["The calipers come down.", "@plumb I'm the... I'm not on the list. Somebody has to hold the list.", "Somebody down the row stops singing the official song and starts on The Wobbling. It's not in unison. It's a mess. It's rather good."]],
      ]] },
    plea: ["@plumb It isn't perfect. I know about the mittens. But before the Plan, people froze on that road, auditor, while everybody waited for somebody. Sign it. I'd rather be ridiculous than wait for somebody."],
  },
  wick: {
    name: "A Modest Monopoly",
    mid: { title: "The Dark Gala", lines: ["A masked ball, in aid of the Campaign Against Windows. It's lit by three candles. It's a very large ballroom.", "The guests go about with their arms out in front of them. A baron has been dancing with a coat stand since eight. He says she's a wonderful listener.", "@wick Isn't it intimate? Nobody's sure who anybody is. We've had four engagements. I believe one or two are between the people who meant it."],
      objects: [
        ["buffet", "The buffet", ["You reach for a vol-au-vent. It's a hand. It's holding a vol-au-vent. You both apologize and neither lets go."]],
        ["statue", "The statue", ["A man is explaining the candle tariff to it. It's going better than when he explained it to you."]],
        ["model", "The baron and the coat stand", ["They're very happy. There's a party favor sticking out of the coat's pocket: a charming little model house with every window bricked up. It's an ornament. She's giving them to donors.", "On the bottom it says: Think Of The View. That's all. It doesn't say what about it."], 25],
      ],
      choice: ["@wick Say a few words, darling. Tell them that light should be earned.", [
        ["Give the speech", -1, 2, ["You give the speech. It's rather good. You're applauded, warmly, by people facing in several directions."]],
        ["Trip and knock open the shutters", 1, 0, ["Moonlight pours in. There's a gasp. The baron sees the coat stand. The coat stand, to its credit, says nothing.", "He asks for the shutters to be closed again."]],
      ]] },
    climax: { title: "The Keyhole", lines: ["The council votes at dawn, by candlelight, with the shutters nailed shut.", "@wick All those in favor of abolishing windows?", "Hands go up. You can't see how many. That's rather the point.", "And then the sun comes over the hill. It comes across the square, up the steps, and in through the keyhole. One thin gold line. It crosses the whole dark room, and it lands on Lady Wick.", "Nobody's seen her in daylight for twenty years. She looks tired. She looks like someone's mother."],
      objects: [
        ["ray", "The ray of light", ["It's full of dust, all of it turning. You'd forgotten light did that. By the look of the room, so had everyone."]],
        ["bulb", "Lady Wick's side table", ["Among the candles there's a tiny coffin. In it lies a light bulb. The card says: From your friends in the electrical trade. We too believe in things not lasting.", "It's an ornament. She got it last Glutmas. It's the only one she got."], 26],
        ["letter", "The oldest candle", ["It's burned for a hundred years, and it's nearly done. Something's showing through the wax. It's a letter, from the town's first bookkeeper.", "It says: He had nothing to give, so he gave us that. I have written it down as owed. God forgive me, I did not know where to put it."], null, "letter"],
      ],
      choice: ["Tallow is at the back, in a leather apron, with her hand on the door bolt. She's looking at you, not at her mother.", [
        ["Nod", 0, 1, ["Tallow opens the door. The whole morning comes in. It's just an ordinary one. It's staggering."]],
        ["Shade Lady Wick's eyes", 0, 0, ["You step into the light, so your shadow falls across her face. She takes a moment to put herself back together.", "@wick That was kind. I shall try not to hold it against you."]],
      ]] },
    plea: ["@wick You think I'm greedy. Of course I'm greedy. But sixty people make candles in this town, auditor, and the sun has never once asked after their children. Sign."],
  },
  commune: {
    name: "Enough",
    mid: { title: "Hour Nine", lines: ["It's the ninth hour of the meeting. The meeting is to decide what to call the meeting.", "@fennel So I'm hearing Gathering, I'm hearing Circle, and I'm hearing one very strong feeling against Moot.", "To pass, everyone must agree. Someone's blocking. You all look at his cushion. There's only a jacket on it. He left at hour four.", "@fennel We can't go on without him. But I feel that he's very present."],
      objects: [
        ["jacket", "The jacket", ["In the pocket is a note: Gone for a pie. That was five hours ago. It's possible he's living as a free man."]],
        ["sleeper", "A man asleep", ["He's been counted as abstaining. Then he snored, and it was recorded as a friendly amendment."]],
        ["babysit", "The basket by the wall", ["It's full of babysitting coupons, the commune's one experiment with money. You mind a child, you get a coupon. Everyone saved theirs up for a special occasion, so nobody went out, so nobody needed minding, so nobody could earn one.", "They had a full recession. It was eleven people. They have an ornament of it: a baby, holding a thick wad."], 30],
      ],
      choice: ["Fennel holds out the gourd to you. Eleven pairs of eyes. It's twenty to four in the morning.", [
        ["Propose a vote", 1, -1, ["Somebody drops a mug. It's a while before anyone speaks.", "@fennel A vote. So that some people would... lose.", "But you see a woman at the back mouth the words: oh, please."]],
        ["Say you're grateful to be here", 0, 1, ["There's a warm murmur. People wiggle their fingers at you. That's applause. The meeting is extended to give everyone time to feel it."]],
      ]] },
    climax: { title: "The Shared Feast", lines: ["Nobody was told what to bring. Fennel had wanted to trust the process.", "The table is lovely. It's out in the snow, a hundred feet long, all lanterns and pine. Two hundred people have come up the hill. They're smiling. Each of them is holding something behind their back.", "@fennel Together, then. On three.", "Two hundred spoons.", "Nobody says anything. You can hear the snow landing. Fennel looks into the cauldron for some time."],
      objects: [
        ["spoons", "The spoons", ["Wood, tin, silver. Someone's brought a ladle, and they're clearly feeling a bit ahead.", "One family has tied theirs together, in the shape of a heart. It's an ornament. It's also a coping mechanism."], 28],
        ["pot", "The cauldron", ["Empty. You can see your own face in the bottom of it. It looks hungry.", "Dividend has come to look, too. She's looked at the pot. She's looked at the people. She has begun, very slowly, to back away."]],
        ["quilt", "The cloth on the table", ["It's the town's oldest quilt, folded into a table runner. One square is much older than the rest. It's embroidered: a stranger in the snow, in an open green coat, with people running out to meet them.", "Whoever sewed it was careful. There are six buttonholes. There are five buttons."], null, "quilt"],
      ],
      choice: ["Two hundred hungry people. Two hundred spoons. Down the hill, the lights of the town are on, and every one of them has a larder.", [
        ["Send everyone home for one thing each", 1, 2, ["It takes half an hour. They come back with cheese and pickled eggs, and half a ham, and a trifle that nobody will admit to. It's chaos. Three people have brought mustard. It's the best meal any of them have had all year."]],
        ["Pass the empty bowl round", 0, 0, ["It goes from hand to hand, all the way down the table. Everyone pretends to take a bit. Everyone says it's delicious. By the end, it's either the saddest thing you've ever seen or it isn't."]],
      ]] },
    plea: ["@fennel I know. The spoons. I know. But for one night nobody up there owed anybody anything. When did you last feel that, auditor? Did you ever? Sign it. Or don't. I want you to feel free. Please sign it."],
  },
};

export const HEARING = {
  title: "The Hearing",
  lines: [
    "Friday, nine o'clock. The council chamber. A table, a stamp, an ink pad, and the ledger. On the bench sit all six of them, looking like a family portrait commissioned by a lawyer.",
    "@dray Under-Secretary Crispin Dray. I've just arrived. I've never been here before in my life.",
    "Somebody on the bench says: hello again, Crispin.",
    "@dray The auditor will present the findings.",
  ],
  noFindings: ["You open your notebook. It's blank. You turn the page. It's got a drawing of a goose on it.", "@dray I see. Thorough."],
  beforeRuling: ["@dray So. A town that can't afford its holiday. A ledger that's out by one button. And six explanations.", "@dray In my own paper, On the Regrettable Inefficiency of Presents, I prove that every gift destroys a fifth of its own value. I've never had one, so I'm able to be objective.", "@dray Your ruling, please."],
  endorse: "Stamp it: APPROVED",
  dissent: "Stamp it: REFUSED",
  third: "Take off your coat",
};

export const ENDINGS = {
  exchange: {
    endorse: { n: 1, title: "To the Moon", orn: 15, ruling: "Glutmas is APPROVED, and listed.", lines: [
      "You stamp it. Vane-Sloop kisses the stamp.",
      "By lunch, the hollow pudding has been relaunched. It's described as a more efficient pudding: all of the crust, none of the exposure. It opens at double.",
      "By nightfall, everyone in Nether Wobbling is rich. The gooseherd's rich. The geese are rich. The baker is so rich that he's stopped baking.",
      "They sit down to Glutmas dinner in silk and diamonds, under a golden ceiling, in front of silver plates piled high with certificates.",
      "Someone picks up a fork. Someone tries a corner.",
      "@vane How is it?",
      "@nib Dry.",
      "On the mantel there's a small ornament, a monkey in a blindfold with a dart in its paw. It picked this year's best-performing stock. It hasn't said how."],
      epitaph: "Everybody was worth a fortune. Nobody was worth a sandwich." },
    dissent: { n: 2, title: "The Proof of the Pudding", orn: 15, ruling: "Glutmas PLC is REFUSED. Please bring a bowl.", lines: [
      "You stamp it. Upstairs in the Exchange, a bell rings once, and then falls off.",
      "The price of pudding goes to nothing in nine seconds. A lifetime of savings, gone. A man sits on the floor with his head in his hands, next to four hundred puddings that nobody will ever want to buy.",
      "Then a child asks if she can have one.",
      "The first spoon goes in at noon. It's quiet at first. It's a funeral, really. Then somebody finds the custard.",
      "It turns out that the ones on the bottom shelves were real. They're fifteen years old, they're black as a boot, and they're the best thing anyone has ever put in their mouth.",
      "Vane-Sloop washes up. He's got his sleeves rolled, and suds in his mustache. He's fast. He's good at it. He holds a plate up to the light, and you can see him working out what it's worth, and then you see him stop.",
      "They're all ruined, of course. They'll notice in the morning. In the bottom of the sink there's an ornament, a blindfolded monkey with a dart. Mags says he can have it for his tree."],
      epitaph: "They lost everything, and had seconds." },
  },
  guild: {
    endorse: { n: 3, title: "Time and a Half", orn: 17, ruling: "Glutmas is APPROVED, subject to the attached 340 pages.", lines: [
      "You stamp it. The cheer breaks two windows. The windows are fixed at the new rate.",
      "And it's good. You want to be clear about that. The Toyworks is warm. The left-eye woman buys her mother a chair. For the first time in 112 years, the people who make Glutmas get to have one.",
      "A wooden horse now costs forty buttons. They make eleven a week. Each one's a masterpiece, and is accompanied by its own representative.",
      "Merriment needs three signatures. Spontaneous merriment needs four.",
      "In the evening you walk past the gate. The apprentices are outside with their noses against the glass. It's full, says the sign. It's a very well-made sign.",
      "@bettina We'll get to them. There's an order to it.",
      "She gives you an ornament to remember them by: a knitting frame, with a tiny hammer stuck in it. She doesn't quite look at you when she does it."],
      epitaph: "A fair wage for everyone inside. There's a very good view of it from outside." },
    dissent: { n: 4, title: "Under Old Management", orn: 17, ruling: "The Guild is REFUSED. The workers may see the accounts.", lines: [
      "You stamp it, and then you read them page nine. The roof. The jetty. The rowing boat called Solidarity.",
      "There's a long silence.",
      "@bettina There's room for everyone. If you take turns.",
      "They sell the cottage. With the money, and a loan from a bank with a kettle in it, they buy the Toyworks. All of them. One worker, one share, one vote, one hat.",
      "By January, they've discovered that horses don't sell in January. Someone proposes a cut in wages. Everyone's outraged. Everyone looks around for the person responsible. There's a mirror on the wall where the owner's portrait was. That was a mistake.",
      "They argue until two. They've never been so angry. They've never been so late for bed. Nobody goes home.",
      "@bettina I'm forming a union.",
      "Against who?",
      "@bettina I'll let you know.",
      "They vote you a leaving present. It's an ornament, a knitting frame with a hammer in it. It passed by two."],
      epitaph: "They finally hated the boss for a good reason. They'd met them." },
  },
  bank: {
    endorse: { n: 5, title: "The Long Thaw", orn: 21, ruling: "Glutmas is APPROVED, at one walnut per head.", lines: [
      "You stamp it. Somewhere a trombone is put back in its case.",
      "The coat factory's closed. The spare buttons are collected and melted down. By the end of the week, a button is worth a loaf again, just as it was when your grandmother was a girl.",
      "It's a triumph. Nobody has any.",
      "On Glutmas morning the whole town lines up in the square in clean gray coats. Dame Prudence gives each of them one walnut, and a firm handshake. She does the handshake properly. She looks every one of them in the eye.",
      "On a bench by the fountain sit the savers, holding their jars. They were right all along. They've been saying so since six.",
      "@hasp They hate me.",
      "It's sound, though, you say.",
      "@hasp It's very sound.",
      "She gives you her own walnut. And an ornament: a notched stick, on fire. They used to keep the accounts on those, she says. Do be careful what you throw away."],
      epitaph: "Every button was worth something. You'd have liked to see one." },
    dissent: { n: 6, title: "Loose Change", orn: 21, ruling: "Sound buttons are REFUSED. So, now, are buttons.", lines: [
      "You stamp it. In the street, somebody throws his hat in the air, and somebody else accepts it as payment.",
      "If a button's only worth something because everyone agrees, they reason, then everyone can agree on anything. By noon it's bottle caps. By two, it's biscuits. By four, a man has paid off his mortgage with a wheel.",
      "Every debt in town is wiped out by teatime. There's dancing. The slate at the pub's been settled in full, with a slate.",
      "So have the pensions. An old couple stand by the fountain, with forty years in a jar. They ask what it'll buy. Somebody gives them a biscuit. It's kindly meant.",
      "A biscuit now costs one wheelbarrow of biscuits.",
      "You find Dame Prudence sitting on the Bank steps in a paper hat, with a small, strong drink.",
      "@hasp I'm having a lovely time. Don't tell anyone. I'm also absolutely horrified.",
      "She's burning the old tally sticks to keep warm. She lets you keep one for the tree."],
      epitaph: "Everyone was debt-free, and the party cost everything they had." },
  },
  council: {
    endorse: { n: 7, title: "Merriment Fulfilled at 104 Percent", orn: 24, ruling: "Glutmas is APPROVED in triplicate.", lines: [
      "You stamp it. You stamp it again. You stamp it again.",
      "On Glutmas morning the roads are clear. Every road, right out to the last farm. There's soup in every house. Old Mr. Pell, who has eaten this meal alone for nine years, has been allocated company from twelve until four.",
      "At noon, everyone's given their present. It's been wrapped. It's all been wrapped the same.",
      "It's a mitten. Red. Left hand.",
      "Two hundred and twelve people put on a left mitten, and look at their right hand.",
      "@plumb Year Nine! It's all in hand!",
      "He hears it as he says it. He starts to laugh. He laughs until his chain rattles. You've never seen him do that before. It isn't measured. It's about six inches.",
      "Later you see people going home in pairs, the bare hand of one tucked in the mitten of another. There's nothing about that in the Plan.",
      "He's given you an ornament for your service: a swivel chair, covered in buttons that aren't connected to anything."],
      epitaph: "Nobody was cold, on the left." },
    dissent: { n: 8, title: "Any Other Business", orn: 24, ruling: "The Plan is REFUSED. The meeting is adjourned.", lines: [
      "You stamp it. There's a hush. Then, from the public gallery, a small voice asks if that means they can go.",
      "They burn the charts in the square. All eleven years. They go up beautifully, and for once so do the lines.",
      "People dance. They sing the wrong words. A man makes a chair, just because he felt like making a chair. A woman opens a shop which sells only hinges. It's glorious. Anyone can do anything.",
      "It starts to snow.",
      "It snows all night. Everyone lies in bed and listens to it, warm and free, and wonders who's driving the plow.",
      "By morning, it's up to the bedroom windows. You can see just the top of the plow. There's a robin on it.",
      "@plumb Any other business?",
      "He's sitting on a drift, toasting a marshmallow on Year Seven. He looks ten years younger. Then he looks at the road to the last farm, and he puts the marshmallow down, and he goes to find a shovel.",
      "You go with him. So does the hinge woman. It isn't a plan. It's just four people with shovels. In his old office he's left you a swivel chair, ornament-sized. He won't be needing it."],
      epitaph: "They were free to do anything. It took till noon to dig out the door." },
  },
  wick: {
    endorse: { n: 9, title: "Lights Out", orn: 27, ruling: "Glutmas is APPROVED. The sun is REFUSED.", lines: [
      "You stamp it. You think you stamp it. It's quite dark.",
      "By Glutmas Eve there isn't a window left in Nether Wobbling, and it's the most beautiful thing that you've ever seen. A thousand little flames. Snow falling gold. Every face is lit from underneath, and everybody looks as though they've got a secret.",
      "Couples stroll arm in arm. They have to. It's the only way to find the curb.",
      "There's a job for everyone. There's a man to light the candles, and one to snuff them, and one to follow them both around with a bandage. Nobody's got any money left after candles, so they hold hands instead.",
      "@philtre Trade's never been better. I haven't sold a thing. They're just doing it.",
      "Lady Wick watches from her balcony. She has everything she asked for. She's the only one up there.",
      "She sends you off with an ornament: a thimble in a top hat, holding the deeds to something. You bark your shin on the way out. You bark the other one on the way to the coach."],
      epitaph: "Everybody fell in love. Everybody also fell." },
    dissent: { n: 10, title: "Let There Be Competition", orn: 27, ruling: "The ban is REFUSED. Kindly open the curtains.", lines: [
      "You stamp it. All over the square, there's a sound like applause. It's shutters.",
      "By the end of the week there are forty lamp shops. Oil lamps, gas lamps, a man with a jar of glowworms. The price of light falls by half, and then by half again. People read in bed. A woman sees her husband clearly for the first time in years, and decides, on balance, to keep him.",
      "Sixty candlemakers are out of work by Thursday. You don't put that in the report. Then you do.",
      "Tallow's lantern is the best. It's just better. By New Year she's hired forty of the candlemakers. By February she's bought the shop next door. By March she's bought the other thirty-eight.",
      "You go to say goodbye. She's in the doorway of the biggest shop on the street, holding her lantern, in a pair of long ivory lace gloves.",
      "@tallow There's a man in Upper Wobbling working on something electric. We're having him to dinner.",
      "Behind her, Lady Wick dabs one eye with a handkerchief.",
      "@wick I've never been so proud.",
      "Tallow gives you an ornament, a thimble in a top hat with a deed. It's a game, she says. Everybody starts out even. You should see how it ends."],
      epitaph: "The monopoly was dead. Long live the monopoly." },
  },
  commune: {
    endorse: { n: 11, title: "Sufficiency", orn: 29, ruling: "Glutmas is APPROVED. There is nothing to approve.", lines: [
      "You stamp it. Fennel asks if the stamp needed to be so loud.",
      "There are no presents that year. No wrapping, no queue at the Bank, no bill. Ottoline Quill gets a day off. It's her first. She doesn't know where to stand.",
      "At dusk the whole town climbs the hill, and they sit around a fire under more stars than seems strictly necessary. They sing for two hours. Someone's put an arm around you. You owe nobody anything.",
      "You came here to find something wrong with it. You look for quite a while.",
      "Supper is lentils.",
      "Around nine, you go for a walk behind the greenhouse. There are two figures in long coats, and there's a brick wrapped in brown paper.",
      "@nib It's fudge.",
      "How much?",
      "@nib What've you got?",
      "It turns out half the town's back there. There's an exchange rate. It's all very orderly. Fennel's third in line. Neither of you ever mentions it.",
      "They give you an ornament for the journey: a sheep, on one blade of grass, looking pleased with it."],
      epitaph: "It was enough. There was also fudge." },
    dissent: { n: 12, title: "House Rules", orn: 29, ruling: "Enough is REFUSED. Some is allowed.", lines: [
      "You stamp it. Then you climb the hill with a piece of chalk, a box of pegs, and Gaffer Nib.",
      "@nib Say how many of you there are. Say what needs doing. Put it where everyone can see. If a man doesn't do his bit, you don't shout at him. You just move his peg.",
      "@fennel And that works?",
      "@nib It isn't clever. It's just been a hundred years.",
      "It takes an afternoon. They argue about every word, and then they agree on it, and then they do the dishes. All of them. Even Harold.",
      "By Glutmas there's a rota, and a cabbage fund, and a small fine for mug-hoarding. Wendeline's back. She got to pick her own hours. Down on the Common the grass is coming up green through the snow, because Fennel went and read out the numbers at the post.",
      "Fennel's wearing a sash. Someone made it for them. It says Coordinator.",
      "@fennel We have rules. We have officers. We have a budget.",
      "Their lip begins to go.",
      "@fennel We've founded a government.",
      "Nib pats their shoulder. He's carved you something: one sheep, one blade of grass. The sheep's waiting its turn."],
      epitaph: "The dishes were done. The revolution was adjourned until after supper." },
  },
  secret: { n: 13, title: "The Third Column", orn: 36, ruling: "Balanced.", lines: [
      "You don't pick up the stamp. You take off your coat and lay it on the table.",
      "@dray What are you doing? It's freezing.",
      "You ask Dame Prudence for the First Button. She looks at you for a long moment. Then she takes the smallest key off her ring.",
      "You put it on the coat, in the gap, second from the top. It fits. Of course it fits. Five stars and one more.",
      "So you tell them. A hundred and twelve years ago, somebody got lost in a blizzard. They were from the Ministry. They were junior. They'd come to do the accounts. And this town ran out into the snow, and gave them a coat to put over their coat, and a supper, and a bed. And then, because they looked so miserable, a feast.",
      "It was the first Glutmas. It was for one person, and nobody knew their name.",
      "They had nothing to give back. So they pulled a button off, and left it on the table, and went.",
      "And in the morning the bookkeeper found it, and wanted to do the right thing, and there were only two columns. Owed. Paid. So they wrote it down as owed. And you've all been trying to pay it back ever since.",
      "Nobody says anything. Bettina's holding Dame Prudence's hand. You don't think either of them has noticed.",
      "You open the ledger at the first page. You take the ruler, and you draw a line down it, and at the top of the new column you write one word.",
      "GIVEN.",
      "You move one button across. And for the first time in 112 years, it balances.",
      "@dray But what's it worth?",
      "You look at him.",
      "@dray The button. If it's going in the books, it has to have a value. What do I put?",
      "Nobody can tell him. He looks along the bench, one after the other, at the six cleverest people in the valley. He takes his hat off. He puts it on again.",
      "@dray I see. I'll have to withdraw the paper.",
      "Outside, it's snowing. Mags has laid a table by the fire downstairs, and there's an extra place at it. You ask what you owe her.",
      "@mags Oh, love.",
      "Later on, when you go up for your coat, someone's sewn the button back on. You never do find out who. There's a parcel in the pocket, badly wrapped, gray paper, gray string. No name on it.",
      "It's a pair of gloves. They're the wrong size. They're the best gloves you've ever had."],
      epitaph: "Presents remain inefficient. The Ministry has no further questions." },
};

export const SUMMARY = {
  visited: "What you looked into", missed: "What it cost you", missedIntro: "Every visit you made was one you didn't make somewhere else. Economists call this opportunity cost. Everyone else calls it Tuesday.",
  again: "There are thirteen ways this ends. You've seen {n}.",
};
