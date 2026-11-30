/* Story text and choices: prologue, Act 1 and Act 2. No DOM.
   Pages: { art: [art keys], kicker, title, body: [short paragraphs] }.
   Choice effects are ';'-separated tags:
     pack:<id>      opens that themed pack for the rest of the run
     card:<id>      puts that card in the deck (a pack card, or a sim.js card)
     hp:+N          more Summoner health for this act
     lose:<id|any>  takes one such card (or a random one) out of the deck
     flag:<name>    remembered for later story and battles (flag:redhook_powder, flag:defied, flag:silent, flag:spared_witch;
                    Act 2: flag:turncoat, flag:clan_silver, flag:marshal_guns)
   Pack cards carry `need`: how many times that culture's pack must be chosen before the card can appear.
   Wayfolk cards use `need` as the number of times she has chosen the Wayfolk. Names are working names. */
const STORY = {
  prologue: [
    { art: ['summoner'], kicker: 'Prologue', title: 'After the Split', body: [
      'The first age is over. The Concord fell on itself, and the head of the gods broke the land of Erde in his anger.',
      'The gods took their peoples and went. What was left of the world walked: whole towns on the roads, carrying what they could.' ] },
    { art: ['banner'], kicker: 'Prologue', title: 'The Ban', body: [
      'Where the rivers meet, Aldrath the First raised his city and spoke for all the gods. Magic in the hands of men had ruined the first age.',
      'From now on it belongs to the few each god claims. Everyone else must put it down. Those who will not, will hang.' ] },
    { art: ['summoner', 'mercy'], kicker: 'Prologue', title: 'The healer', body: [
      'You were a field healer in the refugee camps. Clean water, clean cloth, a steady voice. It was rarely enough.',
      'One night a boy died under your hands, and you would not let go. You called his name, again and again, long after it made sense.' ] },
    { art: ['summoner', 'mercy'], kicker: 'Prologue', title: 'Merrith answers', body: [
      'Someone answered. A woman with a candle knelt beside you: Merrith the Merciful, the thirteenth god, the kindest of them.',
      '"You call, and you do not stop calling," she said. "Then I claim you. Keep calling. People will come."' ] },
    { art: ['summoner', 'rally'], kicker: 'Prologue', title: 'The call', body: [
      'Your gift is not fire. It is a call. The tired and the frightened hear it and pick up a spear, and stand beside you.',
      'And sometimes, faint as breath on glass, the dead you loved answer too. Merrith lends them back to you, for a while.' ] },
    { art: ['adam', 'summoner'], kicker: 'Prologue', title: 'The soldier at the waystone', body: [
      'At a waystone on the old Concord road you find a soldier keeping the refugees moving. Grey beard, old scars, a soldier\'s patience.',
      'The Wayfolk call him Adam: the first man, the one who stands in front. He looks at your candle-mark and nods. "Hers too, then. Good."' ] },
  ],

  training: { place: 'The waystone camp', title: 'First drill', foes: ['dummy', 'sparring'],
    tests: 'Cards, picks and the camera, with nothing that can truly hurt you',
    before: [
      { art: ['adam', 'militia'], kicker: 'Training', title: 'First drill', body: [
        'Farmers, carters and a baker with a borrowed spear. Adam has set up straw targets and a few old soldiers willing to take a beating.',
        '"Call them," he says. "Choose who answers first, then watch. You win a fight before it starts."' ] } ],
    after: [
      { art: ['adam', 'summoner'], kicker: 'Training', title: 'They will do', body: [
        'The straw men are in pieces and the sparring soldiers are laughing, rubbing their bruises.',
        '"They will do," Adam says. "They came when you called. That is the hard part." Tomorrow the caravans leave for the city.' ] } ] },

  acts: [
    { id: 'ban', name: 'Act 1: The Ban', era: 'Early second age',
      intro: [
        { art: ['summoner', 'adam'], kicker: 'Act 1', title: 'The Ban', body: [
          'Aldrath rises where the Aldwater meets the Stillwater: scaffolds, cranes, new walls of pale stone. Everyone on the road is walking towards it.',
          'Where there are crowds of the desperate, there are wolves with two legs.' ] },
        { art: ['militia', 'archer'], kicker: 'Act 1', title: 'The roads', body: [
          'You walk with the caravans: refugees of every people, Wayfolk most of all. Your volunteers grow by a few at every camp.',
          'Claimed of other gods ride past, hunting outlaw magic for the Ban. They nod to you and ride on. A claimed of Merrith is within the law.' ] },
        { art: ['adam'], kicker: 'Act 1', title: 'Smoke ahead', body: [
          'On the third morning there is smoke on the Concord road, and a cart on its side.',
          'Adam loosens his sword. "Bandits. They wait where the road is narrow and the people are tired." He walks to the front. He always does.' ] } ],

      battles: [
        { id: 'road', place: 'The Concord road', boss: 'Sallow Jack', bossArt: 'bandit_chief', foes: ['bandit', 'raider_bow'],
          tests: 'Learning your picks',
          before: [
            { art: ['bandit_chief'], kicker: 'Battle 1', title: 'The narrow road', body: [
              'Sallow Jack takes a toll in coin, in food, in daughters. His men wait in the ditches with knives and hunting bows.',
              'The caravan is behind you. There is nowhere for it to go.' ] } ],
          after: [
            { art: ['adam', 'militia'], kicker: 'Victory', title: 'The road is open', body: [
              'Jack runs into the trees with what is left of his men. The carts roll on.',
              'An old Wayfolk woman presses bread into your volunteers\' hands, one by one, and calls each of them by name.' ] } ] },

        { id: 'ford', place: 'Tollford', boss: 'Captain Osric Vane', bossArt: 'deserter', foes: ['deserter', 'raider_bow'],
          tests: 'Reaching enemy supports',
          before: [
            { art: ['deserter'], kicker: 'Battle 2', title: 'The toll at Tollford', body: [
              'The old toll on the Aldwater ford is held by deserters from a war that ended with the world. Their captain still wears his rank.',
              'Shields hold the ford. Crossbows behind them shoot anyone who tries to cross without paying.' ] },
            { art: ['adam'], kicker: 'Battle 2', title: 'Adam knows the type', body: [
              '"Soldiers with no one left to give orders," Adam says. "I have been one." He does not say when.',
              '"Get past the shields. The bows are the ones killing people."' ] } ],
          after: [
            { art: ['adam', 'deserter'], kicker: 'Victory', title: 'The ford is free', body: [
              'Vane yields his sword to Adam, not to you. Adam hands it straight back to you.',
              'The deserters\' wounded lie by the millrace, and nobody knows what to do with them.' ] } ] },

        { id: 'keep', place: 'Redhook Keep', boss: 'Gorran Redhook', bossArt: 'brute_h', foes: ['bandit', 'raider_bow', 'brute_h'],
          tests: 'Protecting yourself',
          before: [
            { art: ['brute_h'], kicker: 'Battle 3', title: 'The keep over the Rede', body: [
              'A broken Concord keep watches the Rede where it meets the Aldwater. Gorran Redhook\'s raiders hook barges from its walls.',
              'They know the goat paths down the cliff. They will come round the side, for you.' ] } ],
          after: [
            { art: ['summoner', 'militia'], kicker: 'Victory', title: 'Chains on the floor', body: [
              'In the keep\'s cellars you find the barge crews, chained. Among the stolen goods: bundles of herbs, bone charms, a hedge-witch\'s things.',
              'A note pinned to them: "Sold to the Open Hand."' ] } ] },

        { id: 'barrows', place: 'The Kingsbarrows', boss: 'Father Callow, the witch-priest', bossArt: 'witch_priest', foes: ['cultist', 'bandit', 'brute_h'],
          tests: 'Everything together',
          before: [
            { art: ['witch_priest'], kicker: 'Battle 4', title: 'The Open Hand', body: [
              'The Open Hand say the gods are rationing the rain. Magic belongs to everyone, and they will take it back from the Concord dead.',
              'Their witch-priest, Father Callow, works his spells among the old governors\' tombs.' ] },
            { art: ['adam', 'summoner'], kicker: 'Battle 4', title: 'Something is wrong here', body: [
              'The air over the barrows is thick and tastes of pennies. Your volunteers whisper and won\'t say why.',
              'Adam spits. "Whatever he is doing, it should not be done. End it."' ] } ],
          after: [
            { art: ['summoner'], kicker: 'Victory', title: 'Grey haze', body: [
              'Father Callow falls among the tombs, and the spells he spent do not leave with him.',
              'A grey haze rises where he lies, thin as breath, and it does not blow away.' ] } ] },
      ],

      events: [
        { title: 'Hollin\'s waystone', art: ['summoner', 'militia'],
          text: 'At a waystone of Hollin the Wayfarer, a Wayfolk caravan is camped: drovers, pedlars, a hundred children. They ask you to walk with them to the city. Behind you, Jack\'s carts still hold powder and iron.',
          choices: [
            { label: 'Walk with the Wayfolk', gain: 'Opens the Wayfolk pack. Wayfolk Skirmishers join your deck. But the powder stays on the road: Redhook\'s raiders take it, and an extra enforcer fights for him.',
              pack: 'wayfolk', lean: null, effect: 'pack:wayfolk;card:wayfolk_skirmishers;flag:redhook_powder' },
            { label: 'Haul the powder to Aldrath\'s engineers', gain: 'Opens the Ferrin cards. A Gun Crew joins your deck. But the caravan walks on alone and is ambushed: one Spears card leaves your deck.',
              pack: 'ferrin', lean: null, effect: 'pack:ferrin;card:tech_gun_crew;lose:militia' } ] },

        { title: 'The wounded by the millrace', art: ['summoner', 'mercy'],
          text: 'An Ilvari girl, blue ink on her hands, kneels over the deserters\' wounded, and her hands glow faintly green. Hedge magic, outlawed. A Wayfolk drover tells you he knows the goat paths round Redhook Keep.',
          choices: [
            { label: 'Let her heal them, and keep watch for the claimed', gain: 'Opens the Ilvari cards. A Hedge Charm joins your deck. Outlaw magic spent beside you: \u221210 health for this act.',
              pack: 'ilvari', lean: null, effect: 'pack:ilvari;card:magic_hedge_charm;hp:-10' },
            { label: 'Stop her, and take the drover\'s road instead', gain: 'Opens the Wayfolk pack. Caravan Guards join your deck. The wounded die by the millrace, and one of your volunteers walks away: you lose a random card.',
              pack: 'wayfolk', lean: null, effect: 'pack:wayfolk;card:wayfolk_caravan;lose:any' } ] },

        { title: 'Hangman\'s Rise', art: ['summoner', 'adam'],
          text: 'Within sight of the new city, the gods\' own claimed have built the Ban\'s first gallows. An Ilvari hedge-witch, blue ink on her arms, waits for the rope; she healed a village for ten years. A claimed of Ostrak offers powder and engineers against the Open Hand, if you stand aside.',
          choices: [
            { label: 'Cut her down and run', gain: 'Opens the Ilvari cards. The Hedge-Witch joins your deck. The gods\' claimed will remember: two of them join Father Callow against you.',
              pack: 'ilvari', lean: null, effect: 'pack:ilvari;card:magic_hedge_witch;flag:defied;flag:spared_witch' },
            { label: 'Stand with the law and the engineers', gain: 'Opens the Ferrin cards. An Engineers\' Barricade joins your deck. She hangs while you watch. Merrith goes silent: Adam learns nothing from your next win.',
              pack: 'ferrin', lean: null, effect: 'pack:ferrin;card:tech_barricade;flag:silent' } ] },
      ],

      outro: [
        { art: ['summoner', 'adam'], kicker: 'Act 1', title: 'Spent magic', body: [
          'The haze over the barrows is still there the next day, lying in the low places like water. Birds will not fly through it.',
          'Merrith\'s voice is quiet in you. "When a claimed spends magic, it comes home to their god, like rain to the sea," she says. "His had no god to go home to. So where did it go?"' ] },
        { art: ['adam', 'militia'], kicker: 'Act 1', title: 'The years roll on', body: [
          'The roads grow safe. Aldrath grows tall. The Ban holds, and Hangman\'s Rise is busy.',
          'In the west, the Ruadhan and the heartland lords begin to quarrel over the fords of the Rede. Adam sharpens his sword. "Here we go again."' ] } ] },
  ],

  packs: {
    wayfolk: { name: 'Wayfolk', people: 'Wayfolk', god: 'Hollin',
      blurb: 'People of Hollin the Wayfarer, god of the open road. Quick, many, and never far from help.',
      cards: [
        { id: 'wayfolk_skirmishers', name: 'Wayfolk Skirmishers', short: 'Skirmishers', type: 'Unit', need: 1, count: 3, art: 'knives',
          role: 'Fast, light skirmishers; harass the flanks and fall back to the main line when hurt',
          text: 'Drovers with slings and long knives. They strike the enemy\'s edges and never stand still.',
          move: 'Scatter: when caught, they break apart and regroup behind your line.' },
        { id: 'wayfolk_caravan', name: 'Caravan Guard', short: 'Caravan', type: 'Unit', need: 1, count: 2, art: 'caravan',
          role: 'Wall in front of the Summoner: Guard and Taunt',
          text: 'Wayfolk drivers with long poles. They form a wall in front of you and draw enemies onto it.' },
        { id: 'wayfolk_road_kin', name: 'Kin of the Road', short: 'Road Kin', type: 'Spell', need: 2,
          role: 'Reinforcement spell: one extra wave for the next unit card played',
          text: 'Word goes down the road. The next regiment you call brings a wave of Wayfolk kin behind it.' },
      ] },
    ferrin: { name: 'Ferrin', people: 'Ferrin', god: 'Ostrak',
      blurb: 'Ferrin smiths and gunners, Ostrak\'s people: powder, gears and iron.',
      cards: [
        { id: 'tech_gun_crew', name: 'Gun Crew', short: 'Guns', type: 'Unit', need: 1, count: 2, art: 'archer',
          role: 'Slow, long-range artillery; heavy hits on groups, weak up close',
          text: 'Two gunners and a long iron barrel. Slow to load, loud, and terrible on bunched enemies.',
          move: 'Grapeshot: blasts the closest group in a cone.' },
        { id: 'tech_barricade', name: 'Engineers\' Barricade', short: 'Barricade', type: 'Structure', need: 1,
          role: 'Blocking structure in a dedicated slot; soaks damage, never attacks',
          text: 'Timber, iron spikes and sandbags across midfield. Enemies must break it or go round.' },
        { id: 'tech_turret', name: 'Clockwork Turret', short: 'Turret', type: 'Structure', need: 2,
          role: 'Strong defensive structure; repeating shots at anything near the Summoner',
          text: 'A wound brass gun on a tripod. It fires at any enemy that comes close to you, until its spring runs down.' },
      ] },
    ilvari: { name: 'Ilvari', people: 'Ilvari', god: 'Seraveth',
      blurb: 'The outlawed magic of hedge-witches and wise women. It works. Every spell spent outside the law goes somewhere, and the gods\' claimed are listening.',
      cards: [
        { id: 'magic_hedge_charm', name: 'Hedge Charm', short: 'Charm', type: 'Spell', need: 1,
          role: 'Control spell; slows a group, small damage over time',
          text: 'Waits until enemies bunch up, then thorns and nettles bind their feet for a few seconds.' },
        { id: 'magic_hedge_witch', name: 'The Hedge-Witch', short: 'Witch', type: 'Unit', need: 1, count: 1, art: 'mercy',
          role: 'Ranged healer and support; fragile, stays at the back',
          text: 'The woman from Hangman\'s Rise, or one like her. She heals the most hurt soldier near her.',
          move: 'Old Words: a green burst that heals everyone near her once.' },
        { id: 'magic_wild_spirit', name: 'Wild Spirit', short: 'Spirit', type: 'Unit', need: 2, count: 1, art: 'banner',
          role: 'Strong spirit bruiser called with outlaw magic, not by Merrith; hits hard, fades after a while',
          text: 'A spirit called by hedge magic, not by Merrith. It fights fiercely, then fades, and leaves the air a little greyer.' },
      ] },
  },
};
if (typeof module !== 'undefined') module.exports = STORY;
