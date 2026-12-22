// The Glutmas Audit: the twelve locations. Canon text.
// Lines starting "@name " are spoken; everything else is narration.
// choice options: [button text, solvency change, merriment change, result lines]
export const LOCATIONS = [
{
  id: "pub", n: 1, name: "The Invisible Hand", keeper: "mags", orn: 1, goose: "Under the corner table, in the attitude of a customer who has been here since before the war.",
  finding: "The pub runs on credit. The credit runs on Mags.",
  rebuttal: "@mags It's called community spirit. It's 40 percent alcohol.",
  missed: "You never drank at the Invisible Hand. Mags had a stool picked out.",
  before: {
    intro: ["The pub is warm, low, and smells of hops, woodsmoke, and other people's opinions.", "@mags You'll be the auditor. I had you down as taller.", "@mags House rule. After ten o'clock, the Invisible Hand must be visible. We had an incident."],
    objects: [
      ["taps", "Beer taps", ["Three taps: Bitter, Mild, and Resentful.", "The price of each is set by how the room is feeling. Nobody decides it. Mags just knows, and changes the sign."]],
      ["dartboard", "Dartboard", ["One dart, nowhere near the middle. A card beside it lists last year's economic forecasts, ranked by accuracy.", "The dartboard came second."]],
      ["slate", "The slate", ["The slate is for customers who can't pay today. It's blank.", "@mags First of the month. Give it an hour."]],
      ["snug", "Curtained snug", ["Two pairs of boots are visible under the curtain. They're pointing at each other.", "@mags That's a private negotiation.", "One of the boots curls its toes.", "@mags It's going well."]],
      ["gloves", "Box of lost gloves", ["Every glove here is a single. Their partners are presumably somewhere, moving on.", "At the bottom is a tankard with a gloved hand for a handle. It's holding on tighter than you are."], "orn"],
    ],
    asks: [
      ["Who actually runs this town?", ["@mags Nobody. Everyone follows their own interest and it all works out, as if guided by some unseen force.", "She slides a coaster under a wobbling table without looking, refills a glass, and trips a man who was about to propose to the wrong sister.", "@mags Couldn't tell you what it is."]],
      ["How does Nether Wobbling afford Glutmas?", ["@mags We don't, love. We just have it.", "@mags Every year someone says we can't go on like this. And every year we go on, exactly like this."]],
      ["What do people think is wrong?", ["@mags The bank says it's the workers. The workers say it's the bank. The council says there wasn't a meeting. Lady Wick says it's the sun.", "@mags They'll all be in here tomorrow night, being right at each other. Get a seat near the door."]],
    ],
    choice: ["Mags pours you something amber. It's on the house, she says, in the tone of someone who knows whose house it is.", [
      ["Drink it", 0, 1, ["It tastes like a bonfire apologizing. By the second sip, three people have told you their mortgages."]],
      ["Pay for it", 1, 0, ["You put down a button. The room goes silent. Somebody's grandmother faints.", "@mags Put that away. You'll start a panic."]],
    ]],
  },
  after: {
    intro: ["Every table is full and nobody is laughing. The slate has been extended. Twice.", "@mags They're drinking against next year. A few are into the year after. Old Pell is drinking as his own grandson."],
    objects: [
      ["taps", "Beer taps", ["Only Resentful is still flowing."]],
      ["dartboard", "Dartboard", ["The dartboard has been promoted to first place."]],
      ["slate", "The slates", ["Hundreds of tally marks, in groups of five. The last group is short by one.", "@mags Everyone here owes me, and I owe the brewery, and the brewery drinks here. If one person pays up, the whole thing falls over."]],
      ["snug", "Curtained snug", ["The curtain is drawn. From behind it, a familiar gray voice says that nobody is in here.", "@dray This is not the Under-Secretary."]],
      ["gloves", "Box of lost gloves", ["Someone has started pairing up the lost gloves regardless of match. It's oddly moving.", "At the bottom is a tankard with a gloved hand for a handle."], "orn"],
    ],
    asks: [
      ["Will they ever pay you back?", ["@mags In money? No.", "@mags But when my roof went, there were thirty of them up there by breakfast. I don't know what column you'd put that in."]],
      ["What happens if you call in the slate?", ["@mags I'd be the richest woman in town, on paper, for about an hour. Then I'd be a woman alone in a pub."]],
    ],
    choice: ["Mags hands you the chalk. One wipe of a sleeve and the slate is gone.", [
      ["Wipe it clean", -1, 2, ["There's a silence, then a cheer, then an immediate and enormous round of drinks. On credit."]],
      ["Leave it", 1, -1, ["You put the chalk down. Everyone nods soberly, for once.", "@mags Probably wise. Nobody ever thanked a man for wise."]],
    ]],
  },
},
{
  id: "exchange", n: 2, name: "The Pudding Exchange", keeper: "vane", orn: 2, goose: "On the balcony rail among the brokers. She's up eleven percent on the day.",
  finding: "No pudding traded on the Exchange has been tasted since 1911.",
  rebuttal: "@vane Tasting it would be insider information.",
  missed: "You never saw the Pudding Exchange. It will be delighted to hear that demand is unproven.",
  before: {
    intro: ["Under a great dome, men in top hats shout numbers at desserts.", "@vane Welcome! Mind the pudding. That one's worth more than your ministry.", "@vane I can't tell you if it's a good pudding. I can tell you it's up nine percent."],
    objects: [
      ["bell", "Trading bell", ["It's rung at the open, at the close, and whenever Vane-Sloop feels unobserved."]],
      ["ticker", "Ticker machine", ["A ribbon of paper reports the price of pudding, updated each second. It's followed by the price of the ribbon."]],
      ["pudding", "The Great Pudding", ["The Great Pudding of 1911, under glass. It has never been cut. It has been insured, remortgaged, and once legally adopted.", "@vane Please don't breathe on it. It knocks a point off."]],
      ["ladder", "Rolling ladder", ["The ladder runs along shelves of lesser puddings, graded AAA, AA, and Trifle.", "Tucked behind a AAA is a small pudding ornament wearing a monocle. It looks as if it knows something."], "orn"],
      ["hats", "Hat stand", ["Top hats, all identical. The brokers identify theirs by the smell of fear."]],
    ],
    asks: [
      ["What makes a pudding valuable?", ["@vane The fact that somebody will pay more for it tomorrow.", "And why will they?", "@vane Because of the day after. Do keep up."]],
      ["When was one last eaten?", ["A broker drops his pencil. Someone shields a pudding's ears.", "@vane We don't use that word in here."]],
      ["What happens if people stop buying?", ["@vane Then it's a buying opportunity!", "And if nobody takes the opportunity?", "@vane Then I'll be in the Alps."]],
    ],
    choice: ["Vane-Sloop presses a small pudding into your hands. A gift. By the time you've said thank you, it's doubled.", [
      ["Hold on to it", -1, 1, ["You find yourself checking the ticker. You begin having thoughts about a boat.", "@vane There it is. There's the face."]],
      ["Give it back", 1, 0, ["You hand it back. The price dips. A man upstairs screams.", "@vane He's fine. He was short."]],
    ]],
  },
  after: {
    intro: ["Paper snows from the balcony. Puddings are stacked on the floor like sandbags.", "@vane It's a healthy correction! It's very healthy! Look how healthy everyone's being!"],
    objects: [
      ["bell", "Trading bell", ["The bell has been wrapped in a scarf so it can't make things worse."]],
      ["ticker", "Ticker machine", ["The ribbon now reads mostly as an apology."]],
      ["pudding", "The Great Pudding", ["The one thing nobody is trying to sell. Everyone is very careful not to say why."]],
      ["ladder", "Rolling ladder", ["A broker is at the top and won't come down until he's back to what he paid.", "He lowers you an ornament on a string, a pudding in a monocle. He'd like you to have it. He'd like you to give him anything for it."], "orn"],
      ["hats", "Hat stand", ["It fell first. In hindsight, it was a leading indicator."]],
    ],
    asks: [
      ["Did anyone see this coming?", ["@vane Everybody. They'll tell you so tomorrow.", "@vane Today I can't find a single one."]],
      ["Where did all the money go?", ["Vane-Sloop's smile slips. For a moment he looks like a man who'd really like to know.", "@vane I don't believe it was ever here."]],
    ],
    choice: ["A broker offers you his last pudding for one button. He bought it for four hundred.", [
      ["Buy it", 1, 1, ["Word gets out that the Ministry is buying. The market rallies for eleven beautiful minutes."]],
      ["Suggest he eat it", -1, 2, ["He stares at the pudding. He stares at you. He sits down, takes out a spoon, and begins to cry in a way that turns, slowly, into chewing."]],
    ]],
  },
},
{
  id: "candleworks", n: 3, name: "Wick & Daughters", keeper: "wick", orn: 3, goose: "Behind the hanging candles, thinking about chaos.",
  finding: "Wick & Daughters spends more on petitions than on wax.",
  rebuttal: "@wick Wax is a cost, darling. Petitions are an investment.",
  missed: "You never called on Lady Wick. She noticed. She has noted it.",
  before: {
    intro: ["It's noon. In here it's midnight, by policy.", "@wick An auditor! How thrilling. Do come out of the light. There isn't any, but one likes to say it.", "@wick I adore competition. I've bought several."],
    objects: [
      ["vat", "Dipping vat", ["Hot wax, gently steaming. The recipe is a trade secret. It's wax."]],
      ["window", "Curtained window", ["You lift the curtain an inch. A blade of sunlight falls across the floor. Somewhere, a lawyer stirs.", "@wick Do you see? It simply comes in. It pays no wages. It pays no rent. It undercuts us daily from six in the morning."]],
      ["petition", "The petition", ["Forty feet of parchment, asking the council to prohibit windows, skylights, chinks, and the wearing of pale colors.", "It's signed by everyone in the candle trade: Lady Wick, eleven times, in different moods."]],
      ["candle", "Ceremonial candle", ["Lit when the company was founded. It's the only product here not designed to run out by Thursday.", "Hanging behind it is a candle ornament with its own tiny curtains, drawn."], "orn"],
      ["snuffers", "Rack of snuffers", ["Arranged by size: Taper, Pillar, Chandelier, Rival."]],
    ],
    asks: [
      ["Why ban windows?", ["@wick Jobs. Ban the window and one must buy candles. The candlemaker buys boots. The bootmaker buys soup. Everybody prospers!", "And the person who used to have a window?", "@wick Buys candles."]],
      ["Are there any other candle companies?", ["@wick There was a man in Upper Wobbling. Lovely man. We had him to dinner.", "She glances at a candle on the mantel. You decide she means it sentimentally."]],
      ["What do your daughters think?", ["@wick Beeswax and Paraffin are devoted. Tallow is going through a phase.", "In the back, a young woman with soot on her nose slides something brass under a cloth."]],
    ],
    choice: ["Lady Wick offers you a pen. The petition has one space left, marked: A Disinterested Party.", [
      ["Sign it", -1, 1, ["@wick Marvelous. You'll be on the calendar.", "You're not told what kind of calendar."]],
      ["Open the curtain", 1, 1, ["Sunlight floods in. It's beautiful. An apprentice sees her own hands for the first time in a year.", "@wick How brave. Do close it on your way out of town."]],
    ]],
  },
  after: {
    intro: ["The window is gone. In its place: brick, still wet.", "@wick Isn't it heaven? Trade is up threefold. So are trips to the doctor, but he buys candles too."],
    objects: [
      ["vat", "Dipping vat", ["The wax is thinner. The price isn't."]],
      ["window", "Bricked-up window", ["Someone has drawn a small sun on the brick in chalk. Someone else has fined them."]],
      ["petition", "The table", ["Stacks and stacks of buttons, sorted by which window they came from."]],
      ["candle", "Ceremonial candle", ["Still burning. It's smaller than you remember.", "Behind it hangs a candle ornament with its own tiny curtains."], "orn"],
      ["snuffers", "Rack of snuffers", ["The one marked Rival is missing. So is Tallow."]],
    ],
    asks: [
      ["Is anyone actually better off?", ["@wick I am.", "Anyone else?", "@wick Darling, I'm an example."]],
      ["What if someone invents a better light?", ["@wick Then I shall welcome it warmly, and we'll have it to dinner."]],
    ],
    choice: ["On your way out, Tallow catches your sleeve. She's holding a lantern. It's twice as bright as any candle and it runs on kitchen fat.", [
      ["Tell her to sell it", 1, 1, ["@tallow That's what I thought. I just wanted to hear it from somebody boring."]],
      ["Tell her to hide it", 0, -1, ["@tallow Everybody tells me that. It's how I know it works."]],
    ]],
  },
},
{
  id: "mistletoe", n: 4, name: "The Mistletoe Brokerage", keeper: "philtre", orn: 4, goose: "Asleep under the sofa. She has seen things on that sofa.",
  finding: "The Brokerage has sold 900 kisses. The town contains 212 mouths.",
  rebuttal: "@philtre That's not fraud. That's leverage. And some people are very generous.",
  missed: "You never visited the Mistletoe Brokerage. Philtre had been holding a position open for you.",
  before: {
    intro: ["Red walls, soft lamps, and a sofa with a waiting list.", "@philtre I used to be a matchmaker. Then I realized people will pay far more to nearly be kissed.", "@philtre Sit anywhere. Not there. That's a futures sofa."],
    objects: [
      ["rack", "Mistletoe rack", ["Each sprig is on its own padded hanger, like a dinner jacket. The tags read: Peck, Linger, Cousin, and Ask First."]],
      ["pigeonholes", "Pigeonholes", ["Every slot holds a contract. You pull one at random: the right, but not the obligation, to be kissed by a baker before the sixth of January.", "It's been traded fourteen times. The baker hasn't been told."]],
      ["scales", "Brass scales", ["Mistletoe on one side, a small brass heart on the other. The heart is heavier. Philtre has a thumb he uses for that.", "Hanging from the beam is a sprig of mistletoe wrapped in ticker tape."], "orn"],
      ["sofa", "Velvet sofa", ["Very soft. You sink further than you planned to, which is also how the contracts work."]],
      ["phone", "Telephone", ["It rings. A breathless voice asks to double its position.", "You say you'll pass that along."]],
    ],
    asks: [
      ["What exactly do you sell?", ["@philtre Possibility. You can buy a kiss. You can short a kiss, if you think it'll disappoint. You can insure against one, if there's a cousin."]],
      ["Who's on the other side of all these deals?", ["@philtre Someone who believes the opposite. That's the beauty of it. For every person longing to be kissed, there's another betting they won't be.", "And if everyone wants to collect at once?", "He looks at the sofa. It seats four.", "@philtre That has never come up."]],
      ["Do you miss matchmaking?", ["For the first time, he stops smoldering.", "@philtre I put together sixty-one couples. Fifty-eight are still speaking. There was never a button in it.", "He straightens a sprig that didn't need it."]],
    ],
    choice: ["Philtre slides a contract across the desk. One kiss, deliverable at the end of the week, from a party to be named later. No money down.", [
      ["Sign", -1, 2, ["Your pulse is up. So is your exposure.", "@philtre Congratulations. You're the counterparty."]],
      ["Read the small print", 1, 0, ["The small print says that if nobody can be found, you must kiss Philtre's lawyer.", "@philtre Nobody's ever read that. He'll be so disappointed."]],
    ]],
  },
  after: {
    intro: ["All five phones are ringing. The sofa is full. Nobody on it is making eye contact.", "@philtre Everybody wants delivery. Today. In person. With witnesses.", "At the end of the sofa sits a gray man in a gray hat.", "@dray You have not seen me. I'm here in a private capacity, for a friend, who isn't here."],
    objects: [
      ["rack", "Mistletoe rack", ["It's worth less than ordinary parsley now, and you can't even put it on fish."]],
      ["pigeonholes", "Pigeonholes", ["You follow one contract from slot to slot to slot. It ends where it started. Nine people have been paying each other for the same kiss."]],
      ["scales", "Brass scales", ["The heart side hits the desk with a clunk.", "Still hanging from the beam: mistletoe wrapped in ticker tape."], "orn"],
      ["sofa", "The sofa", ["Five people in heavy coats sit shoulder to shoulder, each owed a kiss by the person beside them.", "It would take four seconds to settle. They've been here since breakfast."]],
      ["phone", "Telephones", ["You pick one up. It's another of the phones in this room."]],
    ],
    asks: [
      ["Can you cover your positions?", ["@philtre I physically cannot. I've done the arithmetic. I'd need a week and a great deal of lip balm."]],
      ["What would settle this?", ["@philtre Honestly? If they all just turned to the left."]],
    ],
    choice: ["The whole sofa looks up at you. Someone has to say something.", [
      ["Everyone turn left", 1, 2, ["There's a pause, a shuffle, and a brief sound like a boot leaving mud.", "It's over. Every contract in the building is void. Two of them stay on the sofa.", "@philtre Sixty-two."]],
      ["Declare a holiday", 0, -1, ["All kisses are suspended until further notice. A cold and orderly despair settles over the upholstery."]],
    ]],
  },
},
{
  id: "sleighs", n: 5, name: "Honest Odd's Pre-Loved Sleighs", keeper: "odd", orn: 5, goose: "In the driver's seat of a back-row sleigh. She's asked about the mileage.",
  finding: "Buyers can't tell a good sleigh from a bad one, so nobody bothers to sell a good one.",
  rebuttal: "@odd I'd call them all good sleighs. That's rather the point, isn't it?",
  missed: "You never met Honest Odd. He says you seemed lovely.",
  before: {
    intro: ["Bulbs, bunting, and a man with his arms already open.", "@odd Friend! You look like someone who needs a sleigh and has very few follow-up questions.", "@odd I would never lie to you about a sleigh. I would simply become quiet."],
    objects: [
      ["red", "The red sleigh", ["One careful owner, says the sign that ought to be here.", "There were four, Odd admits, and a cliff. But the cliff was very careful."]],
      ["tarp", "Sleigh under a tarp", ["@odd Oh, not that one.", "What's wrong with it?", "He becomes quiet."]],
      ["paint", "Bucket of paint", ["Still wet. The color is called Structural."]],
      ["runners", "Box of runners", ["Spare runners. All left-hand.", "Half-buried among them is a sleigh ornament shaped like a lemon. It's the only honest thing on the lot."], "orn"],
      ["shed", "Office shed", ["Through the window: a desk, a kettle, and a framed certificate for Honesty, Participation."]],
    ],
    asks: [
      ["Which of these is a good one?", ["@odd They're all good ones.", "Which is the best?", "@odd The one you're looking at.", "You look at a different one. He nods warmly."]],
      ["Don't you sell any that actually work?", ["He checks over both shoulders.", "@odd I had one. Beautiful. Sound as a bell. I told everybody so. But that's just what I'd say, isn't it? Nobody would pay a button over the going rate.", "@odd So the fellow took it home again. They always do, the ones with good sleighs."]],
      ["Would you offer a guarantee?", ["Odd's smile stays exactly where it is, but he himself appears to leave.", "@odd I'll have to ask my brother.", "There is no brother."]],
    ],
    choice: ["Odd offers you a test ride in the red sleigh. It's making a ticking sound. It has no parts that tick.", [
      ["Take the ride", 0, 1, ["It goes forty feet. It's the best forty feet of your life. You walk back carrying the steering."]],
      ["Ask to see underneath", 1, 0, ["You look underneath. There's a second, smaller sleigh holding it up.", "@odd I'd have mentioned that."]],
    ]],
  },
  after: {
    intro: ["The red sleigh has stopped pretending. The good ones are gone. Shoppers move among the wrecks with magnifying glasses.", "@odd Business has never been so thorough."],
    objects: [
      ["red", "The red sleigh", ["Without the paint there wasn't really anything there."]],
      ["tarp", "Sleigh under a tarp", ["You finally lift the tarp. It's perfect. Gleaming. Not a scratch.", "@odd I tried to tell people. They said I seemed to be hiding something."]],
      ["paint", "Bucket of paint", ["Tipped over. It's holding up a corner of the lot."]],
      ["runners", "Box of runners", ["A customer is buying the whole box. At least he can see what's wrong with it.", "He doesn't want the lemon-shaped sleigh ornament. You do."], "orn"],
      ["shed", "Office shed", ["A gray figure crouches behind the counter with a magnifying glass.", "@dray I'm not here. Is this one sound?"]],
    ],
    asks: [
      ["Why don't they believe you?", ["@odd I've been wondering that. I think it's all the lying."]],
      ["What would fix this?", ["@odd If I said: bring it back within a year and I'll mend it free. Then they'd know I meant it, because I'd be ruined otherwise.", "He goes pale.", "@odd What a horrible, horrible idea. I think it would work."]],
    ],
    choice: ["Odd is holding a blank card and a pen. He's sweating. He has never written down a promise before.", [
      ["Help him write a guarantee", 2, 1, ["It takes an hour. He has to lie down twice. By sunset, there's a line at the gate.", "@odd I feel sick. Is this what you people feel all the time?"]],
      ["Buy the good one quietly", -1, 1, ["You get a perfect sleigh for the price of a bad one. You tell nobody. You are now part of the problem, and very comfortable."]],
    ]],
  },
},
{
  id: "bank", n: 6, name: "The Button Bank", keeper: "hasp", orn: 6, goose: "Behind the potted fern. She doesn't trust banks either.",
  finding: "The coat factory has introduced more buttons this year than the last forty years combined.",
  rebuttal: "@hasp I have written them a very firm letter. They replied on fourteen buttons.",
  missed: "You never went into the Bank. This was good for confidence.",
  before: {
    intro: ["Stone walls, round windows, and a silence with interest accruing on it.", "@hasp You may look around. Kindly don't look around quickly. People notice.", "@hasp Confidence is everything. Please stop looking at the vault."],
    objects: [
      ["vault", "Vault door", ["Four tons of steel. It has nine locks, and a tenth that's just for show.", "You ask what's inside.", "@hasp Confidence."]],
      ["teller", "Teller window", ["A sign should say Next Window Please. There isn't a next window. It's a sort of philosophy."]],
      ["scales", "Button scales", ["On the left, a week's wages from last year. On the right, a week's wages from this year. The right side is four times heavier.", "A loaf of bread, you recall, is also four times dearer. So everyone has much more, and exactly the same."]],
      ["first", "The First Button", ["A single brass button under glass, stamped with a star. The oldest button in Nether Wobbling. All others are descended from it, financially.", "It's round. It's bright. You have the odd feeling that you've met.", "Next to it, for sale, is a souvenir button on a velvet cushion."], "orn"],
      ["fern", "Potted fern", ["The fern is the only thing in here that has grown at a sustainable rate."]],
    ],
    asks: [
      ["Why buttons?", ["@hasp They're small, they're durable, and everyone agrees they matter. That last part is all of it, really.", "@hasp Don't write that down."]],
      ["What's wrong with the coat factory?", ["@hasp It makes coats. Each coat has nine buttons. Nobody in this town now owns a coat that closes.", "@hasp They cut them off and spend them. The whole town is richer than ever, and catching cold."]],
      ["The books are out by one button.", ["Her keys stop jingling.", "@hasp They have always been out by one button. My predecessor looked for it for thirty years. It took his eyesight, then his marriage.", "@hasp I count them again every night. It doesn't help. I find it soothing."]],
    ],
    choice: ["A customer asks you, quite casually, whether his savings are safe. The entire bank stops breathing.", [
      ["Yes, perfectly safe", 1, 0, ["The bank breathes out. By saying it, you may have made it true.", "@hasp Nicely done. That's the whole job."]],
      ["Define safe", -2, 0, ["Four people leave at a brisk walk. Six more leave because four people left.", "@hasp I'd like you to know I'm screaming."]],
    ]],
  },
  after: {
    intro: ["The queue goes out the door and around the fountain. Everyone in it is pretending to be in it for fun.", "@hasp There is no run on the bank. There's a very long, very fast walk."],
    objects: [
      ["vault", "Vault door", ["Dame Prudence is standing in front of it. She's been standing in front of it since Tuesday."]],
      ["teller", "Teller window", ["Closed for a brief, optimistic lunch."]],
      ["scales", "The queue", ["A man near the front is weighing his savings to see if they've gained any weight. He could simply count them, but he's frightened."]],
      ["first", "The First Button", ["Still under glass. People touch the dome for luck as they pass.", "The souvenir button on its velvet cushion is down to half price. So is everything, if you think about it."], "orn"],
      ["fern", "Potted fern", ["Someone has tried to withdraw the fern."]],
    ],
    asks: [
      ["Have you got enough to pay everyone?", ["@hasp No bank has ever had enough to pay everyone. That's what makes it a bank. If I had it all in there I'd be a cupboard."]],
      ["What's in the vault, Dame Prudence?", ["@hasp When people believe it's full, nobody needs to look. When they don't, looking won't help.", "It's a very good answer. It's only later you notice it wasn't one."]],
    ],
    choice: ["The queue turns to look at you. You're holding the only briefcase in the room.", [
      ["Make a deposit", 2, 0, ["You put one button on the counter, loudly. A murmur runs down the queue. If the Ministry is putting money in...", "Half of them go home. It cost you one button. It saved four thousand."]],
      ["Join the queue", -2, 0, ["The moment you stand behind the last man, eleven people stand behind you."]],
    ]],
  },
},
{
  id: "toyworks", n: 7, name: "The Toyworks", keeper: "bettina", orn: 7, goose: "Riding the conveyor belt. She's passed inspection twice.",
  finding: "The Toyworks is the only employer in town. Wages have been described as 'take it.'",
  rebuttal: "@bettina There used to be a second half to that sentence.",
  missed: "You never saw the Toyworks. The people who make Glutmas would like it known that they noticed.",
  before: {
    intro: ["The belt never stops. Identical wooden horses go by with the glazed calm of commuters.", "@bettina Bettina Cogg. Amalgamated Union of Toymakers, Whittlers and Allied Fiddly Trades.", "@bettina We work eight hours, we rest eight hours, and what we do with the other eight has been referred to a sub-committee."],
    objects: [
      ["belt", "Conveyor belt", ["It was sped up last year by a consultant. He's still here. Nobody will slow it down enough for him to get off."]],
      ["clock", "Time clock", ["Workers punch in at the front. The management punches the clock when it sees the time.", "Wedged inside is a nutcracker ornament with a clock in its mouth. It has bitten off six o'clock."], "orn"],
      ["nutcracker", "Giant nutcracker", ["Half finished. It was meant to be a doorman for the owner's house. The jaw works. The workers insisted on that part."]],
      ["suggestions", "Suggestion box", ["It's padlocked. You shake it. It's completely full.", "@bettina There's no slot in the bottom, no. We suggested that."]],
      ["paint", "Paint bench", ["One woman paints left eyes. One man paints right eyes. They've worked side by side for twenty years and have never seen a face."]],
    ],
    asks: [
      ["What do you want?", ["@bettina To make toys and be able to buy one. It's not the barricades, love."]],
      ["Why not work somewhere else?", ["Bettina looks out of the window. She points at the Toyworks. She points at the rest of the valley, which is snow.", "@bettina There's the horses, or there's the geese."]],
      ["What are union dues spent on?", ["@bettina Solidarity.", "All of it?", "@bettina There's a cottage. For solidarity. By a lake."]],
    ],
    choice: ["The foreman asks if you'd time the workers with your watch. Bettina asks if you wouldn't.", [
      ["Time them", 1, -1, ["Everyone speeds up while you're watching and slows down when you're not. Your figures will be extremely precise, and about nothing."]],
      ["Put the watch away", 0, 1, ["Somebody hands you a brush. You paint one left eye. It's surprisingly hard. It looks at you like it knows your salary."]],
    ]],
  },
  after: {
    intro: ["The belt has stopped. The silence is enormous. So is the teapot.", "@bettina We're not working. We're not working to rule. We're working out the rule for not working.", "At the end of the bench sits a gray man in a borrowed apron, arms folded.", "@dray I'm a whittler. I've always been a whittler. Solidarity."],
    objects: [
      ["belt", "Conveyor belt", ["The consultant has finally got off. He's joined the union."]],
      ["clock", "Time clock", ["Stopped, in solidarity.", "The nutcracker with the clock in its mouth has been put on the picket rota. You're allowed to take it to tea."], "orn"],
      ["nutcracker", "Giant nutcracker", ["Someone has hung a placard on it. The placard is blank. The wording is still in committee."]],
      ["suggestions", "Suggestion box", ["The padlock is off. Inside are nine hundred slips of paper. They all say the same thing: open the box."]],
      ["paint", "Paint bench", ["The left-eye woman and the right-eye man are having lunch. They've each painted a whole horse. They're holding hands."]],
    ],
    asks: [
      ["Who's been hurt by the strike?", ["@bettina The owner's out a week's horses. We're out a week's dinners. That's why it's brave when we do it and only sad when he does."]],
      ["What about the apprentices outside?", ["She's quiet for a second.", "@bettina We'll get to them. There's an order to it.", "One of the apprentices waves through the glass. She pretends to be reading the minutes."]],
    ],
    choice: ["There's one empty chair at the tea table, and one crate of unfinished horses that children are waiting for.", [
      ["Sit down with them", 0, 2, ["They pour you a cup. It's the strongest tea you've ever had. It has bargaining power."]],
      ["Finish a horse", 1, -1, ["It's a nice horse. Forty people watch you make it. Nobody says a word. The word they don't say is quite short."]],
    ]],
  },
},
{
  id: "planning", n: 8, name: "The Office of Forward Planning", keeper: "plumb", orn: 8, goose: "Nesting in the top tray. She's been approved in principle.",
  finding: "The toy quota is measured in pounds. So is the toy.",
  rebuttal: "@plumb And it was exceeded! By a single toy! Where is my applause?",
  missed: "You never visited Forward Planning. It had been planned that you would. The Plan has been adjusted.",
  before: {
    intro: ["Charts cover the walls. All the lines go up. A few leave the paper and continue across the ceiling.", "@plumb Welcome to the Eleven-Year Plan! We're in Year Four. Or Year Six. The Plan for the calendar is late.", "@plumb Last year we fell short. So this year, we have revised last year."],
    objects: [
      ["charts", "Wall of charts", ["None of them has a label. You ask what this one measures.", "@plumb Progress.", "Of what?", "@plumb The line."]],
      ["model", "Model town", ["A perfect miniature of Nether Wobbling as it will be. The people are all the same height. They're facing the same way. They look extremely happy with the drainage."]],
      ["tubes", "Pneumatic tubes", ["Messages whoosh in and whoosh out. You catch one. It's a request for more tubes."]],
      ["trays", "Tower of trays", ["In, Out, Pending, Forgotten, and Load-Bearing."]],
      ["mitten", "Enormous mitten", ["The council asked for 300 pounds of mittens by December. Here it is.", "In its thumb you find a bronzed left mitten, awarded to the office for Efficiency."], "orn"],
    ],
    asks: [
      ["How do you know what people need?", ["@plumb We send them a form.", "And if they need something that isn't on the form?", "@plumb Then the form is wrong, and we send them a form about that."]],
      ["Does the Plan do anything well?", ["For once, Plumb puts down the charts.", "@plumb The roads. Nobody would pay to plow the road past somebody else's house. Everybody waited for everybody. People died, you know. In '09.", "@plumb So I bought a plow. It wasn't in anyone's interest. It was only in everyone's."]],
      ["What's Year Eleven?", ["His eyes go soft and far away.", "@plumb Right mittens."]],
    ],
    choice: ["Plumb hands you a form asking how satisfied you are with the form.", [
      ["Very satisfied", 0, 1, ["The line on the wall goes up. Plumb wipes his eyes."]],
      ["Leave it blank", 1, -1, ["Plumb's hands shake. There's no box for blank. Three clerks are called in. One of them resigns, and goes on to be very happy as a potter."]],
    ]],
  },
  after: {
    intro: ["All the charts have been turned upside down. The effect is stunning.", "@plumb An unprecedented turnaround! We simply looked at it from a new perspective!"],
    objects: [
      ["charts", "Wall of charts", ["Unhappiness, which was falling, is now soaring. Nobody has mentioned it, because it's going up."]],
      ["model", "Model town", ["Tiny flags of victory everywhere. One tiny citizen has been turned to face the wall."]],
      ["tubes", "Pneumatic tubes", ["Bursting with paper. A muffled gray voice comes from tube six.", "@dray I'm conducting a surprise inspection. I appear to be the one who is surprised."]],
      ["trays", "Tower of trays", ["Load-Bearing has been moved to Pending. The whole tower is leaning."]],
      ["mitten", "Enormous mitten", ["A family of five has moved in. They say it's warm, but they'd like another one for the furniture.", "They've no use for the bronzed one."], "orn"],
    ],
    asks: [
      ["What are the calipers for?", ["@plumb Smiles. We'd been going by how people said they felt, but they would keep saying it."]],
      ["Is any of this true?", ["@plumb It's accurate. Every number here was properly submitted, checked, and stamped.", "That isn't what you asked. He knows. He looks at the plow keys on his desk for some time."]],
    ],
    choice: ["Plumb asks you to initial the new figures. They're beautiful. They're the wrong way up.", [
      ["Turn one back over", 1, 0, ["You rotate a single chart. There's a gasp. Then, from the back, a clerk begins very quietly to clap."]],
      ["Initial them", -1, 1, ["You initial. The town is now 40 percent happier than is medically advised."]],
    ]],
  },
},
{
  id: "enough", n: 9, name: "The Commune at Enough", keeper: "fennel", orn: 9, goose: "In the greenhouse, among the cabbages, contributing nothing. She blends right in.",
  finding: "At Enough, everything is everybody's, including the dishes, which are therefore nobody's.",
  rebuttal: "@fennel I hear that. I want to honor it. I'm not going to do the dishes.",
  missed: "You never climbed the hill to Enough. They held a circle about it.",
  before: {
    intro: ["A round hut, a warm fog of soup, and eleven people being very aware of each other.", "@fennel Welcome. We don't do money here. Or bosses. Or shoes past the rug.", "@fennel We don't believe in ownership. That's my mug."],
    objects: [
      ["wheel", "The chore wheel", ["Beautifully carved. Each slice is blank, so nobody feels assigned.", "A miniature of it hangs from the hub, also blank. It's an ornament. It could also be a cry for help."], "orn"],
      ["cauldron", "Soup cauldron", ["Everybody adds what they can and takes what they need. It's hot water with a bay leaf in it.", "@fennel It was a very needing sort of week."]],
      ["greenhouse", "Greenhouse", ["Rows of enormous, gorgeous cabbages. They're the work of one person, Wendeline, who gets up at five. Nobody has asked her about it. They've written a song about her."]],
      ["mugs", "Mug shelf", ["The mugs are communal. Each has a small scratch on the base, so its owner can tell."]],
      ["gourd", "The talking gourd", ["Only the person holding the gourd may speak. You pick it up.", "Everyone leans in. You have never felt so much attention. You put it down again."]],
    ],
    asks: [
      ["How do things get done here?", ["@fennel They arise.", "And if they don't arise?", "@fennel Then we sit with that. There's a cushion for it."]],
      ["Is it working?", ["@fennel Last Glutmas the town bought eleven tons of presents, and nine went to Returns. Up here we sang for two hours and nobody owed anybody anything.", "It's irritating how good a point that is."]],
      ["Where did the money come from to buy the hill?", ["@fennel My father's in puddings.", "They hold your gaze with tremendous calm.", "@fennel I've done a lot of work around that."]],
    ],
    choice: ["There's a sink. It's behind a tapestry. It's bad.", [
      ["Do the dishes", 1, 1, ["You do the dishes. Eleven people thank you for your energy. None of them picks up a towel."]],
      ["Say nothing about the sink", 0, -1, ["You say nothing. You have been accepted. You are one of them now."]],
    ]],
  },
  after: {
    intro: ["You can hear flies. It's December.", "@fennel We've named the dishes. We thought if we saw them as guests, we'd resent them less.", "@fennel That's Harold."],
    objects: [
      ["wheel", "The chore wheel", ["A spider has done more on this wheel than anybody.", "The little blank ornament still swings from the hub."], "orn"],
      ["cauldron", "Soup cauldron", ["It's just the bay leaf now."]],
      ["greenhouse", "Greenhouse", ["Wendeline has gone. She left a note with one word on it. It's a gardening term, technically."]],
      ["mugs", "Mug shelf", ["These are the communal ones. Nobody will wash them, because nobody uses them. Everybody's own mug is under their cushion."]],
      ["gourd", "The talking gourd", ["It's been held by the same man since Tuesday. He isn't saying anything. He says that's his point."]],
    ],
    asks: [
      ["Whose turn is it?", ["A shudder goes around the circle.", "@fennel We don't really use turn. It's got a lot of history."]],
      ["Would you do them, Fennel?", ["@fennel I did them first. In April. Then I did them in May. By June I noticed I was the only one, and I thought: if I'm the only one, I'm a fool.", "@fennel So I stopped. I think everybody has a June."]],
    ],
    choice: ["One clean spoon sits on a cushion in the center of the room. Everyone is looking at it. Nobody is looking at each other.", [
      ["Carve names on the wheel", 1, 1, ["You take out a penknife and write a name in each slice. It takes three minutes. Someone weeps. Someone else picks up a sponge, as though they'd been waiting years for permission."]],
      ["Take the spoon", 0, -1, ["You take the spoon. It's a small act. It ends a friendship of nine years."]],
    ]],
  },
},
{
  id: "returns", n: 10, name: "The Department of Returns", keeper: "quill", orn: 10, goose: "Wrapped as a parcel with her head sticking out. Addressed to nobody. Accepted by nobody.",
  finding: "Nine tons in every eleven of Glutmas presents come back.",
  rebuttal: "@quill Nine and a half. Somebody returned the scale.",
  missed: "You never reached the Department of Returns. Something with your name on it is still there.",
  before: {
    intro: ["Parcels come down the chute. Parcels go up the chute. Some of them are the same parcels.", "@quill Name, item, and which relative.", "@quill Oh. You're not returning anything. Nobody's ever just visited."],
    objects: [
      ["chute", "Parcel chute", ["A box slides down marked For Dearest Edna. A minute later it goes up again marked For Dearest Ruth. It's December. It'll do four more Ednas by New Year."]],
      ["wall", "Wall of parcels", ["Many have never been opened. The recipients just knew."]],
      ["scarf", "The Scarf", ["Orange and purple, eleven feet long. It's been given 31 times and returned 31 times.", "@quill I've got its whole file. I think it's the most traveled thing in the valley.", "She's made a small ornament of it, with all its stamps. She says you can have it. She says it won't mind."], "orn"],
      ["stamps", "Rack of stamps", ["Wrong Size. Wrong Color. Wrong Person. There's one at the end, worn completely smooth, that just says Oh."]],
      ["shelf", "Unclaimed shelf", ["A brass flamingo lamp, a fondue set, and a book called So You're Forty. Together they cost six hundred buttons. Nobody will take them for nothing."]],
    ],
    asks: [
      ["Why don't people just give money?", ["@quill They tried it one year. Everybody handed everybody else ten buttons. It balanced perfectly.", "@quill It was the worst Glutmas anyone can remember. A man gave his wife an exact amount."]],
      ["Is all of this just waste?", ["@quill Your ministry says so. There's a paper. A present costs ten and it's worth eight to the person who gets it, so two just vanish. Poof. Times everybody.", "@quill I've read it a lot. It's very well argued."]],
      ["Has anyone ever kept something surprising?", ["Ottoline opens a drawer. Inside is one very thin file.", "@quill A pot holder. A child made it. It's a terrible pot holder, you can see the pot through it.", "@quill I wrote to ask if they'd like to return it. The father wrote back and asked me never to contact him again."]],
    ],
    choice: ["The Scarf has come down the chute again. Thirty-two. Ottoline reaches for the stamp.", [
      ["Put it on", 0, 2, ["You wrap it round your neck. Three times. It's hideous. It's incredibly warm.", "@quill Nobody's ever... I haven't got a form for that."]],
      ["Stamp it", 1, 0, ["Thunk. Thirty-two. The Scarf goes back up into the dark. It seems to look back."]],
    ]],
  },
  after: {
    intro: ["You can't see the ceiling. You can't see Ottoline either, until a stamp waves over the wall of a small fort.", "@quill Panic returns. People are sending back things they liked."],
    objects: [
      ["chute", "Parcel chute", ["Jammed solid. Something inside is ticking. Something else is ticking back."]],
      ["wall", "Wall of parcels", ["The parcels have been here so long that a lower layer is forming into coal."]],
      ["scarf", "The Scarf", ["It flies above the fort as a flag. It's found its purpose. You've rarely been so jealous of a scarf.", "Ottoline tosses the ornament version down to you."], "orn"],
      ["stamps", "Rack of stamps", ["Just one stamp is getting any use now. It's Oh."]],
      ["shelf", "Unclaimed shelf", ["The flamingo lamp has been claimed. There's a gray glove print on the shelf, and a signed receipt in the name of A. Friend."]],
    ],
    asks: [
      ["Are you all right in there?", ["@quill I've got a kettle, a blanket, and So You're Forty. It's actually rather good. I'm thirty-eight, so it's all ahead of me."]],
      ["What would you want for Glutmas?", ["The stamp stops.", "@quill Do you know, I've been at this desk eleven years, and I've handled every present in this town twice.", "@quill Nobody's asked me that."]],
    ],
    choice: ["Ottoline is waiting. She's pretending not to.", [
      ["Give her something from your pockets", 0, 2, ["You have a pencil, a ministry-issue pencil, gray, slightly chewed. You hold it up over the wall of the fort.", "There's a long silence.", "@quill I'm not returning this."]],
      ["Help clear the chute", 2, 0, ["Two hours, one crowbar, and a cuckoo clock later, it's moving. It turns out both ticks were clocks, trying to find each other."]],
    ]],
  },
},
{
  id: "common", n: 11, name: "The Goose Common", keeper: "nib", orn: 11, goose: "On the roof of the hut, in a red scarf, looking down on everyone. It's nothing personal. It's altitude.",
  finding: "The Common fed the town for a century under one old man's rules, until the council declared it free.",
  rebuttal: "@nib Free, they said. Grass didn't hear about it.",
  missed: "You never walked out to the Goose Common. The geese are aware.",
  before: {
    intro: ["A field, a frozen pond, and a great deal of eye contact from geese.", "@nib Mind your feet. Mind your fingers. Don't mind Dividend, she likes it."],
    objects: [
      ["pond", "Frozen pond", ["The geese stand on it, puzzled, as they do each year. Institutional memory is not their strength."]],
      ["post", "Tally post", ["Notches, hundreds of them, going back a hundred years. Every family has its own mark, and its own number of geese, and nobody's ever gone over.", "@nib They could've. They'd just have had to do it in front of everybody."]],
      ["trough", "Feed trough", ["Frozen oats, and an ornament: a goose in a crown made of fence. Nib whittled it. He says it's a portrait."], "orn"],
      ["wall", "Stone wall", ["Knee-high. It wouldn't stop a goose, or a person. It's just there so you know when you've crossed it."]],
      ["hut", "Gooseherd's hut", ["On wheels, so he can follow the good grass. The front step is worn into a smile."]],
    ],
    asks: [
      ["Who owns the Common?", ["@nib Nobody.", "Then who looks after it?", "@nib Everybody. That's not the same as nobody. Folk from away always get those two muddled."]],
      ["What changed?", ["@nib Council sent a fellow with a chart. Says rules are a barrier. Says it's free to all now.", "@nib So Pell bought another goose. Well, if Pell's got one. Then they all did. I can't blame a man of them. That's the trouble with it."]],
      ["Would it work if someone just owned it?", ["@nib Might. Vane-Sloop's offered. He'd call it Goose Holdings and there'd be a gate.", "@nib Might work if council ran it, too, if council ever came out here. But it did work. It was working. Nobody ever asks a thing how it's working when it's working."]],
    ],
    choice: ["Nib offers you the chisel for the tally post. One notch, one goose. You're entitled, he says. Everyone is, now.", [
      ["Take a goose", -1, 1, ["You now own a goose. It's a feeling like no other. It's biting you."]],
      ["Leave the post alone", 1, 0, ["You hand the chisel back.", "@nib Hm.", "From the way the geese look at you, you gather that was a speech."]],
    ]],
  },
  after: {
    intro: ["It isn't a field of geese now. It's just geese. There are geese standing on geese.", "@nib Well. There it is."],
    objects: [
      ["pond", "Frozen pond", ["You take it on trust that there's a pond."]],
      ["post", "Tally post", ["They ran out of post. Somebody has begun notching the hut."]],
      ["trough", "Feed trough", ["Licked down to the grain of the wood.", "All that's left is the carved goose in its crown of fence. Even they wouldn't eat that. It'd be treason."], "orn"],
      ["wall", "Stone wall", ["A goose on every stone. They look like battlements with opinions."]],
      ["hut", "Gooseherd's hut", ["It has moved six feet since this morning. Nobody pushed it. It's being carried."]],
    ],
    asks: [
      ["Can it be fixed?", ["@nib Grass comes back. Grass is very forgiving.", "@nib It's getting forty people in a room to each give up one goose at the same time. That's your trouble. Nobody wants to be the one that went first."]],
      ["Whose fault is it?", ["@nib Every man did the sensible thing. I watched them. One sensible thing after another, right off the edge."]],
    ],
    choice: ["A crowd of owners is standing along the wall. Each one is waiting for somebody else to take a goose home.", [
      ["Call a meeting at the post", 2, 1, ["You get them all to stand round the post and say their number out loud. That's all. Just say it to each other's faces.", "By dusk, half the geese have gone home. So have the owners, rather quietly."]],
      ["Open the gate", 0, 1, ["Three hundred geese enter the town at a dead run. Nobody who saw it has ever been able to describe it without standing up."]],
    ]],
  },
},
{
  id: "baths", n: 12, name: "The Thermal Baths", keeper: "bain", orn: 12, goose: "In a wooden bucket, wearing a folded towel. She's in third class, and doesn't care who knows it.",
  finding: "First-, second- and third-class water come out of one pipe.",
  rebuttal: "@bain Of course they do. You weren't paying for the water, darling. You were paying for the look on their faces.",
  missed: "You never took the waters. You could use it. Madame Bain would never say so. She'd just charge you more.",
  before: {
    intro: ["Steam, tile, and the hush of people being pampered at different rates.", "@bain Welcome. You're tense. You're tense in the shoulders, the jaw, and the shoes.", "@bain Large towels are compulsory. This is a respectable establishment. We learned that the hard way."],
    objects: [
      ["gold", "The gold door", ["First class. Forty buttons. You get hot water, a robe, and the sound of a distant harp."]],
      ["plain", "The painted door", ["Second class. Ten buttons. You get hot water, a towel, and a view of the gold door."]],
      ["plank", "The plank door", ["Third class. One button. You get hot water, a splinter, and a bench that's been made uncomfortable on purpose.", "@bain Do you know how hard it is to find a carpenter who'll do that? They kept sanding it."]],
      ["pipe", "The one pipe", ["A single copper pipe goes along the wall and splits in three. You put your hand on it. You look at Madame Bain. She looks at you.", "@bain We don't discuss the pipe."]],
      ["towels", "Towel cabinet", ["Towels in three grades: Cloud, Cloth, and Lesson.", "At the back is a gilded one, ornament-sized. It dries nothing. It's the most expensive one they have."], "orn"],
    ],
    asks: [
      ["Why make third class unpleasant?", ["@bain Not to be cruel to the people in it. They don't mind; they came for a bath.", "@bain It's for the ones in second. They have to be able to see it."]],
      ["Is the water really healing?", ["@bain The forty-button guests report miraculous results. The one-button guests report being clean.", "@bain I once sold first class for a single button, for charity. Everyone said the water had gone off."]],
      ["Who can afford first class?", ["@bain Hardly anybody. That's what's so nice about it."]],
    ],
    choice: ["Madame Bain offers you a complimentary soak. She lets you choose the door. She's watching very closely.", [
      ["The gold door", -1, 1, ["It's wonderful. It's wet and it's hot and it's wonderful. Through the wall you can hear third class. They're singing."]],
      ["The plank door", 1, 2, ["Six people shuffle along the terrible bench to make room. Somebody passes you a sausage. You're in there for two hours. You learn all the words."]],
    ]],
  },
  after: {
    intro: ["There's a fourth door. It's covered in jewels. A queue of rich people in robes is waiting to get into it.", "@bain Platinum class. Four hundred buttons. It's a broom cupboard. I put it in on Tuesday, for a joke."],
    objects: [
      ["gold", "The gold door", ["Nobody goes in there now. It's for people who can only afford the second best."]],
      ["plain", "The painted door", ["Second class has started calling itself Heritage."]],
      ["plank", "The plank door", ["Still singing. They've got harmonies now."]],
      ["pipe", "The one pipe", ["It doesn't go to the broom cupboard. There's no water in there at all. Nobody has complained. One man said the dryness was extraordinary."]],
      ["towels", "Towel cabinet", ["There's a new grade, called Absence. You're handed nothing, on a tray.", "The gilded one is still at the back. It's now considered a bit much."], "orn"],
    ],
    asks: [
      ["What do they do in the cupboard?", ["@bain They stand there. In the dark. With a mop. One at a time.", "@bain Then they come out and tell the others it changed them. What else can they say? They paid four hundred buttons."]],
      ["Don't you feel guilty?", ["@bain The cupboard pays for third class. It has for years, one cupboard or another. If I charged everyone the same, half those singers couldn't come.", "She adjusts an earring.", "@bain I do enjoy it, though."]],
    ],
    choice: ["A nervous man in the queue asks if you've been in. He asks if it's worth it. The whole line turns around.", [
      ["It changed me", -1, 1, ["A sigh runs down the line. Two people faint. Madame Bain raises the price to five hundred, and mouths the words thank you."]],
      ["It's a cupboard", 1, 0, ["A terrible silence. Then a woman at the front laughs lightly.", "It is a cupboard, she tells the others. But not everyone would understand it.", "The queue gets longer."]],
    ]],
  },
},
];
