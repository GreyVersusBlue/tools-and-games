// story.js — Pelican Cay's words and numbers. Hand-written; this is the canon
// for the web game. The story began as a Schoology build kit (Devon's), and the
// fairness rewrite he approved on 2026-12-18 is what is here.
//
// Markup inside any story string:
//   [[term]]          a glossary word, shown as a tappable term
//   [[shown|term]]    the same, when the words on screen differ from the entry
//
// Three tracks, one real system each:
//   shared  = Dr. Okafor = socialism
//   market  = Bash       = capitalism
//   planned = Ana        = a command economy, the way communist countries ran theirs

export const SYSTEMS = {
  shared:  { label: "Shared",  advocate: "okafor", system: "Socialism",       color: "#2f8f6b" },
  market:  { label: "Market",  advocate: "bash",   system: "Capitalism",      color: "#d0802a" },
  planned: { label: "Planned", advocate: "ana",    system: "Command economy", color: "#3b5ea8" },
};
export const SYSTEM_IDS = ["shared", "market", "planned"];

export const PEOPLE = {
  vega:   { name: "Captain Vega", face: "art/face_vega.webp" },
  okafor: { name: "Dr. Okafor",   face: "art/face_okafor.webp" },
  bash:   { name: "Bash",         face: "art/face_bash.webp" },
  ana:    { name: "Ana",          face: "art/face_ana.webp" },
  kalani: { name: "Kalani",       face: "art/face_kalani.webp" },
  gus:    { name: "Gus",          face: "art/face_gus.webp" },
};

export const STAGES = ["landfall", "spring", "summer", "winter"];

// ---------------------------------------------------------------------------
// Island meters. Every choice in a stage has the same total (+1), so no system
// "wins" the meters; each one trades different things. smoke.mjs checks this.
export const METERS = [
  { id: "food",     label: "Food",     icon: "🍲", hint: "Is everyone fed?" },
  { id: "wealth",   label: "Wealth",   icon: "💰", hint: "How much the island has and makes" },
  { id: "fairness", label: "Fairness", icon: "⚖️", hint: "How evenly things are shared" },
  { id: "freedom",  label: "Freedom",  icon: "🕊️", hint: "How much people choose for themselves" },
  { id: "speed",    label: "Speed",    icon: "⚡", hint: "How fast things get done" },
];
export const METER_START = 5;
export const METER_MAX = 10;

export const EFFECTS = {
  landfall: {
    shared:  { fairness: 2, food: 1, wealth: -1, speed: -1 },
    market:  { wealth: 2, freedom: 2, fairness: -2, speed: -1 },
    planned: { speed: 2, food: 1, fairness: 1, freedom: -2, wealth: -1 },
  },
  spring: {
    shared:  { fairness: 2, food: 1, wealth: -1, speed: -1 },
    market:  { wealth: 2, food: 1, freedom: 1, fairness: -2, speed: -1 },
    planned: { speed: 2, food: 1, freedom: -2 },
  },
  summer: {
    shared:  { fairness: 2, food: 1, speed: -2 },
    market:  { wealth: 2, freedom: 1, speed: 1, fairness: -2, food: -1 },
    planned: { food: 2, wealth: 1, fairness: 1, freedom: -2, speed: -1 },
  },
  winter: {
    shared:  { fairness: 2, food: 1, wealth: -1, speed: -1 },
    market:  { wealth: 2, freedom: 1, fairness: -1, speed: -1 },
    planned: { speed: 2, food: 1, freedom: -2 },
  },
};

// ---------------------------------------------------------------------------
// CHECK tiers. A strong answer (best or close) opens the Dawn version of the
// next scene; anything else opens Dusk. Same split as the Schoology kit's
// 7-or-10 vs 0-to-4.
export const TIERS = {
  best:    { points: 10, strong: true,  label: "Right!" },
  close:   { points: 7,  strong: true,  label: "Close!" },
  partial: { points: 4,  strong: false, label: "Partly right" },
  weak:    { points: 1,  strong: false, label: "Not quite" },
  wrong:   { points: 0,  strong: false, label: "Not quite" },
};

const OPEN = {
  spring: {
    dawn: "Your sharp start paid off. Shelters are up, and everyone knows their first job.",
    dusk: "The first weeks were rough. A few things got missed, and the camp is tired and cranky.",
  },
  summer: {
    dawn: "Spring went well. People are fed, and the storehouse has a little extra.",
    dusk: "Spring was shaky. The camp got through it, but supplies are thin.",
  },
};

// ---------------------------------------------------------------------------
// Scenes. Spring and Summer have one scene per system; which one you play is
// the system you picked in the stage before. Dawn or Dusk is how well you did
// on the CHECK before it, and only changes the opening line and the picture.

export const SCENES = {
  landfall: {
    stage: "landfall",
    title: "Landfall",
    art: [
      { src: "art/01_landfall.webp", alt: "Survivors gather on a beach beside salvaged crates while Captain Vega speaks. A wrecked ship leans on the reef behind them." },
      { src: "art/01b_island_map.webp", alt: "Illustrated map of Pelican Cay showing a freshwater spring, a green valley, a fishing cove, clay hills, a pelican rock, and the wrecked ship on the reef." },
    ],
    body: [
      "The storm took the Lantern in the night. By morning, forty of you are standing on a beach with no ship, no radio, and one very confused pelican named Gus. Everyone is safe. That is the good news.",
      "The island is called Pelican Cay. It has a freshwater spring, a green valley, a fishing cove, and clay hills. You also saved a few crates of tools, nets, seeds, and cooking pots. There is not enough for everyone to have all they want. Economists call that [[scarcity]]. Every economy is a way of deciding who gets what when there is not enough to go around.",
      "Captain Vega calls a meeting on the sand. \"We could be here a long time,\" she says. \"We need a plan for who works, who builds, and who gets what.\" You are one of the Founders, so the vote is partly yours. Three people have ideas, and each one has a point.",
      { who: "bash", text: "Bash goes first. \"People work hardest when the reward is theirs. Let families claim land, make what they want, and trade. Good ideas will spread, and the whole island will get richer.\"" },
      { who: "okafor", text: "Dr. Okafor shakes her head. \"We are forty people on one small island. If we own the land and tools together and share the food fairly, nobody gets left behind, no matter how sick or unlucky they are.\"" },
      { who: "ana", text: "Ana holds up her clipboard. \"We have seed for one planting and nets for one crew. We can't afford to waste anything. Give me a list of every person and every tool, and I will put each one where it does the most good.\"" },
    ],
    decision: {
      prompt: "How will Pelican Cay run its economy?",
      options: [
        { sys: "market",  text: "Bash's plan: Families own their land and tools, decide what to make, and trade or sell what they produce." },
        { sys: "shared",  text: "Dr. Okafor's plan: The camp owns the land, boats, and tools together. Everyone works, and the Council shares the food fairly." },
        { sys: "planned", text: "Ana's plan: Make one master plan. Ana assigns every job, sets quotas, and hands out supplies." },
      ],
    },
    check: {
      prompt: "Dr. Okafor lists what the island needs in order to make anything. Which list shows the four [[factors of production]]?",
      kind: "choice",
      options: [
        { text: "Land, labor, taxes, and tools", tier: "partial", why: "Land, labor, and tools (capital) are all factors, but taxes are not. The fourth factor is entrepreneurs, the people who take a risk to start something." },
        { text: "Land, labor, capital, and entrepreneurs", tier: "best", why: "Land is natural resources, labor is people's work, capital is the tools and equipment people make, and entrepreneurs take the risk of starting something new." },
        { text: "Gold, salt, silk, and spices", tier: "weak", why: "Those are goods that traders carried on the Silk Roads. The factors of production are land, labor, capital, and entrepreneurs." },
        { text: "Land, labor, money, and ideas", tier: "close", why: "In economics, money is not capital; capital means tools and equipment. And an idea needs a person to act on it: the entrepreneur." },
      ],
    },
  },

  // ---------------------------------------------------------------- Spring
  "spring-shared": {
    stage: "spring",
    title: "Spring: The Common Harvest",
    art: {
      dawn: [{ src: "art/02_spring_shared_dawn.webp", alt: "Settlers farm together in a green valley near a shared storehouse while Dr. Okafor hands out food baskets." }],
      dusk: [{ src: "art/02_spring_shared_dusk.webp", alt: "At dusk a few settlers keep working in the valley while others rest in the shade, and Bash watches, worried." }],
    },
    open: OPEN.spring,
    body: [
      "It is spring. Under the shared plan, everyone works the valley fields together, and the harvest goes into one big storehouse. Dr. Okafor hands out equal portions every evening. When a fisher sprains his ankle, he still eats, and his crew covers his work. Nobody goes hungry, and nobody is left out.",
      "Then Bash notices something in the fields. A few people work from sunrise to sunset. Others take long breaks in the shade, since they get the same share either way. Economists call this the [[free-rider problem|free rider]]. The hard workers are starting to grumble, and two of them say they might start taking breaks too.",
    ],
    decision: {
      prompt: "What should the Council do about the grumbling?",
      options: [
        { sys: "shared",  text: "Keep equal shares, but let each work crew set its own goals and check on its members. People work harder for friends who count on them." },
        { sys: "planned", text: "Have Ana set daily work [[quotas|quota]] and check that everyone meets them." },
        { sys: "market",  text: "Give everyone a basic share, then let people keep the extra food they grow or catch on their own." },
      ],
    },
    check: {
      prompt: "In the Common Harvest, the community owns the fields and shares what they produce. Which system does this match best?",
      kind: "choice",
      options: [
        { text: "Capitalism", tier: "partial", why: "Capitalism is almost the opposite: private owners keep the land and the profits. The community owning the fields and sharing the harvest is socialism." },
        { text: "Socialism", tier: "best", why: "The community owns the big things, like the fields, and shares what they produce. That is socialism." },
        { text: "Mercantilism", tier: "weak", why: "Mercantilism is about countries and colonies trading to get rich. The community owning the fields and sharing the harvest is socialism." },
        { text: "Communism", tier: "close", why: "In theory, communism goes further: everything is shared and there are no rich or poor. In practice, communist countries like the Soviet Union ran command economies, more like Ana's plan. The best match here is socialism." },
      ],
    },
  },

  "spring-market": {
    stage: "spring",
    title: "Spring: Claims and Cash Crops",
    art: {
      dawn: [
        { src: "art/02_spring_market_dawn.webp", alt: "Families run market stalls on a beach while Bash shows off baskets of peppers." },
        { src: "art/02_spring_market_priceboard.webp", alt: "A chalkboard price board listing today's prices in coins: Fish 5, Coconut 3, Pepper 4, Rope 8." },
      ],
      dusk: [
        { src: "art/02_spring_market_dusk.webp", alt: "At dusk a discouraged family stands by a muddy plot while other families count their coins." },
        { src: "art/02_spring_market_priceboard.webp", alt: "A chalkboard price board listing today's prices in coins: Fish 5, Coconut 3, Pepper 4, Rope 8." },
      ],
    },
    open: OPEN.spring,
    body: [
      "It is spring. Under the market plan, families have claimed land in the valley. Bash is the first [[entrepreneur]]. He spent his own savings on seeds, which was a risk, and planted sweet peppers to sell. By midmorning, three other families have copied him, and another family has started weaving rope to sell. Because everyone is working hard on their own plots, the island already has more food and goods than it did a month ago.",
      "[[Prices|price]] on the market board change by the hour. When peppers are rare, the price goes up, so more families plant them. Some families are doing very well. But one family drew a plot of poor, swampy soil. Their crops keep failing, and they are falling further behind.",
    ],
    decision: {
      prompt: "What should the Council do about the family that is falling behind?",
      options: [
        { sys: "market",  text: "Let the market work. The family can earn [[wages]] working on Bash's pepper farm, or try a crop that likes wet soil, like taro." },
        { sys: "shared",  text: "Collect a small share of every harvest to help families in need." },
        { sys: "planned", text: "Have Ana give the family a new job and a better plot." },
      ],
    },
    check: {
      prompt: "Look at the price board. Bash sells 3 fish and 2 coconuts. How many coins does he earn? Type the number only.",
      kind: "typed",
      numeric: true,
      answers: [
        { match: ["21"], tier: "best",    why: "3 fish × 5 coins = 15, plus 2 coconuts × 3 coins = 6. That's 21 coins." },
        { match: ["23"], tier: "close",   why: "Check the coconut price: it's 3 coins, not 4. 3 × 5 = 15, plus 2 × 3 = 6, so 21." },
        { match: ["15"], tier: "partial", why: "You counted the fish (3 × 5 = 15). Now add the coconuts: 2 × 3 = 6. That makes 21." },
      ],
      other: "Use the price board: fish cost 5 and coconuts cost 3. 3 × 5 = 15, plus 2 × 3 = 6, so 21 coins.",
    },
  },

  "spring-planned": {
    stage: "spring",
    title: "Spring: The Quota Board",
    art: {
      dawn: [{ src: "art/02_spring_planned_dawn.webp", alt: "Ana stands at a wooden Quota Board while workers line up in neat teams." }],
      dusk: [{ src: "art/02_spring_planned_dusk.webp", alt: "At dusk a pile of yams spoils while fishers return with empty nets and Ana frowns at her clipboard." }],
    },
    open: OPEN.spring,
    body: [
      "It is spring. Under the master plan, Ana has posted a [[Quota|quota]] Board in the middle of camp. Every person has a job: twelve fishers, ten farmers, eight builders, and ten people hauling water and wood. The first week runs like clockwork. Shelters go up fast, everyone has work, and nobody argues about who does what.",
      "Then the plan hits a snag. Ana ordered 500 fish a week, but the cove only gives 300. Meanwhile, the farmers grew so many yams that half are rotting in the sun. The fishers are afraid of getting in trouble, so they start reporting more fish than they really caught. Now even Ana's numbers are wrong.",
    ],
    decision: {
      prompt: "What should the Council do about the mismatch?",
      options: [
        { sys: "planned", text: "Ana gathers better numbers, fixes the plan every week, and moves workers from yams to fishing." },
        { sys: "market",  text: "Let fishers and farmers trade their extra goods and set their own prices." },
        { sys: "shared",  text: "Call a camp meeting so the workers can vote on new quotas together." },
      ],
    },
    check: {
      prompt: "Ana runs a ______ economy, where a central authority decides what gets made. Type the one missing word.",
      kind: "typed",
      answers: [
        { match: ["command"], tier: "best", why: "In a command economy, a central authority, like Ana or a government, decides what gets made, how, and who gets it." },
        { match: ["planned", "centrally planned", "central planned"], tier: "close", why: "\"Planned economy\" means the same thing. The word most textbooks use is command economy." },
        { match: ["communist"], tier: "close", why: "Communist countries like the Soviet Union really did run their economies this way. The name for this kind of economy is a command economy." },
        { match: ["central"], tier: "partial", why: "You have the idea: one central authority makes the decisions. The name for it is a command economy." },
      ],
      other: "The word is command. In a command economy, a central authority decides what gets made, how, and who gets it.",
    },
  },

  // ---------------------------------------------------------------- Summer
  "summer-shared": {
    stage: "summer",
    title: "Summer: The Shared Storehouse",
    art: {
      dawn: [{ src: "art/03_summer_shared_dawn.webp", alt: "Kalani shakes hands with Dr. Okafor and Captain Vega on a beach while goods are laid out in a circle." }],
      dusk: [{ src: "art/03_summer_shared_dusk.webp", alt: "At dusk the Council argues in a circle on the sand while Kalani waits impatiently by the ship." }],
    },
    open: OPEN.summer,
    body: [
      "It is summer. A trading ship from Coral Bay drops anchor in the cove. Trader Kalani Reyes offers metal tools and cloth in exchange for dried fish and yams. Under the shared plan, the Council bargains as one group for the whole island. Because the island sells together, Kalani cannot play families against each other, so the price has to be fair. The tools go to whoever needs them most.",
      "It is fair, but it is slow. The meeting runs for hours, and everyone wants a say. Kalani taps the brass scale. Two other islands might offer a better deal, Kalani says, if Pelican Cay cannot make up its mind.",
    ],
    decision: {
      prompt: "How should Pelican Cay answer Kalani's offer?",
      options: [
        { sys: "planned", text: "Make Ana the Harbor Master. Only she may trade, and she decides what comes in." },
        { sys: "market",  text: "Let any family trade with Kalani directly and keep what it earns." },
        { sys: "shared",  text: "Keep trading as one island, but choose a small team to speak for everyone so deals go faster." },
      ],
    },
    check: {
      prompt: "Pelican Cay sells dried fish to Coral Bay and buys metal tools from it. The fish are an ______ and the tools are an ______.",
      kind: "choice",
      options: [
        { text: "import; export", tier: "weak", why: "Flipped. Goods you sell to another place are exports; goods you buy from another place are imports." },
        { text: "export; import", tier: "best", why: "The fish leave the island, so they're an export. The tools come in, so they're an import." },
        { text: "import; import", tier: "partial", why: "Half right: the tools come in, so they're an import. The fish leave the island, so they're an export." },
        { text: "export; export", tier: "close", why: "The fish leave the island, so they're an export. But the tools come in, so they're an import." },
      ],
    },
  },

  "summer-market": {
    stage: "summer",
    title: "Summer: The Open Harbor",
    art: {
      dawn: [{ src: "art/03_summer_market_dawn.webp", alt: "Families haggle with Kalani at a busy beach bazaar while Bash waves peppers." }],
      dusk: [{ src: "art/03_summer_market_dusk.webp", alt: "At dusk a crowd of fish sellers surrounds Kalani while Bash stacks a pile of nets in the background." }],
    },
    open: OPEN.summer,
    body: [
      "It is summer. A trading ship from Coral Bay drops anchor in the cove, and Kalani Reyes unrolls a price list. Under the market plan, families bargain with Kalani one at a time. Families worked hard all spring, so the island has plenty to sell. Bash trades peppers for steel fishhooks, and soon every fisher wants some. Families come home with tools, cloth, and coins. Others have nothing Kalani wants and go home empty-handed.",
      "Prices move with [[supply]] and [[demand]]. Kalani pays 4 coins for a fish when fish are scarce, but only 2 coins when everyone shows up with fish at once. Then a crew member whispers that Bash is buying up all the nets. If he owns every net, he will be the only fish seller, and he can charge whatever he likes. That is called a [[monopoly]].",
    ],
    decision: {
      prompt: "What should the Council do?",
      options: [
        { sys: "market",  text: "Stay out of it. If Bash charges too much, other families will weave new nets and sell fish for less." },
        { sys: "shared",  text: "Have the Council buy the nets for the whole island, and share trade profits with families who have nothing to sell." },
        { sys: "planned", text: "Have Ana take over all trade with Coral Bay and assign the nets to fishers." },
      ],
    },
    check: {
      prompt: "On a crowded day, Kalani pays 2 coins for each fish. A family sells 10 fish. How many coins does the family earn? Type the number only.",
      kind: "typed",
      numeric: true,
      answers: [
        { match: ["20"], tier: "best", why: "2 × 10 = 20. When everyone brings fish at once, the supply goes up and the price drops from 4 coins to 2. That's supply and demand." },
        { match: ["40"], tier: "partial", why: "That's the price on a day when fish are scarce (4 coins). On a crowded day the price drops to 2, so 2 × 10 = 20." },
      ],
      other: "On a crowded day a fish sells for 2 coins, so 10 fish earn 2 × 10 = 20 coins.",
    },
  },

  "summer-planned": {
    stage: "summer",
    title: "Summer: The Harbor Master",
    art: {
      dawn: [{ src: "art/03_summer_planned_dawn.webp", alt: "Ana stamps papers at a tidy Harbor Master desk on a dock while Kalani waits." }],
      dusk: [{ src: "art/03_summer_planned_dusk.webp", alt: "At dusk a long line waits at the desk while Gus runs off with Ana's clipboard." }],
    },
    open: OPEN.summer,
    body: [
      "It is summer. A trading ship from Coral Bay drops anchor in the cove. Trader Kalani Reyes offers tools and cloth for dried fish and yams. Under the master plan, Ana is Harbor Master, and every trade goes through her desk. She makes sure the island gets what it needs most first, like metal axes for the builders and medicine for the sick. Nobody gets cheated, and nobody hoards.",
      "But Kalani points out that Ana uses one price for every item, no matter how rare it is, so the island sells its best goods too cheaply. The line at the desk is long. Families have no say in what comes in, and a few have started trading with Kalani's crew at night, in secret. That kind of secret trading is called a [[black market]]. Gus the pelican has stolen Ana's clipboard, which does not help.",
    ],
    decision: {
      prompt: "What should the Council do?",
      options: [
        { sys: "planned", text: "Keep Ana as the only trader, add a second desk to shorten the line, and stop the secret trading." },
        { sys: "market",  text: "Open the harbor so families can trade and set their own prices." },
        { sys: "shared",  text: "Let Ana trade, but have the camp vote on what to buy and share the goods evenly." },
      ],
    },
    check: {
      prompt: "Many empires once forbade their colonies from trading with anyone else, so the home country kept the profits. What is this idea called?",
      kind: "choice",
      options: [
        { text: "Mercantilism", tier: "best", why: "Under mercantilism, a country tries to get rich by selling more than it buys, and makes its colonies trade only with it." },
        { text: "Capitalism", tier: "partial", why: "Capitalism is about private owners trading freely. Forcing colonies to trade only with the home country is mercantilism." },
        { text: "Diffusion", tier: "weak", why: "Diffusion is how ideas and goods spread from place to place. Forcing colonies to trade only with the home country is mercantilism." },
        { text: "Monopoly", tier: "close", why: "Making colonies trade only with you does create a kind of monopoly. The name for the whole idea is mercantilism." },
      ],
    },
  },

  // ---------------------------------------------------------------- Winter
  winter: {
    stage: "winter",
    title: "Winter: The Long Night",
    art: [{ src: "art/04_winter_long_night.webp", alt: "After a storm, the whole camp gathers around a fire at night among broken roofs and a flooded storehouse. Captain Vega faces the group." }],
    body: [
      "It is winter. A storm rolls in from the sea, and it is a big one. Roofs peel off the shelters. The storehouse floods. Kalani's ship is long gone, so the island has to get through on what it has.",
      "When the wind finally dies, the whole camp gathers around one fire. Captain Vega looks at the Founders. \"You have tried a lot of ideas this year,\" she says. \"Some worked. Some did not. Now we need one rule to live by.\"",
      { who: "okafor", text: "Dr. Okafor speaks first. \"A storm shows you who gets left behind. If we share, nobody does.\"" },
      { who: "bash", text: "\"Sharing is kind,\" Bash says, \"but we can only share what we make. When people are free and have a reason to work, they make more, and more is how you rebuild.\"" },
      { who: "ana", text: "Ana stands up. \"Rebuilding needs a plan. If everyone goes their own way, half the roofs get fixed twice and half don't get fixed at all.\"" },
      "Gus is sitting on Ana's clipboard and has no opinion.",
    ],
    decision: {
      prompt: "What rule will Pelican Cay follow from now on?",
      options: [
        { sys: "shared",  text: "Mostly shared: the community owns the big things, like the storehouse, the boats, and the fields. Everyone shares what they produce, and the Council votes on big decisions." },
        { sys: "planned", text: "Mostly planned: the Council sets goals for what the island makes and who makes it, so the island rebuilds fast and is ready for the next storm." },
        { sys: "market",  text: "Mostly market: families own their land and businesses and trade freely. A small [[tax]] pays for a storm fund that helps anyone who falls on hard times." },
      ],
    },
    check: {
      prompt: "Most real nations do not use one pure system. What is an economy called when the government controls some things but private businesses still exist?",
      kind: "choice",
      options: [
        { text: "A command economy", tier: "partial", why: "In a command economy the government controls almost everything. When it controls some things and private businesses still exist, that's a mixed economy." },
        { text: "A mixed economy", tier: "best", why: "A mixed economy mixes markets and private businesses with some government control. Almost every real country has one." },
        { text: "Barter", tier: "weak", why: "Barter is trading goods for goods without money. An economy with some government control and some private business is a mixed economy." },
        { text: "A pure free market", tier: "partial", why: "In a pure free market the government stays out completely. When it controls some things, that's a mixed economy." },
      ],
    },
  },
};

// ---------------------------------------------------------------------------
// Advisor reactions: [stage or scene id][system picked] = [[who, line], ...].
// The advocate of the pick cheers; the other two give their best honest worry.
export const REACTIONS = {
  landfall: {
    market:  [["bash", "You won't regret it. Watch how fast this island gets to work!"], ["okafor", "Just remember, not every family starts with good land or good luck."], ["ana", "Forty people all doing their own thing. I'll be here when you need a plan."]],
    shared:  [["okafor", "Thank you. On an island this small, we sink or swim together."], ["bash", "Sharing is great, until people notice they get the same either way."], ["ana", "Who decides what gets shared, and how? You'll need a system."]],
    planned: [["ana", "Good. The Quota Board will be up by noon."], ["okafor", "A plan is only as good as the person making it. Who checks Ana?"], ["bash", "One person can't know everything forty people know."]],
  },
  "spring-shared": {
    shared:  [["okafor", "People rise to the trust you give them."], ["bash", "Friends nagging friends works... for a while."], ["ana", "Every crew with different goals? That's a lot of loose ends."]],
    market:  [["bash", "Now hard work pays. Watch the harvest grow!"], ["okafor", "Some people can't do extra work: the sick, the old, parents with babies."], ["ana", "Everyone farming their own extra, and nobody planning the whole valley."]],
    planned: [["ana", "Clear goals, checked every day. No more shade breaks."], ["bash", "People will hit the quota exactly, and not one yam more."], ["okafor", "Count people like crates, and they start to feel like crates."]],
  },
  "spring-market": {
    market:  [["bash", "Taro loves wet soil. They might come out ahead!"], ["okafor", "And if the taro fails too? There's nothing to catch them."], ["ana", "We're counting on luck when we could count on a plan."]],
    shared:  [["okafor", "A little from everyone, and nobody falls through the cracks."], ["bash", "I'm happy to help, but take too much and people stop trying."], ["ana", "Who decides who is \"in need\"? You'll need rules."]],
    planned: [["ana", "Better plot, better job. Problem solved."], ["bash", "Whose plot gets taken to give them a better one?"], ["okafor", "That helps one family. What about the next one?"]],
  },
  "spring-planned": {
    planned: [["ana", "Better numbers, better plan. We'll get it right."], ["bash", "The fishers lied because they were scared. A new plan won't fix that."], ["okafor", "Maybe ask the fishers what the cove can really give."]],
    market:  [["bash", "Prices will tell us what's scarce: fish up, yams down."], ["ana", "Prices will jump all over the place. Hungry people can't wait for the market."], ["okafor", "Fish could get too expensive for the families who need it most."]],
    shared:  [["okafor", "The people who do the work should help make the plan."], ["ana", "Forty people voting on every number? We'll be here all night."], ["bash", "A vote won't put more fish in the cove."]],
  },
  "summer-shared": {
    shared:  [["okafor", "Fair and faster. That's the best of both."], ["bash", "So a small team decides what everyone gets? Hope you trust them."], ["ana", "A small team making decisions for everyone? That's a planner. You're welcome."]],
    market:  [["bash", "Finally! Kalani's going to love doing business with us."], ["okafor", "Families with nothing Kalani wants will be left out."], ["ana", "Forty separate deals, and nobody making sure we get the tools we need most."]],
    planned: [["ana", "One desk, one plan, no wasted trades."], ["okafor", "That's a lot of power in one person's hands."], ["bash", "Ana's a great planner. She's not a great bargainer."]],
  },
  "summer-market": {
    market:  [["bash", "Fair enough. If I charge too much, someone will undersell me."], ["okafor", "New nets take weeks to weave. People will go hungry while they wait."], ["ana", "This is exactly the kind of mess a plan prevents."]],
    shared:  [["okafor", "The nets belong to everyone now, and nobody gets left with nothing."], ["bash", "I took the risk and did the work. Now the Council takes it?"], ["ana", "Good start. Now someone has to decide who uses the nets."]],
    planned: [["ana", "No more monopolies. Every net goes where it's needed."], ["bash", "So instead of me owning everything, Ana controls everything?"], ["okafor", "Families just lost their chance to trade for themselves."]],
  },
  "summer-planned": {
    planned: [["ana", "Two desks, no line, no smuggling."], ["bash", "People trade in secret because they want something the plan won't give them."], ["okafor", "Punishing people who just want cloth for their kids? That feels wrong."]],
    market:  [["bash", "Real prices, real choices. Kalani will pay what our goods are worth."], ["ana", "And who makes sure we get axes before trinkets?"], ["okafor", "The best-off families will grab the best deals."]],
    shared:  [["okafor", "Everyone gets a say, and everyone gets a share."], ["ana", "A vote on every trade? Kalani's ship will leave first."], ["bash", "Even shares mean nobody gets extra for bringing the best fish."]],
  },
  winter: {
    shared:  [["okafor", "Nobody gets left behind. Not this winter, not ever."], ["bash", "We'll be safe. I just hope we don't get stuck."], ["ana", "Votes are fine, but someone still has to organize the rebuild."]],
    market:  [["bash", "Let's build something great, and the storm fund has our backs."], ["okafor", "A small tax is a good start. Make sure it's big enough for the next storm."], ["ana", "A hundred separate plans. Let's hope they add up."]],
    planned: [["ana", "We'll be rebuilt by spring. I promise."], ["bash", "Plans are great in a storm. Are they great forever?"], ["okafor", "Make sure people can still speak up when the plan is wrong."]],
  },
};

// ---------------------------------------------------------------------------
// "This really happened" cards: one per stage per system picked. Each gives one
// thing that went right and one that went wrong. Photos from Wikimedia Commons,
// license checked 2026-12-18; credit shown on the card.
export const CARDS = {
  landfall: {
    shared: {
      title: "The first kibbutz", where: "Degania, near the Sea of Galilee, 1910",
      right: "Twelve young settlers started a farm where members owned everything together and shared the work, the meals, and the child care. Hundreds of kibbutzim followed and helped build the new country of Israel.",
      wrong: "Over time, many kibbutzim ran short of money, and some members wanted to keep more of what they earned. Since the 1990s, most kibbutzim have started paying members different wages.",
      photo: "photos/kibbutz.webp", caption: "Degania from the air, 1931.",
      credit: "American Colony (Jerusalem) Photo Dept., public domain", source: "https://commons.wikimedia.org/wiki/File:Degania._Jewish_agricultural_colony._South_end_of_Lake_Galilee._1931_Oct._matpc.15823.jpg",
    },
    market: {
      title: "Adam Smith's big idea", where: "Scotland, 1776",
      right: "In The Wealth of Nations, Smith explained how people trading freely, each just trying to earn a living, end up making goods cheaper and whole countries richer.",
      wrong: "Smith also warned that business owners often team up to raise prices, and he said governments should pay for things like roads, bridges, and schools.",
      photo: "photos/smith.webp", caption: "Adam Smith, painted around 1800.",
      credit: "Unknown artist, public domain", source: "https://commons.wikimedia.org/wiki/File:Adam_Smith_The_Muir_portrait.jpg",
    },
    planned: {
      title: "The Soviet Five-Year Plans", where: "Soviet Union, 1928",
      right: "Planners in Moscow set goals for every factory and farm. The country built steel mills, power plants, and dams, like this one on the Dnieper River, faster than almost anyone thought possible.",
      wrong: "Everyday goods like shoes, food, and housing were often scarce. Farmers were forced onto group farms, and millions of people died in the famine of 1932 and 1933.",
      photo: "photos/dnieper.webp", caption: "The Dnieper River dam, 1930s.",
      credit: "Unknown photographer, public domain", source: "https://commons.wikimedia.org/wiki/File:DneproGES.jpg",
    },
  },
  spring: {
    shared: {
      title: "The Mondragon co-ops", where: "Basque Country, Spain, 1956",
      right: "Mondragon started as one small factory owned by its workers and grew into dozens of businesses. Workers own the companies and vote on big decisions, and the top bosses' pay is capped. In hard times, workers move to other co-ops instead of losing their jobs.",
      wrong: "Sharing doesn't stop a business from failing. In 2013, one of the biggest co-ops, the appliance maker Fagor, went bankrupt, and its workers had to be moved or let go.",
      photo: "photos/mondragon.webp", caption: "The Mondragon headquarters, 2012.",
      credit: "Colaborativa dot eu, CC BY 2.0", source: "https://commons.wikimedia.org/wiki/File:Viaje_a_la_Corporaci%C3%B3n_Mondrag%C3%B3n_en_el_Pa%C3%ADs_Vasco.jpg",
    },
    market: {
      title: "Xiaogang village", where: "China, 1978",
      right: "Eighteen poor farmers secretly signed a pact to split up their village's shared fields. Each family gave the government its share and kept the extra. Their harvest jumped, and within a few years China let farmers everywhere do the same.",
      wrong: "As China opened up to markets, it grew much richer, but the gap between rich and poor families grew much wider, too.",
      photo: "photos/xiaogang.webp", caption: "Xiaogang village today.",
      credit: "luchangjiang, CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:%E5%87%A4%E9%98%B3%E5%8E%BF%EF%BC%8D%E5%B0%8F%E5%B2%97%E6%9D%91%E6%99%AF%E8%89%B2_-_panoramio.jpg",
    },
    planned: {
      title: "The Great Leap Forward", where: "China, 1958",
      right: "Leaders set huge goals for steel and grain. Millions of people dug canals and built dams, and villages built small backyard furnaces to make steel.",
      wrong: "Local leaders were afraid of missing their quotas, so they reported harvests far bigger than the real ones. The government took grain based on those fake numbers, and millions of people died in the famine that followed. Much of the backyard steel was too weak to use.",
      photo: "photos/leap.webp", caption: "Backyard steel furnaces, 1958.",
      credit: "Unknown photographer, public domain", source: "https://commons.wikimedia.org/wiki/File:Backyard_furnace4.jpg",
    },
  },
  summer: {
    shared: {
      title: "Kuapa Kokoo cocoa co-op", where: "Ghana, 1993",
      right: "Cocoa farmers joined together to sell as one group, so they could get a fair price instead of bargaining alone. Extra money goes to the whole community, for things like wells and schools. The co-op even owns part of a chocolate company.",
      wrong: "Cocoa prices are set on the world market, so when prices fall, members still earn very little, no matter how well they work together.",
      photo: "photos/cocoa.webp", caption: "Cocoa pods growing on a tree.",
      credit: "Medicaster, public domain", source: "https://commons.wikimedia.org/wiki/File:Cocoa_Pods.JPG",
    },
    market: {
      title: "Standard Oil", where: "United States, 1870",
      right: "John D. Rockefeller's company found cheaper ways to refine oil, and kerosene for lamps got so cheap that ordinary families could afford light at night.",
      wrong: "Rockefeller also bought out or crushed his rivals until he controlled about 9 of every 10 barrels of oil refined in America. In 1911, the Supreme Court broke the company into 34 pieces.",
      photo: "photos/standardoil.webp", caption: "A 1904 cartoon shows Standard Oil as an octopus grabbing everything in reach.",
      credit: "Udo Keppler, public domain", source: "https://commons.wikimedia.org/wiki/File:Standard_oil_octopus_loc_color_(cropped).jpg",
    },
    planned: {
      title: "England's Navigation Acts", where: "England and its colonies, 1651",
      right: "England made its colonies trade only with England, on English ships. This idea is called mercantilism. England grew rich and built a powerful navy, and the colonies always had a buyer for their tobacco and sugar.",
      wrong: "Colonists paid higher prices and smuggled goods to get around the rules. Anger over trade rules and taxes helped lead to the American Revolution.",
      photo: "photos/seaport.webp", caption: "A busy European seaport, painted by Claude Lorrain in 1639.",
      credit: "Claude Lorrain, public domain", source: "https://commons.wikimedia.org/wiki/File:F0087_Louvre_Gellee_port_au_soleil_couchant-_INV4715_rwk.jpg",
    },
  },
  winter: {
    shared: {
      title: "Norway's oil fund", where: "Norway, 1990 to today",
      right: "Norway decided its oil belongs to everyone, so most oil money goes into a fund owned by all Norwegians. The fund is worth more than a trillion dollars, and it helps pay for healthcare, schools, and pensions.",
      wrong: "Taxes and prices in Norway are high, and private businesses still do most of the work. Norway is really a mixed economy, not a purely shared one.",
      photo: "photos/norway.webp", caption: "Statfjord A, an oil platform in the North Sea, 1982.",
      credit: "Jarle Vines, public domain", source: "https://commons.wikimedia.org/wiki/File:StatfjordA(Jarvin1982).jpg",
    },
    market: {
      title: "North and South Korea", where: "Korea, 1953 to today",
      right: "After the Korean War, South Korea built a market economy and North Korea built a command economy. Today South Korea is one of the richest countries on Earth, while North Korea is so poor it is almost dark at night when seen from space.",
      wrong: "A few giant family companies, like Samsung, became very powerful in South Korea. And its government planned a lot of its early growth, so it is really a mixed economy too.",
      photo: "photos/korea.webp", caption: "Korea at night from the International Space Station, 2024. South Korea glows; North Korea is almost dark.",
      credit: "NASA, public domain", source: "https://commons.wikimedia.org/wiki/File:Korean_Peninsula_at_night_20240124_132602_GMT_Iss-070e080670.jpg",
    },
    planned: {
      title: "America's wartime factories", where: "United States, 1942",
      right: "During World War II, the government told factories what to make. Car factories built tanks and planes, and shipyards built more than 2,700 cargo ships. One of them, the SS Robert E. Peary, was built in less than five days.",
      wrong: "Families had to ration sugar, meat, gas, and tires, and nobody could buy a new car. When the war ended, America went back to a mostly market economy.",
      photo: "photos/liberty.webp", caption: "The first of these ships, the SS Patrick Henry, launches in 1941.",
      credit: "National Museum of the U.S. Navy, public domain", source: "https://commons.wikimedia.org/wiki/File:SS_Patrick_Henry_launching_on_Liberty_Fleet_Day,_27_September_1941_(26580977380).jpg",
    },
  },
};

// ---------------------------------------------------------------------------
// Endings: decided by the Landfall pick (where you started) and the Winter pick
// (where you ended up). The middle stages change the path, not the ending.
const START_LINE = {
  shared:  "You started with Dr. Okafor's plan, and the whole camp owned the land and tools together.",
  market:  "You started by letting families claim land and trade freely.",
  planned: "You started with Ana's master plan and a Quota Board in the middle of camp.",
};
const KEPT = "You kept the same idea from the first day to the last.";
const CHANGED = "You changed course along the way, which is what many real countries have done.";
const END_BODY = {
  shared: "Now the community owns the big things and shares what they produce. Nobody goes hungry. When another storm hit in the spring, everyone pitched in, and every roof was fixed in a week. People feel safe, and everyone gets a vote on big decisions. But meetings take a long time, and the island makes fewer new things than it could. Some people still wonder why they should work harder than their neighbors, and a few talk about moving to Coral Bay, where they could keep more of what they earn.",
  market: "Now families own their land and businesses, and a small tax pays for a storm fund. New shops keep opening, and people try new ideas because they can keep the profit. A boatbuilder figured out how to make faster canoes, and now Pelican Cay trades with three islands instead of one. The island is richer than it has ever been. But a few families have much more than the rest, and the families with the least have a hard time catching up, even with the storm fund.",
  planned: "Now the Council sets goals for what the island makes and who makes it. Big jobs get done fast: a new seawall went up in one month, and everyone has a job. But the plan cannot guess what every person needs, so some goods pile up while others run out. People cannot start their own businesses or pick their own jobs, and some are afraid to tell the Council when the plan is not working.",
};
export const CLOSING = "No real country runs on one pure system. Most have a [[mixed economy]], where the government handles some things and private businesses handle others. Pelican Cay is one more experiment.";

const END_TITLES = {
  shared_shared:   "The Island That Shared Everything",
  shared_market:   "From Shared Pot to Open Market",
  shared_planned:  "From Shared Pot to Master Plan",
  market_shared:   "From Open Market to Shared Pot",
  market_market:   "The Island of Open Markets",
  market_planned:  "From Open Market to Master Plan",
  planned_shared:  "From Master Plan to Shared Pot",
  planned_market:  "From Master Plan to Open Market",
  planned_planned: "The Island of the Master Plan",
};
const STARTED_AS = { shared: "a shared plan", market: "an open market", planned: "a master plan" };
const RUNS_AS = { shared: "mostly shared", market: "mostly as a market", planned: "by a master plan" };

export const ENDINGS = Object.fromEntries(Object.entries(END_TITLES).map(([id, title]) => {
  const [start, end] = id.split("_");
  return [id, {
    id, start, end, title,
    art: { src: `art/05_end_${start}_${end}.webp`, alt: `Pelican Cay one year later. It started with ${STARTED_AS[start]} and now runs ${RUNS_AS[end]}.` },
    body: [`${START_LINE[start]} ${start === end ? KEPT : CHANGED} ${END_BODY[end]}`, CLOSING],
  }];
}));
export const ENDING_ORDER = Object.keys(END_TITLES);

// ---------------------------------------------------------------------------
// Glossary. Keys are lower case; [[term]] in any story string must name one.
export const GLOSSARY = {
  "scarcity": "There isn't enough of something for everyone to have all they want.",
  "factors of production": "The four things needed to make anything: land, labor, capital, and entrepreneurs.",
  "land": "Natural resources, like soil, water, fish, and trees.",
  "labor": "The work people do.",
  "capital": "Tools, machines, and buildings that people make and use to make other things.",
  "entrepreneur": "A person who takes a risk to start something new, hoping to earn a profit.",
  "profit": "The money left over after you pay your costs.",
  "incentive": "A reason to do something, like a reward for working harder.",
  "free rider": "Someone who gets the benefits of a group's work without doing their share.",
  "quota": "A set amount someone is required to make or do.",
  "market": "Any place or system where people buy, sell, and trade.",
  "price": "What you have to give to get something.",
  "supply": "How much of something is available to sell.",
  "demand": "How much of something people want to buy.",
  "competition": "Sellers trying to win customers, often with better prices or better products.",
  "monopoly": "When one seller controls all of something, so buyers have no other choice.",
  "wages": "Money paid to a worker for their labor.",
  "tax": "Money people pay to the government (or the Council) for things everyone uses.",
  "safety net": "Help that keeps people from falling into poverty when things go wrong.",
  "import": "Something a place buys from somewhere else.",
  "export": "Something a place sells to somewhere else.",
  "mercantilism": "The idea that a country gets rich by selling more than it buys, and by making its colonies trade only with it.",
  "black market": "Secret, illegal buying and selling that breaks the official rules.",
  "cooperative": "A business owned and run by its workers or members. Also called a co-op.",
  "capitalism": "A system where people and businesses own land, tools, and companies, and trade to earn a profit.",
  "socialism": "A system where the community or government owns the big things, like land and factories, and shares what they produce more equally.",
  "communism": "The idea that everything should be owned in common, with no rich or poor. In practice, communist countries ran command economies controlled by one party.",
  "command economy": "An economy where a central authority decides what gets made, how, and who gets it.",
  "mixed economy": "An economy that mixes markets and private businesses with some government control. Almost every real country has one.",
};

// Terms the glossary list shows that never appear inline still belong in it;
// the "Words" panel lists every entry alphabetically.
